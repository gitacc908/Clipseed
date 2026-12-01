"""«Хроника»: есть ли в стоковом видео вшитые субтитры или титры (строки текста внизу или вверху кадра).

python stock_text.py <job.json> → в stdout JSON {"<файл>": сколько кадров с текстом}
job.json: {"files": ["путь к mp4", ...], "from": 1, "to": 13}
Кадры — каждые 2 с на отрезке from–to (кит показывает видео с 1-й секунды). Строка текста — тесный ряд букв:
много коротких вертикальных штрихов в широкой и низкой полосе на чистом фоне. Превью для Claude — один кадр, субтитры на нём
обычно не видны. Перила, лес и городские крыши иногда тоже похожи на строку — поэтому сервер проверяет только видео NASA
и Wikimedia (там бывают ролики-объяснялки с субтитрами) и считает текстом 2+ кадра (замер 2026-10-23: 211 файлов кэша).
"""
import json
import sys

import cv2
import numpy as np


def text_lines(img):
    """Сколько строк, похожих на текст, в нижних 40% и верхних 18% кадра."""
    h0, w0 = img.shape[:2]
    W = 640
    g = cv2.cvtColor(cv2.resize(img, (W, int(h0 * W / w0))), cv2.COLOR_BGR2GRAY)
    H = g.shape[0]
    # буквы — резкие перепады яркости по горизонтали (вертикальные штрихи)
    gx = cv2.convertScaleAbs(cv2.Sobel(g, cv2.CV_16S, 1, 0, ksize=3))
    _, bw = cv2.threshold(gx, 90, 255, cv2.THRESH_BINARY)
    lines = 0
    for y0, y1 in ((int(H * 0.6), H), (0, int(H * 0.18))):
        band = bw[y0:y1]
        closed = cv2.morphologyEx(band, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (13, 3)))
        n, _, st, _ = cv2.connectedComponentsWithStats(closed)
        for i in range(1, n):
            x, y, w, h, _ = st[i]
            if w < W * 0.22 or not (H * 0.025 <= h <= H * 0.09) or w < h * 6:
                continue
            box = band[y:y + h, x:x + w]
            # штрихи букв: доля «краёв» и число переходов фон → штрих по средней строке
            fill = box.mean() / 255
            mid = box[h // 2] > 0
            runs = int(np.count_nonzero(mid[1:] & ~mid[:-1]))
            if not (0.18 <= fill <= 0.65 and runs >= w / 14):
                continue
            # текст лежит на чистой полосе: над строкой и под ней штрихов мало (лес, перила, город — узор и там)
            m = max(3, h // 2)
            Y = y0 + y
            above = bw[max(0, Y - m):Y, x:x + w]
            below = bw[Y + h:Y + h + m, x:x + w]
            around = max(above.mean() if above.size else 0, below.mean() if below.size else 0) / 255
            # субтитры в несколько строк: соседняя строка «пачкает» полосу сверху — тогда чисто должно быть по бокам строки
            s = 2 * h
            left = bw[Y:Y + h, max(0, x - s):x]
            right = bw[Y:Y + h, x + w:x + w + s]
            inside = x > W * 0.02 and x + w < W * 0.98
            sides = max(left.mean() if left.size else 255, right.mean() if right.size else 255) / 255
            if around < fill * 0.35 or (inside and sides < fill * 0.2):
                lines += 1
    return lines


def share(path, t0, t1):
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total = cap.get(cv2.CAP_PROP_FRAME_COUNT) / fps if fps else 0
    ts = [t for t in np.arange(t0, t1 + 0.01, 2.0) if not total or t < total - 0.2] or [0.0]
    hits = 0
    for t in ts:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, img = cap.read()
        if ok and text_lines(img) > 0:
            hits += 1
    cap.release()
    return hits


if __name__ == "__main__":
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    out = {}
    for f in job["files"]:
        try:
            out[f] = share(f, job.get("from", 1), job.get("to", 13))
        except Exception:
            out[f] = 0
    print(json.dumps(out))
