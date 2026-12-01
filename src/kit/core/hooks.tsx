// Хуки кадра (единицы, время, безопасная зона) и обход персонажей текстом.
// Часть кита: снаружи всё берётся из ../index (src/kit) — пути импорта для сцен не меняются.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { type Segment } from "../../types";
import { CamCtx, clamp, useTheme } from "./theme";

// ───────────────────────── ПЕРСОНАЖИ В КАДРЕ: ТЕКСТ ИХ ОБХОДИТ ─────────────────────────
// Stage заранее собирает из кода всех персонажей (и окно их кадра); надпись/число проверяет всё время своего показа
// и, если задевает персонажа, сдвигается выше голов или в свободную сторону кадра — один раз, без дёрганья.
export type Box = { x0: number; y0: number; x1: number; y1: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CharBoxFn = (props: any, t: number, W: number) => Box | null;
let CHAR_TYPE: unknown = null;
let CHAR_BOX: CharBoxFn | null = null;
/** Компонент персонажа сообщает, как посчитать занятое им место (stick.tsx). */
export const registerCharacter = (type: unknown, fn: CharBoxFn) => { CHAR_TYPE = type; CHAR_BOX = fn; };
/** Тип компонента <Shot>: его регистрирует сам Shot (core/shot), чтобы обход кадров не импортировал его по кругу. */
let SHOT_TYPE: unknown = null;
export const registerShot = (type: unknown) => { SHOT_TYPE = type; };
type CharEntry = { props: unknown; from: number; to: number };
export const CharsCtx = React.createContext<CharEntry[]>([]);
/** Все персонажи сцены (их пропсы и окно кадра) — чтобы персонаж мог смотреть на другого, передать ему предмет, толкнуть. */
export const useCharacters = () => React.useContext(CharsCtx);
/** Окно текущего кадра (Shot): с какого по какое время он на экране. */
export const ShotWinCtx = React.createContext<{ from: number; to: number } | null>(null);
export const collectChars = (children: React.ReactNode, win: { from: number; to: number }, out: CharEntry[] = []): CharEntry[] => {
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement(c)) return;
    const p = c.props as { from?: number; to?: number; overlap?: number; children?: React.ReactNode };
    if (CHAR_TYPE && c.type === CHAR_TYPE) out.push({ props: c.props, from: win.from, to: win.to });
    else if (c.type === SHOT_TYPE && typeof p.from === "number" && typeof p.to === "number") collectChars(p.children, { from: p.from, to: p.to + (p.overlap ?? 0.5) }, out);
    else if (c.type === React.Fragment) collectChars(p.children, win, out);
  });
  return out;
};
// ───────────────────────── НАДПИСИ В КАДРЕ: ПОЗДНЯЯ ОБХОДИТ РАННЮЮ ─────────────────────────
// Stage заранее собирает надписи сцены (HandText, Plate, Counter, подписи Clip) с их местом и временем показа:
// надпись, которая в коде ниже, не встаёт на ту, что выше и видна в то же время (сдвигается, как от персонажа).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TextBoxFn = (props: any, W: number, H: number) => (Box & { text: string }) | null;
const TEXT_TYPES = new Map<unknown, TextBoxFn>();
/** Компонент с надписью сообщает, как посчитать её место (explain.tsx, clipart.tsx). */
export const registerText = (type: unknown, fn: TextBoxFn) => { TEXT_TYPES.set(type, fn); };
export type TextEntry = { props: unknown; box: Box; text: string; from: number; to: number; shot: number };
export const TextsCtx = React.createContext<TextEntry[]>([]);
export const collectTexts = (children: React.ReactNode, win: { from: number; to: number }, W: number, H: number, out: TextEntry[] = []): TextEntry[] => {
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement(c)) return;
    const p = c.props as { from?: number; to?: number; overlap?: number; at?: number; until?: number; children?: React.ReactNode };
    const fn = TEXT_TYPES.get(c.type);
    if (fn) {
      const b = fn(c.props, W, H);
      const from = Math.max(win.from, p.at ?? win.from), to = Math.min(win.to, p.until != null ? p.until + 0.3 : win.to);
      if (b && to > from) out.push({ props: c.props, box: b, text: b.text, from, to, shot: win.from });
    } else if (c.type === SHOT_TYPE && typeof p.from === "number" && typeof p.to === "number") collectTexts(p.children, { from: p.from, to: p.to + (p.overlap ?? 0.5) }, W, H, out);
    else if (c.type === React.Fragment) collectTexts(p.children, win, W, H, out);
  });
  return out;
};
const overlapArea = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/** Надписи выше по коду в том же кадре (Shot), видимые в то же время, что эта (self — её пропсы), с запасом m. Надписи прошлого кадра не в счёт: при смене кадра их закрывает новый. */
export const useTextsBefore = (self: unknown, t0: number, t1: number, m = 0): TextEntry[] => {
  const texts = React.useContext(TextsCtx);
  const i = self ? texts.findIndex((e) => e.props === self) : -1;
  if (i <= 0) return [];
  const shot = texts[i].shot;
  return texts.slice(0, i).filter((e) => e.shot === shot && e.from < t1 && e.to > t0).map((e) => ({ ...e, box: { x0: e.box.x0 - m, y0: e.box.y0 - m, x1: e.box.x1 + m, y1: e.box.y1 + m } }));
};
export { overlapArea };

