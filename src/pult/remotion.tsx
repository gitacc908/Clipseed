// Пульт рендера: своя замена того, что кит берёт из "remotion" (при сборке страницы "remotion" → этот файл,
// server/pult/build.js). Код Remotion не используется — всё написано заново по смыслу функций; числа spring и random
// сверены с Remotion, кадры всех стилей совпадают покадрово. Кадр задаёт страница пульта (page.tsx).
import React from "react";

// ---------- кадр и настройки ролика ----------
export type VideoConfig = { fps: number; width: number; height: number; durationInFrames: number; id: string; defaultProps: Record<string, unknown>; props: Record<string, unknown> };
const FrameCtx = React.createContext(0);
const ConfigCtx = React.createContext<VideoConfig | null>(null);

export const PultProvider: React.FC<{ frame: number; config: VideoConfig; children: React.ReactNode }> = ({ frame, config, children }) => (
  <ConfigCtx.Provider value={config}>
    <FrameCtx.Provider value={frame}>{children}</FrameCtx.Provider>
  </ConfigCtx.Provider>
);

export const useCurrentFrame = () => React.useContext(FrameCtx);
export const useVideoConfig = (): VideoConfig => {
  const c = React.useContext(ConfigCtx);
  if (!c) throw new Error("useVideoConfig вне ролика");
  return c;
};
export const getInputProps = () => ((globalThis as { __PULT_PROPS?: Record<string, unknown> }).__PULT_PROPS ?? {});
export const staticFile = (p: string) => `public/${p.replace(/^\/+/, "")}`;

// ---------- ожидание (шрифты, данные с сервера) ----------
const pending = new Map<number, string>();
let nextHandle = 1;
let waiters: (() => void)[] = [];
let failure: Error | null = null;
export const delayRender = (label = "", _opts?: { timeoutInMilliseconds?: number }) => {
  const h = nextHandle++;
  pending.set(h, label);
  return h;
};
export const continueRender = (h: number) => {
  pending.delete(h);
  if (pending.size === 0) { const w = waiters; waiters = []; w.forEach((f) => f()); }
};
export const cancelRender = (e: unknown) => {
  failure = e instanceof Error ? e : new Error(String(e));
  console.error("[cancelRender]", failure.message);
  const w = waiters; waiters = []; w.forEach((f) => f());
};
/** Ждёт, пока не останется открытых delayRender. */
export const renderIdle = () => new Promise<void>((res, rej) => {
  const done = () => (failure ? rej(failure) : res());
  if (pending.size === 0 || failure) done(); else waiters.push(done);
});
export const pendingLabels = () => [...pending.values()];

// ---------- плавность ----------
type Ease = (t: number) => number;
const bezier = (x1: number, y1: number, x2: number, y2: number): Ease => {
  // кубическая кривая Безье: x(s) = t решаем методом Ньютона с запасным делением пополам
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s;
  const Y = (s: number) => ((ay * s + by) * s + cy) * s;
  const dX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const e = X(s) - t, d = dX(s);
      if (Math.abs(e) < 1e-7) return Y(s);
      if (Math.abs(d) < 1e-6) break;
      s -= e / d;
    }
    let lo = 0, hi = 1; s = t;
    for (let i = 0; i < 40; i++) { const v = X(s); if (Math.abs(v - t) < 1e-7) break; if (v < t) lo = s; else hi = s; s = (lo + hi) / 2; }
    return Y(s);
  };
};
export const Easing = {
  linear: (t: number) => t,
  ease: bezier(0.42, 0, 1, 1),
  quad: (t: number) => t * t,
  cubic: (t: number) => t * t * t,
  poly: (n: number): Ease => (t) => Math.pow(t, n),
  sin: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  circle: (t: number) => 1 - Math.sqrt(1 - t * t),
  exp: (t: number) => (t <= 0 ? 0 : Math.pow(2, 10 * (t - 1))),
  back: (s = 1.70158): Ease => (t) => t * t * ((s + 1) * t - s),
  elastic: (b = 1): Ease => { const p = b * Math.PI; return (t) => 1 - Math.pow(Math.cos((t * Math.PI) / 2), 3) * Math.cos(t * p); },
  bounce: (t: number) => {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) { const u = t - 1.5 / 2.75; return 7.5625 * u * u + 0.75; }
    if (t < 2.5 / 2.75) { const u = t - 2.25 / 2.75; return 7.5625 * u * u + 0.9375; }
    const u = t - 2.625 / 2.75; return 7.5625 * u * u + 0.984375;
  },
  bezier,
  in: (f: Ease): Ease => f,
  out: (f: Ease): Ease => (t) => 1 - f(1 - t),
  inOut: (f: Ease): Ease => (t) => (t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2),
};

// ---------- interpolate ----------
type Extra = "clamp" | "extend" | "identity" | "wrap";
type InterpOpts = { easing?: Ease; extrapolateLeft?: Extra; extrapolateRight?: Extra };
export const interpolate = (x: number, input: readonly number[], output: readonly number[], o: InterpOpts = {}) => {
  if (input.length !== output.length || input.length < 2) throw new Error("interpolate: input и output должны быть одной длины ≥ 2");
  let i = 1;
  while (i < input.length - 1 && x > input[i]) i++;
  const a = input[i - 1], b = input[i], va = output[i - 1], vb = output[i];
  const ease = o.easing ?? ((t: number) => t);
  if (x < input[0]) {
    const m = o.extrapolateLeft ?? "extend";
    if (m === "clamp") return output[0];
    if (m === "identity") return x;
  }
  if (x > input[input.length - 1]) {
    const m = o.extrapolateRight ?? "extend";
    if (m === "clamp") return output[output.length - 1];
    if (m === "identity") return x;
  }
  const t = b === a ? 0 : (x - a) / (b - a);
  return va + (vb - va) * ease(t);
};

