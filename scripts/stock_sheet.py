"""Лист превью для проверки кадров стиля «Стоки»: строки — планы (A, B, C, D…), в строке — кандидаты 1..6.
Использование: python scripts/stock_sheet.py job.json
job.json: {"out": "лист.jpg", "rows": [{"thumbs": ["превью.jpg" | "", ...]}, ...]}"""
import json
import sys

import cv2
import numpy as np

CW, CH, PAD, LW = 320, 180, 6, 70  # ячейка, отступ, колонка с буквой строки


def cell(path):
    img = cv2.imread(path) if path else None
    if img is None:
        out = np.full((CH, CW, 3), 40, np.uint8)
        cv2.putText(out, "no image", (90, 100), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (160, 160, 160), 2)
        return out
    h, w = img.shape[:2]
    k = max(CW / w, CH / h)
    img = cv2.resize(img, (max(CW, int(w * k + 0.5)), max(CH, int(h * k + 0.5))), interpolation=cv2.INTER_AREA)
    y0, x0 = (img.shape[0] - CH) // 2, (img.shape[1] - CW) // 2
    return img[y0:y0 + CH, x0:x0 + CW]


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    rows = job["rows"]
    cols = max(len(r["thumbs"]) for r in rows) or 1
    W = LW + cols * (CW + PAD) + PAD
    H = len(rows) * (CH + PAD) + PAD
    sheet = np.full((H, W, 3), 18, np.uint8)
    for ri, r in enumerate(rows):
        y = PAD + ri * (CH + PAD)
        cv2.putText(sheet, chr(65 + ri), (14, y + CH // 2 + 18), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (60, 210, 255), 4)
        for ci, t in enumerate(r["thumbs"]):
            x = LW + PAD + ci * (CW + PAD)
            sheet[y:y + CH, x:x + CW] = cell(t)
            # номер кандидата — в углу на тёмной плашке
            cv2.rectangle(sheet, (x, y), (x + 46, y + 40), (0, 0, 0), -1)
            cv2.putText(sheet, str(ci + 1), (x + 10, y + 31), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (255, 255, 255), 2)
    cv2.imwrite(job["out"], sheet, [cv2.IMWRITE_JPEG_QUALITY, 82])
    print("OK")


main()