/**
 * Сдвиг [dx, dy] и масштаб k для текста — прямоугольника w×h с центром (cx, cy), видимого с at до until (или до конца кадра),
 * чтобы он ни в один момент не наезжал на персонажей и на надписи выше по коду (self — пропсы надписи, по ним она
 * находит себя в списке надписей сцены). Нет места — текст ещё и уменьшается (до 0.6). [0, 0, 1] — места хватает.
 */
export const useAvoid = (cx: number, cy: number, w: number, h: number, at: number, until?: number, on = true, name = "", self?: unknown): [number, number, number] => {
  const clk = useClock();
  const chars = React.useContext(CharsCtx);
  const win = React.useContext(ShotWinCtx);
  const { W, H } = useUnits();
  const wf = win?.from, wt = win?.to;
  const tA = Math.max(at, wf ?? at);
  const tB = Math.max(tA + 0.1, until ?? wt ?? tA + 4);
  const before = useTextsBefore(on ? self : null, tA, tB, H * 0.015);
  const res = React.useMemo((): [number, number, number] => {
    if (!on || ((!CHAR_BOX || !chars.length) && !before.length)) return [0, 0, 1];
    const t0 = Math.max(at, wf ?? at);
    let t1 = until ?? wt ?? t0 + 4;
    if (t1 <= t0) t1 = t0 + 1;
    const n = Math.min(40, Math.max(1, Math.ceil((t1 - t0) / 0.2)));
    const m = H * 0.02;
    const boxes: Box[] = before.map((e) => e.box);
    for (const c of CHAR_BOX ? chars : []) {
      const a = Math.max(t0, c.from), b = Math.min(t1, c.to);
      if (b < a) continue;
      let u: Box | null = null;
      for (let i = 0; i <= n; i++) {
        const bx = CHAR_BOX!(c.props, a + ((b - a) * i) / n, W);
        if (!bx) continue;
        u = u ? { x0: Math.min(u.x0, bx.x0), y0: Math.min(u.y0, bx.y0), x1: Math.max(u.x1, bx.x1), y1: Math.max(u.y1, bx.y1) } : { ...bx };
      }
      if (u && u.x1 > 0 && u.x0 < W) boxes.push({ x0: u.x0 - m, y0: u.y0 - m, x1: u.x1 + m, y1: u.y1 + m });
    }
    if (!boxes.length) return [0, 0, 1];
    const ov = (x: number, y: number, bw: number, bh: number) => boxes.reduce((sum, b) =>
      sum + Math.max(0, Math.min(x + bw / 2, b.x1) - Math.max(x - bw / 2, b.x0)) * Math.max(0, Math.min(y + bh / 2, b.y1) - Math.max(y - bh / 2, b.y0)), 0);
    if (ov(cx, cy, w, h) <= 0) return [0, 0, 1];
    let best: [number, number, number] = [cx, cy, 1], bestS = Infinity;
    for (const k of [1, 0.85, 0.72, 0.6]) {
      const bw = w * k, bh = h * k;
      // запас от краёв — под наезд камеры (punch, медленный наезд), иначе текст у края уезжает за кадр
      const cX = (x: number) => clamp(x, bw / 2 + W * 0.1, W - bw / 2 - W * 0.1);
      const cY = (y: number) => clamp(y, bh / 2 + H * 0.12, H * 0.8 - bh / 2); // и не под субтитры
      const xs = [cx, W * 0.25, W * 0.5, W * 0.75, ...boxes.flatMap((b) => [b.x0 - bw / 2, b.x1 + bw / 2])];
      const ys = [cy, H * 0.18, H * 0.3, ...boxes.map((b) => b.y0 - bh / 2)];
      for (const x of xs) for (const y of ys) {
        const X = cX(x), Y = cY(y);
        // наезд — почти недопустим, уменьшение — заметно, сдвиг — как можно меньше
        const sc = ov(X, Y, bw, bh) * 10 + (1 - k) * W * 0.5 + Math.hypot(X - cx, Y - cy);
        if (sc < bestS) { bestS = sc; best = [X, Y, k]; }
      }
    }
    return [best[0] - cx, best[1] - cy, best[2]];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chars, wf, wt, cx, cy, w, h, at, until, on, W, H, before.map((e) => e.text + e.box.x0 + e.box.y0).join("|")]);
  // текст пришлось заметно уменьшить — сервер передаст ИИ замечание (один раз, в кадре появления)
  if (res[2] < 0.85 && clk.frame === Math.ceil(Math.max(at, wf ?? at) * clk.fps - 1e-6))
    console.warn(`[TEXTFIT] ${Math.max(at, wf ?? at).toFixed(2)}|${Math.round(res[2] * 100)}|${name.replace(/[|\n]/g, " ").slice(0, 40)}`);
  // легла ли всё-таки на другую надпись — проверяет OverlapProbe по настоящим рамкам
  return res;
};

