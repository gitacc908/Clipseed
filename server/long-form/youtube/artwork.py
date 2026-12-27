"""Choose three distinct gameplay frames, or draw a separate portrait frame around a Short."""

import json
import re
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

FONTS = Path(__file__).resolve().parents[3] / "public/fonts"
cv2.setNumThreads(2)
ACCENTS = ["#e2ff32", "#ffb22f", "#5ff2fc"]
INK = (10, 15, 22)


def fit(draw, text, width, height, face="Anton", border=0):
    low, high = 8, 400
    while high - low > 1:
        pt = (low + high) // 2
        font = ImageFont.truetype(str(FONTS / (face + ".ttf")), pt)
        l, t, r, b = draw.textbbox((0, 0), text, font=font, stroke_width=border)
        if r - l <= width and b - t <= height:
            low = pt
        else:
            high = pt
    return ImageFont.truetype(str(FONTS / (face + ".ttf")), low)


def label(draw, box, text, color, font="Anton", outline=0, anchor="mm"):
    x0, y0, x1, y1 = box
    f = fit(draw, text, x1 - x0, y1 - y0, font, outline)
    l, t, r, b = draw.textbbox((0, 0), text, font=f, stroke_width=outline)
    pt = (int((x0 + x1 - l - r) / 2) if anchor == "mm" else x0 - l, int((y0 + y1 - t - b) / 2))
    anchor = "la"
    if outline:
        draw.text(
            (pt[0] + 4, pt[1] + 9),
            text,
            fill=INK,
            font=f,
            anchor=anchor,
            stroke_width=outline + 1,
            stroke_fill=INK,
        )
    draw.text(pt, text, font=f, anchor=anchor, fill=color, stroke_width=outline, stroke_fill=INK)


