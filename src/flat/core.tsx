// «Плоский» стиль (наука и космос) — основа: палитра, время и плавности, сцена FlatStage с камерой по ключам,
// мир Space (небо, звёзды с параллаксом, мир под камерой), затемнение в начале и конце.
// Координаты — в единицах кадра 1080p (короткая сторона = 1080): 16:9 → 1920×1080, 9:16 → 1080×1920;
// сцена сама масштабируется под 720p / 4K.
import React from "react";
import { AbsoluteFill, Easing, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { sfx, shotMark } from "../kit/sfx";
import { OverlapProbe } from "../kit/core/hooks";

/** Часы для меток звука и планов ([SFX], [SHOT] в логе рендера): кадр и fps. */
export const useClk = () => ({ frame: useCurrentFrame(), fps: useVideoConfig().fps });
export { sfx };

/** Конец текущего куска Cut (секунды от начала видео); вне Cut — бесконечность. */
export const CutEndCtx = React.createContext(Infinity);
/** Картинка или надпись появилась меньше чем за 1.5 с до склейки — зритель её не успевает увидеть: метка [LATE] в лог. */
export const useLateMark = (at: number, name: string) => {
  const end = React.useContext(CutEndCtx), clk = useClk();
  if (Number.isFinite(at) && end - at < 1.5 && clk.frame === Math.ceil(at * clk.fps - 1e-6))
    console.warn(`[LATE] ${at.toFixed(2)}|${Math.max(0, end - at).toFixed(2)}|${name}`);
};

export const FLAT = {
  bg0: "#0A0F2E", bg1: "#1B2363", nebula1: "#7B5CFF", nebula2: "#F15BB5",
  ink: "#070B24", text: "#F7F3E8", dim: "#B4BEF0",
  sun: "#FFC94A", sun2: "#FF8A3D", hot: "#FF5E5B",
  teal: "#2EC4B6", cyan: "#4CC9F0", violet: "#7B5CFF", pink: "#F15BB5",
  ocean: "#2F7DE1", ocean2: "#1F5FC0", land: "#3CCB7F", land2: "#2AA866", ice: "#E4F6FF",
  rock: "#B9A893", rock2: "#8C7B68", moon: "#C9CDE0", moon2: "#9AA0BC",
  mars: "#E2603F", mars2: "#B8432B", lava: "#3A1F2B", lava2: "#FF7A2E",
};
export const FONT = "Bahnschrift, 'Segoe UI', Arial, sans-serif";
/** Кадр прототипа 16:9 (FlatPilot); в студии размер кадра — useWH(). */
export const W = 1920, H = 1080;

/** Размер кадра в единицах (короткая сторона = 1080) и масштаб к пикселям. */
export const useWH = () => {
  const { width, height } = useVideoConfig();
  const s = Math.min(width, height) / 1080;
  return { W: width / s, H: height / s, s, portrait: height > width };
};

/** Время в секундах. */
export const useT = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

export const ease = Easing.bezier(0.65, 0, 0.35, 1);
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const easeIn = Easing.bezier(0.7, 0, 0.84, 0);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Доля пройденного отрезка [a, b] (0..1) с плавностью. */
export const span = (t: number, a: number, b: number, e: (x: number) => number = ease) => e(clamp01((t - a) / (b - a)));

/** Ключи анимации: значение в момент t плавно переходит к следующему ключу. */
export type Key = { t: number; v: number; e?: (x: number) => number };
export const track = (t: number, keys: Key[]) => {
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (t <= b.t) return a.v + (b.v - a.v) * (b.e ?? ease)((t - a.t) / (b.t - a.t));
  }
  return keys[keys.length - 1].v;
};

/** Пружина с перелётом: 0 до момента at, затем 0 → 1 с отскоком. */
export const usePop = (at: number, damping = 10, stiffness = 160) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fr = f - Math.round(at * fps);
  return fr < 0 ? 0 : spring({ frame: fr, fps, config: { damping, stiffness, mass: 0.7 } });
};

export const useUid = (p: string) => p + React.useId().replace(/[^a-zA-Z0-9]/g, "");

/** Камера над «миром»: точка (x, y) мира в центре кадра, z — увеличение. */
export type Cam = { x: number; y: number; z: number };

/**
 * Ключ камеры для FlatStage: к моменту t камера смотрит в точку (x, y) мира с увеличением z.
 * Между ключами — плавный перелёт (e: "ease" | "out" — быстро и мягкая посадка | "in" — разгон | "linear").
 * Поставь ключ дважды (тот же кадр в t1 и t2) — камера постоит.
 */
export type CamKey = { t: number; x: number; y: number; z?: number; e?: "ease" | "out" | "in" | "linear" };
const EASES = { ease, out: easeOut, in: easeIn, linear: (x: number) => x };

