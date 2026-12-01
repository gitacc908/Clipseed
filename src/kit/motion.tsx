/**
 * MOTION — глаголы движения. Kit (index.tsx) умеет «появиться и стоять»; здесь — всё, что происходит ПОТОМ:
 * перемещение по ключам, камера-путешествие, размножение, рост, превращение, разрыв, маршрут,
 * удар в такт, прожектор, кинетический текст под голос.
 *
 *   import { Move, CamPath, Multiply, Bar, Swap, TearApart, Route, Punch, Spotlight, Say } from "../src/kit/motion";
 *
 * Время — секунды от начала видео (абсолютное), лучше всего через cue(seg, "слово") из kit.
 */
import React from "react";
import { Easing, random } from "remotion";
import { CamCtx, CutOut, Item, Scrap, alignWords, cue, useClock, useSafeY, useTheme, useUnits, COLORS, type EnterKind, type ExitKind } from "./index";
import { textTokens } from "../text-tokens";
import type { Segment } from "../types";

import { clamp } from "./core/theme";

// ───────────────────────── ИЗИНГИ И КЛЮЧИ ─────────────────────────

/**
 * smooth — плавно разгон/торможение (по умолчанию) | out — резко стартует, мягко садится |
 * in — разгон | linear | back — с перелётом и возвратом | snap — очень резко, «щелчок» | bounce — отскок
 */
export type EaseName = "smooth" | "out" | "in" | "linear" | "back" | "snap" | "bounce";
export const EASE: Record<EaseName, (x: number) => number> = {
  smooth: Easing.inOut(Easing.cubic),
  out: Easing.out(Easing.cubic),
  in: Easing.in(Easing.cubic),
  linear: (x) => x,
  back: Easing.out(Easing.back(1.7)),
  snap: Easing.out(Easing.exp),
  bounce: Easing.bounce,
};

/** Ключ движения: t — секунда; остальные поля — значения в этот момент (пропущенные берутся из предыдущего ключа). ease — как ехать К этому ключу. */
export type Key = { t: number; x?: number; y?: number; scale?: number; rot?: number; opacity?: number; ease?: EaseName };
type Vals = { x: number; y: number; scale: number; rot: number; opacity: number };

const fillKeys = (keys: Key[]): (Vals & { t: number; ease?: EaseName })[] => {
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  let prev: Vals = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 };
  return sorted.map((k) => {
    prev = {
      x: k.x ?? prev.x, y: k.y ?? prev.y, scale: k.scale ?? prev.scale,
      rot: k.rot ?? prev.rot, opacity: k.opacity ?? prev.opacity,
    };
    return { ...prev, t: k.t, ease: k.ease };
  });
};

/** Значения по ключам в момент t (до первого ключа — первый, после последнего — последний). */
export const sampleKeys = (keys: Key[], t: number): Vals => {
  const ks = fillKeys(keys);
  if (!ks.length) return { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 };
  if (t <= ks[0].t) return ks[0];
  for (let i = 1; i < ks.length; i++) {
    const a = ks[i - 1], b = ks[i];
    if (t <= b.t) {
      const e = EASE[b.ease ?? "smooth"](clamp((t - a.t) / Math.max(0.001, b.t - a.t), 0, 1));
      const L = (p: number, q: number) => p + (q - p) * e;
      return { x: L(a.x, b.x), y: L(a.y, b.y), scale: L(a.scale, b.scale), rot: L(a.rot, b.rot), opacity: L(a.opacity, b.opacity) };
    }
  }
  return ks[ks.length - 1];
};

/** Время для движения: в «рукодельных» темах (paper) — ступеньками стоп-моушна, в остальных — плавное. */
export const useMotionTime = () => {
  const { t, st } = useClock(12);
  const th = useTheme();
  return th.jitter ? st : t;
};

// ───────────────────────── MOVE ─────────────────────────

/**
 * Объект, который ДВИЖЕТСЯ по ключам: переезжает, растёт, поворачивается, гаснет.
 * Появляется в момент keys[0].t (анимация from), исчезает в until (анимация out).
 * w,h — размер коробки; внутрь — SVG-фигура (растягивается на коробку) или любые элементы
 * (их x,y считаются ВНУТРИ коробки: 0..w, 0..h).
 * cut — вид вырезки (белая обводка + тень темы), по умолчанию да.
 *
 *   <Move w={300} h={200} keys={[
 *     { t: s.start, x: W*0.2, y: H*0.5 },
 *     { t: cue(s,"вырос"), x: W*0.5, y: H*0.45, scale: 2.2, ease: "back" },
 *   ]}><Plane /></Move>
 */