// ───────────────────────── НАДПИСИ ДРУГ НА ДРУГЕ: ПРОВЕРКА ПО НАСТОЯЩИМ РАМКАМ ─────────────────────────
// Любая надпись кита помечает свой элемент текста: {...textTag(текст, группа)}. OverlapProbe (в Stage и FlatStage)
// каждые несколько кадров берёт настоящие рамки помеченных элементов (с поворотом, масштабом, сдвигом), и если
// две надписи одного кадра (Shot) заметно легли друг на друга — пишет «[OVERLAP] время|надпись|на какую» (сервер →
// замечание для ИИ). Клочки одних Words — одна группа, друг с другом не сравниваются.
export const textTag = (text: string, group?: string) => ({ "data-ovl": text.replace(/\s+/g, " ").trim().slice(0, 40), ...(group ? { "data-ovg": group } : {}) });
const OVL_SEEN = new Set<string>();
const OFF_SEEN = new Set<string>();
const OFF_SINCE = new Map<string, { first: number; last: number }>();
const CAM_BORN = new Map<string, number>(); // надпись внутри камеры → кадр, когда её впервые видно
export const OverlapProbe: React.FC<{ every?: number }> = ({ every = 6 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const glide = !!useTheme().camGlide; // «Тактика»: у подписей карты свои проверки (safeFade, [MAPHIDE])
  React.useLayoutEffect(() => {
    if (frame % every !== 0 || typeof document === "undefined") return;
    type El = { el: Element; r: DOMRect; text: string; group: string; shot: Element | null };
    const els: El[] = [];
    for (const el of Array.from(document.querySelectorAll("[data-ovl]"))) {
      const vis = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true;
      const r = el.getBoundingClientRect();
      if (!vis || r.width < 4 || r.height < 4) continue;
      els.push({ el, r, text: el.getAttribute("data-ovl") ?? "", group: el.getAttribute("data-ovg") ?? "", shot: el.closest("[data-shot]") });
    }
    // надпись срезана краем кадра (больше 8 % ширины или высоты за краем) дольше ~0.6 с — «[OFFFRAME] время|надпись».
    // Подписи на картах внутри камеры и мира (CamPath, Space/Land «Плоского») не считаются: они уезжают за край при полёте камеры.
    const VW = window.innerWidth, VH = window.innerHeight;
    const cut = new Set<string>();
    // Внутри камеры (кроме «Тактики») — только первые 0.7 с после появления: надпись, которая ПОЯВИЛАСЬ срезанной или под
    // субтитрами, — ошибка («+10 DAYS» под субтитрами, ролик Ever Given 2026-11-01); уехать потом с камерой ей можно.
    for (const e of els) {
      const inCam = !!e.el.closest("[data-cam],[data-world]");
      if (inCam) {
        if (glide || e.el.closest("[data-world]")) continue;
        if (!CAM_BORN.has(e.text)) CAM_BORN.set(e.text, frame);
        if (frame - CAM_BORN.get(e.text)! > fps * 0.7) continue;
      }
      const outX = Math.max(0, -e.r.left) + Math.max(0, e.r.right - VW), outY = Math.max(0, -e.r.top) + Math.max(0, e.r.bottom - VH);
      const under = inCam && e.r.bottom - VH * SAFE_BOTTOM > e.r.height * 0.3; // заехала под субтитры
      if (outX <= e.r.width * 0.08 && outY <= e.r.height * 0.08 && !under) continue;
      cut.add(e.text);
      const first = OFF_SINCE.get(e.text);
      if (first == null || frame - first.last > every * 2) { OFF_SINCE.set(e.text, { first: frame, last: frame }); continue; }
      first.last = frame;
      if (frame - first.first >= Math.round(fps * (inCam ? 0.3 : 0.6)) && !OFF_SEEN.has(e.text)) {
        OFF_SEEN.add(e.text);
        console.warn(`[OFFFRAME] ${(first.first / fps).toFixed(2)}|${e.text.replace(/\|/g, " ")}`);
      }
    }
    for (const k of [...OFF_SINCE.keys()]) if (!cut.has(k)) OFF_SINCE.delete(k);
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b = els[j];
      if (a.shot !== b.shot || (a.group && a.group === b.group) || a.text === b.text) continue;
      const ix = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), iy = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top));
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if (ix * iy <= small * 0.12) continue;
      const key = [a.text, b.text].sort().join("|");
      if (OVL_SEEN.has(key)) continue;
      OVL_SEEN.add(key);
      console.warn(`[OVERLAP] ${(frame / fps).toFixed(2)}|${b.text.replace(/\|/g, " ")}|${a.text.replace(/\|/g, " ")}`);
    }
  });
  return null;
};

