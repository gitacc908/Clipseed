"""Рельефная карта для стиля tactical.

Данные высот: Terrain Tiles (Terrarium PNG, AWS Open Data: SRTM, GMTED, ETOPO1 и др., в основном
общественное достояние). Тайлы кэшируются в .cache/terrain/.
Проекция — Миллера, та же, что в src/kit/maps (x = (lon+180)*10, y = (YMAX - miller(lat))*10).

Использование:
  python scripts/terrain.py X0 Y0 X1 Y1 WIDTH HEIGHT PALETTE OUT.jpg [REF] [FEAT]
  FEAT — дополнительные слои через запятую: roads,rail (дороги и железные дороги Natural Earth 1:10m); vec — реки и дороги не рисовать (их рисует кит вектором)
  python scripts/terrain.py --lines X0 Y0 X1 Y1 REF PALETTE FEAT OUT.json — те же линии вектором (JSON для SVG)
  REF — единиц проекции на пиксель общей карты (для чётких «заплаток» под наезд камеры; по умолчанию = своя)
  PALETTE: auto | temperate | desert | winter | jungle | steppe | parchment | operational | snow | satellite | graphic
"""
import io
import json
import math
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".cache", "terrain")
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
DEG = 180 / math.pi


def miller(lat):
    lat = max(-85.0, min(85.0, lat))
    return 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * lat / DEG)) * DEG


YMAX = miller(85)


def inv_miller(m):
    return (np.arctan(np.exp(m / (1.25 * DEG))) - math.pi / 4) / 0.4 * DEG


def tile(z, x, y):
    n = 2 ** z
    x %= n
    if y < 0 or y >= n:
        return np.full((256, 256), -4000.0, np.float32)
    path = os.path.join(CACHE, str(z), str(x), f"{y}.png")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=30) as r:
                    data = r.read()
                with open(path + ".tmp", "wb") as f:
                    f.write(data)
                os.replace(path + ".tmp", path)
                break
            except Exception as e:  # сеть
                if attempt == 2:
                    print(f"tile {z}/{x}/{y} failed: {e}", file=sys.stderr)
                    return np.zeros((256, 256), np.float32)
    a = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def land_mask(X0, Y0, X1, Y1, W, H):
    """Маска суши по контурам стран (грубая) — нужна только чтобы впадины внутри суши (Каттара, Мёртвое море)
    не превратились в море. Сжимаем её, чтобы грубый контур у побережья ни на что не влиял."""
    src = open(os.path.join(ROOT, "src", "kit", "maps", "countries.ts"), encoding="utf-8").read()
    key = "COUNTRIES: Record<string, CountryShape> = "
    data = json.loads(src[src.index(key) + len(key): src.rindex(";")])
    img = Image.new("L", (W, H), 0)
    dr = ImageDraw.Draw(img)
    sx, sy = W / (X1 - X0), H / (Y1 - Y0)
    for c in data.values():
        b = c["b"]
        if b[2] < X0 or b[0] > X1 or b[3] < Y0 or b[1] > Y1:
            continue
        for ring in re.findall(r"M([^Z]+)Z", c["d"]):
            pts = [tuple(map(float, p.split())) for p in ring.split("L")]
            dr.polygon([((px - X0) * sx, (py - Y0) * sy) for px, py in pts], fill=255)
    m = np.asarray(img) > 0
    # ~15 км внутрь
    mpp = (X1 - X0) / 10 / W * 111320
    r = max(1, int(15000 / mpp))
    return ndimage.binary_erosion(m, iterations=min(r, 60), border_value=1)


# палитры: (высота м, цвет) — приглушённые, «киношные»
PALETTES = {
    "temperate": [(0, "#5f7449"), (150, "#6f7f50"), (400, "#86865b"), (800, "#958a63"), (1500, "#8e7f6a"), (2500, "#8a8178"), (3500, "#b9b4ad"), (4500, "#ecebe7")],
    "desert": [(0, "#b59d73"), (200, "#c2a878"), (600, "#b8996b"), (1200, "#a5865f"), (2000, "#937a63"), (3000, "#a59a8e"), (4200, "#e6e3dc")],
    "steppe": [(0, "#8c8a5c"), (200, "#9b9560"), (500, "#a39463"), (1000, "#9a8564"), (2000, "#8f7e6c"), (3200, "#b3aca3"), (4300, "#ebe9e4")],
    # зима: тёплый снег в долинах → холодный голубовато-серый в горах → белые вершины
    "winter": [(0, "#e4e0d6"), (250, "#dcdcd6"), (700, "#cfd5d9"), (1400, "#c3ccd4"), (2200, "#d6dde3"), (3200, "#f1f3f4")],
    "jungle": [(0, "#3f5e3a"), (200, "#46643c"), (600, "#56693f"), (1200, "#6c6c4a"), (2200, "#7c7466"), (3500, "#b0aba4")],
}
SEA = {"shallow": np.array([111, 176, 178]), "deep": np.array([40, 86, 104]), "shore": np.array([196, 222, 212])}
WINTER_SEA = {"shallow": np.array([138, 172, 184]), "deep": np.array([52, 80, 98]), "shore": np.array([196, 214, 218])}
# «цветные тени»: показатели степени освещённости по каналам R,G,B (>1 — канал сильнее темнеет в тени)
SHADOW_TINT = {"winter": (1.16, 1.05, 0.86), "desert": (0.94, 1.0, 1.12), "steppe": (0.96, 1.0, 1.1)}
# лес/кустарник: цвет пятен и сила
FOREST = {"temperate": ((46, 66, 40), 0.2), "jungle": ((40, 62, 36), 0.22), "steppe": ((70, 80, 50), 0.12), "winter": ((92, 102, 100), 0.16)}

