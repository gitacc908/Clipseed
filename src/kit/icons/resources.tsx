/** РЕСУРСЫ: нефтяная бочка, качалка, золото, зерно, газ, ЛЭП. */
import React from "react";
import { useClock } from "../index";
import { COLORS, P, PAL, line, shade, svg } from "./_base";

/** Нефтяная бочка с каплей. */
export const OilBarrel: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M22 14 V86 A28 8 0 0 0 78 86 V14" fill={fill} {...line(ink)} />
      <ellipse cx="50" cy="14" rx="28" ry="8" fill={shade(fill, 1.2)} {...line(ink)} />
      <path d="M22 36 A28 8 0 0 0 78 36 M22 66 A28 8 0 0 0 78 66" fill="none" {...line(ink, 3)} />
      <path d="M50 40 Q38 56 42 60 Q50 68 58 60 Q62 56 50 40 Z" fill={COLORS.ink} />
    </>,
  );

/** Нефтяная качалка. Сама «кивает» (moving=false — стоит). */
export const OilPump: React.FC<P & { moving?: boolean }> = ({ fill = PAL.gold, ink = COLORS.ink, moving = true }) => {
  const { t } = useClock();
  const ang = moving ? Math.sin(t * 2.2) * 9 : 0;
  return svg(
    <>
      <rect x="2" y="86" width="96" height="8" fill={PAL.steel} {...line(ink)} />
      <path d="M40 86 L54 38 L68 86" fill="none" {...line(ink, 4.5)} />
      <path d="M45 66 H63" {...line(ink, 3)} />
      <g transform={`rotate(${ang} 54 38)`}>
        <rect x="14" y="33" width="74" height="10" rx="2" fill={fill} {...line(ink)} />
        <path d="M14 30 Q2 38 10 58 L20 52 Q16 42 22 32 Z" fill={fill} {...line(ink)} />
        <path d="M10 56 V86" stroke={ink} strokeWidth={2.5} />
        <circle cx="84" cy="54" r="10" fill={COLORS.red} {...line(ink)} />
        <path d="M84 43 V54" {...line(ink, 3)} />
      </g>
      <rect x="4" y="78" width="12" height="8" fill={PAL.steel} {...line(ink, 2.5)} />
    </>,
  );
};

/** Золотые слитки (пирамидкой). */
export const GoldBars: React.FC<P> = ({ fill = PAL.gold, ink = COLORS.ink }) => {
  const bar = (x: number, y: number, k: number) => (
    <g key={k}>
      <path d={`M${x} ${y + 24} L${x + 8} ${y} H${x + 38} L${x + 46} ${y + 24} Z`} fill={fill} {...line(ink)} />
      <path d={`M${x + 11} ${y + 5} H${x + 35}`} stroke={PAL.goldLight} strokeWidth={4} strokeLinecap="round" />
    </g>
  );
  return svg(
    <>
      {bar(3, 66, 0)}
      {bar(51, 66, 1)}
      {bar(27, 42, 2)}
      <path d="M78 18 L81 28 L91 31 L81 34 L78 44 L75 34 L65 31 L75 28 Z" fill={COLORS.white} {...line(ink, 2)} />
    </>,
  );
};

/** Колос (зерно, сельское хозяйство, еда). */
export const Wheat: React.FC<P> = ({ fill = PAL.gold, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 96 Q46 60 52 12" fill="none" {...line(ink, 4)} />
      <path d="M48 76 Q30 70 22 54 Q40 56 48 68" fill={COLORS.green} {...line(ink, 3)} />
      {Array.from({ length: 6 }, (_, i) => {
        const y = 18 + i * 9;
        return (
          <g key={i}>
            <ellipse cx={44} cy={y} rx="5.5" ry="9" fill={fill} transform={`rotate(-32 44 ${y})`} {...line(ink, 2.8)} />
            <ellipse cx={58} cy={y - 2} rx="5.5" ry="9" fill={fill} transform={`rotate(32 58 ${y - 2})`} {...line(ink, 2.8)} />
          </g>
        );
      })}
      <ellipse cx="52" cy="10" rx="5" ry="8" fill={fill} {...line(ink, 2.8)} />
    </>,
  );

/** Пламя газа. */
export const GasFlame: React.FC<P> = ({ fill = PAL.gas, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 4 C62 24 82 38 80 62 C78 84 64 96 50 96 C36 96 20 84 20 62 C20 44 34 38 38 20 C44 32 48 34 50 4 Z" fill={fill} {...line(ink)} />
      <path d="M50 44 C58 56 66 62 64 74 C62 86 56 90 50 90 C44 90 36 86 36 74 C36 64 44 60 50 44 Z" fill={PAL.sky} {...line(ink, 3)} />
    </>,
  );

/** Опора ЛЭП (электричество, энергетика). */
export const PowerLine: React.FC<P> = ({ fill = PAL.steel, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M0 40 Q14 46 24 32 M76 32 Q86 46 100 40 M0 56 Q14 62 28 48 M72 48 Q86 62 100 56" fill="none" stroke={ink} strokeWidth={1.8} />
      <path d="M30 96 L44 14 H56 L70 96" fill="none" {...line(ink, 4.5)} />
      <path d="M38 50 L62 72 M62 50 L38 72 M41 32 L59 46 M59 32 L41 46 M34 74 L66 94 M66 74 L34 94" stroke={fill} strokeWidth={2.5} />
      <path d="M20 30 H80 M26 46 H74" {...line(ink, 4.5)} />
      {[22, 78, 28, 72].map((x, i) => <path key={i} d={`M${x} ${i < 2 ? 30 : 46} v6`} stroke={COLORS.red} strokeWidth={3} strokeLinecap="round" />)}
    </>,
  );
