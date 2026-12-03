"""Register one Chronicle image: a 16:9 diorama set or a cut-out puppet pose.

    python chronicle-art.py set RAW DIRECTORY     set.webp (16:9, letterbox bars trimmed) + review.jpg
    python chronicle-art.py pose RAW FILE.webp    transparent cut-out; prints {"w","h","eyes","skin"} as JSON

Eyes are the puppet's two big white eyes, found as bright round blobs in the head. The renderer draws blinks over them.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
from muapi_pack import matte, trim_bars  # noqa: E402  (same matting as the style packs)


def fit_16_9(image):
    w, h = image.size
    if w / h > 16 / 9:
        nw = round(h * 16 / 9)
        return image.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = round(w * 9 / 16)
    return image.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def find_eyes(image):
    """The puppet's two eyes, or []: a pair of dark round pupils side by side in the upper figure,
    each measured out to the edge of its pale, unsaturated eye white."""
    from scipy import ndimage
    a = np.array(image.convert("RGBA")).astype(int)
    h, w = a.shape[:2]
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    bright = rgb.mean(axis=2)
    dark = (rgb.max(axis=2) < 60) & (alpha > 200)
    dark[int(h * 0.5):] = False
    labels, _ = ndimage.label(ndimage.binary_opening(dark))
    pupils = []
    for i, box in enumerate(ndimage.find_objects(labels), start=1):
        ys, xs = box
        bh, bw = ys.stop - ys.start, xs.stop - xs.start
        area = (labels[box] == i).sum()
        if area < w * h * 0.0002 or area > w * h * 0.01 or not 0.5 < bw / max(1, bh) < 2 or area < 0.5 * bw * bh:
            continue
        pupils.append(((xs.start + xs.stop) / 2, (ys.start + ys.stop) / 2, max(bw, bh) / 2, area))

    def white(x, y):
        return 0 <= x < w and 0 <= y < h and alpha[y, x] > 200 and sat[y, x] < 32 and bright[y, x] > 110  # shaded whites are still unsaturated

    def measure(px, py, pr):
        reach = {}
        for name, (dx, dy) in {"l": (-1, 0), "r": (1, 0), "u": (0, -1), "d": (0, 1)}.items():
            k = int(pr)
            while k < pr * 1.8 and not white(int(px + dx * k), int(py + dy * k)):  # leave the pupil's soft edge
                k += 1
            while k < pr * 8 and white(int(px + dx * k), int(py + dy * k)):  # cross the white
                k += 1
            reach[name] = k
        if min(reach.values()) < pr * 1.5:  # no white around it: a dark spot, not an eye
            return None
        cx, cy = px + (reach["r"] - reach["l"]) / 2, py + (reach["d"] - reach["u"]) / 2
        return {"x": round(cx / w, 4), "y": round(cy / h, 4),
                "rx": round((reach["l"] + reach["r"]) / 2 / w * 1.06, 4), "ry": round((reach["u"] + reach["d"]) / 2 / h * 1.06, 4)}

    eyes = [e for e in (measure(*p[:3]) for p in sorted(pupils, key=lambda p: -p[3])[:6]) if e]
    pairs = [(p, q) for i, p in enumerate(eyes) for q in eyes[i + 1:]
             if abs(p["y"] - q["y"]) < 0.05 and abs(p["x"] - q["x"]) > p["rx"] + q["rx"] and 0.4 < p["rx"] / q["rx"] < 2.5
             and max(p["y"], q["y"]) < 0.36]
    if not pairs:
        return []
    # The eyes are the highest such pair (a mouth or buttons can also be dark spots on a pale patch).
    return sorted(min(pairs, key=lambda pq: pq[0]["y"] + pq[1]["y"]), key=lambda e: e["x"])


def refine_eyes(image, boxes):
    """Eyes from rough boxes (fractions [left, top, right, bottom], one per visible eye, from a vision model):
    each box is tightened to the pale eye white inside it, or kept as it is when the white cannot be traced."""
    from scipy import ndimage
    a = np.array(image.convert("RGBA")).astype(int)
    h, w = a.shape[:2]
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    pale = (alpha > 200) & (rgb.max(axis=2) - rgb.min(axis=2) < 40) & (rgb.mean(axis=2) > 105)
    dark = (alpha > 200) & (rgb.max(axis=2) < 90)
    eyes = []
    for l, t, r, b in boxes:
        bw, bh = (r - l) * w, (b - t) * h
        x0, x1 = max(0, int(l * w - bw * 0.25)), min(w, int(r * w + bw * 0.25))
        y0, y1 = max(0, int(t * h - bh * 0.25)), min(h, int(b * h + bh * 0.25))
        eye = {"x": (l + r) / 2, "y": (t + b) / 2, "rx": (r - l) / 2, "ry": (b - t) / 2}
        if x1 - x0 > 4 and y1 - y0 > 4:
            # The eye is the pale patch together with the pupil inside it; take the component nearest the box centre.
            mask = ndimage.binary_closing(pale[y0:y1, x0:x1] | dark[y0:y1, x0:x1] & ndimage.binary_dilation(pale[y0:y1, x0:x1], iterations=3), iterations=2)
            mask = ndimage.binary_fill_holes(mask)
            labels, n = ndimage.label(mask)
            if n:
                cx, cy = eye["x"] * w - x0, eye["y"] * h - y0
                best = None
                for i, box in enumerate(ndimage.find_objects(labels), start=1):
                    ys, xs = box
                    area = (labels[box] == i).sum()
                    if area < bw * bh * 0.2 or (xs.stop - xs.start) > bw * 1.6 or (ys.stop - ys.start) > bh * 1.6:
                        continue
                    d = abs((xs.start + xs.stop) / 2 - cx) + abs((ys.start + ys.stop) / 2 - cy)
                    if best is None or d < best[0]:
                        best = (d, xs, ys)
                if best:
                    _, xs, ys = best
                    eye = {"x": (x0 + (xs.start + xs.stop) / 2) / w, "y": (y0 + (ys.start + ys.stop) / 2) / h,
                           "rx": (xs.stop - xs.start) / 2 / w, "ry": (ys.stop - ys.start) / 2 / h}
        eyes.append({k: round(v * (1.06 if k in ("rx", "ry") else 1), 4) for k, v in eye.items()})
    return sorted(eyes, key=lambda e: e["x"])


def skin_near(image, eyes):
    """The skin beside the eyes (the eyelid colour), as a hex string."""
    if not eyes:
        return None
    rgb = image.convert("RGB")
    w, h = rgb.size
    samples = []
    for e, side in zip(eyes, (-1, 1)):
        for dy in (-0.3, 0, 0.3):  # beside the outer corner: cheek and temple, clear of brows and nose
            x, y = int((e["x"] + side * e["rx"] * 1.5) * w), int((e["y"] + dy * e["ry"]) * h)
            if 0 <= x < w and 0 <= y < h:
                samples.append(rgb.getpixel((x, y)))
    if not samples:
        return None
    r, g, b = (int(np.median([s[k] for s in samples])) for k in range(3))
    return f"#{r:02x}{g:02x}{b:02x}"


def main():
    mode, source, target = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])  # in eyes mode the third is JSON
    with Image.open(source) as raw:
        image = ImageOps.exif_transpose(raw)
        if mode == "set":
            frame = fit_16_9(trim_bars(image.convert("RGB")))
            frame.save(target / "set.webp", quality=90, method=5)
            frame.resize((768, 432), Image.Resampling.LANCZOS).save(target / "review.jpg", quality=86)
            print(json.dumps({"w": frame.width, "h": frame.height}))
        elif mode == "review":
            # The cut-out on a neutral grey, for a vision model to look at.
            flat = Image.new("RGB", image.size, (128, 132, 138))
            flat.paste(image.convert("RGBA"), mask=image.convert("RGBA").getchannel("A"))
            flat.thumbnail((768, 768))
            flat.save(target, quality=88)
        elif mode == "eyes":
            eyes = refine_eyes(image, json.loads(sys.argv[3]))
            print(json.dumps({"eyes": eyes, "skin": skin_near(image, eyes)}))
        elif mode == "pose":
            cut = matte(image)
            cut.thumbnail((1400, 1400))
            cut.save(target, "WEBP", quality=90)
            eyes = find_eyes(cut)
            print(json.dumps({"w": cut.width, "h": cut.height, "eyes": eyes, "skin": skin_near(cut, eyes)}))
        else:
            sys.exit("mode must be set, pose, review or eyes")


if __name__ == "__main__":
    main()
