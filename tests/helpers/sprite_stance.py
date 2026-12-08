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

    # A pull-up: the bar (blue) stays at one height in every pose and the body (red) rises under it. The poses are
    # lined up on the bar, not on the feet, or the bar would come down to a lifter who never leaves the floor.
    image = Image.new("RGBA", (540, 220))
    draw = ImageDraw.Draw(image)
    for i, (shift, rise) in enumerate(zip((0, 9, -7), (0, 30, 62))):
        x = 180 * i + shift
        draw.rectangle((x+70, 20, x+100, 28), fill="blue")
        draw.rectangle((x+76, 28-min(rise, 20), x+94, 200-rise), fill="red")
    source = Path(tmp) / "pull-up.png"
    image.save(source)
    script = Path(__file__).resolve().parents[2] / "scripts" / "anime-sheet.py"
    meta = json.loads(subprocess.check_output([sys.executable, script, "register", source, tmp]))
    poses = np.split(np.asarray(Image.open(Path(tmp) / "strip.webp").convert("RGBA")), meta["frames"], axis=1)
    bar = lambda cel: np.where((cel[:, :, 2] > 190) & (cel[:, :, 3] > 150))
    bar_y, bar_x = [np.median(bar(p)[0]) for p in poses], [np.median(bar(p)[1]) for p in poses]
    feet_y = [np.where((p[:, :, 0] > 190) & (p[:, :, 3] > 150))[0].max() for p in poses]
    assert np.ptp(bar_y) <= 1 and np.ptp(bar_x) <= 1, (bar_y, bar_x)
    assert feet_y[0] - feet_y[1] >= 28 and feet_y[1] - feet_y[2] >= 30, feet_y