export const Move: React.FC<{
  keys: Key[]; w: number; h: number; from?: EnterKind; until?: number; out?: ExitKind;
  cut?: boolean; wiggle?: number; float?: number; z?: number; id?: string; style?: React.CSSProperties; children?: React.ReactNode;
}> = ({ keys, w, h, from = "scale", until, out, cut = true, wiggle, float, z, id, style, children }) => {
  const mt = useMotionTime();
  const th = useTheme();
  const { fps } = useClock();
  const v = sampleKeys(keys, mt);
  const start = Math.min(...keys.map((k) => k.t));
  // смаз движения: скорость за один «шаг» (в рукодельных темах шаг стоп-моушна 1/12 с)
  const stepped = !!th.jitter;
  const prev = sampleKeys(keys, mt - (stepped ? 1 / 12 : 1 / fps));
  const moved = Math.hypot(v.x - prev.x, v.y - prev.y) + Math.abs(v.scale - prev.scale) * w;
  const blurPx = Math.min(8, moved * (stepped ? 0.05 : 0.12));
  const jkey = id ?? `mv-${keys[0]?.x ?? 0}-${keys[0]?.y ?? 0}-${start}`;
  const r = th.outlineW;
  const outline = cut
    ? [[r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => `drop-shadow(${dx}px ${dy}px 0 ${th.outline})`).join(" ") + " " + th.shadow
    : undefined;
  return (
    <Item
      x={v.x} y={v.y} w={w} h={h} rot={v.rot} scale={v.scale} at={start} until={until} out={out} from={from}
      wiggle={wiggle} float={float} z={z} jkey={jkey}
      style={{ filter: [outline, blurPx > 0.6 ? `blur(${blurPx.toFixed(1)}px)` : ""].join(" ").trim() || undefined, opacity: v.opacity < 1 ? v.opacity : undefined, ...style }}
    >
      {children}
    </Item>
  );
};

// ───────────────────────── КАМЕРА-ПУТЕШЕСТВИЕ ─────────────────────────

/**
 * Ключ камеры: x,y — точка мира, которая будет в ЦЕНТРЕ кадра; zoom — увеличение; rot — наклон, градусы.
 * В плавном режиме (glide): drift — медленный наезд после прибытия, доля zoom в секунду (по умолч. 0.01; -0.01 — отъезд; 0 — стоп);
 * travel — сколько секунд лететь К этому ключу (по умолч. 1.5–3 с по расстоянию).
 */
export type CamKey = { t: number; x: number; y: number; zoom?: number; rot?: number; ease?: EaseName; drift?: number; travel?: number };

/**
 * «Живая» камера, как у документальных карт: ключ = «к этому моменту быть здесь». Перелёт начинается заранее и
 * длится 1.5–3 с (мягкий разгон и торможение), между перелётами камера не стоит, а медленно наезжает (drift).
 * Масштаб меняется в логарифме (наезд ×2 и ×4 ощущаются одинаково), всё дополнительно сглажено по времени —
 * близкие ключи не дают рывков. Чистая функция времени: каждый кадр считается независимо.
 */
type GV = { x: number; y: number; lz: number; rot: number };
const glideSample = (keys: CamKey[], t: number, W: number): GV => {
  const ks = [...keys].sort((a, b) => a.t - b.t).map((k) => ({ ...k, lz: Math.log(Math.max(0.01, k.zoom ?? 1)), rot: k.rot ?? 0 }));
  if (!ks.length) return { x: 0, y: 0, lz: 0, rot: 0 };
  const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u, 0, 1));
  // расписание перелётов: к ключу i летим с starts[i] до ends[i]. Вылет — заранее (чтобы прибыть к слову),
  // но не раньше, чем камера побудет на предыдущем ключе ~0.5 с; перелёт не короче 1.2 с. Если ключи слишком тесные,
  // камера прилетает чуть позже слова, но ни один ключ не пропускает.
  const starts: number[] = [], ends: number[] = [];
  ks.forEach((k, i) => {
    if (!i) { starts.push(k.t); ends.push(k.t); return; }
    const a = ks[i - 1];
    const z = Math.exp((a.lz + k.lz) / 2);
    const dist = (Math.hypot(k.x - a.x, k.y - a.y) * z) / W + Math.abs(k.lz - a.lz) * 0.6;
    const travel = k.travel ?? clamp(1.5 + dist * 1.1, 1.5, 3);
    const st = Math.max(i === 1 ? ks[0].t : ends[i - 1] + 0.5, k.t - travel);
    starts.push(st);
    ends.push(Math.max(k.t, st + Math.min(travel, 1.2)));
  });
  const hold = (i: number, tau: number): GV => {
    const k = ks[i];
    return { x: k.x, y: k.y, lz: k.lz + (k.drift ?? 0.01) * Math.max(0, tau - ends[i]), rot: k.rot };
  };
  const f = (i: number, tau: number): GV => {
    if (i === 0) return hold(0, Math.max(tau, ks[0].t));
    if (tau < starts[i]) return f(i - 1, tau);
    if (tau >= ends[i]) return hold(i, tau);
    const from = f(i - 1, starts[i]), to = hold(i, ends[i]);
    const e = sine((tau - starts[i]) / Math.max(0.001, ends[i] - starts[i]));
    const L = (p: number, q: number) => p + (q - p) * e;
    return { x: L(from.x, to.x), y: L(from.y, to.y), lz: L(from.lz, to.lz), rot: L(from.rot, to.rot) };
  };
  // сглаживание по времени (гаусс, σ ≈ 0.3 с): углы траектории скругляются, скорость без скачков
  let sx = 0, sy = 0, slz = 0, sr = 0, sw = 0;
  for (let k = -4; k <= 4; k++) {
    const w = Math.exp(-(k * k) / 8);
    const v = f(ks.length - 1, t + k * 0.15);
    sx += v.x * w; sy += v.y * w; slz += v.lz * w; sr += v.rot * w; sw += w;
  }
  return { x: sx / sw, y: sy / sw, lz: slz / sw, rot: sr / sw };
};

/**
 * Камера, которая ЛЕТАЕТ по большому миру: кладите внутрь коллаж больше кадра (например, 3×W) и
 * перелетайте от объекта к объекту — непрерывное пространство вместо смены слайдов.
 * Нырок в объект: последний ключ с zoom 4–8 на объекте, следующий Shot — transition="zoom".
 * shake — тряска [[время, сила]] (удар, взрыв, «бум» на слове). blur={false} — без смаза при быстром полёте.
 * glide — плавная «документальная» камера (в теме tactical включена сама): ключ = «быть здесь к этому слову», перелёты 1.5–3 с,
 * между ними медленный наезд (drift у ключа), тряски нет.
 *
 *   <CamPath keys={[
 *     { t: s.start, x: W/2, y: H/2, zoom: 1 },
 *     { t: cue(s,"остров"), x: W*1.8, y: H*0.6, zoom: 1.6 },
 *     { t: s.end, x: W*1.8, y: H*0.6, zoom: 6, ease: "in" },
 *   ]}> …мир… </CamPath>
 */