# ── стили карт «под местность» (как у Tactical Genius / Warfare Genius). Любой ключ, не заданный в стиле, — по умолчанию.
STYLE_DEFAULT = {
    "shade": 1.0,          # сила отмывки рельефа (0 — плоская карта)
    "alt": 42,             # высота солнца, градусы (ниже — длиннее и глубже тени)
    "slope_gate": None,    # (от, до) уклон в градусах: рельеф только на склонах, равнины гладкие (пустыня)
    "mottle": 0.035,       # крупные пятна тона (пергамент — сильнее)
    "mottle_scale": 22,
    "sat": 1.1,            # насыщенность
    "sea_depth": 1.0,      # насколько глубина меняет цвет моря
    "coast": 0.36,         # тёмная кромка берега
    "river": ((86, 146, 170), (30, 55, 70, 110), 1.0),  # цвет, кромка, толщина ×
    "road": ((236, 214, 168), (60, 45, 30, 120), 1.0),   # дороги: цвет, кромка, толщина ×
    "rail": (92, 66, 48),                                 # железная дорога (линия + шпалы)
}
STYLES = {
    # «Пергамент» (Warfare Genius): плоская оливково-хаки карта с пятнами, тёмные реки, сланцевое море
    "parchment": {
        "stops": [(0, "#a29a6c"), (300, "#9a9365"), (900, "#918b60"), (2000, "#8a855f"), (3500, "#a7a28c")],
        "sea": {"shallow": np.array([92, 116, 122]), "deep": np.array([70, 92, 102]), "shore": np.array([120, 140, 140])},
        "shade": 0.28, "mottle": 0.09, "mottle_scale": 55, "sat": 1.0, "sea_depth": 0.35, "coast": 0.45,
        "forest": ((92, 104, 66), 0.28), "tint": (1.0, 1.0, 1.04),
        "river": ((62, 92, 104), (28, 40, 44, 150), 1.7),
        "road": ((74, 62, 44), (0, 0, 0, 0), 0.8), "rail": (52, 42, 30),
    },
    # Пустыня (Patton, Тунис): оранжевый песок, гладкие равнины, резкие хребты, тёмно-синее море
    "desert": {
        "stops": [(0, "#d8a25e"), (250, "#d39a57"), (700, "#c98d50"), (1400, "#b67c48"), (2500, "#a98a6c"), (4000, "#e6e0d6")],
        "sea": {"shallow": np.array([62, 108, 138]), "deep": np.array([40, 78, 108]), "shore": np.array([110, 150, 168])},
        "shade": 1.35, "alt": 36, "slope_gate": (2.0, 9.0), "tint": (0.9, 1.0, 1.18), "sat": 1.15, "mottle": 0.025,
        "river": ((92, 128, 150), (60, 50, 40, 90), 0.8),
        "road": ((112, 70, 40), (0, 0, 0, 0), 0.9), "rail": (70, 46, 30),
    },
    # Оперативная (Ridgway, Корея): серо-голубые горы, бежевые низины, бирюзовое море, ярко-голубые реки
    "operational": {
        "stops": [(0, "#d6cbae"), (120, "#cfc7af"), (350, "#b3bcbf"), (900, "#a2b1b9"), (1800, "#b5c3c9"), (3000, "#e8eef0")],
        "sea": {"shallow": np.array([70, 186, 204]), "deep": np.array([28, 140, 176]), "shore": np.array([140, 220, 226])},
        "shade": 1.25, "alt": 38, "tint": (1.12, 1.04, 0.88), "sat": 1.12,
        "river": ((78, 160, 192), (18, 70, 96, 90), 1.2),
        "road": ((214, 170, 120), (70, 44, 22, 0), 0.65), "rail": (96, 62, 40),
    },
    # Спутник (общие планы страны/театра): снимок NASA Blue Marble + наша отмывка рельефа, море с рельефом дна
    "satellite": {
        "stops": [(0, "#808080"), (1, "#808080")],
        "sea": {"shallow": np.array([60, 110, 120]), "deep": np.array([30, 66, 84]), "shore": np.array([90, 140, 140])},
        "shade": 1.2, "alt": 38, "sat": 0.88, "tint": (1.02, 1.0, 1.05), "mottle": 0.0, "coast": 0.25,
        "river": ((60, 112, 128), (20, 40, 50, 0), 0.6),
        "road": ((210, 180, 130), (40, 30, 20, 120), 0.8), "rail": (90, 64, 44),
    },
    # Графичная зима (Patton, Бастонь): белый снег на возвышенностях, персиковые долины и поля, синие пятна лесов (MODIS),
    # толстые красные дороги, голубые реки — почти схема, читается мгновенно
    "graphic": {
        "stops": [(0, "#808080"), (1, "#808080")],
        "sea": {"shallow": np.array([112, 184, 216]), "deep": np.array([72, 144, 192]), "shore": np.array([160, 214, 232])},
        "shade": 0.42, "alt": 40, "sat": 1.0, "tint": (1.04, 1.0, 0.96), "mottle": 0.0, "coast": 0.3,
        "river": ((64, 186, 232), (30, 90, 130, 150), 2.0),
        "road": ((214, 70, 86), (250, 242, 240, 210), 1.5), "rail": (60, 60, 72),
    },
    # Бой зимой (Ridgway, Чипённи): белый снег, глубокие синие тени, низкое солнце
    "snow": {
        "stops": [(0, "#e2e6e6"), (200, "#eceff0"), (600, "#f2f4f5"), (1500, "#f6f8f9")],
        "sea": {"shallow": np.array([70, 110, 130]), "deep": np.array([44, 74, 94]), "shore": np.array([140, 170, 180])},
        "shade": 1.85, "alt": 27, "tint": (1.5, 1.22, 0.78), "sat": 1.18, "mottle": 0.015,
        "river": ((70, 150, 190), (20, 70, 96, 90), 1.2),
        "road": ((206, 150, 96), (70, 44, 22, 0), 0.75), "rail": (100, 64, 42),
    },
}


def style_of(palette):
    """Параметры стиля: новые стили — из STYLES, старые палитры — из PALETTES/SEA/SHADOW_TINT/FOREST."""
    st = dict(STYLE_DEFAULT)
    if palette in STYLES:
        st.update(STYLES[palette])
    else:
        st["stops"] = PALETTES[palette]
        st["sea"] = WINTER_SEA if palette == "winter" else SEA
        st["tint"] = SHADOW_TINT.get(palette, (0.97, 1.0, 1.06))
        st["forest"] = FOREST.get(palette)
    st.setdefault("tint", (0.97, 1.0, 1.06))
    st.setdefault("forest", None)
    return st


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def tint(elev, stops):
    hs = np.array([s[0] for s in stops], dtype=np.float32)
    cs = np.stack([hexrgb(s[1]) for s in stops])
    e = np.clip(elev, hs[0], hs[-1])
    out = np.empty(elev.shape + (3,), np.float32)
    for k in range(3):
        out[..., k] = np.interp(e, hs, cs[:, k])
    return out


def auto_palette(lon, lat):
    if lat > 64 or lat < -55:
        return "winter"
    if abs(lat) < 12:
        return "jungle"
    if 14 < lat < 36 and -18 < lon < 75:  # Сахара, Аравия, Иран
        return "desert"
    if 40 < lat < 55 and 30 < lon < 120:  # степи
        return "steppe"
    return "temperate"


