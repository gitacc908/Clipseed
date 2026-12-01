"""Портрет для рамок: находит лицо (OpenCV, нейросеть YuNet), обрезает «по грудь»
под нужные пропорции и приводит к единому виду (ч/б, сепия или цвет).

  python scripts/portrait.py SRC OUT WIDTH HEIGHT TONE [cut]   (модель лиц: .cache/models/face_detection_yunet_2023mar.onnx)
  TONE: bw | sepia | color
  cut — вырезать фигуру без фона (rembg, модель u2net_human_seg в .cache/models): OUT — WebP с прозрачностью,
        кадр выше («по пояс»), на групповом снимке остаётся только человек, связанный с найденным лицом.
Печатает JSON: где нашлось лицо (или null — тогда обрезка по верхней трети по центру).
"""
import json
import os
import sys

import cv2
import numpy as np


def load(path):
    # imdecode вместо imread — пути с кириллицей
    data = np.fromfile(path, dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit(f"не удалось открыть {path}")
    return img


MODEL = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "models", "face_detection_yunet_2023mar.onnx")


def trim_scan(img):
    """Срезает поля скана: однотонные (белая бумага отпечатка, чёрная рамка) полосы по краям, до 15% с каждой стороны."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    h, w = g.shape

    def edge(lines, limit):
        # линия — «поле», если почти однотонная и заметно светлая или тёмная
        n = 0
        for line in lines[:limit]:
            if line.std() < 14 and (line.mean() > 170 or line.mean() < 40):
                n += 1
            else:
                break
        return n

    top = edge(g, int(h * 0.15))
    bottom = edge(g[::-1], int(h * 0.15))
    left = edge(g.T, int(w * 0.15))
    right = edge(g.T[::-1], int(w * 0.15))
    if top + bottom + left + right == 0:
        return img
    pad = 2  # чуть больше, чтобы не осталось полоски тени от края
    return img[min(h - 1, top + pad): max(top + pad + 1, h - bottom - pad), min(w - 1, left + pad): max(left + pad + 1, w - right - pad)]


def find_face(img):
    """Главное лицо на снимке (нейросеть YuNet из OpenCV — видит и повёрнутые лица). Возвращает (x, y, w, h) или None."""
    if not os.path.exists(MODEL):
        print("нет модели " + MODEL, file=sys.stderr)
        return None
    h0, w0 = img.shape[:2]
    k = min(1.0, 1280 / max(h0, w0))  # детектор быстрее на уменьшенной копии
    small = cv2.resize(img, (int(w0 * k), int(h0 * k)), interpolation=cv2.INTER_AREA) if k < 1 else img
    # архивные ч/б снимки часто блёклые — выравниваем яркость для детектора
    g = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY))
    det = cv2.FaceDetectorYN.create(MODEL, "", (small.shape[1], small.shape[0]), 0.6, 0.3, 50)
    _, faces = det.detect(cv2.cvtColor(g, cv2.COLOR_GRAY2BGR))
    if faces is None or not len(faces):
        return None
    # главное лицо: крупное, уверенное и не у самого низа кадра (на групповых фото герой обычно крупнее)
    def score(f):
        x, y, w, h, conf = f[0], f[1], f[2], f[3], f[14]
        return w * h * conf * (1.15 if y + h / 2 < small.shape[0] * 0.6 else 1.0)
    f = max(faces, key=score)
    return tuple(int(round(v / k)) for v in f[:4])


def crop_box(iw, ih, aspect, face, tall=False):
    """Рамка обрезки с пропорцией aspect (= ширина/высота): голова и плечи (tall — по пояс), лицо на ~38% (28%) высоты от верха."""
    if face:
        fx, fy, fw, fh = face
        cx, cy = fx + fw / 2, fy + fh / 2
        # мелкое лицо (человек вдалеке) не растягиваем на всю рамку — берём не меньше трети снимка, иначе мыло
        ch = max(fh * (5.0 if tall else 3.3), ih * 0.33)
        cw = ch * aspect
        # не больше самого снимка (сохраняя пропорцию)
        s = min(1.0, iw / cw, ih / ch)
        cw, ch = cw * s, ch * s
        x0 = min(max(cx - cw / 2, 0), iw - cw)
        y0 = min(max(cy - ch * (0.26 if tall else 0.38), 0), ih - ch)
    else:
        cw = min(iw, ih * aspect)
        ch = cw / aspect
        if ch > ih:
            ch, cw = ih, ih * aspect
        x0 = (iw - cw) / 2
        y0 = min(ih * 0.04, ih - ch)
    return int(round(x0)), int(round(y0)), int(round(cw)), int(round(ch))


def tone_map(img, tone):
    if tone == "color":
        # лёгкое выравнивание контраста, цвет чуть приглушён — фото из разных архивов выглядят как одна серия
        lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
        l = cv2.createCLAHE(clipLimit=1.6, tileGridSize=(6, 6)).apply(lab[..., 0])
        lab[..., 0] = l
        out = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR).astype(np.float32)
        m = out.mean(axis=2, keepdims=True)
        return np.clip(m + (out - m) * 0.85, 0, 255).astype(np.uint8)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    g = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(6, 6)).apply(g)
    lo, hi = np.percentile(g, (1, 99))
    g = np.clip((g.astype(np.float32) - lo) * 255 / max(1, hi - lo), 0, 255)
    if tone == "sepia":
        rgb = np.stack([g * 0.86 + 12, g * 0.98 + 4, g * 1.08], axis=2)  # BGR: тёплый
        return np.clip(rgb, 0, 255).astype(np.uint8)
    return cv2.cvtColor(g.astype(np.uint8), cv2.COLOR_GRAY2BGR)


def cut_out(crop, face_in_crop):
    """Маска фигуры (0..255): rembg (нейросеть для людей) → только область, связанная с лицом, мягкий край."""
    os.environ.setdefault("U2NET_HOME", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "models"))
    from rembg import new_session, remove
    sess = new_session("u2net_human_seg")
    rgba = remove(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), session=sess, only_mask=True)
    m = np.asarray(rgba, dtype=np.uint8)
    if m.ndim == 3:
        m = m[..., -1]
    # соседи на групповом фото: оставляем связную область, где лицо (или самую большую)
    n, lab, stats, _ = cv2.connectedComponentsWithStats((m > 127).astype(np.uint8), 8)
    if n > 2:
        keep = None
        if face_in_crop:
            fx, fy, fw, fh = face_in_crop
            cx, cy = int(np.clip(fx + fw / 2, 0, m.shape[1] - 1)), int(np.clip(fy + fh / 2, 0, m.shape[0] - 1))
            keep = lab[cy, cx] or None
        if keep is None:
            keep = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        region = cv2.dilate((lab == keep).astype(np.uint8), np.ones((15, 15), np.uint8))
        m = (m.astype(np.float32) * region).astype(np.uint8)
    return cv2.GaussianBlur(m, (3, 3), 0.8)


def main():
    src, out, W, H, tone = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    cut = len(sys.argv) > 6 and sys.argv[6] == "cut"
    img = trim_scan(load(src))
    ih, iw = img.shape[:2]
    face = find_face(img)
    x, y, w, h = crop_box(iw, ih, W / H, face, tall=cut)
    crop = img[y:y + h, x:x + w]
    mask = None
    if cut:
        f2 = (face[0] - x, face[1] - y, face[2], face[3]) if face else None
        mask = cut_out(crop, f2)
    crop = cv2.resize(crop, (W, H), interpolation=cv2.INTER_AREA if w > W else cv2.INTER_CUBIC)
    crop = tone_map(crop, tone)
    if mask is not None:
        mask = cv2.resize(mask, (W, H), interpolation=cv2.INTER_AREA if w > W else cv2.INTER_CUBIC)
        bgra = np.dstack([crop, mask])
        ok, buf = cv2.imencode(".webp", bgra, [cv2.IMWRITE_WEBP_QUALITY, 92])
    else:
        ok, buf = cv2.imencode(".jpg", crop, [cv2.IMWRITE_JPEG_QUALITY, 90])
    buf.tofile(out + ".tmp")
    os.replace(out + ".tmp", out)
    print(json.dumps({"face": list(face) if face else None, "crop": [x, y, w, h], "size": [iw, ih]}))


if __name__ == "__main__":
    main()
