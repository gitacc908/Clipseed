"""Вырезка предмета из стокового фото для «Юмор-шортса» (коллаж: кот в комнате, панда в бамбуковом лесу).

  python scripts/cutout.py SRC OUT.webp

PNG с прозрачным фоном — только обрезка по непрозрачному; иначе фон убирает rembg (модель isnet-general-use в .cache/models,
скачивается один раз ~170 МБ). Остаются куски не меньше половины самого большого (пара кошек) или рядом с ним (хвост, лапа);
обрывки вдали (жёлтый кусок у щётки, часы у Смерти) уходят.
Печатает JSON {w, h, cover, why}. Код выхода 3 — вырезка не годится (why: фон не убрался, круглая или прямоугольная рамка,
рисунок с заливкой вместо фото, предмет обрезан краем фото — нужен целиком, с ушами, лапами и хвостом).
"""
import json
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


def fit(img, side=MAX):
    h, w = img.shape[:2]
    k = side / max(h, w)
    return cv2.resize(img, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA) if k < 1 else img


def mask_of(bgr):
    os.environ.setdefault("U2NET_HOME", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "models"))
    from rembg import new_session, remove
    m = np.asarray(remove(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), session=new_session("isnet-general-use"), only_mask=True), dtype=np.uint8)
    return m[..., -1] if m.ndim == 3 else m


def keep_big(alpha):
    """Убрать обрывки: остаются куски не меньше половины самого большого или от 8 % — рядом с ним (зазор < 10 % его размера)."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((alpha > 127).astype(np.uint8), 8)
    if n <= 2:
        return alpha
    areas = stats[1:, cv2.CC_STAT_AREA]
    big = int(np.argmax(areas))
    bx, by, bw, bh = stats[1 + big, :4]
    near = 0.1 * max(bw, bh)
    ids = []
    for i, (x, y, w, h, a) in enumerate(stats[1:]):
        gap = max(bx - (x + w), x - (bx + bw), by - (y + h), y - (by + bh), 0)
        if a >= areas[big] * 0.5 or (a >= areas[big] * 0.08 and gap <= near):
            ids.append(1 + i)
    keep = np.isin(lab, ids)
    region = cv2.dilate(keep.astype(np.uint8), np.ones((9, 9), np.uint8))
    return (alpha.astype(np.float32) * region).astype(np.uint8)


def verdict(img):
    """Почему вырезка не годится: рамка, рисунок, обрезан краем фото; "" — годится."""
    a = (img[..., 3] > 127).astype(np.uint8)
    cs, _ = cv2.findContours(a, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    c = max(cs, key=cv2.contourArea)
    area = cv2.contourArea(c)
    solid = area / max(1.0, cv2.contourArea(cv2.convexHull(c)))
    _, r = cv2.minEnclosingCircle(c)
    _, (rw, rh), _ = cv2.minAreaRect(c)
    if solid > 0.97 and area / (np.pi * r * r) > 0.9:
        return "круглая рамка"
    if solid > 0.97 and area / max(1.0, rw * rh) > 0.95:
        return "прямоугольная рамка"
    inner = cv2.erode(a, np.ones((7, 7), np.uint8)) > 0
    if inner.sum() > 1000:
        lap = cv2.Laplacian(cv2.cvtColor(img[..., :3], cv2.COLOR_BGR2GRAY), cv2.CV_16S, ksize=1)
        if (lap[inner] == 0).mean() > 0.6:  # у фото шум и фактура, у рисунка — ровная заливка
            return "рисунок, а не фото"
    # предмет касается края фото — у него срезаны уши, лапы или низ (усы и шерстинки — до 3 % стороны);
    # длинный предмет от края до края (стебель бамбука, шест) так снят всегда — его судит Claude
    top, bot, left, right = (x > 0.03 for x in (a[:3].mean(), a[-3:].mean(), a[:, :3].mean(), a[:, -3:].mean()))
    if (top or bot or left or right) and not (top and bot) and not (left and right):
        return "обрезан краем фото"
    return ""


def main():
    src, out = sys.argv[1], sys.argv[2]
    img = fit(load(src))
    if (img[..., 3] < 250).mean() < 0.05:  # фон не прозрачный — вырезаем нейросетью
        img[..., 3] = cv2.GaussianBlur(keep_big(mask_of(img[..., :3])), (3, 3), 0.8)
    cover = float((img[..., 3] > 127).mean())
    ys, xs = np.where(img[..., 3] > 16)
    if not len(xs) or cover < 0.04 or cover > 0.92:
        print(json.dumps({"cover": round(cover, 3), "why": "фон не убрался"}))
        sys.exit(3)
    why = verdict(img)
    if why:
        print(json.dumps({"cover": round(cover, 3), "why": why}))
        sys.exit(3)
    pad = 6
    img = img[max(0, ys.min() - pad):ys.max() + pad + 1, max(0, xs.min() - pad):xs.max() + pad + 1]
    ok, buf = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 90])
    if not ok:
        raise SystemExit("не удалось сохранить " + out)
    buf.tofile(out + ".tmp")
    os.replace(out + ".tmp", out)
    print(json.dumps({"w": img.shape[1], "h": img.shape[0], "cover": round(cover, 3)}))


if __name__ == "__main__":
    main()
