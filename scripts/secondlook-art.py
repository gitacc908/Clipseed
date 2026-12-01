"""Register a full-bleed portrait and a small, identically framed review copy."""
import sys
from pathlib import Path
from PIL import Image, ImageOps

source, directory = Path(sys.argv[1]), Path(sys.argv[2])
with Image.open(source) as image:
    image = ImageOps.exif_transpose(image)
    if image.width >= image.height:
        raise ValueError("Second Look needs portrait artwork")
    frame = ImageOps.fit(image.convert("RGB"), (1080, 1920), method=Image.Resampling.LANCZOS)
    frame.save(directory / "scene.webp", quality=93, method=5)
    frame.resize((576, 1024), Image.Resampling.LANCZOS).save(directory / "review.png")
