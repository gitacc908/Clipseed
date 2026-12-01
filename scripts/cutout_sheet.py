"""Лист вырезок «Юмор-шортса» для проверки глазами Claude: вырезки на светло-сером, номер в углу, по 4 в ряд.

  python scripts/cutout_sheet.py OUT.jpg A.webp B.webp ...
"""
import sys

import cv2
import numpy as np

TILE, COLS = 440, 4


def tile(path, num):
    t = np.full((TILE, TILE, 3), 228, np.uint8)  # серый: видны и белая бахрома, и куски фона
    im = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if im is not None:
        if im.ndim == 2 or im.shape[2] == 3:
            im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGRA if im.ndim == 2 else cv2.COLOR_BGR2BGRA)
        h, w = im.shape[:2]
        k = (TILE - 50) / max(h, w)
        im = cv2.resize(im, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA)
        h, w = im.shape[:2]
        y, x = (TILE - h) // 2 + 10, (TILE - w) // 2
        a = im[..., 3:4] / 255.0
        t[y:y + h, x:x + w] = (im[..., :3] * a + t[y:y + h, x:x + w] * (1 - a)).astype(np.uint8)
    cv2.rectangle(t, (0, 0), (54, 46), (40, 40, 200), -1)
    cv2.putText(t, str(num), (10, 36), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 3)
    cv2.rectangle(t, (0, 0), (TILE - 1, TILE - 1), (150, 150, 150), 2)
    return t


def main():
    out, files = sys.argv[1], sys.argv[2:]
    tiles = [tile(f, i + 1) for i, f in enumerate(files)]
    while len(tiles) % COLS:
        tiles.append(np.full((TILE, TILE, 3), 255, np.uint8))
    sheet = np.vstack([np.hstack(tiles[i:i + COLS]) for i in range(0, len(tiles), COLS)])
    ok, buf = cv2.imencode(".jpg", sheet, [cv2.IMWRITE_JPEG_QUALITY, 88])
    if not ok:
        raise SystemExit("не удалось сохранить " + out)
    buf.tofile(out)


if __name__ == "__main__":
    main()
