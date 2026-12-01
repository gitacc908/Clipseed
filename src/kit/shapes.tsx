/**
 * Простые SVG-фигуры для вырезок. Кладите внутрь <CutOut w h>, они растягиваются на весь блок.
 *   <CutOut x={600} y={500} w={260} h={260} at={1}><Bulb /></CutOut>
 * Цвета: fill — заливка, ink — контур.
 */
import React from "react";
import { COLORS, useClock } from "./index";

type P = { fill?: string; ink?: string; text?: string };
const svg = (children: React.ReactNode) => (
  <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
    {children}
  </svg>
);
const line = (ink: string) => ({ stroke: ink, strokeWidth: 3.5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const });

const starPoints = (n: number, ro: number, ri: number, rot = -Math.PI / 2) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 === 0 ? ro : ri;
    const a = rot + (i * Math.PI) / n;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

/** Взрыв-звезда (для акцентов, «ВАУ», цифр). */
export const Burst: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(<polygon points={starPoints(14, 48, 36)} fill={fill} {...line(ink)} />);

export const Star: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(<polygon points={starPoints(5, 48, 20)} fill={fill} {...line(ink)} />);

export const Heart: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(<path d="M50 88 C10 58 6 30 26 20 C40 14 50 24 50 32 C50 24 60 14 74 20 C94 30 90 58 50 88Z" fill={fill} {...line(ink)} />);

export const Bolt: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(<polygon points="58,4 20,56 44,56 36,96 80,40 54,40" fill={fill} {...line(ink)} />);

/** Облачко речи. text — короткая надпись внутри. */
export const Bubble: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink, text }) =>
  svg(
    <>
      <path d="M12 14 H88 Q96 14 96 22 V58 Q96 66 88 66 H46 L26 90 L28 66 H12 Q4 66 4 58 V22 Q4 14 12 14Z" fill={fill} {...line(ink)} />
      {text ? <text x="50" y="47" textAnchor="middle" fontSize="20" fontFamily="Impact, Arial Black, sans-serif" fill={ink}>{text}</text> : null}
    </>,
  );

export const Clock: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="50" cy="50" r="44" fill={fill} {...line(ink)} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <line key={i} x1={50 + Math.cos(a) * 37} y1={50 + Math.sin(a) * 37} x2={50 + Math.cos(a) * 42} y2={50 + Math.sin(a) * 42} {...line(ink)} />;
      })}
      <path d="M50 50 V22 M50 50 L68 60" fill="none" {...line(ink)} strokeWidth={5} />
      <circle cx="50" cy="50" r="4" fill={ink} />
    </>,
  );

/** Монета. text — символ на ней ("$", "€", "₽"). */
export const Coin: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink, text = "$" }) =>
  svg(
    <>
      <circle cx="50" cy="50" r="44" fill={fill} {...line(ink)} />
      <circle cx="50" cy="50" r="33" fill="none" {...line(ink)} strokeWidth={2.5} />
      <text x="50" y="66" textAnchor="middle" fontSize="48" fontFamily="Impact, Arial Black, sans-serif" fill={ink}>{text}</text>
    </>,
  );

export const Bulb: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 8 C28 8 18 26 22 42 C25 54 36 58 38 70 H62 C64 58 75 54 78 42 C82 26 72 8 50 8Z" fill={fill} {...line(ink)} />
      <rect x="38" y="72" width="24" height="9" rx="3" fill={COLORS.cream} {...line(ink)} />
      <rect x="41" y="83" width="18" height="8" rx="3" fill={COLORS.cream} {...line(ink)} />
      <path d="M42 56 L46 36 L50 46 L54 36 L58 56" fill="none" {...line(ink)} strokeWidth={2.5} />
    </>,
  );

export const Check: React.FC<P> = ({ fill = COLORS.green }) =>
  svg(<path d="M14 54 L38 78 L88 24" fill="none" stroke={fill} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />);

export const Cross: React.FC<P> = ({ fill = COLORS.red }) =>
  svg(<path d="M20 20 L80 80 M80 20 L20 80" fill="none" stroke={fill} strokeWidth={18} strokeLinecap="round" />);

export const Warning: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(
    <>
      <polygon points="50,8 94,88 6,88" fill={fill} {...line(ink)} />
      <rect x="46" y="34" width="8" height="30" rx="3" fill={ink} />
      <circle cx="50" cy="75" r="5" fill={ink} />
    </>,
  );

export const Cloud: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink }) =>
  svg(<path d="M26 74 C8 74 6 50 24 48 C24 28 52 22 60 40 C76 32 94 46 86 62 C96 68 92 74 80 74Z" fill={fill} {...line(ink)} />);

