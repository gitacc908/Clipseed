/** ГРАФИКИ: рост, падение, круговая, столбики, свечи, стрелка тренда. */
import React from "react";
import { COLORS, P, PAL, line, svg } from "./_base";

const Frame: React.FC<{ fill: string; ink: string }> = ({ fill, ink }) => (
  <>
    <rect x="4" y="6" width="92" height="88" rx="5" fill={fill} {...line(ink)} />
    <path d="M16 16 V82 H88" fill="none" {...line(ink, 3)} />
    <path d="M16 38 H88 M16 60 H88" stroke={ink} strokeWidth={1.4} opacity={0.25} />
  </>
);

/** Линия на «бумаге» с тёмной подложкой (читается на любом фоне). */
const Stroke: React.FC<{ d: string; color: string; ink: string; w?: number }> = ({ d, color, ink, w = 7 }) => (
  <>
    <path d={d} fill="none" stroke={ink} strokeWidth={w + 4} strokeLinejoin="round" strokeLinecap="round" />
    <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />
  </>
);

/** График вверх (рост). fill — цвет листа, color линии зелёный. */
export const ChartUp: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <Frame fill={fill} ink={ink} />
      <Stroke d="M20 74 L36 60 L48 66 L64 42 L78 30" color={COLORS.green} ink={ink} />
      <path d="M70 22 L88 20 L86 38 Z" fill={COLORS.green} {...line(ink, 3)} />
    </>,
  );

/** График вниз (падение). */
export const ChartDown: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <Frame fill={fill} ink={ink} />
      <Stroke d="M20 24 L36 38 L48 32 L64 56 L78 68" color={COLORS.red} ink={ink} />
      <path d="M70 76 L88 78 L86 60 Z" fill={COLORS.red} {...line(ink, 3)} />
    </>,
  );

/** Круговая диаграмма с выдвинутым сектором. */
export const PieChart: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="46" cy="54" r="38" fill={fill} {...line(ink)} />
      <path d="M46 54 L46 92 A38 38 0 0 1 8 54 Z" fill={COLORS.red} {...line(ink)} />
      <path d="M54 46 L54 8 A38 38 0 0 1 92 46 Z" fill={PAL.gold} {...line(ink)} />
    </>,
  );

/** Столбики. */
export const BarChart: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) => {
  const bars: [number, number, string][] = [[22, 22, COLORS.blue], [38, 36, COLORS.red], [54, 30, PAL.gold], [70, 56, COLORS.green]];
  return svg(
    <>
      <Frame fill={fill} ink={ink} />
      {bars.map(([x, h, c]) => <rect key={x} x={x} y={82 - h} width="12" height={h} fill={c} {...line(ink, 3)} />)}
    </>,
  );
};

/** Биржевые свечи. */
export const Candles: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) => {
  // x, верх тела, низ тела, макс, мин, рост?
  const cs: [number, number, number, number, number, boolean][] = [
    [26, 56, 70, 50, 76, false], [40, 48, 64, 40, 70, true], [54, 52, 62, 46, 68, false], [68, 34, 54, 26, 58, true], [82, 22, 40, 16, 44, true],
  ];
  return svg(
    <>
      <Frame fill={fill} ink={ink} />
      {cs.map(([x, t, b, hi, lo, up]) => (
        <g key={x}>
          <path d={`M${x} ${hi} V${lo}`} stroke={ink} strokeWidth={2.5} />
          <rect x={x - 5} y={t} width="10" height={b - t} fill={up ? COLORS.green : COLORS.red} {...line(ink, 2.5)} />
        </g>
      ))}
    </>,
  );
};

/** Большая ломаная стрелка тренда (без рамки). down — вниз. */
export const TrendArrow: React.FC<P & { down?: boolean }> = ({ fill, ink = COLORS.ink, down }) => {
  const c = fill ?? (down ? COLORS.red : COLORS.green);
  return svg(
    <g transform={down ? "translate(0 100) scale(1 -1)" : undefined}>
      <path d="M6 84 L34 56 L50 70 L80 36" fill="none" stroke={ink} strokeWidth={20} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M6 84 L34 56 L50 70 L80 36" fill="none" stroke={c} strokeWidth={12} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M62 24 L94 14 L88 48 Z" fill={c} {...line(ink)} />
    </g>,
  );
};
