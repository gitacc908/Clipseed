"""Мем из папки memes/ для «Юмор-шортса»: картинка как есть или фигура без фона (cut), с обрезкой по краям.

  python scripts/meme.py SRC OUT.webp [cut]

cut — вырезать фигуру (rembg, модель u2net_human_seg в .cache/models — та же, что у портретов без фона);
у PNG / WebP, где фон уже прозрачный, нейросеть не нужна — только обрезка по непрозрачному.
Без cut — картинка целиком (длинная сторона до 1400 px). Результат — WebP.
"""
import os
import sys

import cv2
import numpy as np

MAX = 1400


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


def fit(img):
    h, w = img.shape[:2]
    k = MAX / max(h, w)
    return cv2.resize(img, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA) if k < 1 else img


def cut_mask(bgr):
    """Маска фигуры 0..255: rembg (нейросеть для людей), самая большая связная область, мягкий край."""
    os.environ.setdefault("U2NET_HOME", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "models"))
    from rembg import new_session, remove
    m = np.asarray(remove(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), session=new_session("u2net_human_seg"), only_mask=True), dtype=np.uint8)
    if m.ndim == 3:
        m = m[..., -1]
    n, lab, stats, _ = cv2.connectedComponentsWithStats((m > 127).astype(np.uint8), 8)
    if n > 2:
        keep = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        region = cv2.dilate((lab == keep).astype(np.uint8), np.ones((15, 15), np.uint8))
        m = (m.astype(np.float32) * region).astype(np.uint8)
    return cv2.GaussianBlur(m, (3, 3), 0.8)


def main():
    src, out = sys.argv[1], sys.argv[2]
    cut = len(sys.argv) > 3 and sys.argv[3] == "cut"
    img = fit(load(src))
    if cut:
        alpha = img[..., 3]
        if (alpha < 250).mean() < 0.05:  # фон не прозрачный — вырезаем
            img[..., 3] = cut_mask(img[..., :3])
        ys, xs = np.where(img[..., 3] > 16)
        if len(xs):
            pad = 6
            y0, y1 = max(0, ys.min() - pad), min(img.shape[0], ys.max() + pad + 1)
            x0, x1 = max(0, xs.min() - pad), min(img.shape[1], xs.max() + pad + 1)
            img = img[y0:y1, x0:x1]
    ok, buf = cv2.imencode(".webp", img if cut else img[..., :3], [cv2.IMWRITE_WEBP_QUALITY, 92])
    if not ok:
        raise SystemExit("не удалось сохранить " + out)
    buf.tofile(out + ".tmp")
    os.replace(out + ".tmp", out)
    print(f"{img.shape[1]}x{img.shape[0]}")


if __name__ == "__main__":
    main()
