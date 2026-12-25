"""Build or extend a coach art pack with MuAPI (Gym Motion / Gym Comic).

    python scripts/muapi_pack.py prompts/packs/gymmotion-dex.json [--only squat,lunge] [--force]

The spec names a master pose. When the master image is missing it is drawn from its own
prompt (nano-banana). Every other pose is drawn from the master as a reference image
(nano-banana-edit), so the character stays consistent. Cutout packs (flat vector art on a
plain background) get a transparent background by flood fill, matte packs (rendered puppets) by rembg; panel packs keep the full illustration.
Writes public/<style>/<character>/<pose>.webp and pack.json, which Studio reads.

Jobs are billable once submitted, so a submit is never retried automatically.
The key comes from MUAPI_API_KEY or ~/.config/muapi/credentials.env.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import pathlib
import sys
import time
import urllib.request
import uuid
from collections import deque

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://api.muapi.ai/api/v1"
SPEC_BACKGROUND = [255, 255, 255]


def api_key() -> str:
    key = os.environ.get("MUAPI_API_KEY", "").strip()
    creds = pathlib.Path.home() / ".config" / "muapi" / "credentials.env"
    if not key and creds.exists():
        for line in creds.read_text().splitlines():
            if line.startswith("MUAPI_API_KEY="):
                key = line.split("=", 1)[1].strip().strip("\"'")
    if not key:
        sys.exit("MuAPI: set MUAPI_API_KEY or ~/.config/muapi/credentials.env")
    return key


KEY = ""


def request(url: str, body: bytes | None = None, content_type: str = "application/json") -> dict:
    headers = {"x-api-key": KEY}
    if body is not None:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=body, headers=headers, method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def upload(path: pathlib.Path) -> str:
    """Host a local reference image on MuAPI and return its URL."""
    boundary = uuid.uuid4().hex
    buf = io.BytesIO()
    image = Image.open(path).convert("RGBA")
    flat = Image.new("RGB", image.size, tuple(SPEC_BACKGROUND))
    flat.paste(image, mask=image.split()[3])
    flat.save(buf, "PNG")
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{path.stem}.png\"\r\n"
            "Content-Type: image/png\r\n\r\n").encode() + buf.getvalue() + f"\r\n--{boundary}--\r\n".encode()
    res = request(f"{BASE}/upload_file", body, f"multipart/form-data; boundary={boundary}")
    url = res.get("url") or res.get("file_url") or (res.get("data") or {}).get("url")
    if not url:
        raise RuntimeError("MuAPI upload returned no URL: " + json.dumps(res)[:300])
    return url


def generate(endpoint: str, body: dict) -> bytes:
    sub = request(f"{BASE}/{endpoint}", json.dumps(body).encode())
    rid = sub.get("request_id") or sub.get("id")
    if not rid:
        raise RuntimeError("MuAPI did not accept the job: " + json.dumps(sub)[:300])
    cost = (sub.get("cost") or {}).get("amount_usd")
    print(f"  submitted {rid}" + (f" (${cost})" if cost is not None else ""), flush=True)
    for _ in range(150):
        time.sleep(4)
        try:
            res = request(f"{BASE}/predictions/{rid}/result")
        except Exception as error:  # a poll can be retried; the job already exists
            print("  poll:", error, flush=True)
            continue
        status = str(res.get("status", "")).lower()
        if status == "completed":
            with urllib.request.urlopen(res["outputs"][0], timeout=120) as r:
                return r.read()
        if status in {"failed", "cancelled", "canceled", "expired"}:
            raise RuntimeError(f"MuAPI job {rid} {status}: {str(res.get('error'))[:300]}")
    raise RuntimeError(f"MuAPI job {rid} did not finish; check it later")


def backdrop(rgb: Image.Image) -> list[int]:
    """The plain backdrop colour: the median of the border pixels (models sometimes ignore the requested colour)."""
    w, h = rgb.size
    px = rgb.load()
    edge = [px[x, y] for x in range(0, w, 7) for y in (0, h - 1)] + [px[x, y] for y in range(0, h, 7) for x in (0, w - 1)]
    return [sorted(p[i] for p in edge)[len(edge) // 2] for i in range(3)]


def cutout(image: Image.Image, background: list[int] | None = None, tolerance: int = 30) -> Image.Image:
    """Clear the plain backdrop that touches the border, then trim to the figure."""
    rgb = image.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    background = backdrop(rgb)
    alpha = Image.new("L", (w, h), 255)
    a = alpha.load()
    near = lambda p: sum(abs(p[i] - background[i]) for i in range(3)) <= tolerance
    queue = deque((x, y) for x in range(w) for y in (0, h - 1))
    queue.extend((x, y) for y in range(h) for x in (0, w - 1))
    seen = bytearray(w * h)
    while queue:
        x, y = queue.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        if not near(px[x, y]):
            continue
        a[x, y] = 0
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                queue.append((nx, ny))
    # Large patches of backdrop enclosed by the figure (between legs, inside a rack) are cleared too.
    # Small ones are kept: they may be a highlight in the drawing.
    for start in range(w * h):
        if seen[start]:
            continue
        sx, sy = start % w, start // w
        if not near(px[sx, sy]):
            seen[start] = 1
            continue
        region, queue = [], deque([(sx, sy)])
        seen[start] = 1
        while queue:
            x, y = queue.popleft()
            region.append((x, y))
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and near(px[nx, ny]):
                    seen[ny * w + nx] = 1
                    queue.append((nx, ny))
        if len(region) > w * h * 0.004:
            for x, y in region:
                a[x, y] = 0
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    box = alpha.getbbox()
    if box:
        pad = 8
        out = out.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(w, box[2] + pad), min(h, box[3] + pad)))
    return out


_MATTE = []


def matte(image: Image.Image) -> Image.Image:
    """Remove any backdrop (gradients and soft shadows included) with rembg, then trim to the figure.
    Matte packs (Chronicle puppets) are rendered 3D-like art that a flood fill cannot separate."""
    os.environ.setdefault("U2NET_HOME", str(ROOT / ".cache" / "models"))
    from rembg import new_session, remove
    if not _MATTE:
        _MATTE.append(new_session("isnet-general-use"))
    out = remove(image.convert("RGB"), session=_MATTE[0], post_process_mask=True).convert("RGBA")
    alpha = out.split()[3].point(lambda v: 0 if v < 12 else v)
    # rembg sometimes clears a big white eye. Restore enclosed holes in the face, and any near-white hole;
    # real gaps (between an arm and the body) are lower down, show the backdrop, and stay clear.
    import numpy as np
    from scipy import ndimage
    a = np.array(alpha)
    rgb = np.array(out.convert("RGB")).astype(int)
    holes, count = ndimage.label(ndimage.binary_fill_holes(a > 0) & (a == 0))
    for i in range(1, count + 1):
        region = holes == i
        px = rgb[region]
        in_face = np.nonzero(region)[0].mean() < a.shape[0] * 0.35  # a puppet's face has no real see-through gaps
        if in_face or (px.mean() > 175 and (px.max(axis=1) - px.min(axis=1)).mean() < 40):  # or bright and unsaturated: an eye white
            a[region] = 255
    alpha = Image.fromarray(a)
    out.putalpha(alpha)
    box = alpha.getbbox()
    return out.crop((max(0, box[0] - 8), max(0, box[1] - 8), min(out.width, box[2] + 8), min(out.height, box[3] + 8))) if box else out


def trim_bars(image: Image.Image) -> Image.Image:
    """Cut the black letterbox bars image models sometimes paint into a wide frame."""
    gray = image.convert("L")
    w, h = gray.size
    dark = lambda y: sum(gray.crop((0, y, w, y + 1)).getdata()) / w < 8
    top, bottom = 0, h
    while top < h // 4 and dark(top):
        top += 1
    while bottom > h * 3 // 4 and dark(bottom - 1):
        bottom -= 1
    return image.crop((0, top, w, bottom)) if top or bottom < h else image


def save(raw: bytes, spec: dict, target: pathlib.Path) -> list[int]:
    image = Image.open(io.BytesIO(raw))
    if spec["kind"] == "cutout":
        image = cutout(image, spec["background"])
    elif spec["kind"] == "matte":
        image = matte(image)
    else:
        image = trim_bars(image.convert("RGB"))
    size = spec.get("maxSize", 1100)
    image.thumbnail((size, size))
    image.save(target, "WEBP", quality=86)
    return list(image.size)


def import_image(source: pathlib.Path, spec: dict, target: pathlib.Path) -> list[int]:
    """Register a picture the owner uploaded in the Assets window. A cutout that already has a transparent
    background keeps it; anything else goes through the pack's usual cutout or trim."""
    image = Image.open(source)
    if spec["kind"] in ("cutout", "matte") and (image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info):
        rgba = image.convert("RGBA")
        alpha = rgba.split()[3]
        box = alpha.getbbox()
        if box and alpha.getextrema()[0] < 250:
            rgba = rgba.crop((max(0, box[0] - 8), max(0, box[1] - 8), min(rgba.width, box[2] + 8), min(rgba.height, box[3] + 8)))
            size = spec.get("maxSize", 1100)
            rgba.thumbnail((size, size))
            rgba.save(target, "WEBP", quality=86)
            return list(rgba.size)
    return save(source.read_bytes(), spec, target)


