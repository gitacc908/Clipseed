/** ТОРГОВЛЯ: контейнер, контейнеровоз, грузовик, склад, тележка, ценник, весы. */
import React from "react";
import { COLORS, Label, P, PAL, line, shade, svg } from "./_base";

/** Морской контейнер. text — надпись на боку. */
export const Container: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink, text }) =>
  svg(
    <>
      <rect x="4" y="24" width="92" height="56" rx="2" fill={fill} {...line(ink)} />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${14 + i * 9} 30 V74`} stroke={shade(fill, 0.75)} strokeWidth={3} strokeLinecap="round" />
      ))}
      <path d="M4 30 H96 M4 74 H96" stroke={ink} strokeWidth={2.5} />
      {text ? (
        <>
          <rect x="22" y="42" width="56" height="20" fill={COLORS.cream} {...line(ink, 2.5)} />
          <Label x={50} y={58} size={15} color={ink}>{text}</Label>
        </>
      ) : null}
    </>,
  );

/** Контейнеровоз на волнах. */
export const CargoShip: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) => {
  const boxes: [number, number, string][] = [
    [10, 46, COLORS.red], [24, 46, PAL.gold], [38, 46, COLORS.green], [52, 46, COLORS.red],
    [17, 34, COLORS.green], [31, 34, COLORS.red], [45, 34, PAL.gold],
  ];
  return svg(
    <>
      {boxes.map(([x, y, c], i) => <rect key={i} x={x} y={y} width="14" height="12" fill={c} {...line(ink, 2.5)} />)}
      <rect x="70" y="26" width="16" height="32" fill={COLORS.white} {...line(ink)} />
      <rect x="73" y="31" width="10" height="6" fill={PAL.sky} stroke={ink} strokeWidth={1.5} />
      <rect x="76" y="16" width="6" height="10" fill={ink} />
      <path d="M2 58 H98 L86 82 H14 Z" fill={fill} {...line(ink)} />
      <path d="M8 66 H92" stroke={COLORS.white} strokeWidth={3} />
      <path d="M0 92 q6 -6 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" fill="none" stroke={COLORS.blue} strokeWidth={4} strokeLinecap="round" />
    </>,
  );
};

/** Грузовик (фура). */
export const Truck: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink, text }) =>
  svg(
    <>
      <rect x="3" y="24" width="62" height="48" rx="2" fill={COLORS.white} {...line(ink)} />
      {text ? <Label x={34} y={55} size={15} color={ink}>{text}</Label> : null}
      <path d="M65 38 H84 L96 56 V72 H65 Z" fill={fill} {...line(ink)} />
      <path d="M70 43 H82 L90 56 H70 Z" fill={PAL.sky} {...line(ink, 2.5)} />
      {[20, 42, 82].map((x) => (
        <g key={x}>
          <circle cx={x} cy="76" r="10" fill={COLORS.ink} {...line(ink)} />
          <circle cx={x} cy="76" r="4" fill={PAL.steel} />
        </g>
      ))}
    </>,
  );

/** Склад с рулонными воротами. */
export const Warehouse: React.FC<P> = ({ fill = COLORS.kraft, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M4 40 L50 12 L96 40 V94 H4 Z" fill={fill} {...line(ink)} />
      <path d="M4 40 L50 12 L96 40" fill="none" stroke={COLORS.red} strokeWidth={7} strokeLinejoin="round" />
      <path d="M4 40 L50 12 L96 40" fill="none" {...line(ink)} />
      <rect x="28" y="52" width="44" height="42" fill={PAL.steel} {...line(ink)} />
      {[60, 68, 76, 84].map((y) => <path key={y} d={`M28 ${y} H72`} stroke={ink} strokeWidth={2} opacity={0.6} />)}
      <circle cx="50" cy="34" r="6" fill={COLORS.cream} {...line(ink, 2.5)} />
    </>,
  );

/** Тележка из магазина. */
export const Cart: React.FC<P> = ({ fill = PAL.steel, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M20 26 H92 L82 62 H30 Z" fill={shade(fill, 1.2)} {...line(ink)} />
      <path d="M44 26 L46 62 M66 26 L62 62 M24 40 H88 M27 51 H85" stroke={ink} strokeWidth={2} opacity={0.55} />
      <path d="M4 14 H16 L30 74 H84" fill="none" {...line(ink, 5)} />
      <circle cx="36" cy="85" r="8" fill={COLORS.ink} />
      <circle cx="76" cy="85" r="8" fill={COLORS.ink} />
    </>,
  );

/** Ценник на ниточке. text — цена. */
export const PriceTag: React.FC<P> = ({ fill = PAL.gold, ink = COLORS.ink, text = "%" }) =>
  svg(
    <>
      <path d="M78 22 Q92 6 96 14" fill="none" {...line(ink, 2.5)} />
      <path d="M50 4 H92 V46 L46 92 L4 50 Z" fill={fill} {...line(ink)} />
      <circle cx="78" cy="20" r="6" fill={COLORS.cream} {...line(ink, 3)} />
      <Label x={48} y={58} size={text.length > 3 ? 16 : 24} color={ink} rotate={-45}>{text}</Label>
    </>,
  );

/** Весы. tilt — наклон коромысла в градусах (+ — правая чаша ниже). */
export const Scales: React.FC<P & { tilt?: number }> = ({ fill = PAL.gold, ink = COLORS.ink, tilt = 0 }) => {
  const a = (Math.max(-25, Math.min(25, tilt)) * Math.PI) / 180;
  const L = 38;
  const lx = 50 - Math.cos(a) * L, ly = 24 - Math.sin(a) * L;
  const rx = 50 + Math.cos(a) * L, ry = 24 + Math.sin(a) * L;
  const pan = (x: number, y: number) => (
    <g>
      <path d={`M${x} ${y} L${x - 12} ${y + 30} M${x} ${y} L${x + 12} ${y + 30}`} stroke={ink} strokeWidth={2} />
      <path d={`M${x - 16} ${y + 30} H${x + 16} Q${x} ${y + 44} ${x - 16} ${y + 30} Z`} fill={fill} {...line(ink, 3)} />
    </g>
  );
  return svg(
    <>
      <path d="M50 24 V86" {...line(ink, 5)} />
      <rect x="30" y="86" width="40" height="8" rx="2" fill={fill} {...line(ink, 3)} />
      <path d={`M${lx} ${ly} L${rx} ${ry}`} {...line(ink, 5)} />
      {pan(lx, ly)}
      {pan(rx, ry)}
      <circle cx="50" cy="22" r="5" fill={fill} {...line(ink, 3)} />
    </>,
  );
};