export const Sun: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(
    <>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <line key={i} x1={50 + Math.cos(a) * 34} y1={50 + Math.sin(a) * 34} x2={50 + Math.cos(a) * 46} y2={50 + Math.sin(a) * 46} {...line(ink)} strokeWidth={5} />;
      })}
      <circle cx="50" cy="50" r="26" fill={fill} {...line(ink)} />
    </>,
  );

/** Шестерёнка. */
export const Gear: React.FC<P> = ({ fill = COLORS.kraft, ink = COLORS.ink }) =>
  svg(
    <>
      <polygon points={starPoints(10, 46, 36)} fill={fill} {...line(ink)} />
      <circle cx="50" cy="50" r="14" fill={COLORS.paper} {...line(ink)} />
    </>,
  );

/** Лицо: настроение smile | happy | wow | sad | focus. Кладётся поверх тела героя (viewBox 0 0 100 100); моргает само. */
const FaceParts: React.FC<{ mood?: "smile" | "happy" | "wow" | "sad" | "focus"; ink?: string }> = ({ mood = "smile", ink = COLORS.ink }) => {
  const { tick } = useClock();
  const m = mood !== "happy" && mood !== "focus" && tick % 37 < 2 ? "focus" : mood;
  const eye = (cx: number) =>
    m === "happy" ? <path d={`M${cx - 7} 47 Q${cx} 38 ${cx + 7} 47`} fill="none" {...line(ink)} strokeWidth={3.4} />
    : m === "focus" ? <line x1={cx - 7} y1={44} x2={cx + 7} y2={44} {...line(ink)} strokeWidth={3.4} />
    : <><circle cx={cx} cy={44} r={m === "wow" ? 6.5 : 5.2} fill={ink} /><circle cx={cx + 1.8} cy={42} r={1.7} fill="#fff" /></>;
  return (
    <>
      {eye(36)}{eye(64)}
      <ellipse cx="26" cy="56" rx="6" ry="4" fill="rgba(240,110,120,0.5)" />
      <ellipse cx="74" cy="56" rx="6" ry="4" fill="rgba(240,110,120,0.5)" />
      {m === "sad" ? <path d="M42 68 Q50 61 58 68" fill="none" {...line(ink)} strokeWidth={3} />
        : m === "wow" ? <ellipse cx="50" cy="64" rx="4.5" ry="6.5" fill={ink} />
        : m === "happy" ? <path d="M40 58 Q50 76 60 58Z" fill={ink} />
        : <path d="M42 60 Q50 68 58 60" fill="none" {...line(ink)} strokeWidth={3} />}
    </>
  );
};
export const Face: React.FC<{ mood?: "smile" | "happy" | "wow" | "sad" | "focus"; ink?: string }> = (p) => svg(<FaceParts {...p} />);

/** «Искра» — герой-звезда с лицом (из animate): лучи-капсулы, тело, настроение. Один герой на всю историю. */
export const Spark: React.FC<P & { mood?: "smile" | "happy" | "wow" | "sad" | "focus"; rays?: number }> = ({ fill = "#EC7A4F", ink = COLORS.ink, mood = "smile", rays = 9 }) => {
  const dark = "#C4542E";
  return svg(
    <>
      {Array.from({ length: rays }, (_, i) => {
        const a = -Math.PI / 2 + (i / rays) * Math.PI * 2;
        return <line key={i} x1={50 + Math.cos(a) * 20} y1={50 + Math.sin(a) * 20} x2={50 + Math.cos(a) * 44} y2={50 + Math.sin(a) * 44} stroke={fill} strokeWidth={15} strokeLinecap="round" />;
      })}
      <circle cx="50" cy="50" r="27" fill={fill} />
      <circle cx="50" cy="50" r="27" fill="none" stroke={dark} strokeWidth="1.5" opacity="0.35" />
      <g transform="translate(14 14) scale(0.72)"><FaceParts mood={mood} ink={ink} /></g>
    </>,
  );
};

// ───────────────────────── УЗНАВАЕМЫЕ ПРЕДМЕТЫ ─────────────────────────
// Простые силуэты для иллюстраций: <CutOut w h><Plane /></CutOut> или внутри <Pic>.
// Для сравнения размеров ставьте узнаваемые предметы рядом (Skyline, Island, Plane...), а не пустые прямоугольники.

