/** ДЕНЬГИ: купюры, мешок, кошелёк, карта, стопка монет, копилка, сейф, чек. */
import React from "react";
import { COLORS, Label, P, PAL, line, shade, svg } from "./_base";

/** Пачка купюр. text — символ валюты ("$", "₽", "€"). */
export const Cash: React.FC<P> = ({ fill = COLORS.green, ink = COLORS.ink, text = "$" }) =>
  svg(
    <>
      <rect x="18" y="16" width="74" height="42" rx="3" fill={shade(fill, 0.8)} transform="rotate(-10 55 37)" {...line(ink)} />
      <rect x="12" y="28" width="76" height="44" rx="3" fill={shade(fill, 0.9)} transform="rotate(-4 50 50)" {...line(ink)} />
      <rect x="6" y="40" width="80" height="46" rx="3" fill={fill} {...line(ink)} />
      <rect x="13" y="47" width="66" height="32" rx="2" fill="none" stroke={ink} strokeWidth={2} opacity={0.55} />
      <circle cx="46" cy="63" r="12" fill={COLORS.light} {...line(ink, 3)} />
      <Label x={46} y={70} size={18} color={ink}>{text}</Label>
    </>,
  );

/** Мешок денег. */
export const MoneyBag: React.FC<P> = ({ fill = COLORS.kraft, ink = COLORS.ink, text = "$" }) =>
  svg(
    <>
      <path d="M32 40 Q12 60 18 80 Q24 95 50 95 Q76 95 82 80 Q88 60 68 40 Z" fill={fill} {...line(ink)} />
      <path d="M34 40 L28 26 Q34 22 40 26 L50 30 L60 26 Q66 22 72 26 L66 40 Z" fill={fill} {...line(ink)} />
      <rect x="31" y="36" width="38" height="8" rx="4" fill={COLORS.red} {...line(ink, 3)} />
      <Label x={50} y={80} size={32} color={ink}>{text}</Label>
    </>,
  );

/** Кошелёк, из которого торчит купюра. */
export const Wallet: React.FC<P> = ({ fill = PAL.brown, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="20" y="12" width="56" height="30" rx="2" fill={COLORS.green} transform="rotate(-6 48 27)" {...line(ink)} />
      <rect x="8" y="30" width="84" height="58" rx="9" fill={fill} {...line(ink)} />
      <path d="M8 44 H92" stroke={shade(fill, 0.7)} strokeWidth={3} />
      <rect x="60" y="50" width="36" height="22" rx="7" fill={shade(fill, 0.8)} {...line(ink)} />
      <circle cx="71" cy="61" r="4" fill={PAL.gold} {...line(ink, 2.5)} />
    </>,
  );

/** Банковская карта. */
export const Card: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="4" y="20" width="92" height="62" rx="8" fill={fill} {...line(ink)} />
      <rect x="15" y="36" width="18" height="14" rx="3" fill={PAL.gold} {...line(ink, 2.5)} />
      <path d="M15 43 H33 M24 36 V50" stroke={ink} strokeWidth={1.6} />
      <path d="M15 64 H27 M32 64 H44 M49 64 H61" stroke={COLORS.white} strokeWidth={4} strokeLinecap="round" />
      <circle cx="72" cy="66" r="8" fill={COLORS.red} {...line(ink, 2.5)} />
      <circle cx="82" cy="66" r="8" fill={PAL.gold} {...line(ink, 2.5)} opacity={0.95} />
    </>,
  );

/** Стопка монет. n — сколько монет (1–7). */
export const CoinStack: React.FC<P & { n?: number }> = ({ fill = PAL.gold, ink = COLORS.ink, n = 5, text }) => {
  const k = Math.max(1, Math.min(7, Math.round(n)));
  const step = Math.min(11, 60 / k);
  const coins = Array.from({ length: k }, (_, i) => {
    const y = 80 - i * step;
    return (
      <g key={i}>
        <path d={`M18 ${y} V${y + 8} A32 10 0 0 0 82 ${y + 8} V${y}`} fill={shade(fill, 0.78)} {...line(ink)} />
        <ellipse cx="50" cy={y} rx="32" ry="10" fill={fill} {...line(ink)} />
      </g>
    );
  });
  const top = 80 - (k - 1) * step;
  return svg(
    <>
      {coins}
      {text ? <Label x={50} y={top + 5} size={13} color={ink}>{text}</Label> : null}
    </>,
  );
};

/** Копилка-свинка с монетой над прорезью. */
export const PiggyBank: React.FC<P> = ({ fill = PAL.pink, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="46" cy="18" r="10" fill={PAL.gold} {...line(ink)} />
      <path d="M12 56 q-9 -2 -6 -11" fill="none" {...line(ink)} />
      <rect x="24" y="72" width="12" height="18" rx="3" fill={fill} {...line(ink)} />
      <rect x="56" y="72" width="12" height="18" rx="3" fill={fill} {...line(ink)} />
      <path d="M56 38 L64 22 L72 42 Z" fill={shade(fill, 0.85)} {...line(ink)} />
      <ellipse cx="46" cy="58" rx="36" ry="26" fill={fill} {...line(ink)} />
      <ellipse cx="84" cy="57" rx="9" ry="11" fill={shade(fill, 0.88)} {...line(ink)} />
      <circle cx="82" cy="54" r="1.8" fill={ink} />
      <circle cx="87" cy="59" r="1.8" fill={ink} />
      <circle cx="68" cy="48" r="2.8" fill={ink} />
      <path d="M38 34 H54" stroke={ink} strokeWidth={5} strokeLinecap="round" />
    </>,
  );

/** Сейф. */
export const Safe: React.FC<P> = ({ fill = PAL.steel, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="18" y="84" width="14" height="10" fill={ink} />
      <rect x="68" y="84" width="14" height="10" fill={ink} />
      <rect x="10" y="8" width="80" height="78" rx="6" fill={fill} {...line(ink)} />
      <rect x="18" y="16" width="64" height="62" rx="4" fill={shade(fill, 1.15)} {...line(ink)} />
      <circle cx="44" cy="47" r="15" fill={COLORS.cream} {...line(ink)} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return <line key={i} x1={44 + Math.cos(a) * 9} y1={47 + Math.sin(a) * 9} x2={44 + Math.cos(a) * 12.5} y2={47 + Math.sin(a) * 12.5} stroke={ink} strokeWidth={2} />;
      })}
      <path d="M44 47 L44 38" stroke={COLORS.red} strokeWidth={3.5} strokeLinecap="round" />
      <rect x="68" y="36" width="7" height="22" rx="3" fill={ink} />
    </>,
  );

/** Чек / квитанция. text — итог внизу (например "₽"). */
export const Receipt: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink, text }) =>
  svg(
    <>
      <path d="M22 6 H78 V92 L71 86 L64 92 L57 86 L50 92 L43 86 L36 92 L29 86 L22 92 Z" fill={fill} {...line(ink)} />
      <path d="M30 20 H62 M30 32 H70 M30 44 H56 M30 56 H66" stroke={ink} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
      <path d="M30 68 H70" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
      {text ? <Label x={62} y={82} size={13} color={COLORS.red}>{text}</Label> : null}
    </>,
  );