/** Камера в момент t по ключам + живое покачивание (sway — размах в единицах, 0 — без него). */
export const camAt = (t: number, keys: CamKey[], sway = 6): Cam => {
  const ks = [...keys].sort((a, b) => a.t - b.t);
  // ключ без z — увеличение прошлого ключа (первый — 1)
  let last = 1;
  const zs = ks.map((k) => (last = k.z ?? last));
  const tr = (v: (k: CamKey, i: number) => number) => track(t, ks.map((k, i) => ({ t: k.t, v: v(k, i), e: EASES[k.e ?? "ease"] })));
  return { x: tr((k) => k.x) + Math.sin(t * 0.7) * sway, y: tr((k) => k.y) + Math.cos(t * 0.53) * sway * 0.85, z: tr((_, i) => zs[i]) };
};

/** Тряска камеры для FlatStage: в момент at, power — размах на экране (единиц, ~24), dur — сколько затухает (с). */
export type Shake = { at: number; power?: number; dur?: number };

type StageCtxT = { cam: Cam; t: number; W: number; H: number };
const StageCtx = React.createContext<StageCtxT | null>(null);
/** Камера и время текущей сцены (внутри FlatStage). */
export const useStage = (): StageCtxT => {
  const c = React.useContext(StageCtx);
  const t = useT();
  const { W: w, H: h } = useWH();
  return c ?? { cam: { x: w / 2, y: h / 2, z: 1 }, t, W: w, H: h };
};

/** Точка мира (x, y) → точка экрана при текущей камере. */
export const toScreen = (cam: Cam, x: number, y: number, w = W, h = H): [number, number] =>
  [w / 2 + (x - cam.x) * cam.z, h / 2 + (y - cam.y) * cam.z];

/**
 * Сцена плоского стиля: камера по ключам cam, тёмный космос, виньетка, затемнение в начале и в конце (fade, сек).
 * Внутри: <Space> — мир под камерой (планеты, звёзды…), рядом — экранные надписи (Pop, Pill, Counter, Timeline).
 */
