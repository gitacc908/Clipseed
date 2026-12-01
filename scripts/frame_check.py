"""Проверка готового рендера на «пустые» кадры: сколько места в кадре занимают предметы и насколько крупный главный.

  python scripts/frame_check.py VIDEO.mp4 [STEP_SECONDS]
Печатает JSON: {"frames": [{"t", "coverage", "largest"}...], "empty": [t...], "small": [t...], "motion": [[t, доля]...]}
coverage — доля кадра (без полосы субтитров), занятая не-фоном; largest — доля самого крупного предмета.
Фон: общий тон бумаги/стола + локальное окружение (виньетка и свет лампы не считаются предметами,
а карта во весь кадр — не пустота).
motion — сколько картинки поменялось за полсекунды (4 раза в секунду): движение камеры (наезд, панорама)
вычитается, поэтому «застывший» кадр с медленным наездом всё равно считается застывшим; моргание и рот — шум.
"""
import json
import sys

import cv2
import numpy as np

EMPTY = 0.12   # предметы занимают меньше 12% кадра
SMALL = 0.06   # главный предмет меньше 6% кадра (рамка ~ четверть высоты × четверть ширины)


def analyze(fr):
    img = cv2.resize(fr, (480, 270), interpolation=cv2.INTER_AREA)[: int(270 * 0.8)]  # без субтитров
    img = cv2.GaussianBlur(img, (5, 5), 1.5)  # фактура бумаги и зерно — не предметы
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.int16)
    # общий тон фона: самый частый цвет
    q = (lab // 12).reshape(-1, 3).astype(np.int64)
    keys, counts = np.unique(q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2], return_counts=True)
    k = keys[counts.argmax()]
    dom = np.array([k // 10000, (k // 100) % 100, k % 100]) * 12 + 6
    far_global = np.linalg.norm(lab - dom, axis=2) > 24
    # локальный фон: медиана в большом окне (плавные градиенты — фон)
    med = cv2.medianBlur(img, 61)
    far_local = np.linalg.norm(lab - cv2.cvtColor(med, cv2.COLOR_BGR2LAB).astype(np.int16), axis=2) > 16
    mask = (far_global | far_local).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    coverage = float(mask.mean())
    # главный предмет: связная область (близкие части одного рисунка склеиваем)
    merged = cv2.dilate(mask, np.ones((9, 9), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(merged, connectivity=8)
    largest = 0.0
    if n > 1:
        # площадь по рамке области (иконка с пустотами внутри — всё равно один предмет)
        box = stats[1:, cv2.CC_STAT_WIDTH] * stats[1:, cv2.CC_STAT_HEIGHT]
        largest = float(min(1.0, box.max() / mask.size))
    return coverage, largest


MOTION_FPS = 4


def small_gray(fr):
    g = cv2.cvtColor(cv2.resize(fr, (192, 108), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)[:86]  # без субтитров
    return cv2.GaussianBlur(g, (3, 3), 0)


def changed(a, b):
    """Доля заметно изменившихся точек между a и b после совмещения камеры (сдвиг, масштаб)."""
    raw = float((cv2.absdiff(a, b)[3:-3, 3:-3] > 24).mean())
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(a.astype(np.float32), b.astype(np.float32), warp, cv2.MOTION_AFFINE,
                                       (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 40, 1e-4), None, 1)
    except cv2.error:
        return raw  # совмещение не сошлось (смена кадра) — сравниваем как есть
    # камера студии за полсекунду сдвигается на несколько точек и масштаб меняется на проценты;
    # больший сдвиг — это предмет едет по пустому листу (совмещение «подогнало» его), а не камера
    scale = float(np.hypot(warp[0, 0], warp[1, 0]))
    if abs(warp[0, 2]) > 7 or abs(warp[1, 2]) > 7 or abs(scale - 1) > 0.04:
        return raw
    b = cv2.warpAffine(b, warp, (a.shape[1], a.shape[0]), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP,
                       borderMode=cv2.BORDER_REPLICATE)
    return float((cv2.absdiff(a, b)[3:-3, 3:-3] > 24).mean())


def main():
    path = sys.argv[1]
    step = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    every = max(1, int(round(fps * step)))
    mev = max(1, int(round(fps / MOTION_FPS)))
    frames, grays, i = [], [], 0
    while True:
        ok = cap.grab()
        if not ok:
            break
        # пропускаем первые полсекунды (сцена только появляется) и берём кадр каждые step секунд
        need_f, need_m = i % every == every // 2, i % mev == 0
        if need_f or need_m:
            ok, fr = cap.retrieve()
            if ok and need_f:
                c, l = analyze(fr)
                frames.append({"t": round(i / fps, 2), "coverage": round(c, 3), "largest": round(l, 3)})
            if ok and need_m:
                grays.append((i / fps, small_gray(fr)))
        i += 1
    lag = MOTION_FPS // 2  # сравниваем кадры через полсекунды
    motion = [[round(grays[k][0], 2), round(changed(grays[k][1], grays[k + lag][1]), 4)] for k in range(len(grays) - lag)]
    empty = [f["t"] for f in frames if f["coverage"] < EMPTY]
    small = [f["t"] for f in frames if f["coverage"] >= EMPTY and f["largest"] < SMALL]
    print(json.dumps({"frames": frames, "empty": empty, "small": small, "total": total, "motion": motion}))


if __name__ == "__main__":
    main()
