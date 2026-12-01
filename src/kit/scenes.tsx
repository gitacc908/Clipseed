/**
 * Фоны сцен стиля «стикманы», нарисованные кодом в мультяшной манере: небо с градиентом, слои холмов/дюн
 * с объёмом (светлый гребень, тень к низу), дальние слои бледнее, деревья и кусты в два тона, мелкие детали.
 *   <InkScene kind="savanna" weather="clear" />
 *   kind:    white | desert | savanna | sunset | night | cave | snow | forest | field | beach | room
 *   weather: clear (маленькие белые облака) | cloudy | rain (тёмные тучи + дождь, без солнца) | storm (+ молнии) | snow
 *   night:   ночной вариант (тёмное небо, луна, звёзды); kind="night" — ночная саванна.
 * Персонажей ставьте ногами на землю: y = ground(H) (≈ 86% кадра).
 * Своя картинка-фон из папки backgrounds/: <Backdrop name="cave1" /> (медленно наезжает).
 * Фон живой: облака плывут, трава и деревья чуть колышутся, звёзды мерцают.
 */
import React from "react";
import { AbsoluteFill, Img, getInputProps, random } from "remotion";
import { registerPicture, useClock, useUnits } from "./index";
import { INK, Rain, Snow, Stars } from "./fx";

const f = (v: number) => v.toFixed(1);
const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
/** Линия земли, на которой стоят персонажи. */
export const ground = (H: number) => H * 0.86;

export type SceneKind = "white" | "desert" | "savanna" | "sunset" | "night" | "cave" | "snow" | "forest" | "field" | "beach" | "room";
export type Weather = "clear" | "cloudy" | "rain" | "storm" | "snow";

// ───────────────────────── ЦВЕТ ─────────────────────────
const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** Смешать два цвета (k = 0 → a, 1 → b). */
const mix = (a: string, b: string, k: number) => {
  const A = hex(a), B = hex(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
const NIGHT = "#1B2445";

// ───────────────────────── ФОРМЫ ─────────────────────────
/** Гладкая линия через точки (Catmull-Rom → кубические Безье). */
const smooth = (pts: [number, number][]) => {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
};
/** Замкнутая гладкая форма через точки. */
const smoothClosed = (pts: [number, number][]) => {
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + " Z";
};
/** Неровная «живая» клякса вокруг эллипса (кроны, камни, края пещеры) — не идеальный круг, как у рисунка от руки. */
const blob = (cx: number, cy: number, rx: number, ry: number, key: string, n = 11, jit = 0.16, flatBottom = false) =>
  smoothClosed(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + (random(`${key}${i}`) - 0.5) * 2 * jit;
    let y = cy + Math.sin(a) * ry * k;
    if (flatBottom && Math.sin(a) > 0.2) y = cy + ry * 0.55 + Math.sin(a) * ry * 0.15;
    return [cx + Math.cos(a) * rx * k, y] as [number, number];
  }));
/** Фильтры «рисунок от руки» (линии чуть дрожат) и зерно бумаги/краски. */
const HandDefs: React.FC<{ id: string }> = ({ id }) => (
  <defs>
    <filter id={`${id}hand`} x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves={2} seed={7} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={6} xChannelSelector="R" yChannelSelector="G" />
    </filter>
    <filter id={`${id}grain`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={3} result="g" />
      <feColorMatrix type="matrix" values="0 0 0 0 0.18  0 0 0 0 0.12  0 0 0 0 0.06  0 0 0 0.55 -0.18" />
    </filter>
  </defs>
);
/** Зерно поверх всей сцены (как краска на бумаге). */
const Grain: React.FC<{ W: number; H: number; id: string; o?: number }> = ({ W, H, id, o = 0.5 }) => (
  <rect x={0} y={0} width={W} height={H} filter={`url(#${id}grain)`} opacity={o} style={{ mixBlendMode: "multiply" }} />
);
/** Штриховка-фактура по земле: короткие дуги и точки, темнее земли. */
const hatch = (W: number, H: number, y0: number, y1: number, color: string, key: string, n = 46) =>
  Array.from({ length: n }, (_, i) => {
    const x = W * random(`${key}x${i}`), y = H * (y0 + (y1 - y0) * random(`${key}y${i}`)), w = H * (0.012 + random(`${key}w${i}`) * 0.02);
    return random(`${key}k${i}`) < 0.55
      ? <path key={`${key}${i}`} d={`M${f(x - w)} ${f(y)} Q${f(x)} ${f(y - w * 0.35)} ${f(x + w)} ${f(y)}`} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.55} />
      : <circle key={`${key}${i}`} cx={x} cy={y} r={H * 0.0028} fill={color} opacity={0.5} />;
  });

/** Гребень слоя холмов: волнистая линия на высоте y (доля H). */
const ridge = (W: number, H: number, y: number, amp: number, seed: string, n = 7): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => [(i / n) * (W + 200) - 100, H * (y + (random(`${seed}${i}`) - 0.5) * 2 * amp)] as [number, number]);

/**
 * Слой земли: заливка градиентом (светлее у гребня, темнее к низу), светлая полоска под гребнем, контур.
 */
const Layer: React.FC<{ W: number; H: number; pts: [number, number][]; top: string; bottom: string; rim?: string; sw?: number; id: string }> = ({ W, H, pts, top, bottom, rim, sw = 3.5, id }) => {
  const edge = smooth(pts);
  const d = `${edge} L${W + 120} ${H + 40} L-120 ${H + 40} Z`;
  const minY = Math.min(...pts.map((p) => p[1]));
  return (
    <g>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1={minY} x2="0" y2={H} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={d} /></clipPath>
      </defs>
      <path d={d} fill={`url(#${id}g)`} />
      {rim && <path d={edge} transform="translate(0 7)" stroke={rim} strokeWidth={6} fill="none" opacity={0.7} clipPath={`url(#${id}c)`} strokeLinecap="round" />}
      <path d={edge} stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
    </g>
  );
};