export const FlatStage: React.FC<React.PropsWithChildren<{ cam: CamKey[]; sway?: number; fade?: number; end?: number; shake?: Shake[] }>> = ({ cam, sway = 6, fade = 0.45, end, shake = [], children }) => {
  const t = useT();
  const { W: w, H: h, s } = useWH();
  const { durationInFrames, fps } = useVideoConfig();
  const T = end ?? durationInFrames / fps;
  const keys = cam.length ? cam : [{ t: 0, x: w / 2, y: h / 2, z: 1 }];
  const c = camAt(t, keys, sway);
  // планы камеры → метки [SHOT] (кадр из каждого плана в контактный лист) и вжух на больших перелётах
  const clk = useClk();
  const ks = [...keys].sort((a, b) => a.t - b.t);
  let lastZ = 1;
  const zs = ks.map((k) => (lastZ = k.z ?? lastZ));
  ks.forEach((k, i) => {
    if (i === 0) return shotMark(clk, Math.max(0, k.t));
    const p = ks[i - 1];
    const move = Math.hypot(k.x - p.x, k.y - p.y) * Math.min(zs[i], zs[i - 1]) / h + Math.abs(Math.log(zs[i] / zs[i - 1]));
    if (move < 0.15) return; // стоит (hold) или чуть сдвинулась
    shotMark(clk, k.t);
    if (move > 0.6 && k.t - p.t > 0.25) sfx(clk, "whoosh_soft", p.t + 0.05, Math.min(0.9, 0.35 + move * 0.2));
  });
  // тряска: затухающее дрожание кадра после удара (power — размах на экране, единиц)
  for (const sh of shake) {
    const k = (t - sh.at) / (sh.dur ?? 0.8);
    if (k < 0 || k > 1) continue;
    const a = (sh.power ?? 24) * (1 - k) ** 2;
    c.x += (a * Math.sin(t * 53 + sh.at)) / c.z;
    c.y += (a * Math.cos(t * 47 + sh.at)) / c.z;
  }
  const op = fade > 0 ? span(t, 0, fade) * (1 - span(t, T - fade - 0.15, T - 0.15)) : 1;
  return (
    <AbsoluteFill style={{ background: FLAT.bg0, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${s})`, transformOrigin: "0 0" }}>
        <StageCtx.Provider value={{ cam: c, t, W: w, H: h }}>{children}</StageCtx.Provider>
        <OverlapProbe />
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(3,4,20,0.55) 100%)" }} />
        <div style={{ position: "absolute", inset: 0, background: "#03041A", opacity: 1 - op }} />
      </div>
    </AbsoluteFill>
  );
};

/**
 * Мир под камерой: небо и звёзды (stars — яркость, 0 — без звёзд), внутри — объекты в координатах мира.
 * opacity — для перехода между космосом и поверхностью (<Land>) по span на слове.
 */
export const Space: React.FC<React.PropsWithChildren<{ stars?: number; sky?: boolean; opacity?: number }>> = ({ stars = 1, sky = true, opacity = 1, children }) => {
  const { cam, t, W: w, H: h } = useStage();
  if (opacity <= 0.001) return null;
  return (
    <svg data-world="1" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0, opacity }}>
      {sky && <Sky cam={cam} t={t} />}
      {stars > 0 && <Stars cam={cam} t={t} dim={stars} />}
      <World cam={cam}>{children}</World>
    </svg>
  );
};

export const World: React.FC<React.PropsWithChildren<{ cam: Cam }>> = ({ cam, children }) => {
  const { W: w, H: h } = useWH();
  return <g transform={`translate(${w / 2} ${h / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>{children}</g>;
};

/** Небо: глубокий градиент, туманности (медленный параллакс) и виньетка. */
export const Sky: React.FC<{ cam: Cam; t: number }> = ({ cam, t }) => {
  const id = useUid("sky");
  const { W: w, H: h } = useWH();
  const px = -cam.x * 0.04, py = -cam.y * 0.04;
  return (
    <>
      <defs>
        <radialGradient id={`${id}b`} cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor={FLAT.bg1} />
          <stop offset="100%" stopColor={FLAT.bg0} />
        </radialGradient>
        {[FLAT.nebula1, FLAT.nebula2, FLAT.cyan].map((c, i) => (
          <radialGradient key={i} id={`${id}n${i}`}>
            <stop offset="0%" stopColor={c} stopOpacity={1} />
            <stop offset="100%" stopColor={c} stopOpacity={0} />
          </radialGradient>
        ))}
      </defs>
      <rect width={w} height={h} fill={`url(#${id}b)`} />
      <g transform={`translate(${px} ${py})`}>
        <ellipse cx={w * 0.22 + Math.sin(t * 0.2) * 30} cy={h * 0.3} rx={760} ry={380} fill={`url(#${id}n0)`} opacity={0.3} />
        <ellipse cx={w * 0.82} cy={h * 0.78 + Math.cos(t * 0.17) * 25} rx={700} ry={340} fill={`url(#${id}n1)`} opacity={0.22} />
        <ellipse cx={w * 0.6} cy={h * 0.12} rx={520} ry={220} fill={`url(#${id}n2)`} opacity={0.14} />
      </g>
    </>
  );
};

/** Звёзды тремя слоями: дальние почти неподвижны, ближние сильнее смещаются за камерой и мерцают. */
export const Stars: React.FC<{ cam: Cam; t: number; dim?: number }> = ({ cam, t, dim = 1 }) => {
  const { W: w, H: h } = useWH();
  const layers = [
    { n: 140, depth: 0.03, size: 1.6, op: 0.55 },
    { n: 70, depth: 0.09, size: 2.6, op: 0.8 },
    { n: 22, depth: 0.2, size: 4.2, op: 1 },
  ];
  const WW = w * 1.4, HH = h * 1.4;
  const mod = (a: number, m: number) => ((a % m) + m) % m;
  return (
    <g>
      {layers.map((L, li) =>
        Array.from({ length: L.n }, (_, i) => {
          const s = `${li}-${i}`;
          const x = mod(random(`sx${s}`) * WW - cam.x * L.depth * cam.z, WW) - (WW - w) / 2;
          const y = mod(random(`sy${s}`) * HH - cam.y * L.depth * cam.z, HH) - (HH - h) / 2;
          const tw = 0.55 + 0.45 * Math.sin(t * (1.2 + random(`sp${s}`) * 2.5) + random(`ph${s}`) * 6.28);
          const r = L.size * (0.6 + random(`sr${s}`) * 0.8) * (1 + (cam.z - 1) * L.depth * 2);
          const big = li === 2 && i % 3 === 0;
          const col = random(`sc${s}`) < 0.18 ? "#FFE7A8" : random(`sc${s}`) < 0.3 ? "#BFE6FF" : "#FFFFFF";
          return big ? (
            <path key={s} transform={`translate(${x} ${y}) scale(${r * 1.4 * (0.8 + 0.3 * tw)})`} d="M0,-4 L0.9,-0.9 L4,0 L0.9,0.9 L0,4 L-0.9,0.9 L-4,0 L-0.9,-0.9 Z" fill={col} opacity={L.op * tw * dim} />
          ) : (
            <circle key={s} cx={x} cy={y} r={r} fill={col} opacity={L.op * tw * dim} />
          );
        }),
      )}
    </g>
  );
};

/** Угол на источник света: из точки (x, y) на точку (sx, sy) — для light у планет. */
export const lightFrom = (x: number, y: number, sx: number, sy: number) => Math.atan2(sy - y, sx - x);
