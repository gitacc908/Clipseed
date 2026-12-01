// Стиль «Тактика» — общее: шрифты, цвета, useView, подписи с обводкой, геометрия линий (сглаживание, равномерная выборка).
import React from "react";
import { getInputProps, useCurrentFrame, useVideoConfig } from "remotion";
import { CamCtx, markLive, markScreen, markedHeavy, measureText, useUnits } from "../index";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const CINZEL = "'Cinzel','Constantia',Georgia,serif";
export const ATLAS_FONT = "'Almendra SC','Cinzel',Georgia,serif";
export const SERIF = "'Constantia',Georgia,'Times New Roman',serif";
export const BONE = "#EDE6D6";
export const GOLD = "#C9A45C";
export const RED = "#B3261E";
/**
 * Цвета сторон: side="red" | "blue" | … у области, зоны, стрелки и линии фронта — те же имена, что side у фишек
 * (units.tsx). В ролике MacArthur (2026-10-31) цвета задавались вручную: Северная Корея то красная, то фиолетовая —
 * цвет переставал значить сторону. AREA — заливки (не темнее порога: на светлой карте «умножение» даёт черноту),
 * LINE — стрелки и линии фронта. Незнакомое имя — само как цвет ("#…").
 */
export const SIDE_AREA: Record<string, string> = { red: "#A9150D", blue: "#2E6E9E", gray: "#7A7C80", green: "#56703A", black: "#4A4740", tan: "#B08A55", white: "#E2DCCD", orange: "#E57133" };
export const SIDE_LINE: Record<string, string> = { red: "#C23A2B", blue: "#2E6E9E", gray: "#6E7074", green: "#4F6B30", black: "#2E2B26", tan: "#9A7A4E", white: "#EDE7DA", orange: "#D9832E" };
export const sideColor = (table: Record<string, string>, side: string | undefined, color: string | undefined, fallback: string) =>
  side ? (table[side] ?? side) : (color ?? fallback);
/** Не темнее порога по светлоте HSL (0..1): «#0A4856» на светлой карте — почти чёрное пятно, войска на нём не видны. */
export const notDark = (color: string, minL = 0.3) => {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const l = (Math.max(...c) + Math.min(...c)) / 2;
  if (l >= minL) return color;
  // светлее к белому, пока светлота не дойдёт до порога (тон сохраняется)
  const k = (minL - l) / (1 - l);
  return "#" + c.map((v) => Math.round((v + (1 - v) * k) * 255).toString(16).padStart(2, "0")).join("");
};
export const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
export const fadeIn = (t: number, at: number, d = 0.4) => clamp((t - at) / d, 0, 1);

/**
 * Экранный масштаб для знаков на карте: внутри CamPath знак растёт и уменьшается вместе с картой, но на экране
 * остаётся в пределах [lo, hi] пикселей — на общем плане не исчезает, на крупном не закрывает полкадра.
 * screen(x, y) — где точка мира окажется на экране (чтобы подписи уходили из зоны субтитров).
 */
