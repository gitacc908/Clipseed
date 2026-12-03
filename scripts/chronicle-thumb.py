"""A YouTube thumbnail for a Chronicle video, from the video's own art.

Usage: chronicle-thumb.py SPEC.json OUT.jpg
SPEC: {"set": path to the opening set, "puppet": path to the lead's pose (RGBA webp), "text": the hook,
       "font": path to a display font}

Layout (1280x720): the set fills the frame and is darkened on the left; the lead stands large on the right as a
sticker (white outline, soft shadow), cut at the waist so the face is big; the hook sits on the left in two lines
at most and never reaches the puppet, so the face stays clear.
"""
import json
import re
import sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

W, H = 1280, 720


def cover(image):
    scale = max(W / image.width, H / image.height)
    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    left, top = (image.width - W) // 2, (image.height - H) // 2
    return image.crop((left, top, left + W, top + H))


def sticker(puppet, border=10):
    """The cut-out with a white outline around its silhouette."""
    alpha = puppet.getchannel("A")
    pad = border * 2
    canvas = Image.new("RGBA", (puppet.width + pad * 2, puppet.height + pad * 2))
    grown = Image.new("L", canvas.size)
    grown.paste(alpha, (pad, pad))
    grown = grown.filter(ImageFilter.MaxFilter(border * 2 + 1)).filter(ImageFilter.GaussianBlur(1))
    canvas.paste(Image.new("RGBA", canvas.size, (255, 255, 255, 255)), mask=grown)
    canvas.alpha_composite(puppet, (pad, pad))
    return canvas


def wrap(text, font, width, height, draw):
    """The best way to set the hook in up to three lines that fit: breaks after punctuation first,
    then fewer lines, then the most even lengths. None when nothing fits."""
    words = text.split()
    splits = [[]] + [[i] for i in range(1, len(words))] + [[i, j] for i in range(1, len(words)) for j in range(i + 1, len(words))]
    best = None
    for cut in splits:
        bounds = [0, *cut, len(words)]
        lines = [" ".join(words[a:b]) for a, b in zip(bounds, bounds[1:])]
        widths = [draw.textlength(l, font=font) for l in lines]
        if max(widths) > width or len(lines) * font.size * 1.02 > height:
            continue
        loose = sum(not re.search(r"[.,!?:;]$", l) for l in lines[:-1])
        score = (loose, len(lines), max(widths) - min(widths))
        if best is None or score < best[0]:
            best = (score, lines)
    return best and best[1]


def main():
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    frame = cover(Image.open(spec["set"]).convert("RGB"))
    frame = ImageEnhance.Color(frame).enhance(1.25)
    frame = ImageEnhance.Contrast(frame).enhance(1.08).convert("RGBA")
    # Darken the left side so the words read.
    shade = Image.new("L", (W, H))
    for x in range(W):
        shade.paste(int(170 * max(0.0, 1 - x / (W * 0.62)) ** 1.4), (x, 0, x + 1, H))
    dark = Image.new("RGBA", (W, H), (14, 10, 24, 0))
    dark.putalpha(shade)
    frame.alpha_composite(dark)

    puppet = Image.open(spec["puppet"]).convert("RGBA")
    puppet = puppet.crop(puppet.getbbox())
    # Cut at about the waist: the visible part (head and chest) fills ~95% of the height.
    target_h = int(H * 0.95 / 0.62)
    puppet = puppet.resize((round(puppet.width * target_h / puppet.height), target_h), Image.Resampling.LANCZOS)
    art = sticker(puppet)
    px = W - art.width + int(art.width * 0.08)
    px = min(px, W - int(art.width * 0.78))
    py = int(H * 0.06)
    shadow = Image.new("RGBA", art.size, (0, 0, 0, 0))
    shadow.putalpha(art.getchannel("A").point(lambda a: a * 0.55).filter(ImageFilter.GaussianBlur(14)))
    frame.alpha_composite(shadow, (px + 14, py + 18))
    frame.alpha_composite(art, (px, py))

    # The hook, left of the puppet.
    draw = ImageDraw.Draw(frame)
    text = spec["text"].upper().strip()
    room = max(260, px - 70 - 50)
    lines, font = None, None
    for size in range(170, 50, -6):
        font = ImageFont.truetype(spec["font"], size)
        lines = wrap(text, font, room, H * 0.78, draw)
        if lines:
            break
    lines = lines or [text]
    line_h = font.size * 1.02
    top = (H - line_h * len(lines)) / 2 - font.size * 0.05
    for i, line in enumerate(lines):
        y = top + i * line_h
        draw.text((58, y + 7), line, font=font, fill=(0, 0, 0, 160), stroke_width=12, stroke_fill=(0, 0, 0, 160))
        draw.text((50, y), line, font=font, fill=(255, 214, 72), stroke_width=10, stroke_fill=(32, 18, 10))
    frame.convert("RGB").save(out, quality=92)
    print(json.dumps({"w": W, "h": H, "lines": lines, "puppet_left": px}))


if __name__ == "__main__":
    main()
