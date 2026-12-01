// «Плоский» стиль — эффекты в координатах мира: ударная волна, разлёт частиц, луч света, удар, линии скорости, свечение.
// Ring и Burst — вручную по k (0..1), остальные проигрываются сами от момента at.
import React from "react";
import { random } from "remotion";
import { FLAT, easeOut, lerp, span, useStage, useUid, useClk, sfx } from "./core";

/** Ударная волна: кольцо расширяется от r0 до r1 и гаснет (k 0..1). */
export const Ring: React.FC<{ x: number; y: number; k: number; r0: number; r1: number; color: string; w: number }> = ({ x, y, k, r0, r1, color, w }) =>
  k <= 0 || k >= 1 ? null : <circle cx={x} cy={y} r={lerp(r0, r1, easeOut(k))} fill="none" stroke={color} strokeWidth={w * (1 - k)} opacity={1 - k} />;

/** Разлёт частиц из точки (k — 0..1 от вспышки). */
export const Burst: React.FC<{ x: number; y: number; k: number; n: number; dist: number; seed: string; colors: string[]; size: number }> = ({ x, y, k, n, dist, seed, colors, size }) => {
  if (k <= 0 || k >= 1) return null;
  const e = easeOut(k);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const a = random(`${seed}a${i}`) * Math.PI * 2, d = dist * (0.4 + random(`${seed}d${i}`) * 0.6) * e;
        const s = size * (0.5 + random(`${seed}s${i}`)) * (1 - k);
        return <circle key={i} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d} r={s} fill={colors[i % colors.length]} />;
      })}
    </g>
  );
};

/**
 * Удар / взрыв в точке (x, y) в момент at: белая вспышка, две ударные волны, разлёт искр и обломков (~1.3 с).
 * size — радиус волны; color — цвет волны и искр.
 */
export const Impact: React.FC<{ x: number; y: number; at: number; size: number; color?: string; seed?: string }> = ({ x, y, at, size, color = FLAT.sun, seed = "imp" }) => {
  const { t } = useStage();
  const clk = useClk();
  sfx(clk, "boom_low", at, 0.9);
  sfx(clk, "hit", at, 0.5);
  const k = (t - at) / 1.3;
  if (k <= 0 || k >= 1) return null;
  const flash = 1 - span(t, at, at + 0.35);
  return (
    <g>
      <circle cx={x} cy={y} r={size * 0.35 * (0.6 + 0.4 * easeOut(Math.min(1, k * 4)))} fill="#FFFFFF" opacity={flash * 0.9} />
      <circle cx={x} cy={y} r={size * 0.6} fill={color} opacity={flash * 0.35} />
      <Ring x={x} y={y} k={k} r0={size * 0.05} r1={size} color={color} w={size * 0.08} />
      <Ring x={x} y={y} k={k * 1.3 - 0.15} r0={size * 0.03} r1={size * 0.65} color="#FFFFFF" w={size * 0.035} />
      <Burst x={x} y={y} k={k} n={36} dist={size * 0.85} seed={`${seed}s`} colors={[color, FLAT.sun2, FLAT.hot, "#FFFFFF"]} size={size * 0.025} />
      {/* обломки: тёмные осколки летят дальше и крутятся */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = random(`${seed}da${i}`) * Math.PI * 2, d = size * (0.5 + random(`${seed}dd${i}`) * 0.7) * easeOut(k);
        const sz = size * (0.02 + random(`${seed}ds${i}`) * 0.03);
        return <path key={i} transform={`translate(${x + Math.cos(a) * d} ${y + Math.sin(a) * d}) rotate(${k * 400 * (i % 2 ? 1 : -1)}) scale(${sz})`}
          d="M -1 -0.6 L 0.8 -1 L 1 0.7 L -0.6 1 Z" fill={FLAT.rock2} opacity={1 - k} />;
      })}
    </g>
  );
};

/**
 * Луч света (или сигнал, волна жара) из точки from в точку to: фронт летит с at до until, по лучу бегут фотоны,
 * у фронта — яркая голова; дойдя, луч гаснет (0.2 с). Как «последний свет Солнца летит к Земле 8 минут».
 */