export const CamPath: React.FC<{ keys: CamKey[]; shake?: [number, number][]; blur?: boolean; glide?: boolean; children?: React.ReactNode }> = ({ keys, shake, blur, glide, children }) => {
  const { t, fps } = useClock();
  const th = useTheme();
  const { W, H } = useUnits();
  const smooth = glide ?? th.camGlide ?? false; // в «Тактике» камера плавная сама
  const ks = keys.map((k) => ({ t: k.t, x: k.x, y: k.y, scale: k.zoom ?? 1, rot: k.rot ?? 0, ease: k.ease }));
  const gv = smooth ? glideSample(keys, t, W) : null;
  const v = gv ? { x: gv.x, y: gv.y, scale: Math.exp(gv.lz), rot: gv.rot } : sampleKeys(ks, t);
  // смаз движения при быстром перелёте/наезде
  const pv = sampleKeys(ks, t - 1 / fps);
  const speed = Math.hypot(v.x - pv.x, v.y - pv.y) * v.scale + Math.abs(v.scale - pv.scale) * W * 0.5;
  // смаз — только у быстрого перелёта (от ~40 px экрана за кадр): раньше мылилась и медленная панорама по карте мира —
  // подписи не читались по 3–6 с (ролик Ever Given, 2026-11-01)
  const camBlur = !smooth && (blur ?? th.camBlur ?? true) ? Math.min(5, Math.max(0, speed - 40) * 0.08) : 0;
  let sx = 0, sy = 0;
  // в плавном режиме тряски нет — камера «документальная»
  for (const [at, amp] of smooth ? [] : shake ?? []) {
    const d = t - at;
    if (d < 0 || d > 0.6) continue;
    const a = amp * (1 - d / 0.6);
    sx += Math.sin(d * 63) * a;
    sy += Math.cos(d * 51) * a * 0.7;
  }
  return (
    <div
      data-cam="1"
      style={{
        position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "0 0",
        transform: `translate(${W / 2 + sx}px,${H / 2 + sy}px) rotate(${v.rot}deg) scale(${v.scale}) translate(${-v.x}px,${-v.y}px)`,
        filter: camBlur > 0.8 ? `blur(${(camBlur / Math.max(0.3, v.scale)).toFixed(2)}px)` : undefined,
      }}
    >
      <CamCtx.Provider value={{ dx: v.x - (keys[0]?.x ?? v.x), dy: v.y - (keys[0]?.y ?? v.y), cx: v.x, cy: v.y, zoom: v.scale, world: true }}>{children}</CamCtx.Provider>
    </div>
  );
};

// ───────────────────────── УДАР / ТРЯСКА / ПРОЖЕКТОР ─────────────────────────

/**
 * Удар в такт: всё внутри коротко «вздрагивает» (увеличение + тряска) в моменты at.
 * x,y — центр удара. Кладите вокруг группы элементов или всего кадра.
 *   <Punch at={[cue(s,"бум"), cue(s,"ещё")]} x={W/2} y={H/2}> … </Punch>
 */
export const Punch: React.FC<{ at: number | number[]; x?: number; y?: number; amount?: number; shake?: number; children?: React.ReactNode }> = ({
  at, x, y, amount = 0.08, shake = 10, children,
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const th = useTheme();
  let sc = 1, dx = 0, dy = 0;
  // в темах с плавной камерой («Тактика») удар не дёргает кадр
  for (const a of th.camGlide ? [] : Array.isArray(at) ? at : [at]) {
    const d = t - a;
    if (d < 0 || d > 0.45) continue;
    const k = Math.exp(-d * 9) * Math.cos(d * 30);
    sc += amount * k;
    dx += Math.sin(d * 71) * shake * (1 - d / 0.45);
    dy += Math.cos(d * 57) * shake * 0.6 * (1 - d / 0.45);
  }
  return (
    <div style={{ position: "absolute", inset: 0, transformOrigin: `${x ?? W / 2}px ${y ?? H / 2}px`, transform: `translate(${dx}px,${dy}px) scale(${sc})` }}>
      {children}
    </div>
  );
};

/** Прожектор: затемняет весь кадр, кроме круга вокруг x,y (r — радиус). Фокус внимания на одной детали. */
export const Spotlight: React.FC<{ x: number; y: number; r: number; at: number; until?: number; dim?: number; to?: [number, number] }> = ({
  x, y, r, at, until, dim = 0.62, to,
}) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  if (t < at || (until != null && t > until + 0.4)) return null;
  const p = EASE.out(clamp((t - at) / 0.5, 0, 1)) * (until != null ? 1 - clamp((t - until) / 0.4, 0, 1) : 1);
  // to — куда переехать прожектору (за время до until)
  const m = to && until != null ? EASE.smooth(clamp((t - at - 0.5) / Math.max(0.1, until - at - 0.5), 0, 1)) : 0;
  const cx = to ? x + (to[0] - x) * m : x, cy = to ? y + (to[1] - y) * m : y;
  const rr = r * (1.8 - 0.8 * p);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, zIndex: 400, pointerEvents: "none",
      background: `radial-gradient(circle ${rr}px at ${cx}px ${cy}px, transparent 0, transparent ${rr * 0.85}px, rgba(10,8,6,${dim * p}) ${rr}px)` }} />
  );
};

// ───────────────────────── РАЗМНОЖЕНИЕ ─────────────────────────

/**
 * Один предмет → много: копии разлетаются из точки origin в сетку (n штук, cols в ряд).
 * Показывает количество/масштаб («каждый квадрат — миллион пассажиров»).
 * render(i) — что рисовать в i-й ячейке (например, другой цвет для первых k). hi — сколько первых копий выделить (render получает hi=true).
 *   <Multiply x={W/2} y={H*0.5} n={40} cols={10} cell={70} at={cue(s,"миллионов")} span={1.5}
 *     render={(i, hi) => <Person fill={hi ? COLORS.red : COLORS.blue} />} hi={10} />
 */