def geo_noise(xs, ys, cell, seed, octaves=3):
    """Гладкий шум, привязанный к координатам проекции (а не к пикселям): у общей карты и у чёткой
    «заплатки» под наезд камеры пятна леса и рябь совпадают — швов нет. cell — размер пятна в единицах проекции."""
    total = np.zeros((len(ys), len(xs)), np.float32)
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        c = cell / (2 ** o)
        gx, gy = xs / c, ys / c
        ix, iy = np.floor(gx).astype(np.int64), np.floor(gy).astype(np.int64)
        fx, fy = (gx - ix).astype(np.float32), (gy - iy).astype(np.float32)
        sx, sy = (fx * fx * (3 - 2 * fx))[None, :], (fy * fy * (3 - 2 * fy))[:, None]

        # значения только в узлах решётки (маленькая таблица), дальше — выборка по индексам
        lx = np.arange(ix.min(), ix.max() + 2, dtype=np.int64)
        ly = np.arange(iy.min(), iy.max() + 2, dtype=np.int64)
        v = (lx[None, :] * 374761393 + ly[:, None] * 668265263 + (seed * 7 + o) * 1442695041) & 0xFFFFFFFF
        v = ((v ^ (v >> 13)) * 1274126177) & 0xFFFFFFFF
        L = ((v ^ (v >> 16)) & 0xFFFF).astype(np.float32) / 32767.5 - 1
        jx, jy = ix - lx[0], iy - ly[0]
        a, b = L[jy[:, None], jx[None, :]], L[jy[:, None], jx[None, :] + 1]
        c_, d = L[jy[:, None] + 1, jx[None, :]], L[jy[:, None] + 1, jx[None, :] + 1]
        total += amp * (a + (b - a) * sx + (c_ - a) * sy + (a - b - c_ + d) * sx * sy)
        norm += amp
        amp *= 0.5
    return total / norm


def blur_big(a, sigma):
    """Гауссово размытие с большим sigma: на уменьшенной сетке, потом обратно (в разы быстрее, результат тот же)."""
    f = int(sigma // 4)
    if f < 2:
        return ndimage.gaussian_filter(a, sigma)
    small = ndimage.gaussian_filter(a, f * 0.5)[::f, ::f]
    small = ndimage.gaussian_filter(small, math.sqrt(max(sigma ** 2 - (f * 0.5) ** 2, 1)) / f)
    H, W = a.shape
    yy, xx = np.arange(H, dtype=np.float32) / f, np.arange(W, dtype=np.float32) / f
    y0 = np.minimum(yy.astype(np.int64), small.shape[0] - 1); x0 = np.minimum(xx.astype(np.int64), small.shape[1] - 1)
    y1 = np.minimum(y0 + 1, small.shape[0] - 1); x1 = np.minimum(x0 + 1, small.shape[1] - 1)
    fy, fx = (yy - y0)[:, None], (xx - x0)[None, :]
    top = small[y0[:, None], x0[None, :]] * (1 - fx) + small[y0[:, None], x1[None, :]] * fx
    bot = small[y1[:, None], x0[None, :]] * (1 - fx) + small[y1[:, None], x1[None, :]] * fx
    return (top * (1 - fy) + bot * fy).astype(np.float32)


def hillshade(e, dx, dy, exag, alt_deg=42):
    gy, gx = np.gradient(e)
    sx, sy = gx / dx * exag, gy / dy * exag
    slope = np.arctan(np.hypot(sx, sy))
    aspect = np.arctan2(-sx, sy)
    shade = np.zeros_like(e)
    alt = alt_deg / DEG
    # свет в основном с северо-запада: склоны к солнцу светлые, от солнца — тёмные, гора читается объёмом
    for az, w in ((315, 0.74), (270, 0.14), (360, 0.12)):
        shade += w * (np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az / DEG - aspect))
    return np.clip(shade, 0, 1)


# цветокоррекция спутника — подогнана по кадрам Tactical Genius (суша ~(52,74,49), открытое море ~(21,56,68))
SAT_GAMMA, SAT_GAIN = 0.92, 1.35
S2_GAIN = 1.15  # Sentinel-2 светлее Blue Marble — усиливаем меньше
SEA_TEAL = (0.6, 1.12, 0.9)
GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{layer}/default/{time}GoogleMapsCompatible_Level8/{z}/{y}/{x}.{ext}"
# слой «тип поверхности» MODIS (леса, поля, города): у него есть дата и он в PNG
LANDCOVER = ("MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual", "2019-01-01", "png")