export const LightBeam: React.FC<{ from: [number, number]; to: [number, number]; at: number; until: number; color?: string; width?: number }> = ({
  from, to, at, until, color = FLAT.sun, width = 10,
}) => {
  const { t } = useStage();
  sfx(useClk(), "whoosh_soft", at, 0.5);
  if (t < at || t > until + 0.2) return null;
  const k = span(t, at, until, (x) => x);
  const fx = lerp(from[0], to[0], k), fy = lerp(from[1], to[1], k);
  return (
    <g opacity={1 - span(t, until, until + 0.2)}>
      <line x1={fx} y1={fy} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={width * 3.4} strokeLinecap="round" opacity={0.18} />
      <line x1={fx} y1={fy} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${width * 4} ${width * 3}`} strokeDashoffset={-t * width * 26} />
      <line x1={from[0]} y1={from[1]} x2={fx} y2={fy} stroke={color} strokeWidth={width * 0.5} strokeLinecap="round" opacity={0.25} />
      <circle cx={fx} cy={fy} r={width * 3.4 + Math.sin(t * 12) * width * 0.4} fill={color} opacity={0.35} />
      <circle cx={fx} cy={fy} r={width * 1.6} fill="#FFF6C9" />
    </g>
  );
};

/** Линии скорости за телом в (x, y), летящим по направлению dir (рад); r — размер тела; on 0..1 — сила. */
export const SpeedLines: React.FC<{ x: number; y: number; dir: number; r: number; on?: number; seed?: string }> = ({ x, y, dir, r, on = 1, seed = "sl" }) => {
  const { t } = useStage();
  if (on <= 0.01) return null;
  const dx = Math.cos(dir), dy = Math.sin(dir), nx = -dy, ny = dx;
  return (
    <g>
      {Array.from({ length: 9 }, (_, i) => {
        const off = (random(`${seed}o${i}`) - 0.5) * r * 2.6, back = r * (1.3 + random(`${seed}b${i}`) * 1.5);
        const len = r * (1.2 + random(`${seed}n${i}`) * 2.2) * on;
        const ph = (t * 2.2 + random(`${seed}p${i}`)) % 1;
        const bx = x + nx * off - dx * (back + ph * r * 2), by = y + ny * off - dy * (back + ph * r * 2);
        return <line key={i} x1={bx} y1={by} x2={bx - dx * len} y2={by - dy * len} stroke="#FFFFFF" strokeWidth={r * 0.05} strokeLinecap="round" opacity={0.35 * (1 - ph) * on} />;
      })}
    </g>
  );
};

/**
 * Вспышка на весь экран (ставь в FlatStage после Space / Land): цвет color нарастает к at и спадает за dur.
 * Прячет переключение космос → поверхность (Space opacity 1 → 0 и Land 0 → 1 ровно в at) или усиливает взрыв.
 */
export const Flash: React.FC<{ at: number; color?: string; dur?: number; peak?: number }> = ({ at, color = "#FFFFFF", dur = 0.5, peak = 1 }) => {
  const { t, W: w, H: h } = useStage();
  sfx(useClk(), "whoosh", at - dur * 0.4, 0.6);
  const k = t < at ? span(t, at - dur * 0.45, at) : 1 - span(t, at, at + dur * 0.55);
  if (k <= 0.001) return null;
  return <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, background: color, opacity: k * peak }} />;
};

/** Мягкое свечение (жар, излучение, «опасная зона»): круг-градиент радиуса r; pulse — пульсация (true или сила: 1 — обычная, 2 — сильнее). */
export const Glow: React.FC<{ x: number; y: number; r: number; color?: string; opacity?: number; pulse?: boolean | number }> = ({ x, y, r, color = FLAT.sun, opacity = 0.6, pulse = false }) => {
  const id = useUid("gl");
  const { t } = useStage();
  if (opacity <= 0.01) return null;
  return (
    <g>
      <defs><radialGradient id={id}><stop offset="0%" stopColor={color} stopOpacity={1} /><stop offset="100%" stopColor={color} stopOpacity={0} /></radialGradient></defs>
      <circle cx={x} cy={y} r={r * (1 + 0.06 * Number(pulse) * Math.sin(t * 3))} fill={`url(#${id})`} opacity={opacity} />
    </g>
  );
};
