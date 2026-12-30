"""Compare local films on a common scale. Write only measurements, never source images.
Run with the Studio environment and ffmpeg on PATH. The peak picker estimates hard
cuts. Check them against the picture, especially for flashes, fast moves and fades.
"""
import argparse
import csv
import json
import re
import subprocess
from pathlib import Path

import cv2
import numpy as np


def frames(file):
    raw = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', file])
    video = json.loads(raw)['streams'][0]
    a, b = video['r_frame_rate'].split('/')
    size = (288, 162) if video['width'] > video['height'] else (162, 288)
    if min(int(a), int(b)) <= 0:
        raise ValueError('Use a video with a known frame rate')
    return int(a) / int(b), size


def measure(file, size):
    w, h = size
    prev = None
    rows = []
    args = ['ffmpeg', '-v', 'error', '-threads', '4', '-i', file, '-an', '-map', '0:v:0',
            '-vf', f'scale={w}:{h}:flags=area', '-fps_mode', 'passthrough',
            '-pix_fmt', 'bgr24', '-f', 'rawvideo', '-']
    with subprocess.Popen(args, stdout=subprocess.PIPE) as job:
        while buf := job.stdout.read(w * h * 3):
            img = np.frombuffer(buf, dtype=np.uint8).reshape((h, w, 3))
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            hist = cv2.calcHist([img], [0, 1, 2], None, [8, 8, 8], [0, 256] * 3)
            diff, hist_delta, move, scale, residual, inliers = 0., 0., 0., 1., 0., 0.
            if prev is not None:
                diff = cv2.absdiff(gray, prev).mean()
                hist_delta = cv2.compareHist(last, hist, cv2.HISTCMP_BHATTACHARYYA)
                points = cv2.goodFeaturesToTrack(prev, 100, .012, 7)
                if points is not None and len(points) > 7:
                    nxt, tracked, error = cv2.calcOpticalFlowPyrLK(
                        prev, gray, points, None, winSize=(13, 13), maxLevel=2)
                    ok = (tracked[:, 0] == 1) & (error[:, 0] < 14)
                    if ok.sum() >= 6:
                        mat, mask = cv2.estimateAffinePartial2D(
                            points[ok], nxt[ok], ransacReprojThreshold=.85)
                        if mat is not None:
                            inliers = mask.sum() / len(points)
                            scale = np.linalg.norm(mat[0, :2])
                            move = np.linalg.norm(mat @ [w / 2, h / 2, 1] - [w / 2, h / 2])
                            aligned = cv2.warpAffine(prev, mat, size, borderMode=cv2.BORDER_REPLICATE)
                            residual = (cv2.absdiff(aligned, gray)[5:-5, 5:-5] > 16).mean()
            rows.append([diff, hist_delta, move, scale, residual, inliers, gray.mean(), gray.std()])
            prev, last = gray, hist
        if job.wait():
            raise RuntimeError('Could not decode video')
    return np.asarray(rows)


def captions(path, seconds):
    """Count authored English cues only. Rolling automatic captions repeat words."""
    events = json.loads(path.read_text(encoding='utf8'))['events']
    cues = [(e.get('dDurationMs', 0), ''.join(s['utf8'] for s in e.get('segs', [])).strip())
            for e in events]
    cues = [(d, line) for d, line in cues if d > 0 and line]
    if not cues:
        return {}
    count = sum(len(line.split()) for _, line in cues)
    return dict(words=count, wall_wpm=round(count * 60 / seconds, 2),
                cues=len(cues), median_seconds=float(np.median([d for d, _ in cues])) / 1000,
                second_person=sum(bool(re.search(r'\byou(?:\b|r)', line, re.I)) for _, line in cues))


def analyze(path, folder, with_captions=False):
    fps, size = frames(path)
    m = measure(path, size)
    if len(m) < 2:
        raise ValueError('Too few frames')
    delta, hist, move, scale, residual, match, brightness, contrast = m.T
    score = delta * (1.1 - np.minimum(.95, match)) + hist * 16
    cuts = []
    for i in range(1, len(m)):
        window = score[max(0, i - 6):i + 7]
        if (score[i] > max(12, 2.2 * np.median(window)) and score[i] == np.max(window)
                and (not cuts or i > cuts[-1] + 1 or score[i] != score[cuts[-1]])):
            cuts.append(i)
    use = np.ones(len(m), dtype=bool)
    use[0] = False
    for i in cuts:
        use[i - 1:i + 2] = False
    reliable = use & (match > .45)
    durations = np.diff([0, *cuts, len(m)]) / fps
    pct = lambda x: round(float(np.mean(x) * 100), 2) if len(x) else None
    stats = dict(fps=round(fps, 3), frames=len(m), seconds=round(len(m) / fps, 2),
                 cuts=len(cuts), cuts_per_minute=round(len(cuts) * fps * 60 / len(m), 2),
                 shot_quartiles=np.round(np.percentile(durations, [25, 50, 75]), 2).tolist(),
                 under_one=pct(durations < 1), over_four=pct(durations >= 4),
                 matched_pct=pct(reliable[use]),
                 median_delta=round(float(np.median(delta[use])), 3) if use.any() else None,
                 nearly_still_pct=pct(delta[use] < 1), large_change_pct=pct(delta[use] > 10),
                 camera_pct=pct((move[reliable] > .35) | (np.abs(scale[reliable] - 1) > .002)),
                 local_change_pct=pct(residual[reliable] > .015),
                 median_luma=round(float(np.median(brightness)), 2))
    if with_captions:
        stats['captions'] = captions(path.with_suffix('.en.json3'), len(m) / fps)
    print(path.name, json.dumps(stats))
    folder.mkdir(exist_ok=True, parents=True)
    with (folder / (path.stem + '.csv')).open('w', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(['frame', 'second', 'cut', 'delta', 'hist', 'pan', 'scale',
                         'residual', 'matched', 'brightness', 'contrast'])
        marked = set(cuts)
        for i, row in enumerate(m):
            writer.writerow([i, round(i / fps, 4), int(i in marked), *np.round(row, 5)])
    with (folder / (path.stem + '.shots.csv')).open('w', newline='') as out:
        writer = csv.writer(out)
        writer.writerow(['first_frame', 'last_frame', 'start_sec', 'duration_sec', 'median_luma',
                         'matched_pct', 'camera_pct', 'local_change_pct'])
        for a, b in zip([0, *cuts], [*cuts, len(m)]):
            inside = slice(a, b)
            trusted = reliable[inside]
            pan = move[inside][trusted] > .35
            zoom = np.abs(scale[inside][trusted] - 1) > .002
            writer.writerow([a, b - 1, round(a / fps, 4), round((b-a) / fps, 4),
                             round(float(np.median(brightness[inside])), 2),
                             pct(trusted[use[inside]]), pct(pan | zoom),
                             pct(residual[inside][trusted] > .015)])
    (folder / (path.stem + '.json')).write_text(json.dumps({**stats, 'starts': [0, *cuts]}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, nargs='+')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--english', action='store_true', help='Measure adjacent authored .en.json3 captions')
    args = parser.parse_args()
    cv2.setNumThreads(1)
    for file in args.input:
        analyze(file, args.out, args.english)
