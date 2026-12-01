/** ПОНЯТИЯ: процент, замок (санкции/заморозка), пузырь (и лопнувший), налог, долг, рост цен. */
import React from "react";
import { COLORS, Label, P, PAL, line, svg } from "./_base";

/** Знак процента в круге (ставка, инфляция, доходность). */
export const Percent: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="50" cy="50" r="45" fill={fill} {...line(ink)} />
      <path d="M70 26 L30 74" stroke={ink} strokeWidth={15} strokeLinecap="round" />
      <path d="M70 26 L30 74" stroke={COLORS.cream} strokeWidth={9} strokeLinecap="round" />
      <circle cx="33" cy="33" r="10" fill={COLORS.cream} {...line(ink)} />
      <circle cx="67" cy="67" r="10" fill={COLORS.cream} {...line(ink)} />
    </>,
  );

/** Замок (санкции, заморозка активов, запрет). open — открытый. */
export const Lock: React.FC<P & { open?: boolean }> = ({ fill = PAL.gold, ink = COLORS.ink, open }) =>
  svg(
    <>
      <g transform={open ? "translate(14 -10) rotate(18 70 40)" : undefined}>
        <path d="M30 46 V32 A20 20 0 0 1 70 32 V46" fill="none" stroke={ink} strokeWidth={15} strokeLinecap="round" />
        <path d="M30 46 V32 A20 20 0 0 1 70 32 V46" fill="none" stroke={PAL.steel} strokeWidth={8} strokeLinecap="round" />
      </g>
      <rect x="16" y="44" width="68" height="50" rx="8" fill={fill} {...line(ink)} />
      <circle cx="50" cy="64" r="7" fill={ink} />
      <path d="M50 66 V80" stroke={ink} strokeWidth={6} strokeLinecap="round" />
    </>,
  );

/**
 * Пузырь (спекулятивный пузырь, хайп). text — что внутри ("$", "BTC").
 * popped — лопнувший: брызги вместо шара. Превращение целого в лопнувший — через Swap.
 */
export const EconBubble: React.FC<P & { popped?: boolean }> = ({ fill = PAL.sky, ink = COLORS.ink, text, popped }) => {
  if (popped) {
    return svg(
      <>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2 + 0.2;
          const r1 = 22 + (i % 2) * 6, r2 = 40 + (i % 3) * 4;
          return <path key={i} d={`M${50 + Math.cos(a) * r1} ${50 + Math.sin(a) * r1} L${50 + Math.cos(a) * r2} ${50 + Math.sin(a) * r2}`} {...line(ink, 3.5)} />;
        })}
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2 + 0.7;
          return <circle key={i} cx={50 + Math.cos(a) * 32} cy={50 + Math.sin(a) * 32} r={4 + (i % 2) * 2} fill={fill} {...line(ink, 2.5)} />;
        })}
        {text ? <Label x={50} y={58} size={24} color={ink}>{text}</Label> : null}
      </>,
    );
  }
  return svg(
    <>
      <circle cx="50" cy="50" r="44" fill={fill} fillOpacity={0.75} {...line(ink)} />
      <path d="M24 38 A28 28 0 0 1 44 20" fill="none" stroke={COLORS.white} strokeWidth={6} strokeLinecap="round" />
      <circle cx="28" cy="50" r="3.5" fill={COLORS.white} />
      {text ? <Label x={50} y={64} size={36} color={ink}>{text}</Label> : null}
    </>,
  );
};

/** Налоговый документ со штампом. text — надпись штампа. */
export const TaxDoc: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink, text = "TAX" }) =>
  svg(
    <>
      <path d="M16 4 H66 L86 24 V96 H16 Z" fill={fill} {...line(ink)} />
      <path d="M66 4 V24 H86" fill="none" {...line(ink, 3)} />
      <path d="M26 20 H56 M26 32 H74 M26 44 H70 M26 56 H62" stroke={ink} strokeWidth={3} strokeLinecap="round" opacity={0.55} />
      <g transform="rotate(-12 52 78)">
        <rect x="22" y="66" width="60" height="22" rx="3" fill="none" stroke={COLORS.red} strokeWidth={3.5} />
        <Label x={52} y={83} size={text.length > 6 ? 11 : 15} color={COLORS.red}>{text}</Label>
      </g>
    </>,
  );

/** Долг: гиря на цепи. text — надпись на гире. */
export const Debt: React.FC<P> = ({ fill = "#3A3A40", ink = COLORS.ink, text = "DEBT" }) =>
  svg(
    <>
      {[[12, 12, 30], [22, 22, -30], [32, 32, 30], [42, 42, -30]].map(([x, y, r], i) => (
        <ellipse key={i} cx={x} cy={y} rx="8" ry="5" fill="none" transform={`rotate(${45 + r} ${x} ${y})`} stroke={ink} strokeWidth={4.5} />
      ))}
      <rect x="44" y="40" width="16" height="10" rx="3" fill={fill} {...line(ink, 3)} />
      <circle cx="62" cy="66" r="30" fill={fill} {...line(ink)} />
      <path d="M44 56 A20 20 0 0 1 58 42" fill="none" stroke={COLORS.white} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
      <Label x={62} y={73} size={text.length > 4 ? 12 : 17} color={COLORS.white}>{text}</Label>
    </>,
  );

/** Рост цен: ценник и стрелка вверх. down — цены падают. text — на ценнике. */
export const PriceUp: React.FC<P & { down?: boolean }> = ({ fill = PAL.gold, ink = COLORS.ink, text = "$", down }) =>
  svg(
    <>
      <path d="M36 30 H66 V60 L36 92 L6 62 Z" fill={fill} {...line(ink)} />
      <circle cx="56" cy="42" r="5" fill={COLORS.cream} {...line(ink, 2.5)} />
      <Label x={36} y={72} size={20} color={ink}>{text}</Label>
      <g transform={down ? "rotate(180 80 34)" : undefined}>
        <path d="M80 6 L98 30 H87 V62 H73 V30 H62 Z" fill={down ? COLORS.red : COLORS.green} {...line(ink)} />
      </g>
    </>,
  );