export const Multiply: React.FC<{
  x: number; y: number; n: number; cols: number; cell: number; gap?: number; at: number; span?: number;
  origin?: [number, number]; hi?: number; until?: number; cut?: boolean;
  /** top — y это центр ВЕРХНЕГО ряда (чтобы вторая сетка легла в те же клетки) */
  align?: "center" | "top";
  render: (i: number, hi: boolean) => React.ReactNode;
}> = ({ x, y, n, cols, cell, gap = 0.18, at, span = 1.2, origin, hi = 0, until, cut = true, align = "center", render }) => {
  const { t } = useClock();
  if (t < at) return null;
  const rows = Math.ceil(n / cols);
  const step = cell * (1 + gap);
  const [ox, oy] = origin ?? [x, y];
  const out: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const tx = x + (c - (cols - 1) / 2) * step, ty = y + (align === "top" ? r : r - (rows - 1) / 2) * step;
    const t0 = at + (n > 1 ? (i / (n - 1)) * span : 0);
    out.push(
      <Move key={i} id={`mul-${x}-${y}-${i}`} w={cell} h={cell} cut={cut} until={until} from="cut"
        keys={[{ t: t0, x: ox, y: oy, scale: 0.2, rot: (random(`mr${i}`) - 0.5) * 60 }, { t: t0 + 0.45, x: tx, y: ty, scale: 1, rot: 0, ease: "back" }]}>
        {render(i, i < hi)}
      </Move>,
    );
  }
  return <>{out}</>;
};

// ───────────────────────── РОСТ ─────────────────────────

/**
 * Столбик, который РАСТЁТ снизу вверх. x — центр, y — ЛИНИЯ ОСНОВАНИЯ (низ), h — итоговая высота.
 * label — подпись под столбиком; value/prefix/suffix — число накручивается над столбиком вместе с ростом.
 * Несколько Bar с одной базой y = живой график; рост в момент слова = «показывай, а не подписывай».
 */
export const Bar: React.FC<{
  x: number; y: number; w: number; h: number; at: number; dur?: number; color?: string; pattern?: "none" | "stripes" | "dots" | "lines" | "grid" | "halftone";
  label?: string; value?: number; prefix?: string; suffix?: string; size?: number; seed?: string; until?: number;
}> = ({ x, y: y0, w, h, at, dur = 1, color, pattern = "none", label, value, prefix = "", suffix = "", size = 54, seed, until }) => {
  // основание поднимается, если подпись под ним заехала бы под субтитры (с учётом наезда камеры)
  const lab = label ? size * 1.05 : 0;
  const y = useSafeY(y0, lab * 2);
  const { t } = useClock();
  const mt = useMotionTime();
  const th = useTheme();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const p = EASE.out(clamp((mt - at) / dur, 0, 1));
  const fade = until != null ? 1 - clamp((t - until) / 0.3, 0, 1) : 1;
  const hh = Math.max(2, h * p);
  // дробное значение (9.1%) показывается с теми же знаками после точки, что и в value
  const dec = value != null ? Math.min(2, (String(value).split(".")[1] ?? "").length) : 0;
  const v = value != null ? Math.round(value * p * 10 ** dec) / 10 ** dec : null;
  const sd = seed ?? `bar-${x}-${y}`;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, opacity: fade }}>
      <div style={{ position: "absolute", left: x - w / 2 - 12, top: y - h - 12, width: w + 24, height: h + 24, clipPath: `inset(${h + 12 - hh}px 0 0 0)` }}>
        <Scrap free x={w / 2 + 12} y={h / 2 + 12} w={w} h={h} color={color ?? th.accent} pattern={pattern} patColor="rgba(34,32,29,0.16)" seed={sd} at={at} from="cut" fit={false} />
      </div>
      {v != null ? (
        <div style={{ position: "absolute", left: x, top: y - hh - size * 0.75, transform: "translate(-50%,-50%)", fontFamily: th.fontDisplay, fontSize: size, color: th.pageInk ?? th.ink, whiteSpace: "nowrap" }}>
          {prefix}{v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace(/,/g, " ")}{suffix}
        </div>
      ) : null}
      {label ? (
        <div style={{ position: "absolute", left: x, top: y + size * 0.7, transform: "translate(-50%,-50%)", fontFamily: th.fontBody, fontWeight: 900, fontSize: size * 0.62, color: th.pageInk ?? th.ink, whiteSpace: "nowrap" }}>
          {label}
        </div>
      ) : null}
    </div>
  );
};

// ───────────────────────── ПРЕВРАЩЕНИЕ ─────────────────────────

/**
 * Один объект ПРЕВРАЩАЕТСЯ в другой (переворот карточки / хлопок) в моменты times.
 * items[i] показывается с times[i]. Было → стало, «песок → аэропорт», «$ → ?».
 *   <Swap x={W/2} y={H/2} w={400} h={400} times={[s.start, cue(s,"сегодня")]} items={[<Island/>, <Skyline/>]} />
 */
export const Swap: React.FC<{
  x: number; y: number; w: number; h: number; times: number[]; items: React.ReactNode[];
  kind?: "flip" | "pop" | "spin"; until?: number; cut?: boolean; rot?: number; z?: number;
}> = ({ x, y, w, h, times, items, kind = "flip", until, cut = true, rot = 0, z }) => {
  const { t } = useClock();
  const mt = useMotionTime();
  const th = useTheme();
  if (t < times[0] || (until != null && t > until + 0.3)) return null;
  let i = 0;
  times.forEach((tt, k) => { if (mt >= tt) i = k; });
  const D = 0.32;
  const local = mt - times[i];
  let showIdx = i, sx = 1, sc = 1, r = rot;
  if (i > 0 && local < D) {
    const half = local < D / 2;
    showIdx = half ? i - 1 : i;
    const q = half ? local / (D / 2) : (local - D / 2) / (D / 2);
    if (kind === "flip") sx = half ? 1 - q : q;
    if (kind === "pop") sc = half ? 1 + 0.2 * q - q * 1.2 : EASE.back(q);
    if (kind === "spin") { sc = half ? 1 - q : q; r += half ? q * 180 : (1 - q) * -180; }
  }
  if (i === 0 && local < 0.4) sc *= EASE.back(clamp(local / 0.4, 0, 1));
  const fade = until != null ? 1 - clamp((t - until) / 0.3, 0, 1) : 1;
  const ow = th.outlineW;
  const filter = cut ? [[ow, 0], [-ow, 0], [0, ow], [0, -ow]].map(([dx, dy]) => `drop-shadow(${dx}px ${dy}px 0 ${th.outline})`).join(" ") + " " + th.shadow : undefined;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, zIndex: z, opacity: fade, filter,
      transform: `translate(-50%,-50%) rotate(${r}deg) scale(${Math.max(0, sc * sx)},${Math.max(0, sc)})` }}>
      {items[showIdx]}
    </div>
  );
};