const LIVE_KIND: Record<string, string> = { pl: "подпись", ct: "подпись", tl: "подпись", cl: "город", un: "войско", sp: "плашка", qn: "цитата", pf: "портрет" };
export const useView = () => {
  const cam = React.useContext(CamCtx);
  const { W, H } = useUnits();
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const zoom = cam.zoom ?? 1;
  return {
    zoom, W, H,
    fit: (size: number, lo: number, hi: number) => clamp(size * zoom, lo, hi) / zoom,
    screen: (x: number, y: number): [number, number] =>
      cam.cx == null ? [x, y] : [W / 2 + (x - cam.cx) * zoom, H / 2 + (y - (cam.cy ?? 0)) * zoom],
    /**
     * Отметить место блока w×h (единицы мира) с центром x,y: выноски обходят подписи, а выноска (heavy), легшая
     * на чужое место, даёт [CLUTTER] — сервер соберёт такие строки в замечание для ИИ («кадр перегружен»).
     */
    mark: (key: string, x: number, y: number, w: number, h: number, heavy = false) => {
      const sx = cam.cx == null ? x : W / 2 + (x - cam.cx) * zoom, sy = cam.cy == null ? y : H / 2 + (y - cam.cy) * zoom;
      const hits = markScreen(key, { x: sx, y: sy, w: w * zoom, h: h * zoom, heavy });
      if (heavy && hits.length) console.warn(`[CLUTTER] ${(frame / fps).toFixed(1)}|${key}|${hits.join("^")}`);
      // мелкое (войско, подпись) легло на выноску, отмеченную раньше в этом кадре, — та же беда с другой стороны
      if (!heavy) for (const h of hits) if (markedHeavy(h)) console.warn(`[CLUTTER] ${(frame / fps).toFixed(1)}|${h}|${key}`);
      // в кадре (выше субтитров) — живой элемент для проверки пустых кадров; точка города — та же подпись,
      // фишки одного вида и подписи — один элемент (строй из пяти пехот — не пять)
      if (key.startsWith("cd:") || sx < 0 || sx > W || sy < 0 || sy > H * CAPTION_TOP) return;
      const p = key.split(":");
      markLive(p[0] === "un" ? `un:${p[1]}` : key, `${LIVE_KIND[p[0]] ?? "элемент"} «${p[0] === "un" ? p[1] : p.slice(1, -1).join(":")}»`);
    },
    /**
     * Подпись приколота к карте и не двигается (иначе прыгает при полёте камеры) — у края кадра и над субтитрами она
     * плавно гаснет, а не срезается: блок w×h (единицы мира) с центром x,y. 1 — целиком в безопасной части кадра
     * (поля 2 %, низ — выше CAPTION_TOP), 0 — край подписи дошёл до края кадра (низ — до верха плашки субтитров).
     * Раньше подписи стояли срезанными («ADMIRALTY ISLA», «NORT KORE») и уходили под субтитры (ролик MacArthur, 2026-10-31).
     */
    safeFade: (x: number, y: number, w: number, h: number) => {
      const sx = cam.cx == null ? x : W / 2 + (x - cam.cx) * zoom, sy = cam.cy == null ? y : H / 2 + (y - cam.cy) * zoom;
      const bw = w * zoom, bh = h * zoom, m = W * 0.02;
      const side = Math.max(m - (sx - bw / 2), sx + bw / 2 - (W - m), m - (sy - bh / 2));
      const bottom = sy + bh / 2 - H * CAPTION_TOP;
      return clamp(Math.min(1 - side / m, 1 - bottom / (H * 0.045)), 0, 1);
    },
    /** Удержать блок w×h (единицы мира) в кадре: поля 3%, низ — выше субтитров. Возвращает поправленные x,y мира. */
    keep: (x: number, y: number, w: number, h: number): [number, number] => {
      const sx = cam.cx == null ? x : W / 2 + (x - cam.cx) * zoom, sy = cam.cy == null ? y : H / 2 + (y - cam.cy) * zoom;
      const hw = (w * zoom) / 2, hh = (h * zoom) / 2, m = W * 0.03;
      const nx = hw * 2 > W - 2 * m ? W / 2 : clamp(sx, m + hw, W - m - hw);
      // левый верхний угол занят биркой с датой (DateTag) — блоки слева не заходят выше неё;
      // граница плавная (переход на 8% ширины кадра), иначе при полёте камеры блок перескакивает
      const top = m + (H * 0.17 - m) * clamp((W * 0.4 - (nx - hw)) / (W * 0.08), 0, 1);
      const ny = hh * 2 > H * CAPTION_TOP - top ? H / 2 : clamp(sy, top + hh, H * CAPTION_TOP - hh);
      return [x + (nx - sx) / zoom, y + (ny - sy) / zoom];
    },
  };
};
/**
 * Знак приколот к точке карты, а размер на экране постоянный: внутри обёртки — обычные пиксели кадра.
 * Вёрстка внутри не меняется от кадра к кадру — буквы и фото не дрожат при наезде камеры.
 */
/**
 * Подпись карты погашена у края кадра или над субтитрами (safeFade) сразу после появления дольше 1 с — ИИ поставил её
 * туда, где её не видно: «[MAPHIDE] время|текст» → замечание навести камеру (server/notes.js). Пролёт камеры потом,
 * когда подпись уже показана, не считается — уехать за край при полёте нормально.
 */
const HIDDEN_SINCE = new Map<string, number>(), HIDDEN_SEEN = new Set<string>();
export const noteHidden = (text: string, at: number, t: number, vis: number) => {
  if (t < at || t > at + 2) return;
  const key = `${text}@${at}`;
  if (vis >= 0.5) { HIDDEN_SINCE.delete(key); return; }
  const since = HIDDEN_SINCE.get(key) ?? t;
  HIDDEN_SINCE.set(key, since);
  if (t - since >= 1 && !HIDDEN_SEEN.has(key)) {
    HIDDEN_SEEN.add(key);
    console.warn(`[MAPHIDE] ${at.toFixed(2)}|${text.replace(/[|\n]/g, " ")}`);
  }
};
export const unzoom = (zoom: number, extra = ""): React.CSSProperties => ({ transform: `scale(${1 / zoom})${extra}`, transformOrigin: "0 0" });
/** Множитель толщины линий карты (берег, границы, обводки областей) внутри камеры. vectorEffect="non-scaling-stroke"
 *  не видит CSS-наезд камеры — без поправки линия в 1.6 px на ×6 становится чёрной полосой в 10 px.
 *  С поправкой на экране она толстеет медленно (как zoom^0.25): на ×6 — в 1.6 раза. */