// ───────────────────────── КАДР НА КАРТИНКЕ ─────────────────────────
// Кадр (Shot) с нарисованным фоном (Backdrop, InkScene не белый): надписи на нём — светлые буквы с тёмной обводкой,
// иначе тёмные рукописные буквы сливаются с картинкой. Белый лист — как раньше, тёмные с белой обводкой.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PIC_TYPES = new Map<unknown, (props: any) => boolean>();
/** Компонент фона сообщает, когда он — картинка (scenes.tsx). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const registerPicture = (type: unknown, test: (props: any) => boolean) => { PIC_TYPES.set(type, test); };
export const PictureCtx = React.createContext(false);
/** Есть ли среди детей кадра (и во фрагментах) фон-картинка. */
export const hasPicture = (children: React.ReactNode): boolean => {
  let yes = false;
  React.Children.forEach(children, (c) => {
    if (yes || !React.isValidElement(c)) return;
    const test = PIC_TYPES.get(c.type);
    if (test) yes = test(c.props);
    else if (c.type === React.Fragment) yes = hasPicture((c.props as { children?: React.ReactNode }).children);
  });
  return yes;
};
/** Надпись лежит на картинке (а не на белом листе)? */
export const usePicture = () => React.useContext(PictureCtx);

/** Начала всех <Shot> сцены по порядку — чтобы соседние кадры двигали камеру по-разному. */
export const ShotOrderCtx = React.createContext<number[]>([]);
export const collectShotStarts = (children: React.ReactNode, out: number[] = []): number[] => {
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement(c)) return;
    const p = c.props as { from?: number; children?: React.ReactNode };
    if (c.type === SHOT_TYPE && typeof p.from === "number") out.push(p.from);
    else if (c.type === React.Fragment) collectShotStarts(p.children, out);
  });
  return out;
};
/** Текущая тема (задаётся в <Stage theme="...">). */
// ───────────────────────── ХУКИ ─────────────────────────

/** Размер холста в единицах. W×H — то, в чём вы раскладываете элементы. */
export const useUnits = () => {
  const { width, height } = useVideoConfig();
  const s = Math.min(width, height) / 1080;
  return { s, W: width / s, H: height / s, portrait: height > width };
};

/** Частота «дрожания» (кадров стоп-моушна в секунду). Меньше — спокойнее. */
export const JITTER_RATE = 4;

/** Нижняя граница для текста: ниже (по умолчанию 80% высоты кадра) — зона субтитров. */
export const SAFE_BOTTOM = 0.8;
/**
 * Безопасная раскладка: небольшой элемент, лежащий прямо на кадре (не внутри камеры-мира), не вылезает за края
 * (поля 2.5% ширины) и не заезжает в полосу субтитров. w,h — размер (или оценка). free — отключить.
 * Внутри Camera/CamPath элементы стоят в мире и могут быть за кадром намеренно — их не трогаем.
 */