/** Самолёт (вид сбоку). */
export const Plane: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M8 52 Q10 42 28 41 L74 41 Q94 42 94 52 Q94 60 74 61 L28 61 Q10 62 8 52Z" fill={fill} {...line(ink)} />
      <path d="M44 41 L62 14 L72 14 L66 41Z" fill={COLORS.red} {...line(ink)} />
      <path d="M44 61 L62 88 L72 88 L66 61Z" fill={COLORS.red} {...line(ink)} />
      <path d="M12 44 L6 28 L16 28 L24 41Z" fill={COLORS.red} {...line(ink)} />
      {[34, 44, 54, 64].map((x) => <circle key={x} cx={x + 14} cy="50" r="3" fill={COLORS.blue} />)}
    </>,
  );

/** Небоскрёб. */
export const Building: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="28" y="8" width="44" height="86" rx="3" fill={fill} {...line(ink)} />
      <path d="M50 8 V0" {...line(ink)} />
      {[18, 32, 46, 60, 74].flatMap((y) => [36, 52].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="9" height="8" fill={COLORS.cream} />))}
      <rect x="44" y="82" width="12" height="12" fill={COLORS.ink} />
    </>,
  );

/** Панорама города (несколько домов разной высоты). */
export const Skyline: React.FC<P> = ({ fill = COLORS.kraft, ink = COLORS.ink }) =>
  svg(
    <>
      {[
        [4, 52, 16, COLORS.blue], [20, 30, 18, fill], [38, 14, 18, COLORS.red], [56, 40, 16, COLORS.yellow], [72, 24, 14, COLORS.green], [86, 50, 12, fill],
      ].map(([x, y, w, c], i) => (
        <g key={i}>
          <rect x={x as number} y={y as number} width={w as number} height={92 - (y as number)} fill={c as string} {...line(ink)} strokeWidth={3} />
          {[0, 1, 2, 3].map((k) => (
            <rect key={k} x={(x as number) + 3} y={(y as number) + 6 + k * 12} width="4" height="5" fill={COLORS.cream} />
          ))}
        </g>
      ))}
      <path d="M2 92 H98" {...line(ink)} />
    </>,
  );

/** Остров с пальмой. */
export const Island: React.FC<P> = ({ fill = COLORS.yellow, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M2 70 Q25 60 50 66 Q78 60 98 70 Q80 92 50 92 Q20 92 2 70Z" fill={COLORS.blue} {...line(ink)} />
      <path d="M16 70 Q50 40 84 70 Q60 78 50 76 Q34 78 16 70Z" fill={fill} {...line(ink)} />
      <path d="M50 60 Q52 40 46 24" fill="none" {...line(ink)} strokeWidth={4} />
      <path d="M46 24 Q30 14 20 26 M46 24 Q50 8 66 12 M46 24 Q64 22 70 34" fill="none" stroke={COLORS.green} strokeWidth="6" strokeLinecap="round" />
    </>,
  );

export const Ship: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M6 58 H94 L82 82 H18Z" fill={fill} {...line(ink)} />
      <rect x="30" y="38" width="38" height="20" fill={COLORS.white} {...line(ink)} />
      <rect x="44" y="24" width="14" height="14" fill={COLORS.yellow} {...line(ink)} />
      {[36, 48, 60].map((x) => <circle key={x} cx={x} cy="48" r="3" fill={COLORS.blue} />)}
      <path d="M2 88 Q14 82 26 88 T50 88 T74 88 T98 88" fill="none" stroke={COLORS.blue} strokeWidth="4" strokeLinecap="round" />
    </>,
  );

export const Car: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M6 66 V54 Q6 48 14 46 L30 44 L42 28 H66 L78 44 L90 48 Q96 50 96 58 V66Z" fill={fill} {...line(ink)} />
      <path d="M36 44 L46 32 H62 L70 44Z" fill={COLORS.cream} {...line(ink)} />
      {[28, 76].map((x) => <circle key={x} cx={x} cy="68" r="12" fill={COLORS.ink} />)}
      {[28, 76].map((x) => <circle key={x} cx={x} cy="68" r="5" fill={COLORS.cream} />)}
    </>,
  );

