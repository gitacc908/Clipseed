"""Register three generated cels on a common foot baseline, preserving their relative scale.

Feet that leave the floor under something fixed overhead (a hang, a pull-up) keep the heights they were drawn at."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def sole_centers(cel):
    """Find two substantial, separate floor contacts in a tightly cropped silhouette."""
    height = cel.shape[0]
    band = cel[-max(4, round(height * .035)):]
    # A few antialiased pixels or flecks on the floor do not form a shoe.
    columns = np.flatnonzero(band.sum(axis=0) >= max(2, round(len(band) * .12)))
    runs = np.split(columns, np.flatnonzero(np.diff(columns) > 1) + 1)
    shoes = [run for run in runs if len(run) >= max(3, round(height * .012))]
    if len(shoes) != 2:
        return None
    left, right = shoes
    centers = [(int(run[0]) + int(run[-1])) / 2 for run in shoes]
    if min(len(left), len(right)) < .3 * max(len(left), len(right)) or centers[1] - centers[0] > height * .75:
        return None
    return centers


def seal_backdrop(image):
    """Close soft see-through patches in a painted backdrop.

    A card drawn with its own backdrop sometimes comes back with half-transparent blotches in that backdrop, and the page
    shows through them as pale blobs (two cards in one Anime reel, 2026-12-08). The picture under a blotch is still
    there, so a blotch the backdrop surrounds is made solid again, and where nothing usable is left under it the
    backdrop's colour around it is painted in. A cut-out drawing has no backdrop and is returned as it is, and so is a
    clear window drawn on purpose (the gap under a bench): it is see-through all the way, with a thin edge."""
    from scipy import ndimage
    pixels = np.asarray(image).copy()
    alpha, colour = pixels[..., 3], pixels[..., :3].astype(float)
    solid = alpha > 200
    if solid.mean() < .6:
        return image
    backdrop = np.median(colour[solid], axis=0)
    painted = solid & (np.abs(colour - backdrop).max(axis=2) < 40)
    labels, count = ndimage.label(~solid)
    ids = np.arange(count + 1)
    area = ndimage.sum_labels(np.ones(alpha.shape), labels, ids)
    soft = ndimage.sum_labels(alpha > 8, labels, ids) >= .5 * area
    # The solid pixels that touch each patch: backdrop around a blotch, the figure's colours around a gap inside it.
    rim = ndimage.grey_dilation(labels, size=3) * solid
    ringed = ndimage.sum_labels(painted, rim, ids) >= .5 * np.maximum(ndimage.sum_labels(solid, rim, ids), 1)
    blotch = soft & ringed
    blotch[np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))] = False
    blotch[0] = False
    holes = blotch[labels]
    if not holes.any():
        return image
    spread = max(8, alpha.shape[0] * .03)
    weight = ndimage.gaussian_filter(painted.astype(float), spread)
    around = np.dstack([np.where(weight > 1e-6, ndimage.gaussian_filter(colour[..., channel] * painted, spread) / np.maximum(weight, 1e-6),
                                 backdrop[channel]) for channel in range(3)])
    lost = holes & (np.abs(colour - around).max(axis=2) >= 40)
    pixels[..., :3][lost] = np.clip(around[lost], 0, 255).round()
    # The blotch fades out through pixels that are nearly solid: they are made solid too, or a pale ring is left.
    alpha[holes | solid] = 255
    return Image.fromarray(pixels, "RGBA")


def register(source, directory):
    with Image.open(source) as original:
        if original.width * original.height > 24_000_000:
            raise ValueError("Sprite sheet is too large")
        image = original.convert("RGBA")
    w, h = image.size
    if not 1.4 < w / h < 5:
        raise ValueError("Expected a wide, three-cel sheet")
    mask = np.asarray(image.getchannel("A")) > 55
    if mask.mean() > .80 or mask.mean() < .025:
        raise ValueError("Expected isolated figures on a transparent background")
    columns = mask.sum(axis=0)
    cuts = [0]
    for part in (1, 2):
        goal = w * part / 3
        nearby = np.arange(round(goal - w * .095), round(goal + w * .095))
        gutters = nearby[columns[nearby] <= max(1, h * .001)]
        if not len(gutters):
            raise ValueError("Artwork crosses a sprite gutter")
        cuts.append(int(gutters[np.argmin(abs(gutters - goal))]))
    cuts.append(w)
    boxes, feet, stances = [], [], []
    for left, right in zip(cuts, cuts[1:]):
        ys, xs = np.nonzero(mask[:, left:right])
        if not len(xs) or np.ptp(ys) < h * .22 or np.ptp(xs) < w * .025:
            raise ValueError("Missing figure in generated sheet")
        box = (int(xs.min()+left), int(ys.min()), int(xs.max()+left+1), int(ys.max()+1))
        foot = int(np.median(xs[ys >= ys.max()-max(3, h*.012)])) + left
        boxes.append(box)
        feet.append(foot)
        stances.append(sole_centers(mask[box[1]:box[3], box[0]:box[2]]))
    # For a planted stance, give each shoe one vote. The median of all sole
    # pixels can switch shoes when just one heel is drawn a little thicker.
    if all(stance is not None for stance in stances):
        spans = [right-left for left, right in stances]
        if min(spans) >= .8 * max(spans):
            feet = [box[0] + round((left+right)/2) for box, (left, right) in zip(boxes, stances)]
    # A hang or a pull-up: the feet rise while the top of the drawing (the bar, the hands) stays put. Lining every cel
    # up on its own lowest pixel then lowers the bar instead of lifting the body (ten pull-up and dead-hang strips
    # rejected for it, 2026-12-08). Such a sheet keeps its drawn heights and lines up on what is overhead.
    tops, bottoms = [b[1] for b in boxes], [b[3] for b in boxes]
    floor, tallest = max(bottoms), max(b[3]-b[1] for b in boxes)
    hanging = np.ptp(bottoms) > .06 * tallest and np.ptp(tops) < np.ptp(bottoms)
    if hanging:
        feet = []
        for (left, right), box in zip(zip(cuts, cuts[1:]), boxes):
            ys, xs = np.nonzero(mask[:, left:right])
            feet.append(int(np.median(xs[ys <= box[1]+max(3, h*.012)])) + left)
    pad = 8
    origin = max(f-b[0] for b,f in zip(boxes,feet)) + pad
    width = origin + max(b[2]-f for b,f in zip(boxes,feet)) + pad
    height = (floor-min(tops) if hanging else tallest) + 2*pad
    strip = Image.new("RGBA", (3*width, height))
    offsets = []
    for i, (b, foot) in enumerate(zip(boxes, feet)):
        dx, dy = origin-foot, height-pad-(floor if hanging else b[3])
        strip.paste(image.crop(b), (i*width+b[0]+dx, b[1]+dy))
        offsets.append([dx, dy])
    strip.save(directory/"strip.webp", quality=95, method=5)
    return {"size": [width, height], "frames": 3, "offsets": offsets}


if __name__ == "__main__":
    if sys.argv[1] == "review":
        with Image.open(sys.argv[2]) as original:
            rgba = original.convert("RGBA")
            rgba.thumbnail((1600, 1000), Image.Resampling.LANCZOS)
            background = Image.new("RGB", rgba.size, "#424752")
            background.paste(rgba, mask=rgba.getchannel("A"))
            background.save(sys.argv[3], "PNG")
    elif sys.argv[1] == "reference":
        with Image.open(sys.argv[2]) as ref:
            ref.save(sys.argv[3], "PNG")
    elif sys.argv[1] == "sequence":
        with Image.open(sys.argv[2]) as original:
            if original.width * original.height > 24_000_000:
                raise ValueError("Diagram sequence is too large")
            image = seal_backdrop(original.convert("RGBA"))
        w, h = image.size
        if not 1.4 < w / h < 6:
            raise ValueError("Expected three side-by-side diagram panels")
        # Cut in the empty gaps between panels, never at exact thirds: a panel drawn wider than a third (two figures
        # where the first had one) otherwise shows a slice of its neighbour (seen 2026-12-07 in a goblet-squat card).
        # Each panel keeps its place relative to where its third begins, so what the panels share stays put.
        mask = np.asarray(image.getchannel("A")) > 55
        columns = mask.sum(axis=0)
        cuts = [0]
        for part in (1, 2):
            goal = w * part / 3
            nearby = np.arange(round(goal - w * .12), round(goal + w * .12))
            gutters = nearby[columns[nearby] <= max(1, h * .001)]
            if not len(gutters):
                raise ValueError("Diagram artwork crosses a panel border: leave a clear gap between the three panels")
            # cut in the middle of the gap nearest the third, so neither panel's art touches its edge
            near = int(gutters[np.argmin(abs(gutters - goal))])
            left = right = near
            while left > 0 and columns[left - 1] <= max(1, h * .001): left -= 1
            while right < w - 1 and columns[right + 1] <= max(1, h * .001): right += 1
            cuts.append((left + right + 1) // 2)
        cuts.append(w)
        starts = [round(i * w / 3) for i in range(3)]
        lefts = [cuts[i] - starts[i] for i in range(3)]
        rights = [cuts[i + 1] - starts[i] for i in range(3)]
        low, panel_w = min(lefts), max(rights) - min(lefts)
        strip = Image.new("RGBA", (panel_w * 3, h))
        for i in range(3):
            panel = image.crop((cuts[i], 0, cuts[i + 1], h))
            mask = np.asarray(panel.getchannel("A")) > 55
            if mask.mean() < .01 or (mask.mean() > .98 and np.asarray(panel.convert("L"))[mask].std() < 3):
                raise ValueError("Each diagram panel needs visible artwork")
            strip.paste(panel, (i * panel_w + lefts[i] - low, 0))
        strip.save(Path(sys.argv[3])/"strip.webp", quality=95, method=5)
        print(json.dumps({"size": [panel_w, h], "frames": 3}))
    elif sys.argv[1] == "illustration":
        with Image.open(sys.argv[2]) as original:
            if original.width * original.height > 24_000_000:
                raise ValueError("Illustration is too large")
            image = seal_backdrop(original.convert("RGBA"))
        alpha = image.getchannel("A")
        box = alpha.point(lambda a: 255 if a > 32 else 0).getbbox()
        if not box or alpha.getextrema()[0] == 255:
            raise ValueError("Expected an isolated illustration on a transparent background")
        image = image.crop(box)
        image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        image.save(Path(sys.argv[3])/"strip.webp", quality=95, method=5)
        print(json.dumps({"size": image.size, "frames": 1}))
    else:
        print(json.dumps(register(sys.argv[2], Path(sys.argv[3]))))