/** Облако: пухлое, плоское снизу; светлый верх, тень снизу, тонкий контур. Плывёт. */
const Cloud: React.FC<{ x: number; y: number; s: number; light: string; shade: string; id: string }> = ({ x, y, s, light, shade, id }) => {
  const puffs: [number, number, number][] = [[-0.36, 0.02, 0.24], [-0.12, -0.14, 0.3], [0.17, -0.1, 0.26], [0.38, 0.04, 0.2]];
  const base = (p: Record<string, unknown>) => (
    <>
      {puffs.map(([cx, cy, r], i) => <circle key={i} cx={cx * s} cy={cy * s} r={r * s} {...p} />)}
      <rect x={-0.56 * s} y={0} width={1.12 * s} height={0.24 * s} rx={0.12 * s} {...p} />
    </>
  );
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <defs><clipPath id={`${id}c`}>{base({})}</clipPath></defs>
      {base({ fill: INK, stroke: INK, strokeWidth: 6 })}
      {base({ fill: light })}
      <rect x={-0.6 * s} y={0.06 * s} width={1.2 * s} height={0.3 * s} fill={shade} clipPath={`url(#${id}c)`} />
      <ellipse cx={-0.18 * s} cy={-0.2 * s} rx={0.1 * s} ry={0.05 * s} fill="#FFFFFF" opacity={0.7} />
    </g>
  );
};

/** Акация: ветвистый ствол, плоская «зонтичная» крона из неровных клякс в два тона, штрихи листвы. */
const Acacia: React.FC<{ x: number; y: number; s: number; sway: number; dark?: boolean; id: string }> = ({ x, y, s, sway, dark, id }) => {
  const lt = dark ? "#506E46" : "#93C25E", dk = dark ? "#33482E" : "#5C9440", tr = dark ? "#4A3628" : "#7E5333";
  const k = (v: number) => f(v * s);
  // ветви — толстые линии с контуром (сначала тёмная обводка, потом кора)
  const branches = [
    `M${k(0)} 0 C${k(0.01)} ${k(-0.2)} ${k(-0.02)} ${k(-0.38)} ${k(-0.04)} ${k(-0.5)}`,
    `M${k(-0.04)} ${k(-0.48)} C${k(-0.1)} ${k(-0.62)} ${k(-0.2)} ${k(-0.72)} ${k(-0.3)} ${k(-0.8)}`,
    `M${k(-0.035)} ${k(-0.5)} C${k(0.02)} ${k(-0.64)} ${k(0.08)} ${k(-0.74)} ${k(0.06)} ${k(-0.84)}`,
    `M${k(-0.02)} ${k(-0.42)} C${k(0.08)} ${k(-0.55)} ${k(0.22)} ${k(-0.68)} ${k(0.32)} ${k(-0.78)}`,
  ];
  const widths = [0.06, 0.035, 0.03, 0.032];
  const clumps: [number, number, number, number][] = [[0, -0.88, 0.3, 0.1], [-0.32, -0.84, 0.22, 0.085], [0.32, -0.82, 0.22, 0.08], [-0.14, -0.95, 0.2, 0.07], [0.16, -0.94, 0.2, 0.07], [-0.5, -0.8, 0.12, 0.05]];
  const crown = (p: Record<string, unknown>) => <>{clumps.map(([cx, cy, rx, ry], i) => <path key={i} d={blob(cx * s, cy * s, rx * s, ry * s, `${id}cl${i}`, 12, 0.14, true)} {...p} />)}</>;
  return (
    <g transform={`translate(${f(x)} ${f(y)}) rotate(${f(sway)} 0 0)`}>
      <ellipse cx={0} cy={0} rx={0.45 * s} ry={0.045 * s} fill="rgba(40,28,18,0.18)" />
      {branches.map((d, i) => <path key={"o" + i} d={d} stroke={INK} strokeWidth={widths[i] * s + 6} fill="none" strokeLinecap="round" />)}
      {branches.map((d, i) => <path key={"b" + i} d={d} stroke={tr} strokeWidth={widths[i] * s} fill="none" strokeLinecap="round" />)}
      <path d={`M${k(0.012)} ${k(-0.04)} C${k(0.02)} ${k(-0.2)} ${k(0.01)} ${k(-0.32)} ${k(-0.005)} ${k(-0.44)}`} stroke={mix(tr, "#000000", 0.3)} strokeWidth={0.012 * s} fill="none" strokeLinecap="round" />
      <defs><clipPath id={`${id}c`}>{crown({})}</clipPath></defs>
      {crown({ fill: INK, stroke: INK, strokeWidth: 7, strokeLinejoin: "round" })}
      {crown({ fill: dk })}
      <g clipPath={`url(#${id}c)`}>
        {clumps.map(([cx, cy, rx, ry], i) => <path key={i} d={blob(cx * s, (cy - 0.03) * s, rx * s * 0.95, ry * s * 0.75, `${id}hl${i}`, 10, 0.12)} fill={lt} />)}
        {Array.from({ length: 16 }, (_, i) => {
          const cx = (random(`${id}lx${i}`) - 0.5) * 0.9 * s, cy = (-0.86 + (random(`${id}ly${i}`) - 0.5) * 0.12) * s, w = 0.025 * s;
          return <path key={"l" + i} d={`M${f(cx - w)} ${f(cy)} Q${f(cx)} ${f(cy + w * 0.6)} ${f(cx + w)} ${f(cy)}`} stroke={dk} strokeWidth={Math.max(2, 0.007 * s)} fill="none" strokeLinecap="round" opacity={0.8} />;
        })}
      </g>
    </g>
  );
};

/** Лиственное дерево (лес): круглая крона в два тона. */
const RoundTree: React.FC<{ x: number; y: number; s: number; sway: number; dark?: boolean; id: string }> = ({ x, y, s, sway, dark, id }) => {
  const lt = dark ? "#4A6A44" : "#86BF55", dk = dark ? "#2F472D" : "#4F8A38";
  const blobs: [number, number, number][] = [[0, -0.72, 0.3], [-0.22, -0.6, 0.22], [0.22, -0.58, 0.22], [0, -0.52, 0.24]];
  const crown = (p: Record<string, unknown>) => <>{blobs.map(([cx, cy, r], i) => <circle key={i} cx={cx * s} cy={cy * s} r={r * s} {...p} />)}</>;
  return (
    <g transform={`translate(${f(x)} ${f(y)}) rotate(${f(sway)} 0 0)`}>
      <ellipse cx={0} cy={0} rx={0.32 * s} ry={0.045 * s} fill="rgba(40,28,18,0.16)" />
      <path d={`M${f(-0.06 * s)} 0 L${f(-0.04 * s)} ${f(-0.5 * s)} L${f(0.04 * s)} ${f(-0.5 * s)} L${f(0.06 * s)} 0 Z`} fill={dark ? "#4A3628" : "#8A5A36"} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      <defs><clipPath id={`${id}c`}>{crown({})}</clipPath></defs>
      {crown({ fill: INK, stroke: INK, strokeWidth: 7 })}
      {crown({ fill: dk })}
      <g clipPath={`url(#${id}c)`}>{blobs.map(([cx, cy, r], i) => <circle key={i} cx={(cx - 0.04) * s} cy={(cy - 0.05) * s} r={r * s * 0.9} fill={lt} />)}</g>
    </g>
  );
};