// ---------- spring: затухающий осциллятор, решение в явном виде ----------
type SpringConfig = { damping?: number; mass?: number; stiffness?: number; overshootClamping?: boolean };
const springAt = (t: number, c: Required<SpringConfig>) => {
  const { damping: d, mass: m, stiffness: k } = c;
  const w0 = Math.sqrt(k / m), z = d / (2 * Math.sqrt(k * m));
  if (z < 1) {
    const w1 = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(w1 * t) + ((z * w0) / w1) * Math.sin(w1 * t));
  }
  if (z === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const r = w0 * Math.sqrt(z * z - 1), r1 = -z * w0 + r, r2 = -z * w0 - r;
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
};
export const spring = (o: { frame: number; fps: number; config?: SpringConfig; from?: number; to?: number; delay?: number; durationInFrames?: number; reverse?: boolean }) => {
  const c = { damping: 10, mass: 1, stiffness: 100, overshootClamping: false, ...(o.config ?? {}) };
  const from = o.from ?? 0, to = o.to ?? 1;
  let f = o.frame - (o.delay ?? 0);
  if (o.durationInFrames != null) {
    // растягиваем время так, чтобы пружина успокоилась ровно к durationInFrames
    let settle = 0;
    for (let s = 0; s < 3000; s++) { const v = springAt(s / o.fps, c); if (Math.abs(1 - v) > 0.005) settle = s + 1; }
    f = settle ? (f * settle) / o.durationInFrames : f;
  }
  if (o.reverse) f = (o.durationInFrames ?? 0) - f;
  if (f <= 0) return o.reverse ? to : from;
  let v = springAt(f / o.fps, c);
  if (c.overshootClamping) v = Math.min(v, 1);
  return from + (to - from) * v;
};

// ---------- random: детерминированное число 0..1 от строки или числа ----------
// mulberry32 от хэша строки как String.hashCode в Java, число — × 1e10. Те же числа, что у Remotion
// (сверено на 20 тыс. семян) — иначе в старых роликах другие цвета ярлыков, фактура и дрожание линий.
const mulberry32 = (seed: number) => {
  let a = seed + 0x6d2b79f5;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
};
const hashCode = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; }
  return h;
};
export const random = (seed: string | number | null) => {
  if (seed === null) return Math.random();
  return typeof seed === "string" ? mulberry32(hashCode(seed)) : mulberry32(seed * 10000000000);
};

// ---------- обёртки ----------
type DivProps = React.HTMLAttributes<HTMLDivElement> & { style?: React.CSSProperties };
export const AbsoluteFill = React.forwardRef<HTMLDivElement, DivProps>(({ style, ...rest }, ref) => (
  <div ref={ref} {...rest} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%", display: "flex", flexDirection: "column", ...style }} />
));

export const Sequence: React.FC<{ from?: number; durationInFrames?: number; layout?: "absolute-fill" | "none"; name?: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({ from = 0, durationInFrames = Infinity, layout, style, children }) => {
  const frame = useCurrentFrame();
  if (frame < from || frame >= from + durationInFrames) return null;
  const inner = <FrameCtx.Provider value={frame - from}>{children}</FrameCtx.Provider>;
  return layout === "none" ? inner : <AbsoluteFill style={style}>{inner}</AbsoluteFill>;
};

// Стоп-кадр, как Freeze в Remotion: пока active, дети видят кадр frame вместо текущего (GainScan: хук на пике повтора).
export const Freeze: React.FC<{ frame: number; active?: boolean | ((f: number) => boolean); children?: React.ReactNode }> = ({ frame, active = true, children }) => {
  const now = useCurrentFrame();
  const on = typeof active === "function" ? active(now) : active;
  return on ? <FrameCtx.Provider value={frame}>{children}</FrameCtx.Provider> : <>{children}</>;
};

type ImgProps = React.ImgHTMLAttributes<HTMLImageElement> & { maxRetries?: number; delayRenderTimeoutInMilliseconds?: number; pauseWhenLoading?: boolean };
export const Img: React.FC<ImgProps> = ({ maxRetries: _r, delayRenderTimeoutInMilliseconds: _t, pauseWhenLoading: _p, ...rest }) => <img {...rest} />;

// звук сводит ffmpeg после рендера кадров (рендер идёт без звука, как и сейчас)
export const Audio: React.FC<Record<string, unknown>> = () => null;

// Видео: пульт (server/pult/render-part.mjs) отдаёт точный кадр стока картинкой — /vframe?src&t (ffmpeg режет кусками и кэширует).
// Время в исходнике: (startFrom + кадр × playbackRate) / fps, как у OffthreadVideo. Без пульта — обычный <video>.
type VideoProps = React.VideoHTMLAttributes<HTMLVideoElement> & { startFrom?: number; endAt?: number; playbackRate?: number; transparent?: boolean; toneMapped?: boolean };
export const OffthreadVideo: React.FC<VideoProps> = ({ startFrom = 0, endAt: _e, playbackRate = 1, transparent: _t, toneMapped: _m, src, style, className }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const base = (globalThis as { __PULT_VFRAME?: string }).__PULT_VFRAME;
  if (!base || !src) return <video muted src={src} style={style} className={className} />;
  const t = (startFrom + frame * playbackRate) / fps;
  return <img src={`${base}?src=${encodeURIComponent(src)}&t=${t.toFixed(6)}`} style={style} className={className} />;
};