def assess(frame):
    small = cv2.resize(frame, (288, 162), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    hue, sat, val = cv2.split(cv2.cvtColor(small, cv2.COLOR_BGR2HSV))
    # Favor a colorful subject against the road, avoiding sky, score screens and dark cuts.
    region = np.s_[30:130, 40:248]
    mask = (sat > 133) & (val > 85) & ((hue < 32) | (hue > 72))
    mask[:26] = mask[135:] = False
    mask[:, :20] = mask[:, 268:] = False
    mask &= ~((hue > 94) & (hue < 115) & (sat < 170))
    focus = mask[region].mean()
    pic = gray[region]
    score = (
        min(16, focus * 70)
        + min(pic.std(), 72) / 10
        + min(cv2.Laplacian(pic, cv2.CV_32F).var(), 3400) / 540
        - max(0, 95 - gray.mean()) * 0.25
        - (pic < 24).mean() * 20
    )
    if gray.std() < 16 or gray.mean() < 46 or gray.mean() > 228:
        score -= 100
    band = gray[112:150, 58:230]
    # Detect existing title cards by the concentration of white type in the lower third.
    if (band > 225).mean() > 0.032 and (band < 63).mean() > 0.37:
        score -= 23
    if (band < 64).mean() > 0.64:
        score -= 12
    y, x = np.where(mask)
    centroid = (float(np.median(x) / 288), float(np.median(y) / 162)) if x.size > 120 else (0.5, 0.5)
    primary = None
    if focus > 0.025:
        hist = np.bincount(((hue[region][mask[region]].astype(int) + 5) % 180) // 10, minlength=18)
        if hist.max() > 0.5 * hist.sum():
            primary = int(hist.argmax())
    return float(score), centroid, cv2.resize(gray, (36, 20)).astype(float), primary


def at_time(capture, second):
    capture.set(cv2.CAP_PROP_POS_MSEC, 1000 * second)
    ok, img = capture.read()
    return img if ok else None


SUBJECTS = (
    r"\b(?:pigeon|(?:three|3)[ -]wheel(?:er|s)?)\b",
    r"\b(?:truck|d.series|pickup)\b",
    r"\b(?:h.series|van)\b",
    r"\b(?:covet|hatchback)\b",
    r"\b(?:scintilla|supercar)\b",
    r"\bcity bus\b",
)


def matching_windows(row, chapters, cues):
    """Prefer a named vehicle from telemetry, then a cue that introduces it."""
    subjects = [s for s in SUBJECTS if re.search(s, row["title"] + " " + row["thumb"], re.IGNORECASE)]
    primary = row["chapter"]
    # A vehicle can appear in every round. Match its opponent first.
    if any(ch.get("pins") for ch in chapters):
        terms = {
            "drums": r"\b(?:traffic |orange )?barrels?\b",
            "chairs": r"\b(?:arm)?chairs?\b",
            "fridges": r"\b(?:fridges?|refrigerators?)\b",
            "oil": r"\b(?:oil drums?|oil barrels?)\b",
            "toilets": r"\b(?:toilets?|porta[- ]?pott(?:y|ies))\b",
            "pianos": r"\bpianos?\b",
        }
        for phrase in (row["title"] + " " + row["thumb"], row.get("brief", "")):
            names = [k for k, rx in terms.items() if re.search(rx, phrase, re.IGNORECASE)]
            if "oil" in names and "drums" in names:
                names.remove("drums")
            if len(names) == 1:
                primary = next((i for i, ch in enumerate(chapters) if ch.get("pins") == names[0]), primary)
                break
    main = [
        (ev["start"], ev["end"], ev["at"])
        for ev in chapters[primary]["events"]
        if ev.get("facts") and not ev.get("replay")
    ]
    main = main[:6]
    # A generic headline can accompany a specific shot request. A cold open
    # may feature a completely different vehicle from the first full run.
    # In bowling the six vehicles all play the same rack. A suggested
    # angle can have the backs of the props facing us. For a generic
    # headline, compare all six real impacts for the clearest view.
    if not subjects and main and not chapters[primary].get("pins"):
        subjects = [s for s in SUBJECTS if re.search(s, row.get("brief", ""), re.IGNORECASE)]
    if len(subjects) != 1:
        return primary, main
    wanted = subjects[0]
    order = [primary, *[i for i in range(len(chapters)) if i != primary]]
    matches = []
    for i in order:
        c = chapters[i]
        events = [ev for ev in c["events"] if not ev.get("replay") and ev.get("facts")]
        if events:
            spans = [
                (ev["start"], ev["end"], ev["at"])
                for ev in events
                if re.search(wanted, ev["facts"]["car"], re.IGNORECASE)
            ]
            if spans:
                return i, spans[:6]
            continue
        windows = []
        for start, _, line in cues:
            if not (c["start"] <= start < c["end"] - 1) or not re.search(wanted, line, re.IGNORECASE):
                continue
            if re.search(
                r"\b(won|lost|scores?|winner|second|lead|wins?|behind|beat|closer|out|eliminated)\b",
                line,
                re.IGNORECASE,
            ):
                continue
            if sum(bool(re.search(s, line, re.IGNORECASE)) for s in SUBJECTS) > 1:
                continue
            windows.append((start, min(c["end"], start + 9), start + 4.6))
        if windows:
            matches.append((i, windows[:2]))
    return matches[0] if matches else (primary, main)


def choose(cap, chapters, row, cues, seen):
    idx, preferred = matching_windows(row, chapters, cues)
    c = chapters[idx]
    times = [c["start"] + c["duration"] * x for x in (0.065, 0.19, 0.31, 0.48, 0.62, 0.78, 0.87)]
    for ev in c["events"][:8]:
        if ev.get("event") or ev.get("facts"):
            times.extend([ev["at"] - 0.58, ev["at"] - 0.115, ev["at"] + 0.27])
    # A short intro can contain several quick cuts before the title card.
    if c["start"] == 0:
        times.extend([0.48, 1.45, 2.10, 4.75])
    measured = any(e.get("facts") and not e.get("replay") for e in c["events"])
    for a, b, moment in preferred:
        times.extend(t for t in (a + 1.4, a + 3.6, moment - 0.75, moment + 0.17, a + 6.8) if a <= t < b)
    candidates = []
    for t in sorted(set(times)):
        if t < c["start"] or t > c["end"] - 0.04:
            continue
        if measured and preferred and not any(a <= t < b for a, b, _ in preferred):
            continue
        if c.get("pins") and preferred:
            # The full scoring table is taller than the corner graphic. Stay
            # by the impact, after the rule card and before the standings.
            if not any(a <= t < b and moment - 0.54 <= t < moment + 3.8 for a, b, moment in preferred):
                continue
        raw = at_time(cap, t)
        if raw is None:
            continue
        score, center, small, color = assess(raw)
        # Bonuses for the right moment must not clear a quality warning.
        quality = score
        if preferred and not any(a <= t < b for a, b, _ in preferred):
            score -= 16
        if measured and any(abs(t - moment) < 0.85 for _, _, moment in preferred):
            # A huge, colourful car on an empty track can outscore the moment
            # the challenge is visible. Prefer the obstacle when we know its time.
            score += 23
        if any(np.abs(small - other).mean() < 18 or abs(t - prev) < 0.8 for prev, other, _ in seen):
            score -= 52
            quality = min(-1, quality)
        if color is not None and any(color == prior for _, _, prior in seen):
            score -= 6
        if t < 6 and idx == 0 and not preferred:
            score += 3.5
        candidates.append((score, t, center, small, color, quality))
    if not candidates:
        raise ValueError("No readable frame in chapter " + str(idx + 1))
    _, t, center, small, color, quality = max(candidates, key=lambda item: item[0])
    seen.append((t, small, color))
    raw = at_time(cap, t)
    if raw is None:
        raise ValueError("Could not re-open the selected thumbnail frame.")
    return Image.fromarray(cv2.cvtColor(raw, cv2.COLOR_BGR2RGB)), center, round(t, 3), quality, idx


def cover(img, center, text, style, bowling=False):
    w, h = 1920, 1080
    accent = ACCENTS[style]
    # The inner crop removes the recording's corner gauges. Type lives in a separate gutter.
    x, _y = center
    lo = round(img.height * (0.19 if bowling else 0.17))
    view = img.crop((0, lo, img.width, img.height - round(img.height * 0.17)))
    left = x >= 0.48
    if bowling and style == 2:
        # The van and four back-row pins span almost the full width.
        out = Image.new("RGB", (w, h), INK)
        view = img.crop((0, lo, img.width, img.height))
        picture = ImageOps.fit(view, (w, 814), method=Image.Resampling.LANCZOS, centering=(0.5, 0))
        out.paste(ImageEnhance.Color(picture).enhance(1.12))
        d = ImageDraw.Draw(out)
        d.rectangle((0, 811, w, 822), fill=accent)
        d.polygon([(0, 822), (470, 822), (368, h), (0, h)], fill=accent)
        label(d, (43, 862, 355, 945), "BEAMNG", INK, "ArchivoBlack")
        label(d, (43, 945, 333, 1028), "DRIVE", INK, "ArchivoBlack")
        label(d, (480, 860, w - 59, 1038), text.upper(), "white")
        return out
    if style == 1:
        out = Image.new("RGB", (w, h), accent)
        out.paste(
            ImageEnhance.Color(ImageOps.fit(view, (w, 823), method=Image.Resampling.LANCZOS)).enhance(1.15),
            (0, 257),
        )
        d = ImageDraw.Draw(out)
        d.polygon([(0, 0), (478, 0), (382, 245), (0, 245)], fill=INK)
        label(d, (43, 38, 363, 115), "BEAMNG", "white", "ArchivoBlack")
        label(d, (43, 116, 342, 192), "DRIVE", accent, "ArchivoBlack")
        label(d, (472, 24, w - 56, 221), text.upper(), INK)
        d.rectangle((0, 245, w, 258), fill=INK)
        return out
    text_width = 678
    out = Image.new("RGB", (w, h), INK)
    view = ImageOps.fit(
        view,
        (w - text_width + 94, h),
        method=Image.Resampling.LANCZOS,
        centering=(min(0.59, max(0.35, x * 0.38 + 0.25)), 0.5),
    )
    view = ImageEnhance.Color(view).enhance(1.12)
    view = ImageEnhance.Contrast(view).enhance(1.07)
    base = Image.new("RGB", (w, h), INK)
    base.paste(view, (text_width - 94 if left else 0, 0))
    mask = Image.new("L", (w, h))
    md = ImageDraw.Draw(mask)
    md.polygon(((text_width + 72, 0), (w, 0), (w, h), (text_width - 82, h)), fill=255)
    if not left:
        mask = ImageOps.mirror(mask)
    # Gradient and diagonal track texture stay within the type area.
    d = ImageDraw.Draw(out)
    for j in range(h):
        k = (1 - j / h) ** 2
        d.line((0, j, w, j), fill=(int(10 + 18 * k), int(15 + 21 * k), int(22 + 32 * k)))
    for j in range(-h, w, 55):
        d.line((j, 0, j - 155, h), fill=(30, 38, 49), width=2)
    out = Image.composite(base, out, mask)
    d = ImageDraw.Draw(out)
    mid = text_width if left else w - text_width
    a = 1 if left else -1
    d.line((mid + a * 71, 0, mid - a * 82, h), fill=accent, width=13)
    x0, x1 = (43, text_width - 68) if left else (w - text_width + 68, w - 43)
    high = text.upper().split()
    if len(high) > 2:
        high = [" ".join(high[:-1]), high[-1]]
    if len(high) > 1 and len(high[0]) > 9 and len(text.split()) == 3:
        high = text.upper().split()
    height = min(311, int(665 / len(high)))
    start = int(548 - len(high) * height / 2)
    label(d, (x0, start - 112, x1, start - 54), "BEAMNG.DRIVE", accent, "ArchivoBlack", anchor="lm")
    for j, line in enumerate(high):
        top = start + j * height
        label(
            d,
            (x0, top, x1, top + height - 20),
            line,
            accent if j == len(high) - 1 else "white",
            outline=4,
            anchor="lm",
        )
    for j in range(3):
        u = x0 + 37 * j
        t = start + height * len(high) + 46
        d.polygon([(u, t + 33), (u + 14, t), (u + 37, t), (u + 23, t + 33)], fill=accent)
    return out


def comparison(cap, chapters, row, cues, seen):
    """Keep the two opponents in separate panels from their real throws."""
    idx, _ = matching_windows(row, chapters, cues)
    c = chapters[idx]
    if not c.get("pins"):
        return
    names = [p for p in SUBJECTS if re.search(p, row["title"] + " " + row["thumb"], re.IGNORECASE)]
    if len(names) != 2:
        return
    cars = [e["facts"]["car"] for e in c["events"] if e.get("facts") and not e.get("replay")]
    pair = [next((car for car in cars if re.search(p, car, re.IGNORECASE)), None) for p in names]
    if not all(pair) or pair[0] == pair[1]:
        return
    shots = [choose(cap, chapters, dict(title=car, thumb="", chapter=idx), cues, seen) for car in pair]
    poster = cover(shots[0][0], shots[0][1], row["thumb"], 1, True)
    w, h = poster.size
    panels = []
    for photo, center, *_ in shots:
        view = photo.crop((0, round(photo.height * 0.19), photo.width, photo.height))
        panel = ImageOps.fit(view, (1096, 823), method=Image.Resampling.LANCZOS, centering=(center[0], .5))
        panels.append(ImageEnhance.Color(panel).enhance(1.13))
    mask = Image.new("L", (w, 823))
    ImageDraw.Draw(mask).polygon(((0, 0), (1048, 0), (872, 823), (0, 823)), fill=255)
    left = Image.new("RGB", (w, 823))
    right = Image.new("RGB", (w, 823))
    left.paste(panels[0])
    right.paste(panels[1], (w-1096, 0))
    poster.paste(Image.composite(left, right, mask), (0, 257))
    d = ImageDraw.Draw(poster)
    d.line((1048, 257, 872, h), fill=INK, width=23)
    d.line((1048, 257, 872, h), fill=ACCENTS[1], width=11)
    return poster, shots[0][2], min(s[3] for s in shots), idx, shots[1][2]


def short_frame(text, dest):
    # The whole 16:9 image is placed by FFmpeg between these bands. No graphics on the picture.
    out = Image.new("RGB", (1080, 1920), (12, 17, 23))
    d = ImageDraw.Draw(out)
    for y in range(1920):
        t = max(0, 1 - abs(y - 965) / 1020)
        d.line((0, y, 1080, y), fill=(int(11 + 15 * t), int(15 + 22 * t), int(23 + 27 * t)))
    for j in range(-200, 1320, 51):
        d.line((j, 40, j - 113, 650), fill=(30, 39, 53), width=2)
    label(d, (70, 210, 1010, 265), "BEAMNG.DRIVE", ACCENTS[0], "ArchivoBlack")
    label(d, (62, 309, 1018, 539), text.upper(), "white", outline=5)
    d.rectangle((0, 636, 1080, 647), fill=ACCENTS[0])
    d.rectangle((0, 1270, 1080, 1282), fill=(66, 78, 88))
    out.save(dest)


def main(data):
    if data["mode"] == "short":
        short_frame(data["overlay"], "frame.png")
        return {"ok": True}
    cap = cv2.VideoCapture(data["file"])
    if not cap.isOpened():
        raise ValueError("OpenCV could not decode the movie for thumbnails.")
    out = []
    seen = []
    try:
        for index, row in enumerate(data["pairs"]):
            chapters = data["chapters"]
            cues = data.get("cues", [])
            pair = comparison(cap, chapters, row, cues, seen) if index == 1 else None
            if pair:
                poster, at, score, chapter, other = pair
            else:
                img, center, at, score, chapter = choose(cap, chapters, row, cues, seen)
                poster = cover(img, center, row["thumb"], index, bool(chapters[chapter].get("pins")))
            name = "Thumbnail-" + chr(65 + index) + ".jpg"
            for q in (94, 88, 80):
                poster.save(name, quality=q, subsampling=0, optimize=True)
                if Path(name).stat().st_size <= 1950000:
                    break
            out.append({"file": name, "at": at, "review": score < 0, "chapter": chapter})
            if pair:
                out[-1]["comparisonAt"] = other
    finally:
        cap.release()
    return out


if __name__ == "__main__":
    try:
        print(json.dumps(main(json.loads(Path("art.json").read_text(encoding="utf8")))))
    except ValueError as exc:
        print(json.dumps({"error": str(exc)}))
