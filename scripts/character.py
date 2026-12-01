"""Нарезка стикмана для анимации: с картинки (персонаж на однотонном зелёном фоне, вид спереди)
берём только то, что код не нарисует сам, — голову (с волосами и лицом) и костюм. Руки, ноги, шею,
ладони и ступни студия рисует линиями, поэтому здесь только меряем их: толщину линии, длину рук и ног.

  python scripts/character.py SRC OUTDIR [debug]

В OUTDIR: head.webp, costume.webp (если есть), rig.json. debug — ещё debug.jpg с найденными частями.
rig.json (всё в пикселях исходника, начало — шея):
  unit        высота головы (меры удобно делить на неё)
  stroke      толщина линий тела
  ink         цвет линий, skin — цвет лица
  head        {file, w, h, ax, ay}  — ax, ay: где в картинке головы точка шеи
  costume     {file, w, h, ax, ay}  — ax, ay: где в картинке костюма точка шеи (null, если костюма нет)
  face        глаза (точки или кружки со зрачком), брови, рот — их рисует код (моргание, эмоции, речь);
              на head.webp они стёрты цветом кожи. null — лица не нашлось, голова остаётся как есть
  sleeve      [левое, правое] на экране — плечо закрыто костюмом: рука идёт под ним, как из рукава
  neck, shoulder, hip, ground  — y от шеи вниз
  arm, leg    — длина руки (плечо → ладонь) и ноги (таз → ступня)
  hand, foot  — размер ладони и ступни [w, h]
Печатает rig.json в stdout.
"""
import json
import os
import sys

import cv2
import numpy as np
from scipy import ndimage as ndi


def load(path):
    data = np.fromfile(path, dtype=np.uint8)  # imdecode — пути с кириллицей
    img = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit(f"не удалось открыть {path}")
    return img


def save_webp(path, bgra):
    ok, buf = cv2.imencode(".webp", bgra, [cv2.IMWRITE_WEBP_QUALITY, 95])
    if not ok:
        raise SystemExit("не удалось сохранить " + path)
    buf.tofile(path)


def key_green(img):
    """Альфа по зелёному фону (любой зелёный: и чистый хромакей, и приглушённый) + убираем зелёную кайму."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    # оттенок фона — по углам картинки
    corners = np.concatenate([hsv[:8, :8].reshape(-1, 3), hsv[:8, -8:].reshape(-1, 3), hsv[-8:, :8].reshape(-1, 3), hsv[-8:, -8:].reshape(-1, 3)])
    h0 = int(np.median(corners[:, 0]))
    bg = (np.abs(h - h0) < 22) & (s > 50) & (v > 50)
    bg = cv2.morphologyEx(bg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    # фон — только то, что связано с краями (зелёное внутри фигуры не трогаем)
    n, lab = cv2.connectedComponents(bg.astype(np.uint8))
    edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge_labels))
    fg = ~bg
    # мягкий край: альфа = доля переднего плана в маленьком окне
    alpha = cv2.GaussianBlur(fg.astype(np.float32), (3, 3), 0)
    alpha = np.where(fg, np.maximum(alpha, 0.6), alpha * 0.5)
    out = img.copy().astype(np.float32)
    near = cv2.dilate(bg.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    b, g, r = out[..., 0], out[..., 1], out[..., 2]
    g[near] = np.minimum(g[near], np.maximum(r[near], b[near]))  # зелёная кайма → нейтральная
    return out.astype(np.uint8), fg, alpha


def check_green(img, fg):
    """Картинка подходит: фон по углам — зелёный (хромакей), фон окружает фигуру со всех сторон и занимает заметную часть.
    Иначе — понятная причина (её покажет окно «Мои материалы»)."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    corners = np.concatenate([hsv[:8, :8].reshape(-1, 3), hsv[:8, -8:].reshape(-1, 3), hsv[-8:, :8].reshape(-1, 3), hsv[-8:, -8:].reshape(-1, 3)])
    h0, s0 = int(np.median(corners[:, 0])), int(np.median(corners[:, 1]))
    if not (33 <= h0 <= 90 and s0 > 60):
        raise SystemExit("фон не зелёный — нужен ровный ярко-зелёный фон (хромакей) вокруг всей фигуры")
    border = np.concatenate([~fg[0], ~fg[-1], ~fg[:, 0], ~fg[:, -1]])
    if border.mean() < 0.8:
        raise SystemExit("фигура упирается в край картинки или фон неровный — оставьте зелёное поле вокруг всей фигуры")
    if (~fg).mean() < 0.3:
        raise SystemExit("фона слишком мало — фигура должна стоять посередине, вокруг — зелёный фон")


