/** ЛЮДИ: рабочий, офисный работник, покупатель, бизнесмен, толпа. fill — цвет одежды. */
import React from "react";
import { COLORS, P, PAL, line, shade, svg } from "./_base";

/** Голова с глазами. */
const Head: React.FC<{ cx?: number; cy?: number; r?: number; ink: string }> = ({ cx = 50, cy = 25, r = 14, ink }) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill={PAL.skin} {...line(ink)} />
    <circle cx={cx - r * 0.36} cy={cy + r * 0.05} r={r * 0.13} fill={ink} />
    <circle cx={cx + r * 0.36} cy={cy + r * 0.05} r={r * 0.13} fill={ink} />
  </>
);
/** Плечи и корпус. */
const Body: React.FC<{ fill: string; ink: string }> = ({ fill, ink }) => (
  <path d="M22 94 V64 Q22 42 50 42 Q78 42 78 64 V94 Z" fill={fill} {...line(ink)} />
);

/** Рабочий в каске и жилете. */
export const Worker: React.FC<P> = ({ fill = PAL.orange, ink = COLORS.ink }) =>
  svg(
    <>
      <Body fill={fill} ink={ink} />
      <path d="M22 70 H78" stroke={PAL.gold} strokeWidth={6} />
      <path d="M40 43 V94 M60 43 V94" stroke={shade(fill, 0.75)} strokeWidth={3} />
      <Head ink={ink} cy={27} />
      <path d="M34 22 A16 16 0 0 1 66 22 Z" fill={PAL.gold} {...line(ink)} />
      <rect x="29" y="19" width="42" height="6" rx="3" fill={PAL.gold} {...line(ink, 3)} />
    </>,
  );

/** Офисный работник: рубашка и галстук. */
export const Clerk: React.FC<P> = ({ fill = "#BFD3E6", ink = COLORS.ink }) =>
  svg(
    <>
      <Body fill={fill} ink={ink} />
      <path d="M40 43 L50 54 L60 43" fill={COLORS.white} {...line(ink, 3)} />
      <path d="M50 53 L45 60 L50 80 L55 60 Z" fill={COLORS.red} {...line(ink, 2.5)} />
      <Head ink={ink} />
      <path d="M36 20 Q40 8 52 10 Q62 10 64 20 Q56 15 46 17 Q40 18 36 20 Z" fill={COLORS.ink} />
    </>,
  );

/** Покупатель с пакетами. */
export const Shopper: React.FC<P> = ({ fill = COLORS.green, ink = COLORS.ink }) =>
  svg(
    <>
      <Body fill={fill} ink={ink} />
      <Head ink={ink} />
      <path d="M36 16 Q42 6 54 9 Q64 12 64 22 Q60 14 50 15 Q42 15 36 16 Z" fill={PAL.brown} />
      <path d="M8 64 q8 -12 16 0" fill="none" {...line(ink, 3)} />
      <rect x="4" y="62" width="24" height="28" rx="2" fill={COLORS.red} {...line(ink)} />
      <path d="M74 60 q9 -12 18 0" fill="none" {...line(ink, 3)} />
      <rect x="70" y="58" width="26" height="32" rx="2" fill={PAL.gold} {...line(ink)} />
    </>,
  );

/** Бизнесмен: костюм, галстук, портфель. */
export const Businessman: React.FC<P> = ({ fill = PAL.suit, ink = COLORS.ink }) =>
  svg(
    <>
      <Body fill={fill} ink={ink} />
      <path d="M40 43 L50 58 L60 43 Z" fill={COLORS.white} {...line(ink, 2.5)} />
      <path d="M50 52 L46 58 L50 76 L54 58 Z" fill={COLORS.red} {...line(ink, 2.5)} />
      <Head ink={ink} />
      <path d="M36 19 Q38 8 50 8 Q62 8 64 19 Q58 13 50 13 Q42 13 36 19 Z" fill={COLORS.ink} />
      <path d="M74 68 v-5 h12 v5" fill="none" {...line(ink, 3)} />
      <rect x="66" y="68" width="30" height="24" rx="3" fill={PAL.brown} {...line(ink)} />
    </>,
  );

/** Толпа (люди, население, рынок труда). */
export const Crowd: React.FC<P> = ({ fill, ink = COLORS.ink }) => {
  const cols = fill ? [fill, fill, fill, fill, fill] : [COLORS.blue, COLORS.red, COLORS.green, PAL.gold, PAL.orange];
  const mini = (cx: number, cy: number, s: number, c: string, k: number) => (
    <g key={k}>
      <path d={`M${cx - 15 * s} ${cy + 40 * s} V${cy + 22 * s} Q${cx - 15 * s} ${cy + 9 * s} ${cx} ${cy + 9 * s} Q${cx + 15 * s} ${cy + 9 * s} ${cx + 15 * s} ${cy + 22 * s} V${cy + 40 * s} Z`} fill={c} {...line(ink, 3)} />
      <circle cx={cx} cy={cy} r={9 * s} fill={PAL.skin} {...line(ink, 3)} />
    </g>
  );
  return svg(
    <>
      {mini(22, 22, 0.95, cols[0], 0)}
      {mini(50, 16, 0.95, cols[1], 1)}
      {mini(78, 22, 0.95, cols[2], 2)}
      {mini(34, 46, 1.15, cols[3], 3)}
      {mini(66, 46, 1.15, cols[4], 4)}
    </>,
  );
};