export const House: React.FC<P> = ({ fill = COLORS.cream, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="20" y="44" width="60" height="46" fill={fill} {...line(ink)} />
      <path d="M10 48 L50 12 L90 48Z" fill={COLORS.red} {...line(ink)} />
      <rect x="42" y="62" width="16" height="28" fill={COLORS.kraft} {...line(ink)} />
      <rect x="26" y="52" width="12" height="12" fill={COLORS.blue} {...line(ink)} strokeWidth={2.5} />
    </>,
  );

export const Tree: React.FC<P> = ({ fill = COLORS.green, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="44" y="56" width="12" height="36" fill={COLORS.kraft} {...line(ink)} />
      <circle cx="50" cy="38" r="28" fill={fill} {...line(ink)} />
      <circle cx="38" cy="30" r="8" fill="rgba(255,255,255,0.25)" />
    </>,
  );

/** Человечек (простой, без лица). */
export const Person: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="50" cy="20" r="13" fill={COLORS.cream} {...line(ink)} />
      <path d="M26 92 V54 Q26 40 40 38 H60 Q74 40 74 54 V92Z" fill={fill} {...line(ink)} />
      <path d="M50 40 V92" {...line(ink)} strokeWidth={2.5} />
    </>,
  );

export const Pin: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 94 Q18 56 18 36 Q18 8 50 8 Q82 8 82 36 Q82 56 50 94Z" fill={fill} {...line(ink)} />
      <circle cx="50" cy="36" r="12" fill={COLORS.cream} {...line(ink)} />
    </>,
  );

export const Globe: React.FC<P> = ({ fill = COLORS.blue, ink = COLORS.ink }) =>
  svg(
    <>
      <circle cx="50" cy="50" r="42" fill={fill} {...line(ink)} />
      <path d="M26 30 Q40 22 52 34 Q46 46 34 48 Q22 46 26 30Z M58 56 Q74 52 80 64 Q74 80 62 78 Q54 68 58 56Z" fill={COLORS.green} {...line(ink)} strokeWidth={2.5} />
      <ellipse cx="50" cy="50" rx="18" ry="42" fill="none" {...line(ink)} strokeWidth={1.5} opacity={0.4} />
    </>,
  );

export const Rocket: React.FC<P> = ({ fill = COLORS.white, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M50 6 Q70 24 66 62 H34 Q30 24 50 6Z" fill={fill} {...line(ink)} />
      <circle cx="50" cy="34" r="8" fill={COLORS.blue} {...line(ink)} />
      <path d="M34 50 L18 70 L34 64Z M66 50 L82 70 L66 64Z" fill={COLORS.red} {...line(ink)} />
      <path d="M40 62 Q50 94 60 62Z" fill={COLORS.yellow} {...line(ink)} />
    </>,
  );

export const Factory: React.FC<P> = ({ fill = COLORS.kraft, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M8 90 V44 L32 58 V44 L56 58 V44 L80 58 V30 H94 V90Z" fill={fill} {...line(ink)} />
      <rect x="80" y="10" width="12" height="20" fill={COLORS.red} {...line(ink)} />
      <path d="M84 6 Q78 -2 88 -4" fill="none" stroke={COLORS.paper} strokeWidth="5" strokeLinecap="round" />
      {[16, 38, 60].map((x) => <rect key={x} x={x} y="68" width="12" height="12" fill={COLORS.yellow} {...line(ink)} strokeWidth={2.5} />)}
    </>,
  );

/** Банкнота. text — символ валюты. */
export const Money: React.FC<P> = ({ fill = COLORS.green, ink = COLORS.ink, text = "$" }) =>
  svg(
    <>
      <rect x="6" y="26" width="88" height="48" rx="5" fill={fill} {...line(ink)} />
      <circle cx="50" cy="50" r="14" fill={COLORS.cream} {...line(ink)} strokeWidth={2.5} />
      <text x="50" y="58" textAnchor="middle" fontSize="22" fontFamily="Impact, Arial Black, sans-serif" fill={ink}>{text}</text>
      <circle cx="16" cy="36" r="3" fill={COLORS.cream} /><circle cx="84" cy="64" r="3" fill={COLORS.cream} />
    </>,
  );

export const Book: React.FC<P> = ({ fill = COLORS.red, ink = COLORS.ink }) =>
  svg(
    <>
      <path d="M10 18 H44 Q50 18 50 24 V86 Q50 80 44 80 H10Z M90 18 H56 Q50 18 50 24 V86 Q50 80 56 80 H90Z" fill={fill} {...line(ink)} />
      <path d="M18 32 H40 M18 44 H40 M60 32 H82 M60 44 H82" {...line(COLORS.cream)} strokeWidth={3} />
    </>,
  );

export const Phone: React.FC<P> = ({ fill = COLORS.ink, ink = COLORS.ink }) =>
  svg(
    <>
      <rect x="28" y="6" width="44" height="88" rx="8" fill={fill} {...line(ink)} />
      <rect x="33" y="16" width="34" height="62" fill={COLORS.cream} />
      <circle cx="50" cy="86" r="3" fill={COLORS.cream} />
    </>,
  );
