"""Свой клипарт: убирает однотонный фон (зелёный хромакей, белый или любой ровный цвет по углам),
обрезает по предмету с небольшим полем и сохраняет WebP с прозрачностью.

  python scripts/clipart.py SRC OUT.webp [--bottom]   (--bottom — животное: ногами на низ картинки, иначе по центру)
"""
import sys

import cv2
import numpy as np


def load(path):
    data = np.fromfile(path, dtype=np.uint8)  # imdecode — пути с кириллицей
    img = cv2.imdecode(data, cv2.IMREAD_UNCHANGED)
    if img is None:
        raise SystemExit(f"не удалось открыть {path}")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    elif img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    return img


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        raise SystemExit(__doc__)
    src, out = args[0], args[1]
    bottom = "--bottom" in sys.argv  # животное: ногами на низ картинки
    img = load(src)
    bgr, a0 = img[..., :3], img[..., 3]
    h, w = a0.shape
    if (a0 < 250).mean() > 0.05:
        alpha = a0.astype(np.float32) / 255  # уже с прозрачностью
    else:
        # цвет фона — медиана по краям; фон = похожие пиксели, связанные с краем картинки
        edge = np.concatenate([bgr[:4].reshape(-1, 3), bgr[-4:].reshape(-1, 3), bgr[:, :4].reshape(-1, 3), bgr[:, -4:].reshape(-1, 3)]).astype(int)
        bg = np.median(edge, axis=0)
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(int)
        bh = cv2.cvtColor(np.uint8([[bg]]), cv2.COLOR_BGR2HSV)[0, 0].astype(int)
        if bh[1] > 80 and 35 < bh[0] < 90:  # зелёный хромакей — по оттенку
            near = (np.abs(hsv[..., 0] - bh[0]) < 20) & (hsv[..., 1] > 60) & (hsv[..., 2] > 50)
        else:  # белый / ровный цвет — по расстоянию до цвета фона
            near = np.abs(bgr.astype(int) - bg).max(axis=2) < 38
        n, lab = cv2.connectedComponents(near.astype(np.uint8))
        border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        bgm = np.isin(lab, list(border))
        # замкнутые «островки» фона (между ногами, под шеей): тот же цвет, что фон, и совершенно ровные —
        # белые части самого животного обычно с лёгкой тенью, их не трогаем
        strict = np.abs(bgr.astype(int) - bg).max(axis=2) < 10
        n2, lab2, st2, _ = cv2.connectedComponentsWithStats((strict & ~bgm).astype(np.uint8), 8)
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
        for k in range(1, n2):
            if st2[k, 4] < h * w * 0.0006:
                continue
            m = lab2 == k
            if gray[m].std() < 2.5:
                bgm |= m
        fg = ~bgm
        fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
        alpha = cv2.GaussianBlur(fg.astype(np.float32), (3, 3), 0)
        # зелёная кайма → нейтральная
        b, g, r = (bgr[..., i].astype(np.float32) for i in range(3))
        g = np.where(alpha < 0.99, np.minimum(g, np.maximum(r, b) + 10), g)
        bgr = np.dstack([b, g, r]).clip(0, 255).astype(np.uint8)
    ys, xs = np.where(alpha > 0.1)
    if not len(ys):
        raise SystemExit("предмет не найден — фон занимает всю картинку")
    pad = int(max(h, w) * 0.02)
    y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + pad + 1)
    res = np.dstack([bgr, (alpha * 255).astype(np.uint8)])[y0:y1, x0:x1]
    # квадратный холст: по ширине — по центру; по высоте животное — у нижнего края (низ картинки = земля,
    # стоящее животное касается земли так же, как персонажи), предмет — по центру (рука держит середину
    # картинки, предметы в ряд стоят на одной линии)
    hh, ww = res.shape[:2]
    side = max(hh, ww)
    canvas = np.zeros((side, side, 4), np.uint8)
    y0c = side - hh if bottom else (side - hh) // 2
    canvas[y0c:y0c + hh, (side - ww) // 2:(side - ww) // 2 + ww] = res
    if side > 1024:
        canvas = cv2.resize(canvas, (1024, 1024), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".webp", canvas, [cv2.IMWRITE_WEBP_QUALITY, 92])
    if not ok:
        raise SystemExit("не удалось сохранить " + out)
    buf.tofile(out)
    print("ok")


if __name__ == "__main__":
    main()