// ───────────────────────── РАЗРЫВ ─────────────────────────

/**
 * Объект РВЁТСЯ пополам по неровной линии в момент at: половинки разъезжаются и поворачиваются.
 * Конец, развал, «раскол», «потолок пробит». До at — целый (появляется в appear).
 * fall — после разрыва половинки падают вниз из кадра (по умолчанию да); false — остаются висеть.
 */
export const TearApart: React.FC<{ x: number; y: number; w: number; h: number; at: number; appear?: number; gap?: number; dur?: number; seed?: string; vertical?: boolean; fall?: boolean; children?: React.ReactNode }> = ({
  x, y, w, h, at, appear, gap = 140, dur = 0.7, seed = "tear", vertical = true, fall = true, children,
}) => {
  const { t } = useClock();
  const mt = useMotionTime();
  const th = useTheme();
  const { H } = useUnits();
  if (t < (appear ?? at)) return null;
  const p = EASE.out(clamp((mt - at) / dur, 0, 1));
  const g = fall ? Math.max(0, mt - at - dur * 0.6) : 0;
  const drop = g * g * 2600; // гравитация, единиц
  if (drop > H + h) return null;
  const N = 12;
  const line = Array.from({ length: N + 1 }, (_, i) => 50 + (random(`${seed}${i}`) - 0.5) * 14);
  const half = (side: 0 | 1) => {
    const pts: string[] = [];
    if (vertical) {
      line.forEach((v, i) => pts.push(`${v}% ${(i / N) * 100}%`));
      pts.push(side ? "100% 100%" : "0% 100%", side ? "100% 0%" : "0% 0%");
    } else {
      line.forEach((v, i) => pts.push(`${(i / N) * 100}% ${v}%`));
      pts.push(side ? "100% 100%" : "100% 0%", side ? "0% 100%" : "0% 0%");
    }
    return `polygon(${pts.join(",")})`;
  };
  const ow = th.outlineW;
  const filter = [[ow, 0], [-ow, 0], [0, ow], [0, -ow]].map(([dx, dy]) => `drop-shadow(${dx}px ${dy}px 0 ${th.outline})`).join(" ") + " " + th.shadow;
  const pop = appear != null && mt - appear < 0.4 ? EASE.back(clamp((mt - appear) / 0.4, 0, 1)) : 1;
  return (
    <>
      {[0, 1].map((s) => {
        const dir = s ? 1 : -1;
        const dx = vertical ? dir * gap * p : 0, dy = (vertical ? p * 30 : dir * gap * p) + drop * (s ? 1.15 : 1);
        return (
          <div key={s} style={{ position: "absolute", left: x, top: y, width: w, height: h, filter,
            transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) rotate(${dir * (9 * p + g * 40)}deg) scale(${pop})` }}>
            <div style={{ width: "100%", height: "100%", clipPath: half(s as 0 | 1) }}>{children}</div>
          </div>
        );
      })}
    </>
  );
};

// ───────────────────────── МАРШРУТ ─────────────────────────

const catmull = (pts: [number, number][], per = 16): [number, number][] => {
  if (pts.length < 3) return pts;
  const out: [number, number][] = [];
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

/**
 * Маршрут: пунктир прорисовывается через точки, а по нему ЕДЕТ объект (children), поворачиваясь по направлению.
 * Путешествие, рейс, рост по шагам, «путь от … до …». w,h — размер едущего объекта. turn=false — не поворачивать.
 *   <Route points={[[300,700],[900,350],[1600,500]]} at={cue(s,"летит")} dur={2.5} w={160} h={110}><Plane /></Route>
 */
export const Route: React.FC<{
  points: [number, number][]; at: number; dur?: number; w?: number; h?: number; color?: string; thickness?: number;
  dashed?: boolean; turn?: boolean; ease?: EaseName; until?: number; children?: React.ReactNode;
}> = ({ points, at, dur = 2, w = 160, h = 160, color, thickness = 8, dashed = true, turn = true, ease = "smooth", until, children }) => {
  const { t } = useClock();
  const { W, H } = useUnits();
  const mt = useMotionTime();
  const th = useTheme();
  if (t < at || (until != null && t > until + 0.3)) return null;
  const pts = catmull(points);
  const len: number[] = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = len[len.length - 1] || 1;
  const p = EASE[ease](clamp((mt - at) / dur, 0, 1));
  const target = p * L;
  let k = 1;
  while (k < len.length - 1 && len[k] < target) k++;
  const seg = Math.max(0.001, len[k] - len[k - 1]);
  const u = clamp((target - len[k - 1]) / seg, 0, 1);
  const px = pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * u, py = pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * u;
  const ang = (Math.atan2(pts[k][1] - pts[k - 1][1], pts[k][0] - pts[k - 1][0]) * 180) / Math.PI;
  // влево (|угол| > 90°) не крутим через голову — отражаем по X и наклоняем по уклону пути (иначе самолёт / конверт летят вверх ногами)
  const back = Math.abs(ang) > 90;
  const spin = turn ? (back ? `rotate(${(ang > 0 ? ang - 180 : ang + 180).toFixed(2)}deg) scaleX(-1)` : `rotate(${ang.toFixed(2)}deg)`) : "";
  const d = pts.slice(0, k).map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ") + ` L${px.toFixed(1)} ${py.toFixed(1)}`;
  const fade = until != null ? 1 - clamp((t - until) / 0.3, 0, 1) : 1;
  const ow = th.outlineW;
  const filter = [[ow, 0], [-ow, 0], [0, ow], [0, -ow]].map(([dx, dy]) => `drop-shadow(${dx}px ${dy}px 0 ${th.outline})`).join(" ") + " " + th.shadow;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, opacity: fade }}>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <path d={d} fill="none" stroke={color ?? th.accent} strokeWidth={thickness} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? `${thickness * 2.2} ${thickness * 1.8}` : undefined} />
        <circle cx={points[0][0]} cy={points[0][1]} r={thickness * 1.4} fill={color ?? th.accent} />
      </svg>
      {children ? (
        <div style={{ position: "absolute", left: px, top: py, width: w, height: h, filter, transform: `translate(-50%,-50%) ${spin}` }}>
          {children}
        </div>
      ) : null}
    </div>
  );
};

// ───────────────────────── КИНЕТИЧЕСКИЙ ТЕКСТ ─────────────────────────

/**
 * Текст, который появляется СЛОВО В СЛОВО с диктором (точные тайминги edge-tts).
 * seg — сцена; text — какие слова показывать (по умолчанию весь абзац; можно кусок фразы, напр. "больше чем Манхэттен").
 * hi — слова-акценты: крупнее, цвет акцента, после появления «толкаются» и получают подчёркивание маркером.
 * kind: "pop" выскакивают | "rise" поднимаются | "type" печатаются | "slam" падают на экран с размаху | "mask" выезжают из-под линии.
 * Уходят волной по словам. Окно чтения: фраза держится не меньше 1 с на 3 слова, даже если until раньше.
 * Хорош для коротких фраз-панчей (3–8 слов). Длинный абзац целиком не выводите — для этого есть Captions.
 */
export const Say: React.FC<{
  seg: Segment | undefined; x: number; y: number; text?: string; size?: number; maxW?: number; hi?: string[];
  kind?: "pop" | "rise" | "type" | "slam" | "mask"; color?: string; until?: number; align?: "center" | "left"; font?: "display" | "body"; z?: number;
}> = ({ seg, x, y, text, size = 96, maxW, hi = [], kind = "pop", color, until, align = "center", font = "display", z }) => {
  const { t } = useClock();
  const { W } = useUnits();
  const th = useTheme();
  if (!seg) return null;
  const toks = textTokens(text ?? seg.text);
  const timed = text ? null : alignWords(seg);
  const seen: Record<string, number> = {};
  const times = toks.map((tk, i) => {
    if (timed) return timed[i].start;
    const key = tk.toLowerCase();
    const n = seen[key] ?? 0;
    seen[key] = n + 1;
    return cue(seg, tk, n);
  });
  // монотонность: каждое следующее слово не раньше предыдущего
  for (let i = 1; i < times.length; i++) times[i] = Math.max(times[i], times[i - 1] + 0.04);
  // окно чтения: не меньше 1 с на 3 слова от первого слова и 0.6 с после последнего
  const out = until == null ? null : Math.max(until, times[0] + toks.length / 3, times[times.length - 1] + 0.6);
  const STAG = 0.05, OUT = 0.28; // уход волной: шаг между словами и длительность ухода слова
  if (t < times[0] - 0.05 || (out != null && t > out + OUT + STAG * toks.length)) return null;
  const isHi = (w: string) => hi.some((h) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").startsWith(h.toLowerCase()));
  const family = font === "display" ? th.fontDisplay : th.fontBody;
  const torn = th.edge === "torn";
  return (
    <div style={{ position: "absolute", left: x, top: y, width: maxW ?? W * 0.8, transform: "translate(-50%,-50%)", textAlign: align, lineHeight: 1.35, zIndex: z }}>
      {toks.map((w, i) => {
        const d = t - times[i];
        const H = isHi(w);
        const fs = size * (H ? 1.3 : 1);
        if (d < 0) return <span key={i} style={{ display: "inline-block", fontSize: fs, marginRight: size * 0.25, visibility: "hidden", fontFamily: family, fontWeight: 900, textTransform: font === "display" ? "uppercase" : undefined }}>{w}</span>;
        const p = clamp(d / (kind === "slam" ? 0.22 : 0.28), 0, 1);
        let tr = "";
        if (kind === "pop") tr = `scale(${EASE.back(p)})`;
        if (kind === "rise") tr = `translateY(${(1 - EASE.out(p)) * size * 0.6}px)`;
        if (kind === "slam") tr = `scale(${(1 + (1 - EASE.out(p)) * 1.4).toFixed(3)})`;
        if (kind === "mask") tr = `translateY(${((1 - EASE.out(p)) * 110).toFixed(1)}%)`;
        // акцент: короткий толчок после появления
        if (H) tr += ` scale(${(1 + 0.12 * Math.sin(Math.PI * clamp((d - 0.25) / 0.3, 0, 1))).toFixed(3)})`;
        // уход волной: слово поднимается и гаснет
        const q = out == null ? 0 : clamp((t - out - i * STAG) / OUT, 0, 1);
        if (q > 0) tr += ` translateY(${(-EASE.in(q) * size * 0.5).toFixed(1)}px)`;
        const op = (kind === "type" ? (p > 0 ? 1 : 0) : kind === "mask" ? 1 : Math.min(1, p * (kind === "slam" ? 4 : 2))) * (1 - q);
        // подчёркивание маркером под акцентом (в бумажной теме слово и так на цветной полоске)
        const ul = H && !torn ? clamp((d - 0.15) / 0.3, 0, 1) : 0;
        const word = (
          <span style={{
            display: "inline-block", position: "relative", fontFamily: family, fontWeight: 900, fontSize: fs,
            color: H ? (torn ? COLORS.ink : th.accent) : color ?? th.ink, opacity: op,
            textTransform: font === "display" ? "uppercase" : undefined,
            // в бумажной теме каждое слово на своей полоске бумаги (читается на любом фоне), в остальных — тень
            ...(torn
              ? { backgroundColor: H ? th.accent2 : th.card, padding: "0 12px", boxShadow: "3px 5px 0 rgba(30,20,10,0.25)", transform: `${tr} rotate(${((random(`say${i}${w}`) - 0.5) * 4).toFixed(1)}deg)` }
              : { transform: tr, textShadow: `0 3px 12px ${th.bg}, 0 0 4px ${th.bg}` }),
          }}>
            {ul > 0 ? <span style={{ position: "absolute", left: "-4%", bottom: "6%", width: "108%", height: "0.16em", background: th.accent2, opacity: 0.85,
              transform: `scaleX(${EASE.out(ul).toFixed(3)}) rotate(-1.5deg)`, transformOrigin: "0 50%", zIndex: -1, borderRadius: "0.08em" }} /> : null}
            {w}
          </span>
        );
        // mask: слово выезжает из-под невидимой линии (обрезка по своей строке)
        return kind === "mask"
          ? <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "bottom", marginRight: size * 0.25, padding: "0 0.06em" }}>{word}</span>
          : <span key={i} style={{ display: "inline-block", marginRight: size * 0.25 }}>{word}</span>;
      })}
    </div>
  );
};

// ───────────────────────── ПЕРЕДНИЙ ПЛАН (ГЛУБИНА) ─────────────────────────

const FG_PAPERS = ["#C9B48F", "#F2B632", "#D93829", "#8CCBB4", "#F6F0E2", "#2F6DB5"];

/**
 * Передний план: 2–4 размытых клочка бумаги по краям кадра, «ближе к объективу».
 * При движении камеры (CamPath/Camera) плывут быстрее остального — даёт глубину.
 * Кладите ВНУТРЬ CamPath/Camera, последним элементом сцены. seed — свой для каждой сцены.
 *   <Foreground at={s.start} until={s.end} seed="s3" />
 */
export const Foreground: React.FC<{ at: number; until?: number; seed?: string; count?: number; blur?: number }> = ({
  at, until, seed = "fg", count = 3, blur = 7,
}) => {
  const { W, H } = useUnits();
  const cam = React.useContext(CamCtx);
  // привязка к КАДРУ (а не к миру): клочки всегда у краёв, при движении камеры лишь слегка обгоняют её
  const zoom = cam.zoom ?? 1;
  const cx = cam.cx ?? W / 2, cy = cam.cy ?? H / 2;
  // только углы кадра: клочки сверху посередине и справа на трети высоты закрывали ярлыки и надписи (ролик Ever Given, 2026-11-01)
  const spots: [number, number][] = [[-0.04, 0.12], [1.04, 0.88], [0.96, -0.08], [0.03, 1.06]];
  const n = Math.max(1, Math.min(spots.length, count));
  const start = Math.floor(random(seed) * spots.length);
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const [fx, fy] = spots[(start + i * 2) % spots.length];
        const w = 240 + random(`${seed}w${i}`) * 200, h = 150 + random(`${seed}h${i}`) * 130;
        const x = cx + ((fx - 0.5) * W) / zoom - cam.dx * 0.3;
        const y = cy + ((fy - 0.5) * H) / zoom - cam.dy * 0.3;
        return (
          <Scrap
            key={i} x={x} y={y} w={w / zoom} h={h / zoom} seed={`${seed}-fg${i}`} color={FG_PAPERS[Math.floor(random(`${seed}c${i}`) * FG_PAPERS.length)]}
            rot={(random(`${seed}r${i}`) - 0.5) * 40} at={at} until={until} from="fade" out="fade" z={300} jkey={`${seed}-fg${i}`} free
            style={{ filter: `blur(${blur}px)`, opacity: 0.88 }} fit={false}
          />
        );
      })}
    </>
  );
};

// ───────────────────────── МОРФИНГ (ПЕРЕТЕКАНИЕ ФОРМЫ) ─────────────────────────

const starPath = (n: number, ro: number, ri: number) => {
  const pts = Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 === 0 ? ro : ri;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    return `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`;
  });
  return `M${pts.join(" L")} Z`;
};
const polyPath = (n: number, r: number, rot = -Math.PI / 2) =>
  `M${Array.from({ length: n }, (_, i) => `${(50 + Math.cos(rot + (i * 2 * Math.PI) / n) * r).toFixed(1)} ${(50 + Math.sin(rot + (i * 2 * Math.PI) / n) * r).toFixed(1)}`).join(" L")} Z`;

/** Готовые формы для Morph (холст 100×100). */
export const MORPH_SHAPES: Record<string, string> = {
  circle: "M50 6 A44 44 0 1 1 49.99 6 Z",
  coin: "M50 6 A44 44 0 1 1 49.99 6 Z",
  square: "M8 8 H92 V92 H8 Z",
  bar: "M30 6 H70 V94 H30 Z",
  triangle: "M50 6 L94 90 H6 Z",
  diamond: "M50 4 L96 50 L50 96 L4 50 Z",
  hexagon: polyPath(6, 46),
  star: starPath(5, 48, 20),
  burst: starPath(12, 48, 34),
  heart: "M50 90 C10 60 4 32 24 20 C38 12 50 22 50 32 C50 22 62 12 76 20 C96 32 90 60 50 90 Z",
  drop: "M50 4 C62 26 82 44 82 64 A32 32 0 0 1 18 64 C18 44 38 26 50 4 Z",
  arrowUp: "M50 4 L92 46 H66 V96 H34 V46 H8 Z",
  arrowDown: "M50 96 L92 54 H66 V4 H34 V54 H8 Z",
  plus: "M38 6 H62 V38 H94 V62 H62 V94 H38 V62 H6 V38 H38 Z",
  house: "M50 6 L94 44 H82 V94 H18 V44 H6 Z",
  barrel: "M24 8 H76 Q88 50 76 92 H24 Q12 50 24 8 Z",
  shield: "M50 4 L90 18 V48 C90 72 72 88 50 96 C28 88 10 72 10 48 V18 Z",
  bubble: "M14 14 H86 Q94 14 94 22 V60 Q94 68 86 68 H46 L26 90 L28 68 H14 Q6 68 6 60 V22 Q6 14 14 14 Z",
};

const N_PTS = 96;
const sampleCache = new Map<string, [number, number][]>();
export const sampleShape = (d: string): [number, number][] => {
  const hit = sampleCache.get(d);
  if (hit) return hit;
  let pts: [number, number][] = [];
  try {
    const ns = "http://www.w3.org/2000/svg";
    const svgEl = document.createElementNS(ns, "svg");
    const el = document.createElementNS(ns, "path");
    el.setAttribute("d", d);
    svgEl.appendChild(el);
    svgEl.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
    document.body.appendChild(svgEl);
    const L = el.getTotalLength();
    for (let i = 0; i < N_PTS; i++) {
      const q = el.getPointAtLength((i / N_PTS) * L);
      pts.push([q.x, q.y]);
    }
    document.body.removeChild(svgEl);
  } catch {
    pts = Array.from({ length: N_PTS }, (_, i) => [50 + 44 * Math.cos((i / N_PTS) * Math.PI * 2), 50 + 44 * Math.sin((i / N_PTS) * Math.PI * 2)]);
  }
  sampleCache.set(d, pts);
  return pts;
};
/** Сопоставление точек второй формы с первой (сдвиг по кругу и направление) — чтобы форма перетекала, а не «выворачивалась». */
const alignCache = new Map<string, [number, number][]>();
export const alignTo = (a: [number, number][], b: [number, number][], key: string) => {
  const hit = alignCache.get(key);
  if (hit) return hit;
  let best = b, bestCost = Infinity;
  for (const cand of [b, [...b].reverse()]) {
    for (let k = 0; k < N_PTS; k++) {
      let cost = 0;
      for (let i = 0; i < N_PTS; i += 2) {
        const p = cand[(i + k) % N_PTS];
        cost += (p[0] - a[i][0]) ** 2 + (p[1] - a[i][1]) ** 2;
      }
      if (cost < bestCost) { bestCost = cost; best = Array.from({ length: N_PTS }, (_, i) => cand[(i + k) % N_PTS]); }
    }
  }
  alignCache.set(key, best);
  return best;
};
export const mixHex = (a: string, b: string, k: number) => {
  const pa = /^#([0-9a-f]{6})$/i.exec(a), pb = /^#([0-9a-f]{6})$/i.exec(b);
  if (!pa || !pb) return k < 0.5 ? a : b;
  const na = parseInt(pa[1], 16), nb = parseInt(pb[1], 16);
  const ch = (sh: number) => Math.round(((na >> sh) & 255) * (1 - k) + ((nb >> sh) & 255) * k);
  return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("")}`;
};

/**
 * Форма ПЕРЕТЕКАЕТ в другую (настоящий морфинг): монета → капля нефти, стрелка вверх → вниз, дом → щит.
 * shapes — названия из MORPH_SHAPES (circle coin square bar triangle diamond hexagon star burst heart drop
 *          arrowUp arrowDown plus house barrel shield bubble) или свой SVG-контур (d, холст 100×100, один замкнутый контур).
 * times[i] — когда начинается превращение в shapes[i] (times[0] — появление). colors[i], texts[i] — цвет и надпись формы i.
 *   <Morph x={W/2} y={H/2} w={360} h={360} shapes={["coin", "drop"]} times={[s.start + 0.2, cue(s, "oil")]}
 *          colors={[COLORS.yellow, COLORS.ink]} texts={["$", ""]} />
 */
export const Morph: React.FC<{
  x: number; y: number; w: number; h: number; shapes: string[]; times: number[];
  colors?: string[]; texts?: string[]; textColor?: string; dur?: number; until?: number; out?: ExitKind; rot?: number; z?: number; ink?: string;
}> = ({ x, y, w, h, shapes, times, colors = [], texts = [], textColor, dur = 0.65, until, out, rot = 0, z, ink }) => {
  const { t } = useClock();
  const th = useTheme();
  const paths = shapes.map((sh) => MORPH_SHAPES[sh] ?? sh);
  let i = 0;
  times.forEach((tt, k) => { if (t >= tt && k < paths.length) i = k; });
  const cur = sampleShape(paths[i]);
  let pts = cur, color = colors[i] ?? th.accent, wob = 0;
  let textA = texts[i] ?? "", textB = "", mixT = 1;
  if (i > 0) {
    const k = clamp((t - times[i]) / dur, 0, 1);
    if (k < 1) {
      const prev = sampleShape(paths[i - 1]);
      const tgt = alignTo(prev, cur, `${paths[i - 1]}|${paths[i]}`);
      const e = EASE.smooth(k);
      pts = prev.map((p, j) => [p[0] + (tgt[j][0] - p[0]) * e, p[1] + (tgt[j][1] - p[1]) * e] as [number, number]);
      color = mixHex(colors[i - 1] ?? th.accent, colors[i] ?? th.accent, e);
      wob = Math.sin(k * Math.PI) * 8; // лёгкий поворот «в процессе»
      textA = texts[i - 1] ?? ""; textB = texts[i] ?? ""; mixT = e;
    }
  }
  const d = `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" L")} Z`;
  const tc = (bg: string) => textColor ?? (/^#([0-9a-f]{6})$/i.test(bg) && parseInt(bg.slice(1), 16) < 0x808080 ? COLORS.cream : COLORS.ink);
  const label = (txt: string, op: number) =>
    txt && op > 0.01 ? <text x="50" y="62" textAnchor="middle" fontSize="34" fontFamily="Impact, 'Arial Black', sans-serif" fill={tc(color)} opacity={op}>{txt}</text> : null;
  return (
    <CutOut x={x} y={y} w={w} h={h} at={times[0]} until={until} out={out} rot={rot + wob} z={z}>
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
        <path d={d} fill={color} stroke={ink ?? COLORS.ink} strokeWidth={3.5} strokeLinejoin="round" />
        {mixT < 1 ? <>{label(textA, 1 - Math.min(1, mixT * 2))}{label(textB, Math.max(0, mixT * 2 - 1))}</> : label(textA, 1)}
      </svg>
    </CutOut>
  );
};
