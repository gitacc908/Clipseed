"""Register one Stick Story frame: a full-bleed 1080x1920 portrait as scene.webp, plus a small review.jpg.

    python stickstory-art.py RAW_IMAGE DIRECTORY      register a new frame
    python stickstory-art.py --review DIRECTORY       add review.jpg to an existing frame
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps


def review(frame, directory):
    frame.convert("RGB").resize((576, 1024), Image.Resampling.LANCZOS).save(directory / "review.jpg", quality=88)


if sys.argv[1] == "--review":
    directory = Path(sys.argv[2])
    with Image.open(directory / "scene.webp") as frame:
        review(frame, directory)
    sys.exit(0)

source, directory = Path(sys.argv[1]), Path(sys.argv[2])
with Image.open(source) as image:
    image = ImageOps.exif_transpose(image)
    frame = ImageOps.fit(image.convert("RGB"), (1080, 1920), method=Image.Resampling.LANCZOS)
    frame.save(directory / "scene.webp", quality=90, method=5)
    review(frame, directory)
