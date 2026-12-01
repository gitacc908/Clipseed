/** ИНСТИТУТЫ: банк, правительство/центробанк, биржа, магазин, офисная башня. (Завод — Factory в shapes.) */
import React from "react";
import { COLORS, Label, P, PAL, line, shade, svg } from "./_base";

/** Банк с колоннами. text — символ на фронтоне ("$", "€", "CB"). */
export const Bank: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink, text = "$" }) =>
  svg(
    <>
      <path d="M50 4 L95 30 H5 Z" fill={fill} {...line(ink)} />
      <Label x={50} y={26} size={text.length > 1 ? 12 : 16} color={ink}>{text}</Label>
      <rect x="9" y="30" width="82" height="9" fill={shade(fill, 0.9)} {...line(ink)} />
      {[15, 31, 47, 63, 79].map((x) => <rect key={x} x={x} y="39" width="8" height="39" fill={fill} {...line(ink, 3)} />)}
      <rect x="5" y="78" width="90" height="7" fill={shade(fill, 0.9)} {...line(ink)} />
      <rect x="1" y="85" width="98" height="9" fill={shade(fill, 0.8)} {...line(ink)} />
    </>,
  );

/** Здание правительства / центробанка: купол и флаг. */
export const Government: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 22 V6" {...line(ink, 3)} />
      <path d="M50 6 L68 10 L50 15 Z" fill={COLORS.red} {...line(ink, 2.5)} />
      <path d="M30 42 A20 20 0 0 1 70 42 Z" fill={PAL.sky} {...line(ink)} />
      <rect x="28" y="42" width="44" height="10" fill={shade(fill, 0.9)} {...line(ink)} />
      <rect x="10" y="52" width="80" height="34" fill={fill} {...line(ink)} />
      {[20, 34, 48, 62, 76].map((x) => <path key={x} d={`M${x + 2} 56 V82`} stroke={ink} strokeWidth={4} strokeLinecap="round" />)}
      <rect x="4" y="86" width="92" height="8" fill={shade(fill, 0.8)} {...line(ink)} />
    </>,
  );

/** Биржа: здание с табло котировок. */
export const Exchange: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="2" y="20" width="96" height="10" fill={shade(fill, 0.85)} {...line(ink)} />
      <rect x="7" y="30" width="86" height="62" fill={fill} {...line(ink)} />
      <rect x="14" y="37" width="72" height="30" rx="2" fill={COLORS.ink} {...line(ink)} />
      <path d="M19 61 L31 52 L41 56 L55 45 L68 48 L80 41" fill="none" stroke="#6BE38A" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      <rect x="42" y="72" width="16" height="20" fill={shade(fill, 0.75)} {...line(ink)} />
    </>,
  );

/** Магазин с полосатым козырьком. text — вывеска. */
export const Shop: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink, text }) =>
  svg(
    <>
      {text ? (
        <>
          <rect x="26" y="2" width="48" height="14" rx="2" fill={COLORS.cream} {...line(ink, 3)} />
          <Label x={50} y={13.5} size={10} color={ink}>{text}</Label>
        </>
      ) : null}
      <rect x="10" y="34" width="80" height="60" fill={COLORS.cream} {...line(ink)} />
      <rect x="18" y="50" width="34" height="26" fill={PAL.sky} {...line(ink)} />
      <rect x="60" y="50" width="22" height="44" fill={shade(COLORS.cream, 0.8)} {...line(ink)} />
      <circle cx="65" cy="72" r="2" fill={ink} />
      <rect x="4" y="18" width="92" height="16" fill={COLORS.white} {...line(ink)} />
      {[0, 2, 4, 6].map((i) => <rect key={i} x={4 + i * 11.5} y="18" width="11.5" height="16" fill={fill} />)}
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${4 + i * 11.5} 34 a5.75 5.75 0 0 0 11.5 0`} fill={i % 2 ? COLORS.white : fill} {...line(ink, 2.5)} />
      ))}
      <rect x="4" y="18" width="92" height="16" fill="none" {...line(ink)} />
    </>,
  );

/** Офисная башня (корпорация). */
export const Office: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="22" y="4" width="56" height="90" fill={fill} {...line(ink)} />
      {Array.from({ length: 7 }, (_, r) =>
        [0, 1, 2].map((c) => <rect key={`${r}-${c}`} x={29 + c * 15} y={11 + r * 10} width="10" height="6" fill={PAL.sky} stroke={ink} strokeWidth={1.5} />),
      )}
      <rect x="42" y="82" width="16" height="12" fill={shade(fill, 0.7)} {...line(ink, 3)} />
    </>,
  );