def gibs_tile(layer, z, x, y, time="", ext="jpeg"):
    """Тайл снимка NASA GIBS (Blue Marble, общественное достояние) — RGB 256×256, с кэшем в .cache/gibs."""
    n = 2 ** z
    x %= n
    if y < 0 or y >= n:
        return np.zeros((256, 256, 3), np.float32)
    path = os.path.join(ROOT, ".cache", "gibs", layer, str(z), str(x), f"{y}.{'png' if ext == 'png' else 'jpg'}")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for attempt in range(3):
            try:
                req = urllib.request.Request(GIBS.format(layer=layer, z=z, x=x, y=y, time=(time + "/") if time else "", ext=ext), headers={"User-Agent": "motion-studio"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                with open(path + ".tmp", "wb") as f:
                    f.write(data)
                os.replace(path + ".tmp", path)
                break
            except Exception as e:
                if attempt == 2:
                    print(f"gibs {layer} {z}/{x}/{y} failed: {e}", file=sys.stderr)
                    return np.zeros((256, 256, 3), np.float32)
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)


# Sentinel-2 cloudless 2016 от EOX: 10 м на пиксель, без облаков. Лицензия CC BY 4.0 — в описании ролика нужна подпись
# (сервер пишет её в renders/<ролик>.sources.txt). Слои 2017+ — не берём: у них нет свободной лицензии в описании.
S2 = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"
S2_MAXZ = 14  # родная чёткость ~10 м — z14; дальше плитки просто растянуты


def s2_tile(z, x, y):
    """Тайл Sentinel-2 cloudless (RGB 256×256) с кэшем в .cache/s2cloudless; None — не скачался."""
    n = 2 ** z
    x %= n
    if y < 0 or y >= n:
        return np.zeros((256, 256, 3), np.float32)
    path = os.path.join(ROOT, ".cache", "s2cloudless", str(z), str(x), f"{y}.jpg")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for attempt in range(3):
            try:
                req = urllib.request.Request(S2.format(z=z, x=x, y=y), headers={"User-Agent": "motion-studio"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                with open(path + ".tmp", "wb") as f:
                    f.write(data)
                os.replace(path + ".tmp", path)
                break
            except Exception as e:
                if attempt == 2:
                    print(f"s2cloudless {z}/{x}/{y} failed: {e}", file=sys.stderr)
                    return None
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)


def sample_s2(lon, lat, z, order=1):
    """Снимок Sentinel-2 на сетке lon × lat (уровень не выше S2_MAXZ, тайлов — не больше 300). None — часть тайлов не скачалась."""
    z = min(S2_MAXZ, z)
    n = 2 ** z

    def merc_y(la):
        la = np.clip(la, -85, 85) / DEG
        return (1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * n * 256

    while True:
        tx0, tx1 = int(math.floor((lon[0] + 180) / 360 * n)), int(math.floor((lon[-1] + 180) / 360 * n))
        ty0, ty1 = int(math.floor(merc_y(lat[0]) / 256)), int(math.floor(merc_y(lat[-1]) / 256))
        if (tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 300 or z <= 1:
            break
        z -= 1
        n = 2 ** z
    coords = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(8) as ex:
        tiles = list(ex.map(lambda c: s2_tile(z, c[0], c[1]), coords))
    if any(t is None for t in tiles):
        return None
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, 3), np.float32)
    for (x, y), t in zip(coords, tiles):
        mosaic[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t
    px = (lon + 180) / 360 * n * 256 - tx0 * 256
    py = merc_y(lat) - ty0 * 256
    PX, PY = np.meshgrid(px, py)
    out = np.stack([ndimage.map_coordinates(mosaic[..., c], [PY - 0.5, PX - 0.5], order=order, mode="nearest") for c in range(3)], axis=2)
    return out.astype(np.float32)


def sample_gibs(layer, lon, lat, z, time="", ext="jpeg", order=1):
    """Снимок слоя GIBS на сетке lon × lat (уровень не выше 8 — это предел Blue Marble, ~600 м на пиксель)."""
    z = min(8, z)
    n = 2 ** z

    def merc_y(la):
        la = np.clip(la, -85, 85) / DEG
        return (1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * n * 256

    while True:
        tx0, tx1 = int(math.floor((lon[0] + 180) / 360 * n)), int(math.floor((lon[-1] + 180) / 360 * n))
        ty0, ty1 = int(math.floor(merc_y(lat[0]) / 256)), int(math.floor(merc_y(lat[-1]) / 256))
        if (tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 200 or z <= 1:
            break
        z -= 1
        n = 2 ** z
    coords = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(8) as ex:
        tiles = list(ex.map(lambda c: gibs_tile(layer, z, c[0], c[1], time, ext), coords))
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, 3), np.float32)
    for (x, y), t in zip(coords, tiles):
        mosaic[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t
    px = (lon + 180) / 360 * n * 256 - tx0 * 256
    py = merc_y(lat) - ty0 * 256
    PX, PY = np.meshgrid(px, py)
    out = np.stack([ndimage.map_coordinates(mosaic[..., c], [PY - 0.5, PX - 0.5], order=order, mode="nearest") for c in range(3)], axis=2)
    return out.astype(np.float32)


def sample_elevation(lon, lat, z, order=3):
    """Высоты (м) на сетке lon × lat из тайлов Terrarium уровня z (уровень снижается, если тайлов слишком много)."""
    n = 2 ** z

    def merc_y(la):
        la = np.clip(la, -85, 85) / DEG
        return (1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * n * 256

    while True:
        tx0, tx1 = int(math.floor((lon[0] + 180) / 360 * n)), int(math.floor((lon[-1] + 180) / 360 * n))
        ty0, ty1 = int(math.floor(merc_y(lat[0]) / 256)), int(math.floor(merc_y(lat[-1]) / 256))
        if (tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 360 or z <= 2:
            break
        z -= 1
        n = 2 ** z

    coords = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(12) as ex:
        tiles = list(ex.map(lambda c: tile(z, c[0], c[1]), coords))
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
    for (x, y), t in zip(coords, tiles):
        mosaic[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t
    px = (lon + 180) / 360 * n * 256 - tx0 * 256
    py = merc_y(lat) - ty0 * 256
    PX, PY = np.meshgrid(px, py)
    # кубическая интерполяция: при растяжении тайлов нет «ступенек» на склонах
    return z, ndimage.map_coordinates(mosaic, [PY - 0.5, PX - 0.5], order=order, mode="nearest").astype(np.float32)


def main():
    X0, Y0, X1, Y1 = map(float, sys.argv[1:5])
    W, H = int(sys.argv[5]), int(sys.argv[6])
    palette = sys.argv[7]
    out = sys.argv[8]
    upp = (X1 - X0) / W                      # единиц проекции на пиксель
    # ref — единиц проекции на пиксель ОБЩЕЙ карты. Все размеры (размытие, пятна, толщина рек) задаются в её пикселях,
    # поэтому «заплатка» с большим разрешением выглядит так же, только детальнее.
    ref = float(sys.argv[9]) if len(sys.argv) > 9 and float(sys.argv[9]) > 0 else upp
    feats = set((sys.argv[10] if len(sys.argv) > 10 else "").split(",")) - {""}
    R = max(1.0, ref / upp)

    # считаем с запасом по краям (чтобы размытия и расстояния до берега не обрывались на краю), потом обрезаем
    M = int(math.ceil(max(W, H) * 0.02 + 80 * R))
    Wm, Hm = W + 2 * M, H + 2 * M
    uy = (Y1 - Y0) / H
    xs = X0 + (np.arange(Wm) - M + 0.5) * upp
    ys = Y0 + (np.arange(Hm) - M + 0.5) * uy
    lon = xs / 10 - 180
    lat = inv_miller(YMAX - ys / 10)
    clon, clat = float(lon.mean()), float(lat.mean())
    if palette == "auto":
        palette = auto_palette(clon, clat)
    st = style_of(palette)

    degpp = upp / 10
    zoom_for = lambda d: max(2, min(12, int(math.ceil(math.log2(360 / (256 * d * max(0.2, math.cos(clat / DEG))))))))
    # высоты — до z13 (~19 м на пиксель: на крупном плане видны отроги и овраги; дальше у SRTM 30 м деталей нет)
    zoom_el = lambda d: max(2, min(13, int(math.ceil(math.log2(360 / (256 * d * max(0.2, math.cos(clat / DEG))))))))
    z, elev = sample_elevation(lon, lat, zoom_el(degpp), order=3)
    # глубины моря — только с грубых тайлов: на z11+ в океане нули (батиметрии там нет), а на z9 у части
    # плиток тоже нули (Адриатика: 16% карты — тёмные прямоугольники в море); на z≤8 дыр нет, глубина всё равно размыта.
    # Уровень привязан к общей карте (ref), поэтому у «заплатки» море того же тона.
    zd = min(8, zoom_for(ref / 10))
    elev_sea = elev if z <= zd else sample_elevation(lon, lat, zd, order=1)[1]

    # вода: высота <= 0, кроме впадин глубоко внутри суши; плюс озёра Natural Earth
    bx = (xs[0] - upp / 2, ys[0] - uy / 2, xs[-1] + upp / 2, ys[-1] + uy / 2)
    inland = land_mask(*bx, Wm, Hm)
    lakes = vector_layer(*bx, Wm, Hm, "lakes", degpp)
    # Берег: векторный контур суши Natural Earth (одинаков на любом масштабе — у высот возле 0 м шум и «шахматка»),
    # уточнённый по высотам там, где они однозначны: явно суша (> 15 м) или явно море (< -15 м, не впадина внутри суши).
    elev_w = ndimage.gaussian_filter(elev, 0.5 * R + 0.3)
    vec_land = vector_layer(*bx, Wm, Hm, "land", degpp)
    if vec_land.any():
        water = ~vec_land
        water[elev_w > 15] = False
        water[(np.minimum(elev_w, elev_sea) < -15) & ~inland] = True
    else:  # нет файла с контурами — по высотам, как раньше
        water = (elev_w <= 0) & ~(inland & (elev_w > -200))
    it = max(1, int(round(R * 0.7)))
    water = ndimage.binary_closing(ndimage.binary_opening(water, iterations=it), iterations=it)
    water = water | lakes
    elev_land = np.where(water, 0, elev)
    # размытие детального куска растёт как корень из R, а не как R: иначе кусок под наезд ×10 размыт ровно как общая
    # карта и наезд не добавляет ни одной детали (гора вблизи — мыло). Крупные формы (macro) — так же
    Rb = math.sqrt(R)
    elev_land = ndimage.gaussian_filter(elev_land, 0.6 * Rb)

    # ── отмывка рельефа: крупные формы (хребты, долины) + мягкая мелкая детализация ──
    mpp_ref = ref / 10 * 111320
    LAT = lat[:, None]
    dx = upp / 10 * 111320 * np.cos(LAT / DEG)
    dy = np.abs(np.gradient(lat))[:, None] * 111320
    exag = float(np.clip(1.3 + 0.8 * math.log2(max(1.0, mpp_ref / 30)), 1.3, 3.4))
    # крупные формы на детальном куске размываются слабее (R^0.25), а доля мелкой отмывки растёт с наездом:
    # иначе на крупном плане 60 % картинки — сильно размытые «облака» теней
    # на сильном наезде (R ≥ 8) мелкая отмывка — до 70 %: видны отроги и складки холмов, а не «облака» (2026-11-01)
    zk = float(np.clip(math.log2(R) / 3, 0, 1))
    macro = ndimage.gaussian_filter(elev_land, 2.2 * R ** (0.25 - 0.1 * zk))
    wf = 0.38 + 0.32 * zk
    shade = (1 - wf) * hillshade(macro, dx, dy, exag * 1.5, st["alt"]) + wf * hillshade(elev_land, dx, dy, exag * 0.75, st["alt"])
    flat = math.sin(st["alt"] / DEG)
    light = 1 + (1.0 + 0.45 * zk) * st["shade"] * (shade - flat)
    # «затенение впадин»: гребни светлее, дно долин темнее — читается структура гор
    cav = elev_land - blur_big(elev_land, 14 * R)
    light *= 1 + (0.1 + 0.08 * zk) * min(1.0, st["shade"]) * np.tanh(cav / 220)
    if st["slope_gate"]:
        # рельеф только на склонах: равнины гладкие и ровного тона, хребты резкие (пустыня)
        gy, gx = np.gradient(macro)
        slope_deg = np.degrees(np.arctan(np.hypot(gx / dx, gy / dy) * exag))
        lo, hi = st["slope_gate"]
        g = np.clip((slope_deg - lo) / (hi - lo), 0, 1)
        light = 1 + (light - 1) * (g * g * (3 - 2 * g))
        del gx, gy, slope_deg, g
    if zk > 0:
        # резкость рельефа на детальном куске: высоты SRTM ~30 м растянуты, без неё склоны мягкие
        light += 1.1 * zk * (light - ndimage.gaussian_filter(light, 1.8))
    light = np.clip(light, 0.28, 1.36)
    del cav, macro, shade

    if palette == "graphic":
        # леса по данным MODIS (зелёные классы палитры), снег — на возвышенностях и гребнях, остальное — персиковые долины
        lc = sample_gibs(LANDCOVER[0], lon, lat, zoom_for(degpp), LANDCOVER[1], LANDCOVER[2], order=0)
        forest = ((lc[..., 1] - np.maximum(lc[..., 0], lc[..., 2])) > 15).astype(np.float32)
        # пиксель MODIS ~463 м: размываем на его размер, иначе пятна лесов «квадратные»
        modis_px = 463.0 / max(1.0, upp / 10 * 111320 * math.cos(clat / DEG))
        forest = blur_big(forest, max(1.3 * R, 0.6 * modis_px))
        forest = np.clip((forest - 0.44) / 0.12, 0, 1)
        forest = forest * forest * (3 - 2 * forest)
        # снег — всё, что выше средней высоты округи (и на гребнях), долины и поля — персиковые
        regional = blur_big(elev_land, 60 * R)
        snow = np.clip((elev_land - regional + 12) / 40, 0, 1)
        snow = blur_big(snow, max(1.2 * R, 0.35 * modis_px))
        snow = np.clip((snow - 0.4) / 0.2, 0, 1)
        del regional
        peach, white = np.array([236, 172, 142], np.float32), np.array([245, 246, 248], np.float32)
        blue, blue_edge = np.array([78, 142, 206], np.float32), np.array([38, 88, 150], np.float32)
        land = peach * (1 - snow[..., None]) + white * snow[..., None]
        land = land * (1 - forest[..., None]) + blue * forest[..., None]
        gy_f, gx_f = np.gradient(forest)
        edge = np.clip(np.hypot(gx_f, gy_f) * 2.2 / max(1.0, R) * R, 0, 1)[..., None]   # тёмная кромка по краю лесов
        del gx_f, gy_f
        land = land * (1 - 0.55 * edge) + blue_edge * 0.55 * edge
        del lc
    elif palette == "satellite":
        # снимок: Sentinel-2 cloudless (10 м, чёткий и вблизи); не скачался — Blue Marble NASA (~500 м, мылит на наезде)
        z_s2 = max(2, min(S2_MAXZ, int(math.ceil(math.log2(360 / (256 * degpp * max(0.2, math.cos(clat / DEG))))))))
        sat_img = sample_s2(lon, lat, z_s2)
        used_s2 = sat_img is not None
        if not used_s2:
            sat_img = sample_gibs("BlueMarble_NextGeneration", lon, lat, zoom_for(degpp))
        else:
            # на настоящем снимке свои тени от солнца — отмывку рельефа поверх ослабляем на крупных планах
            # (на 50 м/пикс — на треть, на общем плане страны ~300 м/пикс — почти как раньше): горы должны читаться объёмом
            k_s2 = float(np.clip(0.6 + 0.4 * math.log2(max(1.0, mpp_ref / 20)) / 4, 0.6, 1.0))
            light = 1 + (light - 1) * k_s2
        # снимок «как есть» → киношная цветокоррекция: чуть темнее, плотнее, насыщеннее (как у Tactical Genius)
        sat_img = (sat_img / 255.0) ** SAT_GAMMA * 255 * (S2_GAIN if used_s2 else SAT_GAIN)
        # мягкое «плечо»: выше 150 яркость растёт медленнее — пустыни и снег не выгорают в белое
        sat_img = np.where(sat_img > 150, 150 + (sat_img - 150) * 0.5, sat_img)
        sat_img = np.clip(sat_img, 0, 255)
        # «киношная» бирюзовая тонировка: тени и зелень чуть холоднее (как у Tactical Genius)
        # (у Sentinel-2 — слабее: он и так холоднее Blue Marble, полная тонировка уводила карту в синеву)
        land = sat_img * (np.array([1.03, 1.05, 0.98], np.float32) if used_s2 else np.array([1.06, 1.1, 1.0], np.float32)) + (np.array([2, 1, 6], np.float32) if used_s2 else np.array([3, 3, 20], np.float32))
    else:
        land = tint(elev_land, st["stops"])
    if st["forest"]:
        col, amt = st["forest"]
        forest = np.clip((geo_noise(xs, ys, ref * 70, 1) * 1.6 - 0.15), 0, 1)
        forest *= np.clip(1 - elev_land / 2200, 0, 1)
        land = land * (1 - amt * forest[..., None]) + np.array(col, np.float32) * amt * forest[..., None]
    land *= (1 + st["mottle"] * geo_noise(xs, ys, ref * st["mottle_scale"], 2))[..., None]
    ex = np.array(st["tint"], np.float32)
    land *= np.power(light[..., None], ex)
    m = land.mean(axis=2, keepdims=True)
    land = m + (land - m) * st["sat"]

    # ── море: сглаженная глубина (без пятен от рельефа дна), светлая полоса у берега, тень суши на воде ──
    sea = st["sea"]
    depth = np.where(lakes, 12, np.clip(-elev_sea, 0, 5000))
    depth = np.where(water, depth, 0)
    # шельф светлый, всё глубже ~500 м — один тёмный тон (подводные хребты и впадины не дают «облаков»)
    depth = blur_big(np.minimum(depth, 500).astype(np.float32), 24 * R)
    k = (np.clip(np.sqrt(depth / 420), 0, 1) * st["sea_depth"])[..., None]
    sea_rgb = sea["shallow"] * (1 - k) + sea["deep"] * k
    dist = ndimage.distance_transform_edt(water) / R           # до берега, в пикселях общей карты
    near = np.clip(1 - dist / 16, 0, 1) ** 2
    sea_rgb = sea_rgb * (1 - 0.32 * near[..., None]) + sea["shore"] * 0.32 * near[..., None]
    sea_rgb *= (1 + 0.018 * geo_noise(xs, ys, ref * 40, 3))[..., None]
    sh = int(round(3 * R))
    land_f = (~water).astype(np.float32)
    cast = ndimage.gaussian_filter(np.roll(np.roll(land_f, sh, 0), sh, 1), 2.5 * R)
    sea_rgb *= (1 - 0.2 * cast)[..., None]
    if palette == "satellite":
        # море — слой с рельефом дна, затемнённый в бирюзу; светлая полоса шельфа остаётся из расчёта выше
        bathy = sample_gibs("BlueMarble_ShadedRelief_Bathymetry", lon, lat, zoom_for(degpp))
        # тёмная бирюза: меньше синевы, чуть зелени, приглушённо
        lum = bathy.mean(axis=2, keepdims=True)
        bathy = (bathy * 0.7 + lum * 0.3) * np.array(SEA_TEAL, np.float32)
        sea_rgb = sea_rgb * 0.3 + bathy * 0.7
        # меньше разницы между шельфом и глубиной: ровная бирюза, рельеф дна читается тенями
        sea_rgb = sea_rgb * 0.6 + np.array([27, 68, 80], np.float32) * 0.4

    rgb = np.where(water[..., None], sea_rgb, land)
    # тёмная кромка берега со сглаживанием, толщина в пикселях общей карты
    # на детальном куске кромка уже (растёт с наездом как R^0.25, а не как R): без этого на ×6 — чёрная полоса
    coast = np.clip(1.0 - (dist * R ** 0.75 - 0.5 / R) * 1.1, 0, 1) * water
    rgb *= (1 - st["coast"] * coast)[..., None]

    rgb = rgb[M:M + H, M:M + W]
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    # vec — реки, дороги и железные дороги кит рисует сам вектором поверх картинки (lines_main), в картинку их не кладём
    if "vec" not in feats:
        img = draw_rivers(img, X0, Y0, X1, Y1, W, H, ref / 10, R, st["river"])
    if feats & {"roads", "rail"} and "vec" not in feats:
        img = draw_transport(img, X0, Y0, X1, Y1, W, H, ref / 10, R, st, "roads" in feats, "rail" in feats)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if out.lower().endswith(".webp"):
        # детальный кусок: края плавно прозрачные (9%), чтобы раствориться в общей карте без шва
        ramp = lambda n: (lambda v: v * v * (3 - 2 * v))(np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / max(1.0, 0.09 * n), 0, 1))
        alpha = (ramp(H)[:, None] * ramp(W)[None, :] * 255).astype(np.uint8)
        img = img.convert("RGB")
        img.putalpha(Image.fromarray(alpha))
        img.save(out + ".tmp", "WEBP", quality=88, method=4)
    else:
        img.save(out + ".tmp", "JPEG", quality=90)
    os.replace(out + ".tmp", out)
    # метка «снимок Sentinel-2»: сервер по ней пишет подпись источника (CC BY 4.0) в файл источников ролика — и для готовой карты из кэша
    used = palette == "satellite" and used_s2
    if used:
        open(out + ".s2", "w").close()
    print(json.dumps({"out": out, "zoom": z, "sea_zoom": zd, "palette": palette, "R": round(R, 2), "source": "s2cloudless" if used else ""}))


# ───────────────────────── реки и озёра (Natural Earth 1:10m, public domain) ─────────────────────────
NE = os.path.join(ROOT, ".cache", "ne")
_geo = {}


def load_geo(name):
    if name not in _geo:
        path = os.path.join(NE, f"ne_10m_{name}.geojson")
        _geo[name] = json.load(open(path, encoding="utf-8"))["features"] if os.path.exists(path) else []
    return _geo[name]


def to_px(X0, Y0, X1, Y1, W, H):
    sx, sy = W / (X1 - X0), H / (Y1 - Y0)
    return lambda lo, la: (((lo + 180) * 10 - X0) * sx, ((YMAX - miller(la)) * 10 - Y0) * sy)


def in_box(coords, lo0, la0, lo1, la1):
    return any(lo0 <= c[0] <= lo1 and la0 <= c[1] <= la1 for c in coords)


def vector_layer(X0, Y0, X1, Y1, W, H, name, degpp):
    """Маска полигонов слоя (озёра, суша) в разрешении карты."""
    lo0, lo1 = X0 / 10 - 180, X1 / 10 - 180
    la1, la0 = float(inv_miller(YMAX - Y0 / 10)), float(inv_miller(YMAX - Y1 / 10))
    P = to_px(X0, Y0, X1, Y1, W, H)
    img = Image.new("L", (W, H), 0)
    dr = ImageDraw.Draw(img)
    for f in load_geo(name):
        g = f.get("geometry") or {}
        polys = [g["coordinates"]] if g.get("type") == "Polygon" else g.get("coordinates", []) if g.get("type") == "MultiPolygon" else []
        for poly in polys:
            ring = poly[0]
            rl0, rl1 = min(c[0] for c in ring), max(c[0] for c in ring)
            ra0, ra1 = min(c[1] for c in ring), max(c[1] for c in ring)
            if rl1 < lo0 - 1 or rl0 > lo1 + 1 or ra1 < la0 - 1 or ra0 > la1 + 1:
                continue
            dr.polygon([P(c[0], c[1]) for c in ring], fill=255)
            for hole in poly[1:]:
                dr.polygon([P(c[0], c[1]) for c in hole], fill=0)
    return np.asarray(img) > 0


def draw_rivers(img, X0, Y0, X1, Y1, W, H, degpp, R=1.0, river=((86, 146, 170), (30, 55, 70, 110), 1.0)):
    """degpp — градусов на пиксель ОБЩЕЙ карты (отбор и толщина рек), R — во сколько раз эта картинка детальнее."""
    lo0, lo1 = X0 / 10 - 180, X1 / 10 - 180
    la1, la0 = float(inv_miller(YMAX - Y0 / 10)), float(inv_miller(YMAX - Y1 / 10))
    S = 2  # сглаживание: рисуем в 2× и уменьшаем
    P0 = to_px(X0, Y0, X1, Y1, W, H)
    P = lambda lo, la: tuple(v * S for v in P0(lo, la))
    layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(layer)
    # какие реки показывать: на мелком масштабе только крупные
    # на мелком масштабе — только главные реки (в Месопотамии иначе сетка из каналов)
    max_rank = 3 if degpp > 0.05 else 6 if degpp > 0.012 else 9 if degpp > 0.004 else 12
    base = max(0.9, min(4.5, 0.012 / degpp))
    feats = load_geo("rivers_lake_centerlines") + load_geo("rivers_europe")
    lines = []
    for f in feats:
        p = f.get("properties") or {}
        rank = p.get("scalerank", p.get("min_zoom", 9)) or 9
        if rank > max_rank or "Lake" in str(p.get("featurecla", "")):
            continue  # осевые линии через озёра не рисуем
        g = f.get("geometry") or {}
        parts = [g["coordinates"]] if g.get("type") == "LineString" else g.get("coordinates", []) if g.get("type") == "MultiLineString" else []
        sw = float(p.get("strokeweig") or 0.3)
        for part in parts:
            if len(part) < 2 or not in_box(part, lo0 - 1, la0 - 1, lo1 + 1, la1 + 1):
                continue
            lines.append(([P(c[0], c[1]) for c in part], max(1.0, base * (0.55 + sw * 1.3) * river[2]) * R * S))
    for pts, w in lines:  # тёмная кромка
        dr.line(pts, fill=tuple(river[1]), width=int(w + 2 * S * R), joint="curve")
    for pts, w in lines:
        dr.line(pts, fill=tuple(river[0]) + (255,), width=int(w), joint="curve")
    layer = layer.resize((W, H), Image.LANCZOS)
    base_img = img.convert("RGBA")
    base_img.alpha_composite(layer)
    return base_img.convert("RGB")


# ───────────────────────── дороги и железные дороги (Natural Earth 1:10m, public domain) ─────────────────────────
_lines = {}


def load_lines(name):
    """Линии слоя в компактном виде [(bbox, массив lon/lat, scalerank)], с кэшем в pickle (geojson на 40–50 МБ читается долго)."""
    if name in _lines:
        return _lines[name]
    import pickle
    src = os.path.join(NE, f"ne_10m_{name}.geojson")
    pk = os.path.join(NE, f"ne_10m_{name}.pkl")
    out = []
    if os.path.exists(pk) and (not os.path.exists(src) or os.path.getmtime(pk) >= os.path.getmtime(src)):
        out = pickle.load(open(pk, "rb"))
    elif os.path.exists(src):
        for f in json.load(open(src, encoding="utf-8"))["features"]:
            g = f.get("geometry") or {}
            parts = [g["coordinates"]] if g.get("type") == "LineString" else g.get("coordinates", []) if g.get("type") == "MultiLineString" else []
            rank = (f.get("properties") or {}).get("scalerank") or 10
            for part in parts:
                if len(part) < 2:
                    continue
                a = np.asarray(part, dtype=np.float32)[:, :2]
                out.append(((float(a[:, 0].min()), float(a[:, 1].min()), float(a[:, 0].max()), float(a[:, 1].max())), a, int(rank)))
        pickle.dump(out, open(pk, "wb"))
    _lines[name] = out
    return out


def draw_transport(img, X0, Y0, X1, Y1, W, H, degpp, R, st, roads, rail):
    """Дороги (светлая линия с кромкой) и железные дороги (линия со шпалами). degpp — масштаб ОБЩЕЙ карты."""
    lo0, lo1 = X0 / 10 - 180, X1 / 10 - 180
    la1, la0 = float(inv_miller(YMAX - Y0 / 10)), float(inv_miller(YMAX - Y1 / 10))
    S = 2
    P0 = to_px(X0, Y0, X1, Y1, W, H)
    # на мелком масштабе — только магистрали
    max_rank = 0 if degpp > 0.025 else 4 if degpp > 0.01 else 7 if degpp > 0.004 else 10
    base = max(1.1, min(5.0, 0.014 / degpp)) * R * S
    layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(layer)

    def visible(name):
        res = []
        for (b0, b1, b2, b3), a, rank in load_lines(name):
            if rank > max_rank or b2 < lo0 - 0.5 or b0 > lo1 + 0.5 or b3 < la0 - 0.5 or b1 > la1 + 0.5:
                continue
            pts = [tuple(v * S for v in P0(float(x), float(y))) for x, y in a]
            res.append((pts, rank))
        return res

    if roads:
        col, edge, mul = st["road"]
        rl = visible("roads")
        for pts, rank in rl:
            w = base * mul * (1.0 if rank <= 4 else 0.8 if rank <= 6 else 0.6)
            if edge[3]:
                dr.line(pts, fill=tuple(edge), width=max(1, int(w + 1.6 * S * R)), joint="curve")
        for pts, rank in rl:
            w = base * mul * (1.0 if rank <= 4 else 0.8 if rank <= 6 else 0.6)
            dr.line(pts, fill=tuple(col) + (170,), width=max(1, int(w)), joint="curve")
    if rail:
        col = tuple(st["rail"]) + (255,)
        for pts, rank in visible("railroads"):
            w = max(1.4, base * 0.95)
            dr.line(pts, fill=col, width=max(1, int(w)), joint="curve")
            # шпалы: поперечные чёрточки через равные промежутки (видны только на крупном масштабе)
            gap = w * 3.2
            if gap < 5 * S:
                continue
            acc = 0.0
            for (xa, ya), (xb, yb) in zip(pts[:-1], pts[1:]):
                seg = math.hypot(xb - xa, yb - ya)
                if seg <= 0:
                    continue
                ux, uy = (xb - xa) / seg, (yb - ya) / seg
                d = gap - acc
                while d <= seg:
                    cx, cy = xa + ux * d, ya + uy * d
                    hl = w * 1.5
                    dr.line([(cx - uy * hl, cy + ux * hl), (cx + uy * hl, cy - ux * hl)], fill=col, width=max(1, int(w * 0.45)))
                    d += gap
                acc = seg - (d - gap)
    layer = layer.resize((W, H), Image.LANCZOS)
    base_img = img.convert("RGBA")
    base_img.alpha_composite(layer)
    return base_img.convert("RGB")


# ───────────────────────── линии вектором (реки, берега, дороги, железные дороги) ─────────────────────────
# Кит рисует их SVG поверх картинки рельефа: при любом наезде камеры линии остаются острыми (в картинке они мылились
# между детальными кусками). Отбор и толщины — те же, что у растровых draw_rivers / draw_transport; координаты — в
# единицах проекции (как пути стран в src/kit/maps), толщины — тоже в них (растут с картой, как раньше).

def proj_xy(a):
    """lon/lat (массив N×2) → единицы проекции Миллера."""
    lat = np.clip(a[:, 1], -85, 85)
    m = 1.25 * np.log(np.tan(math.pi / 4 + 0.4 * lat / DEG)) * DEG
    return np.stack([(a[:, 0] + 180) * 10, (YMAX - m) * 10], axis=1)


def rdp(p, tol):
    """Упрощение ломаной (Дуглас — Пекер) до точности tol, без рекурсии."""
    if len(p) < 3:
        return p
    keep = np.zeros(len(p), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = p[i], p[j]
        ab = b - a
        L = math.hypot(ab[0], ab[1])
        seg = p[i + 1:j] - a
        d = np.abs(seg[:, 0] * ab[1] - seg[:, 1] * ab[0]) / L if L > 0 else np.hypot(seg[:, 0], seg[:, 1])
        k = int(np.argmax(d))
        if d[k] > tol:
            keep[i + 1 + k] = True
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return p[keep]


def clip_runs(p, box):
    """Куски ломаной внутри прямоугольника (с соседней точкой снаружи — линия доходит до края)."""
    x0, y0, x1, y1 = box
    inside = (p[:, 0] >= x0) & (p[:, 0] <= x1) & (p[:, 1] >= y0) & (p[:, 1] <= y1)
    if inside.all():
        return [p]
    runs, i, n = [], 0, len(p)
    while i < n:
        if not inside[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and inside[j + 1]:
            j += 1
        a, b = max(0, i - 1), min(n - 1, j + 1)
        if b > a:
            runs.append(p[a:b + 1])
        i = j + 1
    return runs


def path_d(p):
    return "M" + " L".join(f"{x:.4f} {y:.4f}" for x, y in p)


def lines_main(argv):
    """python scripts/terrain.py --lines X0 Y0 X1 Y1 REF PALETTE FEAT OUT.json — линии района для SVG поверх рельефа."""
    X0, Y0, X1, Y1, ref = map(float, argv[:5])
    palette, feats, out = argv[5], set(argv[6].split(",")) - {""}, argv[7]
    lo0, lo1 = X0 / 10 - 180, X1 / 10 - 180
    la1, la0 = float(inv_miller(YMAX - Y0 / 10)), float(inv_miller(YMAX - Y1 / 10))
    if palette == "auto":
        palette = auto_palette((lo0 + lo1) / 2, (la0 + la1) / 2)
    st = style_of(palette)
    degpp = ref / 10
    mx, my = (X1 - X0) * 0.03, (Y1 - Y0) * 0.03
    box = (X0 - mx, Y0 - my, X1 + mx, Y1 + my)
    tol = ref * 0.2  # 0.2 пикселя общей карты: на наезде ×5 — ещё в пределах пикселя экрана
    rgb = lambda c, a=1.0: f"rgba({c[0]},{c[1]},{c[2]},{a:.3f})"

    def runs_of(a):
        return [rdp(r, tol) for r in clip_runs(proj_xy(np.asarray(a, np.float64)[:, :2]), box)]

    res = {"palette": palette}
    # реки — как draw_rivers: отбор по рангу, толщина по весу линии; в единицах проекции = пиксели общей карты × ref
    max_rank = 3 if degpp > 0.05 else 6 if degpp > 0.012 else 9 if degpp > 0.004 else 12
    base = max(0.9, min(4.5, 0.012 / degpp))
    col, edge, mul = st["river"]
    rivers = []
    for f in load_geo("rivers_lake_centerlines") + load_geo("rivers_europe"):
        p = f.get("properties") or {}
        rank = p.get("scalerank", p.get("min_zoom", 9)) or 9
        if rank > max_rank or "Lake" in str(p.get("featurecla", "")):
            continue
        g = f.get("geometry") or {}
        parts = [g["coordinates"]] if g.get("type") == "LineString" else g.get("coordinates", []) if g.get("type") == "MultiLineString" else []
        sw = float(p.get("strokeweig") or 0.3)
        w = max(1.0, base * (0.55 + sw * 1.3) * mul)
        for part in parts:
            if len(part) < 2 or not in_box(part, lo0 - 1, la0 - 1, lo1 + 1, la1 + 1):
                continue
            rivers += [[round(w * ref, 6), path_d(r)] for r in runs_of(part) if len(r) >= 2]
    res["rivers"] = {"color": rgb(col), "edge": rgb(edge[:3], edge[3] / 255), "edgeW": round(2 * ref, 6), "lines": rivers}
    # берег: контуры суши и озёр (тонкая тёмная линия постоянной толщины на экране — её задаёт кит)
    coast = []
    for name in ("land", "lakes"):
        for f in load_geo(name):
            g = f.get("geometry") or {}
            polys = [g["coordinates"]] if g.get("type") == "Polygon" else g.get("coordinates", []) if g.get("type") == "MultiPolygon" else []
            for poly in polys:
                for ring in poly:
                    if len(ring) < 3 or not in_box(ring, lo0 - 0.5, la0 - 0.5, lo1 + 0.5, la1 + 0.5):
                        continue
                    coast += [path_d(r) for r in runs_of(ring) if len(r) >= 2]
    res["coast"] = {"alpha": round(min(0.85, 0.35 + st["coast"]), 3), "lines": coast}
    # дороги и железные дороги — как draw_transport
    tmax = 0 if degpp > 0.025 else 4 if degpp > 0.01 else 7 if degpp > 0.004 else 10
    tbase = max(1.1, min(5.0, 0.014 / degpp))

    def visible(name):
        for (b0, b1, b2, b3), a, rank in load_lines(name):
            if rank > tmax or b2 < lo0 - 0.5 or b0 > lo1 + 0.5 or b3 < la0 - 0.5 or b1 > la1 + 0.5:
                continue
            for r in runs_of(a):
                if len(r) >= 2:
                    yield r, rank

    if "roads" in feats:
        rc, re_, rm = st["road"]
        res["roads"] = {"color": rgb(rc, 170 / 255), "edge": rgb(re_[:3], re_[3] / 255), "edgeW": round(1.6 * ref, 6),
                        "lines": [[round(tbase * rm * (1.0 if k <= 4 else 0.8 if k <= 6 else 0.6) * ref, 6), path_d(r)] for r, k in visible("roads")]}
    if "rail" in feats:
        w = max(1.4, tbase * 0.95)
        res["rail"] = {"color": rgb(st["rail"]), "w": round(w * ref, 6), "lines": [path_d(r) for r, _ in visible("railroads")]}
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(res, fh, separators=(",", ":"))
    os.replace(out + ".tmp", out)
    print(json.dumps({"out": out, "rivers": len(rivers), "coast": len(coast)}))


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--lines":
        lines_main(sys.argv[2:])
    else:
        main()