def main() -> None:
    global KEY
    parser = argparse.ArgumentParser()
    parser.add_argument("spec")
    parser.add_argument("--only", default="")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--manifest-only", action="store_true", help="rewrite pack.json from the existing images")
    parser.add_argument("--recut", action="store_true", help="redo the background cutout of existing cutout images")
    parser.add_argument("--import-image", nargs=2, metavar=("POSE", "FILE"), help="save a local picture as a pose and print its size; pack.json is left alone")
    args = parser.parse_args()
    spec = json.loads(pathlib.Path(args.spec).read_text())
    if args.import_image:
        pose, source = args.import_image
        target = ROOT / "public" / spec["style"] / spec["character"] / f"{pose}.webp"
        target.parent.mkdir(parents=True, exist_ok=True)
        print(json.dumps({"size": import_image(pathlib.Path(source), spec, target)}))
        return
    SPEC_BACKGROUND[:] = spec.get("background", [255, 255, 255])
    out = ROOT / "public" / spec["style"] / spec["character"]
    out.mkdir(parents=True, exist_ok=True)
    only = {s for s in args.only.split(",") if s}
    master = spec["master"]
    poses = spec["poses"]

    if args.recut and spec["kind"] == "matte":
        for pose in poses:
            file = out / f"{pose}.webp"
            if file.exists() and (not only or pose in only):
                image = Image.open(file).convert("RGBA")
                flat = Image.new("RGB", image.size, tuple(SPEC_BACKGROUND))
                flat.paste(image.convert("RGB"))  # the colour under a failed flood-fill alpha is intact
                matte(flat).save(file, "WEBP", quality=90)
                print("rematted", pose)

    if args.recut and spec["kind"] == "cutout":
        for pose in poses:
            file = out / f"{pose}.webp"
            if file.exists() and (not only or pose in only):
                image = Image.open(file).convert("RGBA")
                flat = Image.new("RGB", image.size, tuple(backdrop(image.convert("RGB"))))
                flat.paste(image, mask=image.split()[3])
                cutout(flat).save(file, "WEBP", quality=86)
                print("recut", pose)

    if not args.manifest_only and not args.recut:
        KEY = api_key()
        master_file = out / f"{master}.webp"
        if not master_file.exists() or (args.force and (not only or master in only)):
            print(f"{master}: drawing the master", flush=True)
            raw = generate("nano-banana", {"prompt": poses[master]["prompt"], "aspect_ratio": poses[master]["aspect"]})
            save(raw, spec, master_file)
        reference = None
        for pose, item in poses.items():
            if pose == master or (only and pose not in only):
                continue
            target = out / f"{pose}.webp"
            if target.exists() and not args.force:
                continue
            reference = reference or upload(master_file)
            print(f"{pose}: drawing from the master", flush=True)
            try:
                # editModel/editOptions: a stronger edit model for a pack whose poses need precise body mechanics.
                raw = generate(spec.get("editModel", "nano-banana-edit"), {"prompt": spec["styleNote"] + " " + item["prompt"],
                                                    "images_list": [reference], "aspect_ratio": item["aspect"],
                                                    **spec.get("editOptions", {})})
            except Exception as error:
                print(f"  {pose} failed: {error}", flush=True)
                continue
            save(raw, spec, target)

    manifest = {"id": spec["character"], "name": spec["name"], "style": spec["style"], "kind": spec["kind"], "poses": {}}
    for pose, item in poses.items():
        file = out / f"{pose}.webp"
        # A pending pose was drawn but has not passed review yet (server/board/comic-art.js), so Studio cannot use it.
        if file.exists() and not item.get("pending"):
            with Image.open(file) as image:
                entry = {"size": list(image.size), "description": item["description"]}
            # focus: the crop centre; face: [x0, y0, x1, y1] that lettering must not cover (both 0–1).
            for key in ("focus", "face"):
                if key in item:
                    entry[key] = item[key]
            manifest["poses"][pose] = entry
    (out / "pack.json").write_text(json.dumps(manifest, indent=1) + "\n")
    missing = sorted(set(poses) - set(manifest["poses"]))
    print(f"pack.json: {len(manifest['poses'])} poses" + (f"; missing {', '.join(missing)}" if missing else ""))


if __name__ == "__main__":
    main()
