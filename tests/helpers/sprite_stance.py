"""Exercise the production sheet registrar with unequal soles and a lifted foot."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def register_fixture(folder, right_foot_heights):
    image = Image.new("RGBA", (540, 180))
    draw = ImageDraw.Draw(image)
    for i, (shift, right_y) in enumerate(zip((0, -8, 6), right_foot_heights)):
        x = 180 * i + shift
        # Change arm span and alternate which sole has the most floor pixels.
        draw.rectangle((x+60, 12, x+110, 125), fill="green")
        draw.rectangle((x+52-i*13, 58, x+117+i*13, 74), fill="green")
        draw.rectangle((x+54, 120, x+68, 166 if i==1 else 168), fill="red")
        draw.rectangle((x+102, 120, x+116, right_y), fill="blue")
    source = folder / "source.png"
    image.save(source)
    script = Path(__file__).resolve().parents[2] / "scripts" / "anime-sheet.py"
    meta = json.loads(subprocess.check_output([sys.executable, script, "register", source, folder]))
    strip = np.asarray(Image.open(folder / "strip.webp").convert("RGBA"))
    return np.split(strip, meta["frames"], axis=1)


def shoe_x(cel, channel):
    pixels = (cel[:, :, channel] > 190) & (cel[:, :, 3] > 150)
    return np.median(np.where(pixels)[1])


with tempfile.TemporaryDirectory() as tmp:
    poses = register_fixture(Path(tmp), (166, 168, 166))
    for channel in (0, 2):
        centers = [shoe_x(pose, channel) for pose in poses]
        assert np.ptp(centers) <= 1, centers

    # With a raised foot, the supporting shoe anchors each pose.
    poses = register_fixture(Path(tmp), (144, 151, 142))
    assert np.ptp([shoe_x(pose, 0) for pose in poses]) <= 1