/** Ель: ярусы в два тона (свет слева, тень справа), по желанию снег на ветках. */
const Pine: React.FC<{ x: number; y: number; s: number; snow?: boolean; dark?: boolean }> = ({ x, y, s, snow, dark }) => {
  const lt = dark ? "#3E5A3E" : "#5E9A48", dk = dark ? "#2A3F2B" : "#3F7234";
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <ellipse cx={0} cy={0} rx={0.3 * s} ry={0.04 * s} fill="rgba(40,28,18,0.14)" />
      <rect x={-0.05 * s} y={-0.14 * s} width={0.1 * s} height={0.14 * s} fill="#7E5130" stroke={INK} strokeWidth={3} />
      {[0, 1, 2].map((i) => {
        const w = s * (0.36 - i * 0.08), y0 = -s * (0.12 + i * 0.24), hh = s * 0.4;
        return (
          <g key={i}>
            <path d={`M${f(-w)} ${f(y0)} L0 ${f(y0 - hh)} L${f(w)} ${f(y0)} Q0 ${f(y0 + s * 0.04)} ${f(-w)} ${f(y0)} Z`} fill={dk} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
            <path d={`M${f(-w + 4)} ${f(y0 - 1)} L0 ${f(y0 - hh + 6)} L0 ${f(y0 + s * 0.02)} Q${f(-w * 0.5)} ${f(y0 + s * 0.02)} ${f(-w + 4)} ${f(y0 - 1)} Z`} fill={lt} />
            {snow && <path d={`M${f(-w * 0.42)} ${f(y0 - hh * 0.56)} L0 ${f(y0 - hh)} L${f(w * 0.42)} ${f(y0 - hh * 0.56)} Q${f(w * 0.2)} ${f(y0 - hh * 0.48)} 0 ${f(y0 - hh * 0.55)} Q${f(-w * 0.2)} ${f(y0 - hh * 0.48)} ${f(-w * 0.42)} ${f(y0 - hh * 0.56)} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />}
          </g>
        );
      })}
    </g>
  );
};

/** Куст в два тона. */
const Bush: React.FC<{ x: number; y: number; s: number; dark?: boolean; sway: number; id: string }> = ({ x, y, s, dark, sway, id }) => {
  const lt = dark ? "#4A6A44" : "#86BF55", dk = dark ? "#2F472D" : "#4F8A38";
  const b: [number, number, number][] = [[-0.25, -0.18, 0.2], [0, -0.28, 0.25], [0.26, -0.17, 0.19], [0, -0.12, 0.22]];
  const shape = (p: Record<string, unknown>) => <>{b.map(([cx, cy, r], i) => <circle key={i} cx={cx * s} cy={cy * s} r={r * s} {...p} />)}<rect x={-0.42 * s} y={-0.16 * s} width={0.84 * s} height={0.16 * s} {...p} /></>;
  return (
    <g transform={`translate(${f(x)} ${f(y)}) skewX(${f(sway)})`}>
      <defs><clipPath id={`${id}c`}>{shape({})}</clipPath></defs>
      {shape({ fill: INK, stroke: INK, strokeWidth: 7 })}
      {shape({ fill: dk })}
      <g clipPath={`url(#${id}c)`}>{b.map(([cx, cy, r], i) => <circle key={i} cx={(cx - 0.03) * s} cy={(cy - 0.05) * s} r={r * s * 0.86} fill={lt} />)}</g>
    </g>
  );
};

/** Пучок травы: лезвия в два тона, колышется. */
const Tuft: React.FC<{ x: number; y: number; s: number; t: number; color: string }> = ({ x, y, s, t, color }) => {
  const sw = Math.sin(t * 1.6 + x * 0.013) * 5;
  const blades = [[-0.22, 0.75, -0.35], [-0.08, 1, -0.12], [0.06, 0.9, 0.1], [0.2, 0.7, 0.32]];
  return (
    <g transform={`translate(${f(x)} ${f(y)}) rotate(${f(sw)})`}>
      {blades.map(([bx, hh, lean], i) => (
        <path key={i} d={`M${f(bx * s - s * 0.05)} 0 Q${f(bx * s + lean * s * 0.3)} ${f(-hh * s * 0.55)} ${f(bx * s + lean * s)} ${f(-hh * s)} Q${f(bx * s + lean * s * 0.2)} ${f(-hh * s * 0.45)} ${f(bx * s + s * 0.05)} 0 Z`}
          fill={i % 2 ? color : mix(color, "#000000", 0.18)} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      ))}
    </g>
  );
};

/** Камешек с бликом и тенью. */
const Pebble: React.FC<{ x: number; y: number; s: number; color: string }> = ({ x, y, s, color }) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>
    <ellipse cx={s * 0.08} cy={s * 0.06} rx={s * 0.55} ry={s * 0.16} fill="rgba(40,28,18,0.15)" />
    <path d={`M${f(-s * 0.5)} 0 Q${f(-s * 0.45)} ${f(-s * 0.42)} 0 ${f(-s * 0.45)} Q${f(s * 0.48)} ${f(-s * 0.4)} ${f(s * 0.5)} 0 Z`} fill={color} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
    <path d={`M${f(-s * 0.25)} ${f(-s * 0.28)} Q${f(-s * 0.05)} ${f(-s * 0.38)} ${f(s * 0.12)} ${f(-s * 0.34)}`} stroke="#FFFFFF" strokeWidth={Math.max(2, s * 0.07)} fill="none" opacity={0.6} strokeLinecap="round" />
  </g>
);

/** Солнце: свечение и диск с градиентом. */
const Sun: React.FC<{ x: number; y: number; r: number; t: number; id: string; color?: string }> = ({ x, y, r, t, id, color = "#F7A23B" }) => (
  <g transform={`translate(${f(x)} ${f(y)}) scale(${f(1 + Math.sin(t * 1.1) * 0.015)})`}>
    <defs>
      <radialGradient id={`${id}glow`}><stop offset="0.45" stopColor="#FFE7A3" stopOpacity={0.7} /><stop offset="1" stopColor="#FFE7A3" stopOpacity={0} /></radialGradient>
      <radialGradient id={`${id}disc`} cx="0.4" cy="0.38"><stop offset="0" stopColor="#FFD56A" /><stop offset="1" stopColor={color} /></radialGradient>
    </defs>
    <circle r={r * 2.1} fill={`url(#${id}glow)`} />
    <circle r={r} fill={`url(#${id}disc)`} />
  </g>
);

/** Луна: полумесяц со свечением. */
const Moon: React.FC<{ x: number; y: number; r: number; id: string }> = ({ x, y, r, id }) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>
    <defs><radialGradient id={`${id}mg`}><stop offset="0.4" stopColor="#FFF3C4" stopOpacity={0.35} /><stop offset="1" stopColor="#FFF3C4" stopOpacity={0} /></radialGradient></defs>
    <circle r={r * 2.4} fill={`url(#${id}mg)`} />
    <path d={`M${f(r * 0.2)} ${f(-r)} A${f(r)} ${f(r)} 0 1 0 ${f(r * 0.95)} ${f(r * 0.45)} A${f(r * 0.8)} ${f(r * 0.8)} 0 1 1 ${f(r * 0.2)} ${f(-r)} Z`} fill="#FFF3C4" stroke={INK} strokeWidth={3} />
  </g>
);

// ───────────────────────── ПАЛИТРЫ СЦЕН ─────────────────────────
type Pal = { sky: [string, string]; layers: [string, string][]; rim?: string };
const PAL: Record<string, Pal> = {
  desert: { sky: ["#86CBE6", "#D8F0F6"], layers: [["#F4DDAB", "#EACB8E"], ["#EDC98A", "#DDB06A"], ["#E2B56E", "#C9944F"]], rim: "#FBEBC4" },
  savanna: { sky: ["#86CBE6", "#D8F0F6"], layers: [["#B9D18F", "#A6C27C"], ["#E9CF84", "#D7B263"], ["#DDB566", "#C29047"]], rim: "#F6E3A8" },
  sunset: { sky: ["#F09A63", "#FCDBA4"], layers: [["#C98868", "#B4704F"], ["#A86A4C", "#8C5238"]], rim: "#E8A27D" },
  snow: { sky: ["#A9C1D3", "#E3EDF3"], layers: [["#EEF4F8", "#DCE7EF"], ["#FFFFFF", "#E2ECF3"]], rim: "#FFFFFF" },
  forest: { sky: ["#86CBE6", "#D8F0F6"], layers: [["#A6CB82", "#8FB86C"], ["#86B95C", "#6E9F48"]], rim: "#C3E09F" },
  field: { sky: ["#86CBE6", "#D8F0F6"], layers: [["#B9D18F", "#A6C27C"], ["#ECD088", "#D8B060"]], rim: "#F7E4A6" },
  beach: { sky: ["#86CBE6", "#D8F0F6"], layers: [["#F3DDA6", "#E6C584"]], rim: "#FFF0C8" },
};
const nightPal = (p: Pal): Pal => ({
  sky: ["#121A38", "#2D3B66"], rim: mix(p.rim ?? "#FFFFFF", NIGHT, 0.65),
  layers: p.layers.map(([a, b]) => [mix(a, NIGHT, 0.62), mix(b, NIGHT, 0.68)] as [string, string]),
});
const rainPal = (p: Pal): Pal => ({
  sky: ["#7D8C99", "#B7C3CC"], rim: mix(p.rim ?? "#FFFFFF", "#7D8C99", 0.4),
  layers: p.layers.map(([a, b]) => [mix(a, "#6E7A86", 0.3), mix(b, "#5E6A76", 0.35)] as [string, string]),
});

/** Картинка пользователя для вида сцены (если такая лежит в backgrounds/): нарисованный фон красивее кодового. */
const userBackdrop = (kind: SceneKind, dark: boolean, weather: Weather): string | null => {
  const wet = weather === "rain" || weather === "storm";
  const cand: Record<string, string[]> = {
    savanna: wet ? ["savanna_storm"] : dark ? ["savanna_night"] : ["savanna_day"],
    night: wet ? ["savanna_storm"] : ["savanna_night"],
    sunset: ["savanna_sunset"],
    desert: dark ? ["desert_night"] : ["desert_day"],
    cave: dark ? ["cave_night"] : ["cave"],
    snow: weather === "snow" || wet ? ["ice_age_blizzard", "ice_age_day"] : dark ? ["ice_age_night"] : ["ice_age_day"],
    forest: ["forest_day"],
    beach: ["beach_day"],
    room: dark ? ["bedroom_night"] : ["bedroom_day"],
  };
  const list = ((getInputProps() as { backgrounds?: string[] }).backgrounds ?? []).map((b) => b.toLowerCase());
  return (cand[kind] ?? []).find((n) => list.includes(n)) ?? null;
};

export const InkScene: React.FC<{ kind?: SceneKind; night?: boolean; weather?: Weather; seed?: number; sun?: boolean; drawn?: boolean; z?: number }> = ({
  kind = "white", night = false, weather = "clear", seed = 1, sun = true, drawn = false, z,
}) => {
  const { W, H } = useUnits();
  const { t } = useClock();
  const uid = React.useId().replace(/:/g, "");
  // есть подходящая картинка пользователя — ставим её (погода поверх — живыми эффектами); drawn — всё равно рисовать кодом
  const ub = drawn ? null : userBackdrop(kind, night || kind === "night", weather);
  if (ub) {
    return (
      <AbsoluteFill style={{ zIndex: z }}>
        <Backdrop name={ub} />
        {(weather === "rain" || weather === "storm") && <Rain w={W} h={H} density={weather === "storm" ? 1.5 : 1.1} />}
        {weather === "snow" && <Snow w={W} h={H} />}
      </AbsoluteFill>
    );
  }
  const r = (k: string) => random(`${kind}${seed}${k}`);
  const dark = night || kind === "night";
  const wet = weather === "rain" || weather === "storm";
  const g = ground(H);

  if (kind === "white") return <AbsoluteFill style={{ background: "#FFFFFF", zIndex: z }} />;
  if (kind === "room") return <Room W={W} H={H} night={night} t={t} uid={uid} />;
  if (kind === "cave") return <Cave W={W} H={H} night={night} wet={wet} t={t} uid={uid} seed={seed} />;

  const baseKey = kind === "night" ? "savanna" : kind;
  let pal = PAL[baseKey] ?? PAL.savanna;
  if (dark) pal = nightPal(pal); else if (wet) pal = rainPal(pal);
  const svg: React.ReactNode[] = [];
  const over: React.ReactNode[] = [];

  // небо
  svg.push(
    <defs key="skyd"><linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.sky[0]} /><stop offset="1" stopColor={pal.sky[1]} /></linearGradient></defs>,
    <rect key="sky" x={0} y={0} width={W} height={H} fill={`url(#${uid}sky)`} />,
  );
  if (dark) {
    over.push(<Stars key="stars" w={W} h={H * 0.5} count={50} />);
    svg.push(<Moon key="moon" x={W * (0.78 + r("m") * 0.1)} y={H * 0.15} r={H * 0.065} id={uid} />);
  } else if (kind === "sunset") {
    svg.push(<Sun key="sun" x={W * 0.5} y={H * 0.6} r={H * 0.15} t={t} id={uid} color="#F2803A" />);
  } else if (sun && !wet && weather !== "cloudy" && kind !== "snow") {
    svg.push(<Sun key="sun" x={W * (0.66 + r("s") * 0.18)} y={H * 0.15} r={H * 0.075} t={t} id={uid} />);
  }
  // облака: ясно — много маленьких белых; пасмурно — крупнее; дождь — тёмные тучи на всё небо
  if (!dark || wet) {
    const n = wet ? 9 : weather === "cloudy" ? 7 : 6;
    const sunsetSky = kind === "sunset" && !wet;
    const light = wet ? "#8E98A6" : dark ? "#3C4A70" : sunsetSky ? "#FDDCBC" : weather === "cloudy" ? "#F3F6F8" : "#FFFFFF";
    const shade = wet ? "#6D7684" : dark ? "#2C3858" : sunsetSky ? "#EEAA86" : "#D9E8F1";
    for (let i = 0; i < n; i++) {
      const s = H * (wet ? 0.26 + r(`cs${i}`) * 0.14 : weather === "cloudy" ? 0.16 + r(`cs${i}`) * 0.08 : 0.07 + r(`cs${i}`) * 0.05);
      const speed = 6 + r(`cv${i}`) * 8;
      const x = (((r(`cx${i}`) * (W + s * 2) + t * speed) % (W + s * 2)) + (W + s * 2)) % (W + s * 2) - s;
      const y = H * (wet ? 0.03 + r(`cy${i}`) * 0.2 : 0.06 + r(`cy${i}`) * 0.28);
      svg.push(<Cloud key={`c${i}`} x={x} y={y} s={s} light={light} shade={shade} id={`${uid}c${i}`} />);
    }
  }

  // земля по видам
  const L = pal.layers;
  const lay = (y: number, amp: number, i: number, sw = 3.5) => (
    <Layer key={`l${i}`} W={W} H={H} pts={ridge(W, H, y, amp, `${kind}${seed}l${i}`)} top={L[i][0]} bottom={L[i][1]} rim={pal.rim} sw={sw} id={`${uid}l${i}`} />
  );
  const grass = dark ? "#55663F" : wet ? "#6F8A4A" : "#7FAE4B";
  switch (baseKey) {
    case "desert": {
      svg.push(lay(0.56, 0.025, 0, 2.5), lay(0.66, 0.03, 1, 3), lay(0.79, 0.015, 2));
      // рябь на песке и трещины
      for (let i = 0; i < 7; i++) {
        const x = W * r(`rp${i}`), y = H * (0.83 + r(`rq${i}`) * 0.12), w = W * 0.05;
        svg.push(<path key={`rp${i}`} d={`M${f(x - w)} ${f(y)} Q${f(x)} ${f(y - 8)} ${f(x + w)} ${f(y)}`} stroke={mix(L[2][1], "#000000", 0.18)} strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.6} />);
      }
      svg.push(...hatch(W, H, 0.6, 0.99, mix(L[2][1], "#5A3A1A", 0.35), `${kind}${seed}h`, 60));
      for (let i = 0; i < 3; i++) svg.push(<Pebble key={`pb${i}`} x={W * (0.08 + r(`px${i}`) * 0.84)} y={H * (0.84 + r(`py${i}`) * 0.1)} s={H * (0.03 + r(`ps${i}`) * 0.025)} color={dark ? "#5A5A62" : "#B5AEA3"} />);
      for (let i = 0; i < 2; i++) svg.push(<Tuft key={`tf${i}`} x={W * (0.1 + r(`tx${i}`) * 0.8)} y={H * (0.8 + r(`ty${i}`) * 0.06)} s={H * 0.06} t={t} color={dark ? "#6B6450" : "#B49A5A"} />);
      break;
    }
    case "savanna":
    case "field": {
      svg.push(lay(0.55, 0.03, 0, 2.5), lay(0.66, 0.018, 1, 3));
      if (baseKey === "savanna") {
        svg.push(lay(0.8, 0.012, 2));
        svg.push(...hatch(W, H, 0.68, 0.99, mix(L[2][1], "#5A3A1A", 0.3), `${kind}${seed}h`, 50));
        const n = 2 + Math.floor(r("n") * 2);
        for (let i = 0; i < n; i++) {
          const far = i % 2 === 1;
          svg.push(<Acacia key={`ac${i}`} x={W * (0.08 + (i / n) * 0.84 + r(`ax${i}`) * 0.08)} y={H * (far ? 0.6 : 0.68)} s={H * (far ? 0.26 : 0.38) * (0.85 + r(`as${i}`) * 0.3)} sway={Math.sin(t * 0.8 + i) * 0.6} dark={dark} id={`${uid}a${i}`} />);
        }
        svg.push(<Bush key="b1" x={W * (0.1 + r("bx") * 0.8)} y={H * 0.82} s={H * 0.16} dark={dark} sway={Math.sin(t * 1.2) * 2} id={`${uid}b1`} />);
      } else {
        // поле: ряды колосьев сходятся к горизонту
        svg.push(<Layer key="fld" W={W} H={H} pts={ridge(W, H, 0.64, 0.004, `${kind}${seed}f`)} top={L[1][0]} bottom={L[1][1]} rim={pal.rim} id={`${uid}fl`} />);
        for (let i = 0; i < 16; i++) {
          const xb = (i / 15) * W * 1.8 - W * 0.4;
          svg.push(<path key={`row${i}`} d={`M${f(W * 0.5 + (xb - W * 0.5) * 0.08)} ${f(H * 0.645)} L${f(xb)} ${f(H + 10)}`} stroke={mix(L[1][1], "#7A5520", 0.35)} strokeWidth={5} opacity={0.7} />);
        }
      }
      for (let i = 0; i < 7; i++) over.push(<Tuft key={`g${i}`} x={W * r(`gx${i}`)} y={H * (0.8 + r(`gy${i}`) * 0.17)} s={H * (0.05 + r(`gs${i}`) * 0.03)} t={t} color={grass} />);
      break;
    }
    case "sunset":
      svg.push(lay(0.63, 0.03, 0, 3), lay(0.76, 0.015, 1));
      svg.push(<Acacia key="ac" x={W * 0.14} y={H * 0.66} s={H * 0.4} sway={Math.sin(t * 0.8) * 0.6} dark id={`${uid}sa`} />);
      break;
    case "snow": {
      svg.push(
        <g key="mt">
          <path d={`M${-20} ${H * 0.62} L${W * 0.16} ${H * 0.28} L${W * 0.3} ${H * 0.46} L${W * 0.46} ${H * 0.24} L${W * 0.68} ${H * 0.62} Z`} fill={dark ? "#3B4766" : "#9FB2C3"} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M${W * 0.16} ${H * 0.28} L${W * 0.3} ${H * 0.46} L${W * 0.46} ${H * 0.24} L${W * 0.68} ${H * 0.62} L${W * 0.3} ${H * 0.62} Z`} fill={dark ? "#323D59" : "#8699AC"} />
          <path d={`M${W * 0.16} ${H * 0.28} L${W * 0.12} ${H * 0.35} L${W * 0.17} ${H * 0.33} L${W * 0.2} ${H * 0.36} Z M${W * 0.46} ${H * 0.24} L${W * 0.41} ${H * 0.32} L${W * 0.47} ${H * 0.3} L${W * 0.51} ${H * 0.33} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        </g>,
        lay(0.62, 0.02, 0, 3), lay(0.76, 0.015, 1),
      );
      for (let i = 0; i < 4; i++) svg.push(<Pine key={`p${i}`} x={W * (0.56 + r(`p${i}`) * 0.4)} y={H * (0.68 + r(`pp${i}`) * 0.05)} s={H * (0.24 + r(`ps${i}`) * 0.1)} snow dark={dark} />);
      break;
    }
    case "forest": {
      svg.push(lay(0.58, 0.03, 0, 2.5));
      for (let i = 0; i < 5; i++) svg.push(<Pine key={`fp${i}`} x={W * (0.04 + (i / 5) * 0.95 + r(`f${i}`) * 0.05)} y={H * (0.62 + r(`fy${i}`) * 0.03)} s={H * (0.26 + r(`fs${i}`) * 0.1)} dark={dark} />);
      svg.push(lay(0.74, 0.015, 1));
      for (let i = 0; i < 3; i++) svg.push(<RoundTree key={`rt${i}`} x={W * (0.1 + (i / 3) * 0.85 + r(`rx${i}`) * 0.06)} y={H * 0.78} s={H * (0.36 + r(`rs${i}`) * 0.1)} sway={Math.sin(t * 0.9 + i) * 0.8} dark={dark} id={`${uid}rt${i}`} />);
      for (let i = 0; i < 5; i++) over.push(<Tuft key={`g${i}`} x={W * r(`gx${i}`)} y={H * (0.82 + r(`gy${i}`) * 0.15)} s={H * 0.05} t={t} color={grass} />);
      break;
    }
    case "beach":
      svg.push(
        <defs key="sead"><linearGradient id={`${uid}sea`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={dark ? "#1F3558" : "#4FA6D2"} /><stop offset="1" stopColor={dark ? "#2C4A72" : "#7FC6E4"} /></linearGradient></defs>,
        <rect key="sea" x={-10} y={H * 0.55} width={W + 20} height={H * 0.25} fill={`url(#${uid}sea)`} stroke={INK} strokeWidth={3} />,
      );
      for (let i = 0; i < 4; i++) {
        const x = ((W * (0.1 + i * 0.25) + t * 12) % (W + 100)) - 50, y = H * (0.6 + (i % 2) * 0.06);
        svg.push(<path key={`wv${i}`} d={`M${f(x)} ${f(y)} q${W * 0.025} ${-H * 0.018} ${W * 0.05} 0 q${W * 0.025} ${-H * 0.018} ${W * 0.05} 0`} stroke="#FFFFFF" strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.85} />);
      }
      svg.push(lay(0.74, 0.012, 0));
      for (let i = 0; i < 2; i++) svg.push(<Pebble key={`sh${i}`} x={W * (0.2 + r(`shx${i}`) * 0.6)} y={H * (0.88 + r(`shy${i}`) * 0.06)} s={H * 0.03} color="#F1E2C6" />);
      break;
  }
  // молния (гроза): короткая вспышка раз в несколько секунд
  const flash = weather === "storm" && (t % 5.3 < 0.12 || (t % 5.3 > 0.22 && t % 5.3 < 0.3));
  return (
    <AbsoluteFill style={{ zIndex: z }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <HandDefs id={uid} />
        <g filter={`url(#${uid}hand)`}>{svg}</g>
        <Grain W={W} H={H} id={uid} o={0.45} />
      </svg>
      {over.length > 0 && <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>{over.filter((e) => React.isValidElement(e) && e.type !== Stars)}</svg>}
      {over.filter((e) => React.isValidElement(e) && e.type === Stars)}
      {wet && <Rain w={W} h={H} density={weather === "storm" ? 1.5 : 1.1} />}
      {weather === "snow" && <Snow w={W} h={H} />}
      {flash && <div style={{ position: "absolute", inset: 0, background: "rgba(255,255,240,0.55)" }} />}
      <div style={{ position: "absolute", left: 0, top: g, width: 0, height: 0 }} />
    </AbsoluteFill>
  );
};

/** Современная комната: стена с градиентом, окно со шторами, картина, пол из досок, плинтус; ночью — лунный свет из окна. */
const Room: React.FC<{ W: number; H: number; night: boolean; t: number; uid: string }> = ({ W, H, night, uid }) => {
  const wall: [string, string] = night ? ["#3A4466", "#2C3452"] : ["#F3ECDF", "#E6DCCB"];
  const floor: [string, string] = night ? ["#5E4632", "#4A3626"] : ["#D3A574", "#B98957"];
  const wx = W * 0.6, wy = H * 0.12, ww = W * 0.24, wh = H * 0.38;
  return (
    <AbsoluteFill>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <HandDefs id={uid} />
        <defs>
          <linearGradient id={`${uid}wall`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={wall[0]} /><stop offset="1" stopColor={wall[1]} /></linearGradient>
          <linearGradient id={`${uid}floor`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={floor[0]} /><stop offset="1" stopColor={floor[1]} /></linearGradient>
          <linearGradient id={`${uid}win`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={night ? "#141C3A" : "#86CBE6"} /><stop offset="1" stopColor={night ? "#2D3B66" : "#D8F0F6"} /></linearGradient>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={`url(#${uid}wall)`} />
        {night && <path d={`M${wx} ${wy + wh} L${wx + ww} ${wy + wh} L${wx + ww * 0.6} ${H} L${wx - ww * 0.9} ${H} Z`} fill="#BFD3FF" opacity={0.12} />}
        <rect x={wx - 10} y={wy - 10} width={ww + 20} height={wh + 20} rx={6} fill={night ? "#59607E" : "#FFFFFF"} stroke={INK} strokeWidth={4} />
        <rect x={wx} y={wy} width={ww} height={wh} fill={`url(#${uid}win)`} stroke={INK} strokeWidth={3} />
        {night && <circle cx={wx + ww * 0.72} cy={wy + wh * 0.28} r={H * 0.035} fill="#FFF3C4" />}
        <path d={`M${wx + ww / 2} ${wy} L${wx + ww / 2} ${wy + wh} M${wx} ${wy + wh / 2} L${wx + ww} ${wy + wh / 2}`} stroke={night ? "#59607E" : "#FFFFFF"} strokeWidth={10} />
        <path d={`M${wx + ww / 2} ${wy} L${wx + ww / 2} ${wy + wh} M${wx} ${wy + wh / 2} L${wx + ww} ${wy + wh / 2}`} stroke={INK} strokeWidth={2.5} opacity={0.5} />
        {[-1, 1].map((sd) => {
          const cx = sd < 0 ? wx - 30 : wx + ww + 30;
          return <path key={sd} d={`M${cx - sd * 0} ${wy - 26} L${cx + sd * 46} ${wy - 26} Q${cx + sd * 30} ${wy + wh * 0.5} ${cx + sd * 50} ${wy + wh + 40} L${cx - sd * 12} ${wy + wh + 40} Q${cx + sd * 6} ${wy + wh * 0.5} ${cx} ${wy - 26} Z`} fill={night ? "#6A4A5E" : "#D9726A"} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />;
        })}
        <rect x={wx - 60} y={wy - 34} width={ww + 120} height={10} rx={5} fill={night ? "#4A3A30" : "#8A5A36"} stroke={INK} strokeWidth={3} />
        <rect x={W * 0.14} y={H * 0.16} width={W * 0.13} height={H * 0.2} fill={night ? "#4E5577" : "#FFFFFF"} stroke={INK} strokeWidth={4} />
        <path d={`M${W * 0.155} ${H * 0.33} L${W * 0.19} ${H * 0.24} L${W * 0.215} ${H * 0.29} L${W * 0.235} ${H * 0.26} L${W * 0.258} ${H * 0.33} Z`} fill={night ? "#3E6A58" : "#7FB86A"} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <rect x={0} y={H * 0.72} width={W} height={H * 0.28} fill={`url(#${uid}floor)`} />
        {[0.12, 0.34, 0.56, 0.78].map((k, i) => <path key={i} d={`M${W * k} ${H * 0.735} L${W * (k - 0.05)} ${H}`} stroke={mix(floor[1], "#000000", 0.2)} strokeWidth={3} opacity={0.7} />)}
        {[0.82, 0.92].map((k, i) => <path key={"h" + i} d={`M0 ${H * k} L${W} ${H * k}`} stroke={mix(floor[1], "#000000", 0.15)} strokeWidth={2} opacity={0.5} />)}
        <rect x={-10} y={H * 0.7} width={W + 20} height={H * 0.03} fill={night ? "#59607E" : "#FFFFFF"} stroke={INK} strokeWidth={3.5} />
        <Grain W={W} H={H} id={uid} o={0.35} />
      </svg>
    </AbsoluteFill>
  );
};

/** Пещера: неровные каменные массы в два тона, неровный вход наружу (небо, погода), тёплый свет от входа, пол с соломой и камнями. */
const Cave: React.FC<{ W: number; H: number; night: boolean; wet: boolean; t: number; uid: string; seed: number }> = ({ W, H, night, wet, uid, seed }) => {
  const key = `cave${seed}`;
  const r = (k: string) => random(`${key}${k}`);
  const rockL = night ? "#4E4239" : "#8A7360", rockM = night ? "#3E342D" : "#6E5A49", rockD = night ? "#2A231E" : "#4B3D32";
  // вход: неровная арка справа
  const mouth = smoothClosed([
    [W * 0.6, H * 1.02], [W * 0.6, H * 0.62], [W * 0.64, H * 0.4], [W * 0.72, H * 0.27], [W * 0.82, H * 0.22],
    [W * 0.92, H * 0.25], [W * 0.99, H * 0.36], [W * 1.03, H * 0.55], [W * 1.04, H * 1.02],
  ]);
  const rocks: [number, number, number, number][] = [
    [0.1, 0.08, 0.32, 0.22], [0.42, 0.04, 0.3, 0.18], [0.75, 0.06, 0.32, 0.14], [0.03, 0.45, 0.16, 0.3], [0.55, 0.3, 0.1, 0.22], [0.62, 0.62, 0.08, 0.2],
  ];
  return (
    <AbsoluteFill>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <HandDefs id={uid} />
        <defs>
          <radialGradient id={`${uid}back`} cx="0.75" cy="0.6" r="0.9"><stop offset="0" stopColor={rockL} /><stop offset="1" stopColor={rockD} /></radialGradient>
          <linearGradient id={`${uid}out`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={night ? "#121A38" : wet ? "#7D8C99" : "#86CBE6"} /><stop offset="1" stopColor={night ? "#2D3B66" : wet ? "#B7C3CC" : "#E3F3F7"} /></linearGradient>
          <radialGradient id={`${uid}glow`} cx="0.82" cy="0.62" r="0.5"><stop offset="0" stopColor={night ? "#9FB4FF" : "#FFE9B8"} stopOpacity={night ? 0.12 : 0.35} /><stop offset="1" stopColor="#FFE9B8" stopOpacity={0} /></radialGradient>
        </defs>
        <g filter={`url(#${uid}hand)`}>
          <rect x={0} y={0} width={W} height={H} fill={`url(#${uid}back)`} />
          <path d={mouth} fill={`url(#${uid}out)`} />
          {!night && !wet && <path d={blob(W * 0.85, H * 0.4, W * 0.05, H * 0.03, `${key}cl`, 9, 0.2)} fill="#FFFFFF" stroke={INK} strokeWidth={2.5} />}
          {/* даль за входом: холмы */}
          <path d={`M${W * 0.6} ${H * 0.7} Q${W * 0.75} ${H * 0.6} ${W * 0.88} ${H * 0.66} T${W * 1.04} ${H * 0.62} L${W * 1.04} ${H} L${W * 0.6} ${H} Z`} fill={night ? "#34405E" : wet ? "#7F8B70" : "#A9C47F"} />
          <path d={mouth} fill="none" stroke={INK} strokeWidth={6} />
          {/* каменные массы свода и стен: тёмная основа, светлый «бок», трещины */}
          {rocks.map(([cx, cy, rx, ry], i) => (
            <g key={i}>
              <path d={blob(W * cx, H * cy, W * rx, H * ry, `${key}r${i}`, 12, 0.2)} fill={rockM} stroke={INK} strokeWidth={4} />
              <path d={blob(W * (cx - rx * 0.12), H * (cy - ry * 0.15), W * rx * 0.7, H * ry * 0.55, `${key}h${i}`, 10, 0.18)} fill={rockL} opacity={0.75} />
              <path d={`M${f(W * (cx - rx * 0.3))} ${f(H * (cy + ry * 0.1))} q${f(W * rx * 0.2)} ${f(H * ry * 0.15)} ${f(W * rx * 0.35)} ${f(-H * ry * 0.05)}`} stroke={rockD} strokeWidth={3} fill="none" strokeLinecap="round" />
            </g>
          ))}
          {/* сталактиты — несколько, разной длины, неровные */}
          {Array.from({ length: 5 }, (_, i) => {
            const x = W * (0.12 + i * 0.1 + r(`sx${i}`) * 0.05), y0 = H * (0.14 + r(`sy${i}`) * 0.08), hh = H * (0.08 + r(`sh${i}`) * 0.12), w = W * (0.012 + r(`sw${i}`) * 0.01);
            return <path key={"s" + i} d={`M${f(x - w)} ${f(y0)} Q${f(x - w * 0.3)} ${f(y0 + hh * 0.6)} ${f(x + w * 0.1)} ${f(y0 + hh)} Q${f(x + w * 0.4)} ${f(y0 + hh * 0.5)} ${f(x + w)} ${f(y0)} Z`} fill={rockM} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />;
          })}
          {/* пол: неровный, светлее у входа, солома и камни */}
          <path d={`M-20 ${H * 0.8} C${W * 0.15} ${H * 0.76} ${W * 0.35} ${H * 0.79} ${W * 0.55} ${H * 0.77} C${W * 0.7} ${H * 0.76} ${W * 0.85} ${H * 0.8} ${W + 20} ${H * 0.79} L${W + 20} ${H + 20} L-20 ${H + 20} Z`} fill={night ? "#4A3E33" : "#9A8063"} stroke={INK} strokeWidth={4} />
          {hatch(W, H, 0.81, 0.99, night ? "#2E2620" : "#6E5A45", `${key}f`, 36)}
          {Array.from({ length: 4 }, (_, i) => <Pebble key={"p" + i} x={W * (0.06 + r(`px${i}`) * 0.85)} y={H * (0.84 + r(`py${i}`) * 0.1)} s={H * (0.03 + r(`ps${i}`) * 0.02)} color={night ? "#5A5048" : "#A8998A"} />)}
          <rect x={0} y={0} width={W} height={H} fill={`url(#${uid}glow)`} />
        </g>
        <Grain W={W} H={H} id={uid} />
      </svg>
    </AbsoluteFill>
  );
};

/**
 * Своя картинка-фон из папки backgrounds/ (по имени файла без расширения). Наезд даёт сам кадр (Shot); zoom — свой наезд от at, доля в секунду.
 * Пока картинки нет в папке — рисуется запасной фон кодом: fallback (вид InkScene) с night / weather.
 */
export const Backdrop: React.FC<{ name: string; zoom?: number; at?: number; z?: number; fallback?: SceneKind | string; night?: boolean; weather?: Weather }> = ({
  name, zoom = 0, at = 0, z, fallback = "white", night, weather,
}) => {
  const { t } = useClock();
  const list = (getInputProps() as { backgrounds?: string[] }).backgrounds ?? [];
  const has = list.some((b) => b.toLowerCase() === name.toLowerCase());
  if (!has) {
    // запасной — другой свой фон (если такой есть) или вид сцены кодом
    if (list.some((b) => b.toLowerCase() === fallback.toLowerCase())) return <Backdrop name={fallback} zoom={zoom} at={at} z={z} />;
    const kinds: string[] = ["white", "desert", "savanna", "sunset", "night", "cave", "snow", "forest", "field", "beach", "room"];
    return <InkScene kind={(kinds.includes(fallback) ? fallback : "white") as SceneKind} night={night} weather={weather} z={z} />;
  }
  const s = 1 + Math.max(0, t - at) * zoom;
  return (
    <AbsoluteFill style={{ zIndex: z, overflow: "hidden", background: "#FFFFFF" }}>
      <Img src={`${serverUrl()}/backgrounds/${encodeURIComponent(name)}`} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${s})` }} />
    </AbsoluteFill>
  );
};

// надписи в кадре знают, что под ними картинка (светлые буквы с тёмной обводкой): нарисованная сцена — любая, кроме белого листа;
// свой фон — если картинка есть или запасной вид не белый
registerPicture(InkScene, (p: { kind?: string }) => (p.kind ?? "white") !== "white");
registerPicture(Backdrop, (p: { name: string; fallback?: string }) => {
  const list = ((getInputProps() as { backgrounds?: string[] }).backgrounds ?? []).map((b) => b.toLowerCase());
  return list.includes(p.name.toLowerCase()) || (p.fallback ?? "white") !== "white";
});