def face_parts(bgra, lw, outdir):
    """Лицо: находит глаза, брови и рот внутри светлого лица, стирает их цветом кожи (нос остаётся)
    и возвращает, где и какими их рисовать. Координаты — в картинке головы. None — лица не нашлось."""
    bgr, a = bgra[..., :3], bgra[..., 3] > 128
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    sat, val = hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    light = a & (val > 150) & (sat < 90)
    n, lab, st, _ = cv2.connectedComponentsWithStats(light.astype(np.uint8), 8)
    if n < 2:
        return None
    fi = 1 + int(np.argmax(st[1:, 4]))
    face = lab == fi
    fx, fy, fw, fh = (int(v) for v in st[fi, :4])
    feat = ndi.binary_fill_holes(face) & ~face
    n2, lab2, st2, c2 = cv2.connectedComponentsWithStats(feat.astype(np.uint8), 8)
    comps = [dict(i=j, x=int(st2[j, 0]), y=int(st2[j, 1]), w=int(st2[j, 2]), h=int(st2[j, 3]), area=int(st2[j, 4]), cx=float(c2[j, 0]), cy=float(c2[j, 1]))
             for j in range(1, n2) if st2[j, 4] > max(12, lw)]
    if len(comps) < 2:
        return None
    mid = fx + fw / 2
    # глаза: самая похожая пара «круглых» частей слева и справа от середины, в верхних 2/3 лица
    best, eyes = 1e9, None
    roundish = [c for c in comps if c["h"] > c["w"] * 0.5 and c["cy"] < fy + fh * 0.7]
    for i, p in enumerate(roundish):
        for q in roundish[i + 1:]:
            L, R = (p, q) if p["cx"] < q["cx"] else (q, p)
            if not (L["cx"] < mid < R["cx"]):
                continue
            score = abs(L["area"] - R["area"]) / max(L["area"], R["area"]) + abs(L["cy"] - R["cy"]) / fh * 4 + abs((mid - L["cx"]) - (R["cx"] - mid)) / fw * 2
            if score < best:
                best, eyes = score, (L, R)
    if not eyes:
        return None
    ink = bgr[feat & (val < 100)]  # цвет черт лица — с самих глаз и рта (не с тёмных волос)
    ink_c = "#%02x%02x%02x" % tuple(int(v) for v in np.median(ink, axis=0)[::-1]) if len(ink) else "#111111"
    skin = np.median(bgr[face], axis=0)
    out = {"skin": "#%02x%02x%02x" % tuple(int(v) for v in skin[::-1]), "ink": ink_c}
    erase = np.zeros(face.shape, bool)

    def eye_info(e):
        m = lab2 == e["i"]
        dark = m & (val < 90)
        whitefrac = (m & (val > 190)).sum() / max(1, m.sum())
        info = dict(x=e["cx"], y=e["cy"], rx=e["w"] / 2, ry=e["h"] / 2)
        if whitefrac > 0.25:  # глаз-кружок: белок с контуром и зрачок
            nd, ld, sd, cd = cv2.connectedComponentsWithStats(dark.astype(np.uint8), 8)
            inner = [k for k in range(1, nd) if sd[k, 2] < e["w"] * 0.6 and sd[k, 3] < e["h"] * 0.6]
            pk = max(inner, key=lambda k: sd[k, 4]) if inner else None
            ring = dark.sum() - (sd[pk, 4] if pk else 0)
            info.update(style="ring", line=float(max(2.0, ring / (np.pi * (e["w"] + e["h"]) / 2))),
                        pupil=float(np.sqrt(sd[pk, 4] / np.pi)) if pk else e["w"] * 0.12,
                        px=float(cd[pk, 0]) if pk else e["cx"], py=float(cd[pk, 1]) if pk else e["cy"])
        else:
            info.update(style="dot")
        return info

    out["eyes"] = [eye_info(eyes[0]), eye_info(eyes[1])]
    for e in eyes:
        erase |= lab2 == e["i"]
    eye_w = (eyes[0]["w"] + eyes[1]["w"]) / 2
    eye_top = min(eyes[0]["y"], eyes[1]["y"])
    eye_bot = max(eyes[0]["y"] + eyes[0]["h"], eyes[1]["y"] + eyes[1]["h"])
    rest = [c for c in comps if c not in eyes]

    def line_info(c):
        m = lab2 == c["i"]
        ys, xs = np.where(m)
        k = np.polyfit(xs, ys, 2) if len(xs) > 5 and c["w"] > 4 else np.array([0, 0, c["cy"]])
        x0, x1 = xs.min(), xs.max()
        yl, yr, ym = np.polyval(k, x0), np.polyval(k, x1), np.polyval(k, (x0 + x1) / 2)
        thick = m.sum() / max(1, c["w"])
        # curve > 0 — середина ниже краёв (улыбка), в долях ширины
        return dict(x=float((x0 + x1) / 2), y=float(ym), w=float(x1 - x0), tilt=float(np.degrees(np.arctan2(yr - yl, x1 - x0))),
                    curve=float(((ym - (yl + yr) / 2)) / max(1, x1 - x0)), line=float(max(2.0, thick)))

    # брови: вытянутые части над глазами
    brows = []
    for e in eyes:
        cand = [c for c in rest if c["w"] > c["h"] * 2 and c["cy"] < e["y"] and abs(c["cx"] - e["cx"]) < eye_w and e["y"] - (c["y"] + c["h"]) < eye_w]
        if cand:
            b = min(cand, key=lambda c: e["y"] - c["cy"])
            brows.append(line_info(b))
            erase |= lab2 == b["i"]
            rest.remove(b)
    out["brows"] = brows if len(brows) == 2 else None
    # рот: самая нижняя широкая часть под глазами около середины
    cand = [c for c in rest if c["cy"] > eye_bot and c["w"] > eye_w * 0.5 and abs(c["cx"] - mid) < fw * 0.25]
    if cand:
        mth = max(cand, key=lambda c: c["cy"])
        out["mouth"] = line_info(mth)
        erase |= lab2 == mth["i"]
    else:
        out["mouth"] = dict(x=float(mid), y=float(eye_bot + (fy + fh - eye_bot) * 0.5), w=float(eye_w * 1.2), tilt=0.0, curve=0.0, line=float(lw * 0.6))
    out["face"] = dict(x=fx, y=fy, w=fw, h=fh)
    # стираем: чуть шире самих линий, цветом кожи
    r = int(max(3, lw * 0.45))
    erase = cv2.dilate(erase.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) > 0
    hull = cv2.erode(ndi.binary_fill_holes(face).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0  # контур лица и волосы не трогаем
    erase &= a & hull
    bgr[erase] = skin.astype(np.uint8)
    # лицо — ровной заливкой: следы сжатия и бледные остатки стёртых линий (оттенки, близкие к коже) → цвет кожи
    near_skin = np.abs(bgr.astype(int) - skin.astype(int)).max(axis=2) < 48
    bgr[hull & near_skin] = skin.astype(np.uint8)
    return out


def components(mask, min_area=1):
    n, lab, stats, cent = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
    return [dict(i=i, x=stats[i, 0], y=stats[i, 1], w=stats[i, 2], h=stats[i, 3], area=stats[i, 4], cx=cent[i, 0], cy=cent[i, 1], m=(lab == i))
            for i in range(1, n) if stats[i, 4] >= min_area]


def limb_width(fg, ink):
    """Толщина линий тела: самая частая ширина тёмных отрезков в нижней половине фигуры (ноги)."""
    ys, xs = np.where(fg)
    y0, y1 = ys.min(), ys.max()
    widths = []
    for y in range(int(y0 + (y1 - y0) * 0.55), int(y0 + (y1 - y0) * 0.95)):
        row = ink[y]
        d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
        st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        widths += [e - s for s, e in zip(st, en) if 2 <= e - s <= (y1 - y0) * 0.05]
    if not widths:
        return max(3, int((y1 - y0) * 0.006))
    vals, counts = np.unique(widths, return_counts=True)
    return int(vals[np.argmax(counts)])


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    src, outdir = sys.argv[1], sys.argv[2]
    debug = len(sys.argv) > 3 and sys.argv[3] == "debug"
    os.makedirs(outdir, exist_ok=True)
    img = load(src)
    clean, fg, alpha = key_green(img)
    check_green(img, fg)
    hsv = cv2.cvtColor(clean, cv2.COLOR_BGR2HSV)
    sat, val = hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    ink = fg & (val < 70) & ((sat < 140) | (val < 40))  # чёрные линии (тёмно-коричневые волосы и мех — не линии)
    lw = limb_width(fg, ink)

    # «толстые» части: раскрытие маски кругом шире линии — тонкие руки, ноги и шея исчезают
    k = max(9, int(lw * 2.4)) | 1
    thick = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) > 0
    parts = components(thick, min_area=k * k)
    if not parts:
        raise SystemExit("не нашлось головы — фон не зелёный или фигура слишком тонкая")
    ys, xs = np.where(fg)
    top, bottom = ys.min(), ys.max()
    fig_h = bottom - top

    # голова — крупная часть у самого верха
    head = min((p for p in parts if p["area"] > 0.15 * max(q["area"] for q in parts)), key=lambda p: p["y"])
    # ступни — две нижние части; ладони — части по бокам; костюм — крупная часть между головой и ступнями
    rest = [p for p in parts if p is not head]
    feet = sorted([p for p in rest if p["cy"] > top + fig_h * 0.8], key=lambda p: p["cx"])[:2]
    rest = [p for p in rest if p not in feet]
    big = [p for p in rest if p["area"] > head["area"] * 0.25]
    costume = max(big, key=lambda p: p["area"]) if big else None
    hands = sorted([p for p in rest if p is not costume and p["area"] < head["area"] * 0.25], key=lambda p: p["cx"])
    if len(hands) > 2:
        hands = [hands[0], hands[-1]]

    # шея: под головой ищем тёмную линию у середины головы
    hb = head["y"] + head["h"]
    hx = head["cx"]
    neck_x = hx
    for dy in range(3, int(fig_h * 0.06)):
        y = min(bottom, hb + dy)
        cols = np.where(ink[y, int(hx - head["w"] * 0.3): int(hx + head["w"] * 0.3)])[0]
        if len(cols):
            neck_x = int(hx - head["w"] * 0.3) + float(np.median(cols))
            break
    neck_y = hb - lw  # шея начинается чуть выше нижнего края головы — линия уходит под голову

    ground = max((p["y"] + p["h"] for p in feet), default=bottom)
    # таз: снизу вверх, пока внутри полосы между ступнями два отрезка (две ноги)
    hip_y = None
    if len(feet) == 2:
        xa, xb = int(feet[0]["cx"]) - k, int(feet[1]["cx"]) + k
        for y in range(int(ground - lw * 4), int(hb), -1):
            if costume is not None and costume["m"][y, xa:xb].any():
                cy0 = costume["y"] + costume["h"]
                hip_y = cy0 - 0.15 * costume["h"]
                break
            row = ink[y, max(0, xa):xb]
            d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
            if (d == 1).sum() <= 1:
                hip_y = y
                break
    if hip_y is None:
        hip_y = neck_y + (ground - neck_y) * 0.45
    shoulder_y = neck_y + (hip_y - neck_y) * 0.18
    leg = ground - hip_y - (feet[0]["h"] * 0.5 if feet else 0)
    arm = float(np.mean([np.hypot(h["cx"] - neck_x, h["cy"] - shoulder_y) for h in hands])) if hands else (hip_y - neck_y) * 1.0

    # голова целиком: толстая часть + волосы и контур рядом с ней (не ниже края головы — там шея)
    r = max(3, k // 2 + 2)
    near_head = cv2.dilate(head["m"].astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) > 0
    head_m = fg & near_head
    head_m[int(hb + 2):] = False

    def crop(mask, name, edit=None):
        yy, xx = np.where(mask)
        y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
        a = (alpha * mask).astype(np.float32)
        a = cv2.GaussianBlur(a, (3, 3), 0) * mask + a * ~mask
        bgra = np.dstack([clean, np.clip(a * 255, 0, 255).astype(np.uint8)])[y0:y1, x0:x1].copy()
        extra = edit(bgra) if edit else None
        save_webp(os.path.join(outdir, name), bgra)
        return dict(file=name, w=int(x1 - x0), h=int(y1 - y0), ax=float(neck_x - x0), ay=float(neck_y - y0)), extra

    rig = {"unit": int(head["h"]), "stroke": lw}
    rig["head"], rig["face"] = crop(head_m, "head.webp", lambda im: face_parts(im, lw, outdir))
    if costume is not None:
        # костюм: толстая часть + бахрома (цветная, не чёрная) рядом + контур в 3 px от неё; линии рук и ног отрезаем
        near_c = cv2.dilate(costume["m"].astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) > 0
        keep = costume["m"] | (fg & near_c & ~ink)
        keep |= fg & ink & (cv2.dilate(keep.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0)
        keep &= ~head_m
        rig["costume"], _ = crop(keep, "costume.webp")
        # рукав: плечо, закрытое костюмом, — эта рука рисуется ПОД костюмом и выходит из-под его края
        d = int(max(lw * 3, arm * 0.08))
        sy = int(round(shoulder_y))
        def covered(x):
            x0, x1 = int(x - lw), int(x + lw)
            return bool(keep[max(0, sy - lw): sy + lw, max(0, x0): x1].mean() > 0.5) if x1 > 0 else False
        rig["sleeve"] = [covered(neck_x - d), covered(neck_x + d)]
    else:
        rig["costume"] = None
        rig["sleeve"] = [False, False]

    inks = clean[ink]
    rig["ink"] = "#%02x%02x%02x" % tuple(int(v) for v in np.median(inks, axis=0)[::-1]) if len(inks) else "#111111"
    face = head["m"] & (val > 150) & (sat < 90)
    fc = clean[face]
    rig["skin"] = "#%02x%02x%02x" % tuple(int(v) for v in np.median(fc, axis=0)[::-1]) if len(fc) else "#ffffff"
    rig.update(
        neck=0.0, shoulder=float(shoulder_y - neck_y), hip=float(hip_y - neck_y), ground=float(ground - neck_y),
        arm=arm, leg=float(leg),
        hand=[float(np.mean([h["w"] for h in hands])), float(np.mean([h["h"] for h in hands]))] if hands else [lw * 2.2, lw * 2.8],
        foot=[float(np.mean([f["w"] for f in feet])), float(np.mean([f["h"] for f in feet]))] if feet else [lw * 4, lw * 2],
    )
    with open(os.path.join(outdir, "rig.json"), "w", encoding="utf-8") as f:
        json.dump(rig, f, ensure_ascii=False, indent=1)

    if debug:
        dbg = clean.copy()
        dbg[~fg] = (dbg[~fg] * 0.35).astype(np.uint8)
        over = np.zeros_like(dbg)
        over[head_m] = (60, 60, 255)
        if costume is not None:
            over[keep] = (255, 120, 0)
        for p in hands:
            over[p["m"]] = (0, 220, 255)
        for p in feet:
            over[p["m"]] = (0, 255, 0)
        dbg = cv2.addWeighted(dbg, 1, over, 0.45, 0)
        for y, c in ((neck_y, (0, 0, 255)), (shoulder_y, (255, 0, 255)), (hip_y, (255, 255, 0)), (ground, (0, 255, 0))):
            cv2.line(dbg, (int(neck_x - fig_h * 0.3), int(y)), (int(neck_x + fig_h * 0.3), int(y)), c, 2)
        cv2.circle(dbg, (int(neck_x), int(neck_y)), 8, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(outdir, "debug.jpg"), dbg)
    print(json.dumps(rig, ensure_ascii=False))


if __name__ == "__main__":
    main()
