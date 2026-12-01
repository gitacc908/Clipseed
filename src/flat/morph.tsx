// «Плоский» стиль — перетекание форм в координатах мира: капля → шестигранник льда, звезда → вспышка → точка.
// Механика морфинга — общая с «Бумагой» (src/kit/motion: MORPH_SHAPES, выборка контура и сопоставление точек),
// вид — плоский: двухтонная светотень с жёсткими границами и мягкое свечение градиентом (без фильтров).
import React from "react";
import { MORPH_SHAPES, sampleShape, alignTo, mixHex } from "../kit/motion";
import { FLAT, clamp01, ease, easeOut, useStage, useUid } from "./core";

/**
 * Форма в мире, которая ПЕРЕТЕКАЕТ в другую на словах диктора.
 * shapes — названия из MORPH_SHAPES (circle star burst drop hexagon diamond triangle square heart shield plus arrowUp arrowDown …)
 *          или свой контур (d, холст 100×100, один замкнутый). times[i] — начало превращения в shapes[i] (times[0] — появление).
 * colors[i] — цвет формы i (по умолчанию FLAT.sun). r — полуразмер. light — угол на источник света (рад, как у Planet).
 * glow — мягкое свечение под формой её цветом. spin — поворот за время превращения (град). out — исчезнуть к этому моменту.
 *   <Shape x={0} y={0} r={120} shapes={["drop", "hexagon"]} times={[cue(s, "water"), cue(s, "freezes")]} colors={[FLAT.ocean, FLAT.ice]} />
 */
export const Shape: React.FC<{
  x: number; y: number; r: number; shapes: string[]; times: number[]; colors?: string[];
  dur?: number; light?: number; glow?: boolean; spin?: number; out?: number; opacity?: number;
}> = ({ x, y, r, shapes, times, colors = [], dur = 0.8, light = -2.4, glow = false, spin = 0, out, opacity = 1 }) => {
  const { t } = useStage();
  const id = useUid("shp");
  if (t < times[0]) return null;
  const paths = shapes.map((sh) => MORPH_SHAPES[sh] ?? sh);
  let i = 0;
  times.forEach((tt, k) => { if (t >= tt && k < paths.length) i = k; });
  const cur = sampleShape(paths[i]);
  let pts = cur, color = colors[i] ?? FLAT.sun, rot = 0;
  if (i > 0) {
    const k = clamp01((t - times[i]) / dur);
    if (k < 1) {
      const prev = sampleShape(paths[i - 1]);
      const tgt = alignTo(prev, cur, `${paths[i - 1]}|${paths[i]}`);
      const e = ease(k);
      pts = prev.map((p, j) => [p[0] + (tgt[j][0] - p[0]) * e, p[1] + (tgt[j][1] - p[1]) * e] as [number, number]);
      color = mixHex(colors[i - 1] ?? FLAT.sun, colors[i] ?? FLAT.sun, e);
    }
    // поворот копится от превращения к превращению, без скачка
    rot = spin * (i - 1 + (k < 1 ? ease(k) : 1));
  }
  // появление пружиной и уход сжатием
  const a = clamp01((t - times[0]) / 0.45);
  const grow = a < 1 ? easeOut(a) * (1 + 0.12 * Math.sin(a * Math.PI)) : 1;
  const gone = out == null ? 1 : 1 - clamp01((t - (out - 0.35)) / 0.35);
  const s = grow * gone;
  if (s <= 0.01) return null;
  const d = `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" L")} Z`;
  // светотень: свет со стороны light, три тона с жёсткими границами
  const lx = Math.cos(light) * 0.5, ly = Math.sin(light) * 0.5;
  const hi = mixHex(color, "#FFFFFF", 0.2), lo = mixHex(color, "#000000", 0.22);
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(2)}) scale(${((r / 50) * s).toFixed(4)}) translate(-50 -50)`} opacity={opacity}>
      <defs>
        <linearGradient id={id} x1={0.5 + lx} y1={0.5 + ly} x2={0.5 - lx} y2={0.5 - ly}>
          <stop offset="0" stopColor={hi} /><stop offset="0.42" stopColor={hi} />
          <stop offset="0.42" stopColor={color} /><stop offset="0.8" stopColor={color} />
          <stop offset="0.8" stopColor={lo} /><stop offset="1" stopColor={lo} />
        </linearGradient>
        {glow ? <radialGradient id={`${id}g`}><stop offset="0" stopColor={color} stopOpacity={0.55} /><stop offset="1" stopColor={color} stopOpacity={0} /></radialGradient> : null}
      </defs>
      {glow ? <circle cx={50} cy={50} r={95} fill={`url(#${id}g)`} /> : null}
      <path d={d} fill={`url(#${id})`} stroke={FLAT.ink} strokeOpacity={0.35} strokeWidth={1.2} strokeLinejoin="round" />
    </g>
  );
};