export const lineK = (zoom: number) => Math.pow(Math.max(0.2, zoom), -0.75);
export const CAPTION_TOP = 0.83; // ниже этой доли высоты кадра — субтитры (их центр — 0.91, theme capY)
/** Ширина строки (единицы мира): замер по шрифту + разрядка. Меряем в 100 px и масштабируем — меньше записей в кэше. */
export const textW = (text: string, family: string, weight: number, size: number, spacing = 0) =>
  (measureText(text, family, weight, 100) * size) / 100 + spacing * text.length;
/**
 * Текст в плашку шириной до maxW: сколько строк (до maxLines) и какой кегль, чтобы ничего не вылезло за рамку.
 * w — ширина самой длинной строки. Запас 6 %: курсив и запасной шрифт для кириллицы (у Cinzel её нет) шире замера.
 */
export const fitText = (text: string, family: string, weight: number, fs: number, maxW: number, maxLines = 1, spacing = 0) => {
  const one = textW(text, family, weight, fs, spacing) * 1.06;
  if (one <= maxW) return { fs, lines: 1, w: one };
  const lines = Math.min(maxLines, Math.ceil(one / maxW));
  // при переносе строки рвутся по словам — берём 85 % заполнения строки
  const k = Math.min(1, (maxW * lines * (lines > 1 ? 0.85 : 1)) / one);
  return { fs: fs * k, lines, w: lines > 1 ? maxW : one * k };
};
/**
 * Слои на карте (снизу вверх): рельеф и заливки → линии и стрелки → подписи мест и стран (31–32) → войска и флаги (40) →
 * города (41: название не закрывают строй и корабли) → командиры и рамки (42) → плашки с цифрами и цитаты (50).
 */
export const Z_UNITS = 40;
/**
 * Подпись читается на любой подложке — светлой суше, снегу, бирюзовом море: толстая тёмная обводка букв
 * + мягкий тёмный ореол вокруг слова (как у Tactical Genius). size — кегль подписи.
 */
export const LABEL_SHADOW = (size: number) =>
  `${OUTLINE(size * 0.065)}, 0 0 ${(size * 0.32).toFixed(2)}px rgba(10,8,6,0.7), 0 0 ${(size * 0.12).toFixed(2)}px rgba(10,8,6,0.8), 0 ${(size * 0.05).toFixed(2)}px ${(size * 0.08).toFixed(2)}px rgba(0,0,0,0.6)`;
/** Чёткая тёмная обводка букв (8 теней). */
const OUTLINE = (r: number, c = "rgba(20,16,12,0.85)") => {
  const d = Math.max(0.01, r);
  return [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, y]) => `${(x * d).toFixed(2)}px ${(y * d).toFixed(2)}px 0 ${c}`).join(", ");
};


// ── геометрия линий (сглаживание и равномерная выборка) ──
export type Pt = [number, number];
export const catmull = (pts: Pt[], per = 14): Pt[] => {
  if (pts.length < 3) return pts.length === 2 ? Array.from({ length: per + 1 }, (_, i) => [pts[0][0] + (pts[1][0] - pts[0][0]) * (i / per), pts[0][1] + (pts[1][1] - pts[0][1]) * (i / per)] as Pt) : pts;
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
export const cumLen = (pts: Pt[]) => {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return L;
};
/** Точка на ломаной по длине s. */
export const pointAt = (pts: Pt[], L: number[], s: number): Pt => {
  s = clamp(s, 0, L[L.length - 1]);
  let k = 1;
  while (k < L.length - 1 && L[k] < s) k++;
  const u = (s - L[k - 1]) / Math.max(1e-6, L[k] - L[k - 1]);
  return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * u, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * u];
};
export const resample = (pts: Pt[], n: number): Pt[] => {
  const sm = catmull(pts), L = cumLen(sm);
  return Array.from({ length: n }, (_, i) => pointAt(sm, L, (i / (n - 1)) * L[L.length - 1]));
};