/** true — элемент вложен в другой Item (координаты внутри родителя): удерживать в кадре не нужно. */
export const NestCtx = React.createContext(false);
/**
 * Наезд камеры кадра (Shot): во сколько раз и вокруг какой точки сцена вырастет к концу кадра
 * (медленный наезд «над столом» × резкие наезды punch). Безопасная зона считается с запасом на него —
 * иначе подписи у нижнего края после наезда съезжают под субтитры.
 */
export type ShotZoom = { scale: number; fx: number; fy: number };
export const ShotZoomCtx = React.createContext<ShotZoom | null>(null);
/**
 * Границы безопасной зоны в координатах сцены (с учётом наезда камеры кадра). Запас на наезд — только небольшим
 * элементам (подписи, ярлыки, мелкие вырезки, h ≤ 0.45 H): крупное окно или лист, сдвинутые ради него, налезли бы
 * на подписи, которые ИИ поставил вокруг них.
 */
export const useSafeLimits = (h = 0) => {
  const { W, H } = useUnits();
  const z = React.useContext(ShotZoomCtx);
  const m = W * 0.025;
  if (!z || z.scale <= 1.001 || h > H * 0.45) return { x0: m, x1: W - m, y0: m, y1: H * SAFE_BOTTOM };
  const inv = (p: number, f: number) => f + (p - f) / z.scale;
  return { x0: inv(m, z.fx), x1: inv(W - m, z.fx), y0: inv(m, z.fy), y1: inv(H * SAFE_BOTTOM, z.fy) };
};
/** Вертикальный кадр (шортсы 9:16): широкий компонент (терминал, браузер, сеть, поток денег, нейросеть; плата Circuit — фон, ей можно за края) не шире 92% кадра —
 *  ужимается с сохранением пропорций; в 16:9 и 1:1 — как задано. */
export const useFitW = (w: number, h: number): [number, number] => {
  const { W, portrait } = useUnits();
  const max = W * 0.92;
  return portrait && w > max ? [max, (h * max) / w] : [w, h];
};
export const useSafeBox = (x: number, y: number, w?: number, h?: number, free?: boolean): [number, number] => {
  const { W, H } = useUnits();
  const cam = React.useContext(CamCtx);
  const nested = React.useContext(NestCtx);
  const L = useSafeLimits(h ?? 0);
  if (free || nested || cam.world || !(w && h && w > 0 && h > 0) || w > W * 0.9 || h > H * 0.75) return [x, y];
  const ww = w * 1.06, hh = h * 1.06; // запас на наклон
  return [clamp(x, L.x0 + ww / 2, Math.max(L.x0 + ww / 2, L.x1 - ww / 2)), clamp(y, L.y0 + hh / 2, Math.max(L.y0 + hh / 2, L.y1 - hh / 2))];
};
/** Поднимает y так, чтобы блок высотой hEst не заезжал в зону субтитров (с учётом наезда камеры). free — отключить. */
export const useSafeY = (y: number, hEst: number, free?: boolean) => {
  const cam = React.useContext(CamCtx);
  const nested = React.useContext(NestCtx);
  const L = useSafeLimits(hEst);
  return free || nested || cam.world ? y : Math.min(y, L.y1 - hEst / 2);
};

/** Время: t — секунды, st — «покадровое» время (стоп-моушн ~10 раз/сек), tick — номер шага. */
export const useClock = (stopRate = 10) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const step = Math.max(1, Math.round(fps / stopRate));
  const tick = Math.floor(frame / step);
  // медленный «дрожащий» такт для краёв бумаги, покачивания и зерна (по умолчанию 4 раза/сек)
  const jstep = Math.max(1, Math.round(fps / JITTER_RATE));
  const jtick = Math.floor(frame / jstep);
  return { frame, fps, t: frame / fps, tick, st: (tick * step) / fps, jtick, jst: (jtick * jstep) / fps };
};

/** Покачивание в градусах (стоп-моушн). */
export const useWiggle = (amp = 2, speed = 1, phase = 0) => {
  const { jst } = useClock();
  return Math.sin(jst * 2.4 * speed + phase) * amp * 0.6;
};

/** Активная сцена (абзац) в текущий момент: индекс, сегмент, локальное время и прогресс 0..1. */
export const useActive = (segments: Segment[]) => {
  const { t } = useClock();
  let index = 0;
  segments.forEach((sg, i) => {
    if (t >= sg.start) index = i;
  });
  const seg = segments[index];
  return {
    index,
    seg,
    local: seg ? t - seg.start : 0,
    progress: seg ? clamp((t - seg.start) / Math.max(0.01, seg.end - seg.start), 0, 1) : 0,
  };
};
