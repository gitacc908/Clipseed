/**
 * ДОСЬЕ (тру-крайм): наручники (арест), полицейский жетон, следы. Камера наблюдения — Cctv из tech2. У всех есть line — «чертёж на кальке».
 */
import React from "react";
import { COLORS, Label, PAL, line, svg, tone, type TP } from "./_base";

/** Наручники: два кольца на цепочке (арест, задержание, «взяли»). */
export const Handcuffs: React.FC<TP> = (p) => {
  const c = tone(p, PAL.steel, COLORS.white, PAL.steel);
  const cuff = (cx: number, cy: number, rot: number) => (
    <g transform={`rotate(${rot} ${cx} ${cy})`}>
      <circle cx={cx} cy={cy} r="20" fill="none" stroke={c.k} strokeWidth={13} />
      <circle cx={cx} cy={cy} r="20" fill="none" stroke={c.f} strokeWidth={7} />
      <rect x={cx - 9} y={cy - 33} width="18" height="14" rx="3" fill={c.f} {...line(c.k, 3)} />
      <path d={`M${cx - 12} ${cy - 10} A14 14 0 0 1 ${cx + 6} ${cy - 13}`} fill="none" stroke={c.a} strokeWidth={3} strokeLinecap="round" opacity={p.line ? 0 : 0.8} />
    </g>
  );
  return svg(
    <>
      <path d="M38 50 C44 42 56 42 62 50" fill="none" stroke={c.k} strokeWidth={7} strokeDasharray="5 3" strokeLinecap="round" />
      {cuff(26, 60, -18)}
      {cuff(74, 60, 18)}
    </>,
  );
};

/** Полицейский жетон: звезда на щите. text — надпись на ленте ("POLICE", "FBI", "DETECTIVE"). */
export const Badge: React.FC<TP> = (p) => {
  const c = tone(p, PAL.gold, COLORS.yellow, COLORS.blue);
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 10 - Math.PI / 2, r = i % 2 ? 11 : 24;
    return `${50 + Math.cos(a) * r} ${46 + Math.sin(a) * r}`;
  }).join(" L");
  return svg(
    <>
      <path d="M50 6 C64 14 78 14 88 12 C90 44 82 72 50 94 C18 72 10 44 12 12 C22 14 36 14 50 6 Z" fill={c.f} {...line(c.k)} />
      <path d="M50 14 C62 20 72 20 80 19 C81 44 74 64 50 83 C26 64 19 44 20 19 C28 20 38 20 50 14 Z" fill="none" stroke={p.line ? c.k : c.a} strokeWidth={2.5} opacity={0.8} />
      <path d={`M${star} Z`} fill={p.line ? c.f : c.a} {...line(c.k, 3)} />
      <rect x="22" y="64" width="56" height="15" rx="3" fill={p.line ? c.f : c.b} {...line(c.k, 3)} />
      <Label x={50} y={76} size={11} color={p.line ? c.k : COLORS.white}>{p.text ?? "POLICE"}</Label>
    </>,
  );
};

/** Следы ботинок (улика, «он прошёл здесь», путь подозреваемого). */
export const Footprints: React.FC<TP> = (p) => {
  const c = tone(p, PAL.brown, PAL.brown, PAL.brown);
  const step = (x: number, y: number, rot: number) => (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d="M-9 -14 C-9 -24 9 -24 9 -14 L8 2 C8 6 -8 6 -8 2 Z" fill={c.f} {...line(c.k, 3)} />
      <path d="M-7 10 C-7 6 7 6 7 10 L6 18 C6 21 -6 21 -6 18 Z" fill={c.f} {...line(c.k, 3)} />
      <path d="M-5 -14 H5 M-5 -8 H5" stroke={c.k} strokeWidth={1.6} opacity={0.6} />
    </g>
  );
  return svg(
    <>
      {step(28, 76, -8)}
      {step(48, 54, 6)}
      {step(62, 30, -4)}
      {step(80, 10, 8)}
    </>,
  );
};
