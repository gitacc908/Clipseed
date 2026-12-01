/**
 * Клипарты в стиле «тушь» (как у Ink Explainer): тонкий тёмный контур, плоские цвета, пара деталей.
 * Нарисованы кодом на холсте 100×100 — чёткие при любом размере, части можно анимировать (пламя факела, лопасти вентилятора).
 *
 *   <Clip name="spear" x={W * 0.5} y={H * 0.5} size={300} at={cue(s0, "spear")} label="SPEAR" />
 *   <Clip name="shell" count={3} x={W / 2} y={H * 0.55} size={220} at={2} label="SHELL BEADS" />
 *   <Clip name="fan" … cross={cue(s1, "no")} />            — на слове перечёркивается красным крестом
 *   <Clip name="spear" … fly={{ at: 3, to: [W * 0.8, H * 0.7] }} />  — летит по дуге и втыкается
 *   В руке персонажа: <Stickman holdR={<ClipArt name="spear" />} />
 *
 * Своя картинка: файл в папке clipart/ (на зелёном или белом фоне) — студия вырежет фон. Если имя совпадает
 * со встроенным предметом, берётся своя картинка. Список встроенных — CLIP_NAMES.
 */
import React from "react";
import { sfx } from "./sfx";
import { Easing, Img, getInputProps } from "remotion";
import { measureText, overlapArea, registerText, textTag, useClock, usePicture, useTextsBefore, useUnits } from "./index";
import { INK, flameShape, halo, inkOn } from "./fx";

import { clamp } from "./core/theme";
const f = (v: number) => v.toFixed(1);
const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");

// ───────────────────────── ПАЛИТРА ─────────────────────────
const C = {
  wood: "#A9713F", woodD: "#7E5130", stone: "#B3ADA4", stoneD: "#8F8980", flint: "#A4A6A8",
  meat: "#C8553D", meatL: "#E58368", bone: "#F3EBDD", fur: "#8B5E3C", furD: "#6A4327", leather: "#B0814F", leatherD: "#7E5530",
  clay: "#C96F3B", clayD: "#9E4F25", grain: "#E9B949", green: "#6FA34B", greenD: "#4E7E33", red: "#D93A30", sky: "#8ED6F5",
  cream: "#F4E9D0", pink: "#F2A7A0", yellow: "#FFD23F", orange: "#F59A3C", blue: "#5B9BD5", mint: "#9ED9C3", gray: "#C9C5BE",
  white: "#FFFFFF", dark: "#3B3B3B",
};
const SW = 2.4; // контур на холсте 100×100
const o = { stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const det = (color: string = INK, w = 1.6) => ({ stroke: color, strokeWidth: w, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

/** «Клякса»: несколько фигур одного цвета с общим контуром снаружи (контур рисуется под заливкой). */
// eslint-disable-next-line @typescript-eslint/ban-types
type ShapeFn = (p: {}) => React.ReactElement;
const U = (shapes: ShapeFn[], fill: string, sw = SW) => (
  <>
    {shapes.map((s, i) => React.cloneElement(s({}), { key: "o" + i, fill: INK, stroke: INK, strokeWidth: sw * 2, strokeLinejoin: "round" }))}
    {shapes.map((s, i) => React.cloneElement(s({}), { key: "f" + i, fill, stroke: "none" }))}
  </>
);
/** Толстая линия с контуром (древко, кость, верёвка). */
const thick = (d: string, color: string, w: number, key?: string) => (
  <g key={key}>
    <path d={d} stroke={INK} strokeWidth={w + SW * 2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** Точки по квадратичной кривой (бусы на нити). */
const qpt = (a: [number, number], c: [number, number], b: [number, number], u: number): [number, number] =>
  [(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]];
const spiral = (cx: number, cy: number, r0: number, turns: number, n = 60) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, a = u * turns * Math.PI * 2, r = r0 * (1 - u * 0.92);
    return `${i ? "L" : "M"}${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
  }).join(" ");

type Art = {
  draw: (t: number, id: string) => React.ReactNode;
  hold?: [number, number]; // где держит рука (для holdR / holdL), холст 100×100
  dir?: number; // куда «смотрит» предмет (градусы, 0 — вправо, −90 — вверх): полёт по направлению движения
  tip?: [number, number]; // остриё (холст 100×100): в цель броска прилетает остриё, а не середина
  tags?: string;
};

// ───────────────────────── ПРЕДМЕТЫ ─────────────────────────
const ART: Record<string, Art> = {
  // ── оружие и инструменты ──
  spear: {
    hold: [50, 64], dir: -90, tip: [50, 3], tags: "копьё копье",
    draw: () => (
      <>
        <rect x={47.2} y={24} width={5.6} height={74} rx={2.8} fill={C.wood} {...o} />
        <path d="M50 2 C56.5 10 58.5 18 55.5 28 L44.5 28 C41.5 18 43.5 10 50 2 Z" fill={C.flint} {...o} />
        <path d="M50 7 L50 24 M46.5 14 L50 18.5 L53.5 13.5" {...det(C.stoneD)} />
        <rect x={45.6} y={26} width={8.8} height={8} rx={2.5} fill={C.leather} {...o} />
        <path d="M45.8 29 L54.2 31.5 M45.8 32 L54.2 34" {...det(C.leatherD, 1.3)} />
        <path d="M49 40 L49 92" {...det(C.woodD, 1.2)} />
      </>
    ),
  },
  handaxe: {
    hold: [50, 80], dir: -90, tags: "рубило",
    draw: () => (
      <>
        <path d="M50 6 C62 18 74 44 70 70 C67 88 58 95 50 95 C42 95 33 88 30 70 C26 44 38 18 50 6 Z" fill={C.stone} {...o} />
        <path d="M50 14 Q45 30 40 46 M50 14 Q56 32 61 48 M37 60 Q50 53 63 61 M41 79 Q50 73 59 79" {...det(C.stoneD)} />
        <path d="M45 24 Q42 34 40.5 42" {...det(C.white, 2)} opacity={0.7} />
      </>
    ),
  },
  knife: {
    hold: [22, 50], dir: 0, tip: [96, 50], tags: "нож кремнёвый",
    draw: () => (
      <>
        <path d="M36 43 C60 36 84 40 97 50 C84 59 60 63 36 57 Z" fill={C.flint} {...o} />
        <path d="M44 50 Q66 47 88 50 M54 44 L58 50 M70 43 L73 49" {...det(C.stoneD)} />
        <rect x={8} y={43.5} width={31} height={13} rx={5} fill={C.leather} {...o} />
        <path d="M15 44 L18 56 M22 44 L25 56 M29 44 L32 56" {...det(C.leatherD, 1.3)} />
      </>
    ),
  },
  club: {
    hold: [50, 86], dir: -90, tags: "дубина",
    draw: () => (
      <>
        <path d="M45 97 L55 97 L59 52 C66 42 67 20 59 9 C53 2 44 4 40 12 C33 25 35 42 41 52 Z" fill={C.wood} {...o} />
        <ellipse cx={50} cy={22} rx={3.5} ry={2.5} fill={C.woodD} />
        <ellipse cx={57} cy={36} rx={2.5} ry={2} fill={C.woodD} />
        <ellipse cx={44} cy={40} rx={2.5} ry={2} fill={C.woodD} />
        <path d="M48 60 L47.5 92 M53 58 L52.5 90" {...det(C.woodD, 1.2)} />
      </>
    ),
  },
  bow: {
    hold: [54, 50], dir: 0, tags: "лук",
    draw: () => (
      <>
        <path d="M30 6 L30 94" stroke={INK} strokeWidth={1.5} />
        {thick("M30 6 Q78 50 30 94", C.wood, 5)}
        <rect x={49} y={43} width={9} height={14} rx={3} fill={C.leather} {...o} />
      </>
    ),
  },
  arrow: {
    hold: [40, 50], dir: 0, tip: [97, 50], tags: "стрела",
    draw: () => (
      <>
        {thick("M10 50 L84 50", C.wood, 3.2)}
        <path d="M8 50 L17 40 L27 40 L19 50 L27 60 L17 60 Z" fill="#E8552B" {...o} />
        <path d="M81 42.5 L98 50 L81 57.5 Z" fill={C.flint} {...o} />
      </>
    ),
  },
  stoneaxe: {
    hold: [44, 84], dir: -90, tags: "топор каменный",
    draw: () => (
      <>
        <path d="M39.5 97 L48.5 97 L58 22 L50 20 Z" fill={C.wood} {...o} />
        <path d="M47 9 C61 2 82 6 89 21 C81 30 64 32 51 30 Z" fill={C.stone} {...o} />
        <path d="M60 12 Q70 18 80 19" {...det(C.stoneD)} />
        <rect x={47} y={18} width={13} height={12} rx={3} fill={C.leather} {...o} transform="rotate(8 53 24)" />
        <path d="M48 21 L59 25 M47.5 25 L58.5 29" {...det(C.leatherD, 1.3)} />
      </>
    ),
  },
  torch: {
    hold: [50, 78], dir: -90, tags: "факел огонь",
    draw: (t, id) => (
      <>
        <path d="M45 97 L55 97 L58 42 L42 42 Z" fill={C.wood} {...o} />
        <rect x={38} y={31} width={24} height={14} rx={4} fill={C.leather} {...o} />
        <path d="M39 35 L61 38 M39 40 L61 42" {...det(C.leatherD, 1.3)} />
        <g transform="translate(50 33)">{flameShape(34, t, 1, true, id + "t")}</g>
      </>
    ),
  },
  // ── еда ──
  meat: {
    hold: [28, 82], dir: -45, tags: "мясо окорок",
    draw: () => (
      <>
        {U([(p) => <circle cx={22} cy={81} r={6.5} {...p} />, (p) => <circle cx={28} cy={88} r={6.5} {...p} />], C.bone)}
        {thick("M52 58 L27 83", C.bone, 9)}
        <circle cx={22} cy={81} r={5.3} fill={C.bone} />
        <circle cx={28} cy={88} r={5.3} fill={C.bone} />
        <path d="M58 13 C81 9 95 30 87 53 C80 69 62 71 51 62 C39 52 40 21 58 13 Z" fill={C.meat} {...o} />
        <path d="M60 21 C72 19 82 28 82 40" {...det(C.meatL, 3)} />
      </>
    ),
  },
  bone: {
    hold: [50, 50], dir: 0, tags: "кость",
    draw: () =>
      U([
        (p) => <circle cx={20} cy={42} r={9} {...p} />, (p) => <circle cx={20} cy={58} r={9} {...p} />,
        (p) => <circle cx={80} cy={42} r={9} {...p} />, (p) => <circle cx={80} cy={58} r={9} {...p} />,
        (p) => <rect x={20} y={43} width={60} height={14} rx={4} {...p} />,
      ], C.bone),
  },
  fish: {
    hold: [40, 50], dir: 0, tags: "рыба",
    draw: () => (
      <>
        <path d="M24 50 L6 35 L11 50 L6 65 Z" fill="#7FA7C0" {...o} />
        <path d="M46 32 L55 19 L64 32 Z" fill="#7FA7C0" {...o} />
        <ellipse cx={54} cy={50} rx={38} ry={20} fill="#9CC3D9" {...o} />
        <path d="M24 56 Q54 70 86 56" {...det("#D6E8F2", 3)} />
        <path d="M68 37 Q62 50 68 63" {...det()} />
        <circle cx={78} cy={45} r={4.2} fill={C.white} {...o} strokeWidth={1.6} />
        <circle cx={79} cy={45} r={2} fill={INK} />
      </>
    ),
  },
  berries: {
    hold: [50, 30], tags: "ягоды",
    draw: () => (
      <>
        <path d="M50 18 C62 6 80 10 84 22 C70 28 58 26 50 18 Z" fill={C.green} {...o} />
        <path d="M50 18 C40 6 22 10 18 22 C32 28 42 26 50 18 Z" fill={C.green} {...o} />
        <path d="M50 18 L42 50 M50 18 L58 48 M50 18 L50 62" {...det(C.greenD, 1.8)} />
        {[[40, 58], [58, 56], [49, 72], [65, 72], [33, 74], [52, 87]].map(([cx, cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r={10} fill="#C2264B" {...o} />
            <circle cx={cx - 3} cy={cy - 3} r={2.2} fill={C.white} opacity={0.85} />
          </g>
        ))}
      </>
    ),
  },
  mushroom: {
    hold: [50, 84], tags: "гриб",
    draw: () => (
      <>
        <path d="M42 93 L58 93 L56 56 L44 56 Z" fill={C.cream} {...o} />
        <path d="M14 58 C14 30 34 16 50 16 C66 16 86 30 86 58 Q50 67 14 58 Z" fill={C.red} {...o} />
        {[[34, 36, 6, 4.5], [56, 30, 5, 4], [70, 46, 5, 4], [46, 50, 4, 3]].map(([cx, cy, rx, ry], i) => (
          <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill={C.white} stroke={INK} strokeWidth={1.4} />
        ))}
      </>
    ),
  },
  tuber: {
    hold: [50, 60], tags: "корнеплод клубень корень ямс",
    draw: () => (
      <>
        <path d="M22 38 C14 26 18 14 28 12 C30 22 32 30 30 38 Z" fill={C.green} {...o} />
        <path d="M30 36 C32 22 42 14 50 16 C46 26 40 34 34 40 Z" fill={C.green} {...o} />
        <path d="M20 42 C30 28 70 28 84 42 C92 52 84 66 70 68 C50 72 26 68 18 58 C14 52 16 46 20 42 Z" fill="#B07A4A" {...o} />
        <path d="M86 48 Q94 50 97 56" {...det()} />
        <path d="M34 50 L38 49 M48 58 L52 57 M62 50 L66 49 M44 44 L47 43 M70 60 L73 59" {...det("#8A5A33", 1.8)} />
        <path d="M30 46 Q40 38 54 38" {...det("#C99466", 3)} />
      </>
    ),
  },
  egg: {
    hold: [50, 70], tags: "яйцо",
    draw: () => (
      <>
        <ellipse cx={50} cy={54} rx={28} ry={37} fill={C.cream} {...o} />
        <path d="M38 34 Q34 44 35 54" {...det(C.white, 3)} />
        {[[58, 40], [62, 62], [44, 70], [52, 54]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={2.2} fill="#B9925E" />)}
      </>
    ),
  },
  waterskin: {
    hold: [50, 20], tags: "бурдюк вода фляга",
    draw: () => (
      <>
        <path d="M30 30 C12 50 16 86 50 93 C84 86 88 50 70 30 Z" fill={C.leather} {...o} />
        <path d="M30 40 C24 58 28 80 50 86" {...det(C.leatherD, 1.4)} strokeDasharray="3 4" />
        <path d="M36 52 Q44 50 46 60" {...det("#D2A877", 3)} />
        <rect x={42} y={10} width={16} height={22} rx={4} fill={C.leather} {...o} />
        <rect x={37} y={25} width={26} height={7} rx={3} fill={C.leatherD} {...o} />
      </>
    ),
  },
  // ── быт ──
  hide: {
    hold: [50, 20], tags: "шкура мех",
    draw: () => (
      <>
        <path d="M30 14 L44 22 L56 22 L70 14 L76 26 L68 34 L72 64 L82 78 L66 80 L58 92 L42 92 L34 80 L18 78 L28 64 L32 34 L24 26 Z" fill={C.fur} {...o} />
        {[[44, 40, 5, 3], [58, 50, 6, 3.5], [46, 62, 5, 3], [56, 76, 4, 2.5], [40, 78, 3, 2]].map(([cx, cy, rx, ry], i) => (
          <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill={C.furD} />
        ))}
        <path d="M36 30 L38 34 M62 30 L60 34 M30 70 L33 72 M70 70 L67 72" {...det(C.furD, 1.6)} />
      </>
    ),
  },
  shell: {
    hold: [50, 50], tags: "ракушка бусина",
    draw: () => (
      <>
        <path d="M70 34 C88 38 94 64 78 76 C70 82 62 80 60 74 Z" fill="#F1DFC0" {...o} />
        <circle cx={46} cy={52} r={31} fill={C.cream} {...o} />
        <path d={spiral(46, 52, 25, 2.4)} {...det(INK, 1.8)} />
        <circle cx={80} cy={56} r={3} fill={INK} />
      </>
    ),
  },
  necklace: {
    hold: [14, 22], tags: "бусы ожерелье",
    draw: () => {
      const a: [number, number] = [14, 18], c: [number, number] = [50, 100], b: [number, number] = [86, 18];
      return (
        <>
          <path d="M14 18 Q50 100 86 18" {...det(INK, 2.2)} />
          {Array.from({ length: 7 }, (_, i) => {
            const [x, y] = qpt(a, c, b, 0.16 + (i / 6) * 0.68);
            return i % 2 === 1 ? (
              <path key={i} d={`M${f(x - 5)} ${f(y - 4)} Q${f(x)} ${f(y + 18)} ${f(x + 5)} ${f(y - 4)} Z`} fill={C.bone} {...o} strokeWidth={2} />
            ) : (
              <circle key={i} cx={x} cy={y} r={8} fill={i % 4 === 0 ? C.cream : C.red} {...o} strokeWidth={2} />
            );
          })}
        </>
      );
    },
  },
  basket: {
    hold: [50, 40], tags: "корзина",
    draw: () => (
      <>
        <path d="M18 40 L82 40 L72 89 L28 89 Z" fill="#C99A5B" {...o} />
        <path d="M21 53 L79 53 M23.5 66 L76.5 66 M26 78 L74 78" {...det("#8E6532")} />
        <path d="M34 40 L36 89 M50 40 L50 89 M66 40 L64 89" {...det("#8E6532")} />
        <rect x={13} y={33} width={74} height={10} rx={5} fill="#B5824A" {...o} />
      </>
    ),
  },
  pot: {
    hold: [50, 26], tags: "горшок глиняный",
    draw: () => (
      <>
        <path d="M32 28 C14 40 12 70 26 84 C34 92 66 92 74 84 C88 70 86 40 68 28 Z" fill={C.clay} {...o} />
        <path d="M20 54 L80 54" {...det(C.clayD, 2)} />
        <path d="M22 60 L28 54 L34 60 L40 54 L46 60 L52 54 L58 60 L64 54 L70 60 L76 54" {...det(C.clayD, 1.6)} />
        <path d="M30 40 Q24 52 26 66" {...det("#E59A6A", 3)} />
        <rect x={28} y={20} width={44} height={10} rx={4} fill={C.clay} {...o} />
      </>
    ),
  },
  grainpot: {
    hold: [50, 26], tags: "зерно горшок урожай",
    draw: () => (
      <>
        <path d="M28 24 C34 6 66 6 72 24 Z" fill={C.grain} {...o} />
        {[[40, 16], [50, 12], [60, 17], [46, 20], [55, 21], [35, 21], [65, 22]].map(([cx, cy], i) => (
          <ellipse key={i} cx={cx} cy={cy} rx={2.4} ry={1.6} fill="#C99A2E" />
        ))}
        <path d="M32 30 C14 42 12 70 26 84 C34 92 66 92 74 84 C88 70 86 42 68 30 Z" fill={C.clay} {...o} />
        <path d="M30 42 Q24 54 26 68" {...det("#E59A6A", 3)} />
        <rect x={28} y={22} width={44} height={10} rx={4} fill={C.clay} {...o} />
      </>
    ),
  },
  rope: {
    hold: [50, 50], tags: "верёвка веревка",
    draw: () => {
      const d = Array.from({ length: 121 }, (_, i) => {
        const u = i / 120, a = u * Math.PI * 2 * 3.2, r = 34 - u * 26;
        return `${i ? "L" : "M"}${f(50 + Math.cos(a) * r)} ${f(52 + Math.sin(a) * r * 0.62)}`;
      }).join(" ");
      return (
        <>
          {thick("M84 52 Q92 76 76 92", "#C9A46B", 6)}
          {thick(d, "#C9A46B", 6)}
        </>
      );
    },
  },
  rock: {
    hold: [50, 60], dir: 0, tags: "камень",
    draw: () => (
      <>
        <path d="M14 80 C9 60 24 40 42 36 C56 24 79 30 87 50 C95 64 89 80 74 84 L24 84 Z" fill={C.stone} {...o} />
        <path d="M30 50 Q38 44 46 46 M56 38 Q66 36 74 44" {...det(C.white, 3)} opacity={0.7} />
        <path d="M58 60 L64 70 L60 78 M36 66 L42 74" {...det(C.stoneD)} />
      </>
    ),
  },
  firewood: {
    hold: [50, 50], tags: "дрова поленья",
    draw: () => {
      const logAt = (x: number, y: number, key: string) => (
        <g key={key}>
          <rect x={x - 32} y={y - 8} width={64} height={16} rx={8} fill={C.wood} {...o} />
          <path d={`M${x - 20} ${y - 2} L${x + 6} ${y - 2}`} {...det(C.woodD, 1.4)} />
          <ellipse cx={x + 26} cy={y} rx={6} ry={8} fill="#D9A86C" {...o} strokeWidth={1.8} />
          <ellipse cx={x + 26} cy={y} rx={2.4} ry={3.4} {...det(C.woodD, 1.2)} />
        </g>
      );
      return (
        <>
          {logAt(42, 66, "a")}
          {logAt(58, 66, "b")}
          {logAt(50, 51, "c")}
          <path d="M36 44 Q34 60 38 76 M64 44 Q66 60 62 76" {...det(C.leatherD, 3)} />
        </>
      );
    },
  },
  hut: {
    hold: [50, 80], tags: "шалаш хижина",
    draw: () => (
      <>
        <path d="M46 22 L40 6 M54 22 L60 6 M50 20 L50 4" {...det(C.woodD, 3)} />
        <path d="M8 89 Q16 32 50 20 Q84 32 92 89 Z" fill="#C9A15E" {...o} />
        <path d="M24 86 Q28 56 40 36 M36 88 Q38 60 46 30 M64 88 Q62 60 54 30 M76 86 Q72 56 60 36 M14 80 Q22 56 32 44 M86 80 Q78 56 68 44" {...det("#93733A", 1.5)} />
        <path d="M38 89 Q38 64 50 62 Q62 64 62 89 Z" fill="#4A3524" {...o} />
      </>
    ),
  },
  tent: {
    hold: [50, 80], tags: "палатка шатёр",
    draw: () => (
      <>
        <path d="M42 8 L58 30 M58 8 L42 30" {...det(C.woodD, 3)} />
        <path d="M8 89 L50 20 L92 89 Z" fill="#C08A55" {...o} />
        <path d="M50 20 L30 89 M50 20 L70 89" {...det("#94643A", 1.5)} strokeDasharray="4 3" />
        <path d="M50 46 L38 89 L62 89 Z" fill="#6E4A2C" {...o} />
      </>
    ),
  },
  cave: {
    hold: [50, 80], tags: "пещера",
    draw: () => (
      <>
        <path d="M4 92 C6 50 26 18 54 16 C80 14 96 44 96 92 Z" fill={C.stone} {...o} />
        <path d="M30 92 C30 62 42 46 54 46 C68 46 76 64 76 92 Z" fill="#2F2620" {...o} />
        <path d="M20 46 L28 40 M78 36 L86 44 M16 70 L22 64 M84 66 L90 72" {...det(C.stoneD)} />
      </>
    ),
  },
  // ── природа ──
  sun: {
    tags: "солнце",
    draw: () => (
      <>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <path key={i} d={`M${f(50 + Math.cos(a) * 34)} ${f(50 + Math.sin(a) * 34)} L${f(50 + Math.cos(a) * 46)} ${f(50 + Math.sin(a) * 46)}`} {...det(C.orange, 4)} />;
        })}
        <circle cx={50} cy={50} r={27} fill={C.orange} {...o} />
        <path d="M36 40 Q40 32 48 30" {...det("#FFC27A", 3)} />
      </>
    ),
  },
  moon: {
    tags: "луна месяц ночь",
    draw: () => <path d="M62 8 A42 42 0 1 0 92 70 A34 34 0 1 1 62 8 Z" fill="#FFF3C4" {...o} />,
  },
  cloud: {
    tags: "облако",
    draw: () =>
      U([(p) => <circle cx={30} cy={58} r={16} {...p} />, (p) => <circle cx={50} cy={46} r={22} {...p} />, (p) => <circle cx={72} cy={58} r={16} {...p} />,
        (p) => <rect x={26} y={56} width={50} height={18} rx={9} {...p} />], C.white),
  },
  raincloud: {
    tags: "дождь туча",
    draw: () => (
      <>
        {[[34, 78], [50, 84], [66, 78]].map(([x, y], i) => <path key={i} d={`M${x} ${y} l-4 12`} {...det(C.blue, 3)} />)}
        {U([(p) => <circle cx={30} cy={48} r={16} {...p} />, (p) => <circle cx={50} cy={36} r={22} {...p} />, (p) => <circle cx={72} cy={48} r={16} {...p} />,
          (p) => <rect x={26} y={46} width={50} height={18} rx={9} {...p} />], "#B9C3CC")}
      </>
    ),
  },
  tree: {
    tags: "дерево акация саванна",
    draw: () => (
      <>
        <path d="M46 94 L54 94 L53 60 L66 40 L62 38 L51 52 L48 40 L44 42 L47 60 Z" fill={C.woodD} {...o} />
        {U([(p) => <ellipse cx={50} cy={30} rx={44} ry={13} {...p} />, (p) => <ellipse cx={34} cy={24} rx={20} ry={9} {...p} />, (p) => <ellipse cx={64} cy={22} rx={22} ry={10} {...p} />], C.green)}
        <path d="M18 30 Q30 34 44 31 M58 28 Q70 32 84 30" {...det(C.greenD, 1.4)} />
      </>
    ),
  },
  bush: {
    tags: "куст",
    draw: () =>
      U([(p) => <circle cx={30} cy={64} r={18} {...p} />, (p) => <circle cx={50} cy={50} r={22} {...p} />, (p) => <circle cx={70} cy={64} r={18} {...p} />,
        (p) => <rect x={14} y={62} width={72} height={22} rx={10} {...p} />], C.green),
  },
  grass: {
    tags: "трава",
    draw: () => (
      <>
        {["M30 90 Q26 60 14 44", "M40 90 Q40 56 34 30", "M50 90 Q52 50 50 18", "M60 90 Q62 56 70 32", "M70 90 Q76 64 88 48"].map((d, i) => (
          <g key={i}>{thick(d, i % 2 ? C.greenD : C.green, 3.5)}</g>
        ))}
      </>
    ),
  },
  mountain: {
    tags: "гора горы",
    draw: () => (
      <>
        <path d="M2 88 L36 30 L58 66 L70 46 L98 88 Z" fill="#9AA3A8" {...o} />
        <path d="M36 30 L28 44 L34 42 L38 48 L44 40 Z M70 46 L65 54 L70 52 L74 56 Z" fill={C.white} {...o} strokeWidth={1.6} />
      </>
    ),
  },
  drop: {
    tags: "капля вода",
    draw: () => (
      <>
        <path d="M50 6 C60 24 80 42 80 62 C80 80 66 92 50 92 C34 92 20 80 20 62 C20 42 40 24 50 6 Z" fill={C.sky} {...o} />
        <path d="M34 60 Q34 72 42 78" {...det(C.white, 4)} />
      </>
    ),
  },
  snowflake: {
    tags: "снежинка снег холод",
    draw: () => {
      const arm = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2, x = 50 + Math.cos(a) * 40, y = 50 + Math.sin(a) * 40;
        const bx = 50 + Math.cos(a) * 26, by = 50 + Math.sin(a) * 26, s = 10;
        return `M50 50 L${f(x)} ${f(y)} M${f(bx)} ${f(by)} L${f(bx + Math.cos(a + 0.9) * s)} ${f(by + Math.sin(a + 0.9) * s)} M${f(bx)} ${f(by)} L${f(bx + Math.cos(a - 0.9) * s)} ${f(by + Math.sin(a - 0.9) * s)}`;
      }).join(" ");
      return thick(arm, "#DFF3FC", 4);
    },
  },
  leaf: {
    tags: "лист",
    draw: () => (
      <>
        <path d="M14 86 C10 46 40 14 88 12 C88 58 60 88 14 86 Z" fill={C.green} {...o} />
        <path d="M14 86 Q48 50 80 20 M40 60 L36 42 M54 46 L52 30 M40 60 L58 62 M54 46 L70 48" {...det(C.greenD)} />
      </>
    ),
  },
  // ── тело ──
  heart: {
    tags: "сердце",
    draw: () => (
      <>
        <path d="M50 88 C20 66 6 48 10 30 C14 14 36 10 50 28 C64 10 86 14 90 30 C94 48 80 66 50 88 Z" fill={C.red} {...o} />
        <path d="M22 30 Q24 22 32 20" {...det("#F28B83", 4)} />
      </>
    ),
  },
  brain: {
    tags: "мозг",
    draw: () => (
      <>
        {U([(p) => <ellipse cx={50} cy={50} rx={40} ry={30} {...p} />, (p) => <circle cx={30} cy={36} r={16} {...p} />, (p) => <circle cx={52} cy={28} r={16} {...p} />, (p) => <circle cx={72} cy={38} r={15} {...p} />], C.pink)}
        <path d="M50 22 Q46 50 52 78 M28 46 Q36 40 40 50 Q44 60 36 64 M64 44 Q58 52 64 58 Q72 62 76 56 M30 30 Q36 26 40 32 M62 30 Q68 26 72 32" {...det("#C9706A", 1.8)} />
      </>
    ),
  },
  skull: {
    tags: "череп смерть",
    draw: () => (
      <>
        <path d="M18 46 C18 22 34 8 50 8 C66 8 82 22 82 46 C82 58 76 64 72 66 L72 78 L28 78 L28 66 C24 64 18 58 18 46 Z" fill={C.bone} {...o} />
        <ellipse cx={36} cy={46} rx={9} ry={10} fill={INK} />
        <ellipse cx={64} cy={46} rx={9} ry={10} fill={INK} />
        <path d="M50 56 L45 64 L55 64 Z" fill={INK} />
        <path d="M36 70 L36 78 M43 70 L43 78 M50 70 L50 78 M57 70 L57 78 M64 70 L64 78" {...det()} />
      </>
    ),
  },
  tooth: {
    tags: "зуб",
    draw: () => (
      <>
        <path d="M24 30 C24 12 42 12 50 20 C58 12 76 12 76 30 C76 46 70 52 68 66 C66 80 62 92 56 92 C52 92 52 74 50 74 C48 74 48 92 44 92 C38 92 34 80 32 66 C30 52 24 46 24 30 Z" fill={C.white} {...o} />
        <path d="M32 26 Q34 20 40 20" {...det("#D6E8F2", 3)} />
      </>
    ),
  },
  // ── современные вещи ──
  alarmclock: {
    tags: "будильник",
    draw: (t) => {
      const ring = Math.sin(t * 40) * 4;
      return (
        <g transform={`rotate(${f(ring)} 50 56)`}>
          <path d="M30 80 L22 94 M70 80 L78 94" {...det(INK, 4)} />
          <path d="M18 30 A14 14 0 0 1 40 14 Z" fill={C.red} {...o} />
          <path d="M82 30 A14 14 0 0 0 60 14 Z" fill={C.red} {...o} />
          <circle cx={50} cy={56} r={31} fill={C.red} {...o} />
          <circle cx={50} cy={56} r={23} fill={C.white} {...o} />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <circle key={i} cx={50 + Math.cos(a) * 18} cy={56 + Math.sin(a) * 18} r={1.2} fill={INK} />;
          })}
          <path d="M50 56 L50 42 M50 56 L60 60" {...det(INK, 2.4)} />
        </g>
      );
    },
  },
  bed: {
    tags: "кровать сон",
    draw: () => (
      <>
        <rect x={6} y={30} width={10} height={60} rx={3} fill={C.wood} {...o} />
        <rect x={84} y={50} width={10} height={40} rx={3} fill={C.wood} {...o} />
        <rect x={12} y={56} width={78} height={18} rx={4} fill={C.white} {...o} />
        <ellipse cx={28} cy={52} rx={12} ry={7} fill={C.white} {...o} />
        <path d="M38 50 L88 50 L88 72 L38 72 Z" fill={C.blue} {...o} />
        <path d="M46 56 L80 56" {...det("#8DBDE8", 3)} />
      </>
    ),
  },
  phone: {
    tags: "телефон смартфон",
    draw: () => (
      <>
        <rect x={28} y={6} width={44} height={88} rx={8} fill={C.dark} {...o} />
        <rect x={32} y={14} width={36} height={66} rx={3} fill="#9FD3F0" />
        <path d="M38 24 L56 24 M38 32 L62 32 M38 40 L50 40" {...det(C.white, 3)} />
        <circle cx={50} cy={87} r={3} fill="#777" />
      </>
    ),
  },
  fan: {
    tags: "вентилятор",
    draw: (t) => (
      <>
        <path d="M50 70 L50 86" {...det(INK, 5)} />
        <path d="M50 70 L50 86" {...det(C.gray, 3)} />
        <ellipse cx={50} cy={88} rx={22} ry={6} fill={C.gray} {...o} />
        <circle cx={50} cy={40} r={32} fill="#DDF1FA" {...o} />
        <g transform={`rotate(${f((t * 720) % 360)} 50 40)`}>
          {[0, 120, 240].map((a) => (
            <path key={a} transform={`rotate(${a} 50 40)`} d="M50 40 C44 30 46 14 54 12 C62 12 60 30 50 40 Z" fill={C.blue} {...o} strokeWidth={1.6} />
          ))}
        </g>
        <circle cx={50} cy={40} r={5} fill={C.gray} {...o} strokeWidth={1.6} />
        <circle cx={50} cy={40} r={32} {...det(INK, 1.2)} strokeDasharray="2 4" />
      </>
    ),
  },
  fridge: {
    tags: "холодильник",
    draw: () => (
      <>
        <rect x={24} y={4} width={52} height={92} rx={8} fill={C.mint} {...o} />
        <path d="M24 34 L76 34" {...o} fill="none" />
        <path d="M32 16 L32 26 M32 42 L32 58" {...det(INK, 3.5)} />
        <path d="M60 50 L68 50 M60 60 L66 60" {...det("#C5ECDD", 3)} />
      </>
    ),
  },
  thermometer: {
    tags: "термометр температура жара",
    draw: () => (
      <>
        <rect x={42} y={6} width={16} height={68} rx={8} fill={C.white} {...o} />
        <rect x={47} y={30} width={6} height={50} rx={3} fill={C.red} />
        <circle cx={50} cy={80} r={13} fill={C.red} {...o} />
        <path d="M58 18 L64 18 M58 30 L64 30 M58 42 L64 42 M58 54 L64 54" {...det()} />
      </>
    ),
  },
  clock: {
    tags: "часы время",
    draw: () => (
      <>
        <circle cx={50} cy={50} r={42} fill={C.white} {...o} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <path key={i} d={`M${f(50 + Math.cos(a) * 34)} ${f(50 + Math.sin(a) * 34)} L${f(50 + Math.cos(a) * 38)} ${f(50 + Math.sin(a) * 38)}`} {...det(INK, 2.4)} />;
        })}
        <path d="M50 50 L50 24 M50 50 L66 58" {...det(INK, 3)} />
        <circle cx={50} cy={50} r={3} fill={INK} />
      </>
    ),
  },
  calendar: {
    tags: "календарь дата",
    draw: () => (
      <>
        <rect x={12} y={16} width={76} height={74} rx={6} fill={C.white} {...o} />
        <path d="M12 22 Q12 16 18 16 L82 16 Q88 16 88 22 L88 36 L12 36 Z" fill={C.red} {...o} />
        <path d="M30 8 L30 22 M70 8 L70 22" {...det(INK, 4)} />
        {[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={20 + c * 16} y={44 + r * 14} width={10} height={8} rx={1.5} fill={r === 1 && c === 2 ? C.red : "#D9D4CC"} />))}
      </>
    ),
  },
  burger: {
    tags: "бургер еда фастфуд",
    draw: () => (
      <>
        <path d="M16 70 L84 70 Q84 86 70 86 L30 86 Q16 86 16 70 Z" fill="#E3A85B" {...o} />
        <rect x={12} y={56} width={76} height={14} rx={7} fill="#7A4A2A" {...o} />
        <path d="M12 54 L20 60 L28 54 L36 60 L44 54 L52 60 L60 54 L68 60 L76 54 L84 60 L88 54" fill={C.green} {...o} />
        <path d="M14 50 C14 24 86 24 86 50 Z" fill="#E3A85B" {...o} />
        {[[36, 36], [50, 32], [64, 38], [44, 44], [58, 44]].map(([cx, cy], i) => <ellipse key={i} cx={cx} cy={cy} rx={2.4} ry={1.4} fill={C.cream} />)}
      </>
    ),
  },
  bottle: {
    tags: "бутылка вода",
    draw: () => (
      <>
        <rect x={42} y={4} width={16} height={10} rx={2} fill={C.blue} {...o} />
        <path d="M42 14 L58 14 L60 24 C70 30 70 36 70 44 L70 88 Q70 94 64 94 L36 94 Q30 94 30 88 L30 44 C30 36 30 30 40 24 Z" fill="#CBEBF7" {...o} />
        <rect x={30} y={52} width={40} height={18} fill="#8ED6F5" stroke={INK} strokeWidth={1.6} />
        <path d="M38 36 L38 84" {...det(C.white, 3)} />
      </>
    ),
  },
  pill: {
    tags: "таблетка лекарство",
    draw: () => (
      <g transform="rotate(-35 50 50)">
        <path d="M50 30 L30 30 A20 20 0 0 0 30 70 L50 70 Z" fill={C.red} {...o} />
        <path d="M50 30 L70 30 A20 20 0 0 1 70 70 L50 70 Z" fill={C.white} {...o} />
        <path d="M26 40 Q30 36 38 36" {...det("#F28B83", 3)} />
      </g>
    ),
  },
  house: {
    tags: "дом",
    draw: () => (
      <>
        <rect x={20} y={46} width={60} height={46} fill={C.cream} {...o} />
        <path d="M10 50 L50 14 L90 50 Z" fill={C.red} {...o} />
        <rect x={42} y={64} width={16} height={28} fill={C.wood} {...o} />
        <rect x={26} y={56} width={12} height={12} fill={C.sky} {...o} />
        <rect x={62} y={56} width={12} height={12} fill={C.sky} {...o} />
      </>
    ),
  },
  // ── животные (смотрят вправо; flip — влево) ──
  bison: {
    tags: "бизон зубр бык стадо",
    draw: () => (
      <>
        {U([(p) => <ellipse cx={42} cy={58} rx={27} ry={17} {...p} />, (p) => <rect x={22} y={62} width={7} height={26} rx={3.5} {...p} />, (p) => <rect x={33} y={64} width={7} height={24} rx={3.5} {...p} />], "#7A5537")}
        <path d="M17 52 Q10 60 12 72" {...det(INK, 2.4)} />
        <ellipse cx={12} cy={73} rx={3} ry={4.5} fill="#4A3020" />
        {U([(p) => <circle cx={60} cy={47} r={20} {...p} />, (p) => <ellipse cx={79} cy={60} rx={11} ry={12.5} {...p} />, (p) => <rect x={55} y={60} width={7.5} height={28} rx={3.7} {...p} />, (p) => <rect x={66} y={62} width={7.5} height={26} rx={3.7} {...p} />, (p) => <path d="M72 66 Q78 82 88 70 Z" {...p} />], "#523522")}
        <path d="M74 50 Q72 42 79 41" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d="M74 50 Q72 42 79 41" stroke={C.bone} strokeWidth={3.4} fill="none" strokeLinecap="round" />
        <path d="M46 36 Q52 32 58 35 M44 44 Q50 41 56 44 M64 33 Q70 31 74 36" {...det("#6B4A30", 2)} />
        <circle cx={84} cy={56} r={2.3} fill="#FFFFFF" />
        <circle cx={84.6} cy={56.3} r={1.3} fill={INK} />
        <ellipse cx={88.5} cy={63} rx={1.2} ry={1.6} fill={INK} />
        {[[22, 88], [33, 88], [55, 88], [66, 88]].map(([x, y], i) => <rect key={i} x={x - 0.5} y={y - 3} width={8.5} height={4} rx={1.5} fill="#2E2018" />)}
      </>
    ),
  },
  antelope: {
    tags: "антилопа газель импала",
    draw: () => (
      <>
        {[[33, 0], [39, -3], [60, 0], [66, -3]].map(([x, b], i) => <path key={i} d={`M${x} 58 Q${x + b} 74 ${x + 1} 88`} stroke={INK} strokeWidth={6.6} fill="none" strokeLinecap="round" />)}
        {[[33, 0], [39, -3], [60, 0], [66, -3]].map(([x, b], i) => <path key={"f" + i} d={`M${x} 58 Q${x + b} 74 ${x + 1} 88`} stroke={i % 2 ? "#C88B52" : "#D9A066"} strokeWidth={3.4} fill="none" strokeLinecap="round" />)}
        <path d="M24 50 Q18 50 17 58" {...det(INK, 3)} />
        {U([(p) => <ellipse cx={49} cy={51} rx={25} ry={12} {...p} />, (p) => <path d="M62 46 L70 26 L78 28 L72 50 Z" {...p} />, (p) => <ellipse cx={78} cy={27} rx={9} ry={6.5} transform="rotate(25 78 27)" {...p} />], "#D9A066")}
        <path d="M27 55 Q48 66 70 55 Q48 61 27 55 Z" fill="#FFF6E6" />
        <path d="M30 51 Q48 56 68 50" {...det("#8A5A33", 2.2)} />
        <path d="M75 21 Q70 10 66 3 M79 21 Q76 10 73 4" stroke={INK} strokeWidth={3.2} fill="none" strokeLinecap="round" />
        <path d="M71 24 L66 19 L73 22 Z" fill="#C88B52" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <circle cx={80} cy={26} r={1.6} fill={INK} />
        <circle cx={86.5} cy={30} r={1} fill={INK} />
      </>
    ),
  },
  deer: {
    tags: "олень лань",
    draw: () => (
      <>
        {[[32, 0], [38, -3], [60, 0], [66, -3]].map(([x, b], i) => <path key={i} d={`M${x} 58 Q${x + b} 74 ${x + 1} 88`} stroke={INK} strokeWidth={7.4} fill="none" strokeLinecap="round" />)}
        {[[32, 0], [38, -3], [60, 0], [66, -3]].map(([x, b], i) => <path key={"f" + i} d={`M${x} 58 Q${x + b} 74 ${x + 1} 88`} stroke={i % 2 ? "#8E5F38" : "#A8754A"} strokeWidth={4.2} fill="none" strokeLinecap="round" />)}
        {U([(p) => <ellipse cx={48} cy={51} rx={25} ry={13} {...p} />, (p) => <path d="M62 46 L69 28 L78 30 L72 50 Z" {...p} />, (p) => <ellipse cx={78} cy={29} rx={9.5} ry={7} transform="rotate(25 78 29)" {...p} />, (p) => <ellipse cx={24} cy={46} rx={4} ry={5} {...p} />], "#A8754A")}
        <ellipse cx={23} cy={47} rx={2.6} ry={3.6} fill="#FFFFFF" />
        <path d="M28 56 Q48 67 70 56 Q48 62 28 56 Z" fill="#E8CBA6" />
        <path d="M74 22 L70 8 M72 14 L64 10 M71 10 L74 3 M79 22 L82 8 M81 14 L88 9 M82 10 L80 3" stroke="#6E4A2C" strokeWidth={2.8} fill="none" strokeLinecap="round" />
        <path d="M70 27 L64 22 L72 25 Z" fill="#8E5F38" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <circle cx={80} cy={28} r={1.7} fill={INK} />
        <circle cx={87} cy={32.5} r={1.4} fill={INK} />
        {[[40, 46], [48, 44], [56, 47], [44, 50]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.4} fill="#F4E3CC" />)}
      </>
    ),
  },
  mammoth: {
    tags: "мамонт слон",
    draw: () => (
      <>
        {U([(p) => <ellipse cx={44} cy={50} rx={30} ry={24} {...p} />, (p) => <circle cx={70} cy={38} r={18} {...p} />, (p) => <rect x={20} y={58} width={12} height={30} rx={5} {...p} />, (p) => <rect x={36} y={60} width={12} height={28} rx={5} {...p} />, (p) => <rect x={56} y={58} width={12} height={30} rx={5} {...p} />, (p) => <path d="M80 40 Q92 50 90 66 Q89 78 82 80 Q78 78 81 74 Q85 66 80 56 Z" {...p} />], "#8B6A4F")}
        <path d="M76 56 Q92 64 96 52" stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" />
        <path d="M76 56 Q92 64 96 52" stroke={C.bone} strokeWidth={4.8} fill="none" strokeLinecap="round" />
        <path d="M30 32 L28 40 M40 28 L38 36 M50 28 L49 36 M24 44 L22 52 M60 22 L61 28 M70 22 L70 28" {...det("#5E4430", 2.2)} />
        <path d="M60 36 Q56 44 62 50 Q66 46 64 38 Z" fill="#7A5B42" stroke={INK} strokeWidth={1.8} />
        <circle cx={74} cy={36} r={2} fill={INK} />
        <path d="M16 46 Q10 52 12 60" {...det(INK, 2.4)} />
      </>
    ),
  },
  wolf: {
    tags: "волк собака хищник",
    draw: () => (
      <>
        {U([(p) => <path d="M22 50 Q8 54 6 70 Q14 64 22 58 Z" {...p} />, (p) => <ellipse cx={44} cy={54} rx={24} ry={11} {...p} />, (p) => <rect x={26} y={56} width={6} height={32} rx={3} {...p} />, (p) => <rect x={36} y={58} width={6} height={30} rx={3} {...p} />, (p) => <rect x={54} y={56} width={6} height={32} rx={3} {...p} />, (p) => <rect x={62} y={58} width={6} height={30} rx={3} {...p} />, (p) => <circle cx={70} cy={44} r={11} {...p} />, (p) => <path d="M74 40 L92 47 L76 54 Z" {...p} />, (p) => <path d="M63 36 L65 24 L71 34 Z" {...p} />, (p) => <path d="M70 34 L75 23 L78 35 Z" {...p} />], "#8C9096")}
        <path d="M30 60 Q44 66 60 60 Q44 63 30 60 Z" fill="#D5D8DC" />
        <path d="M76 52 L90 48 L80 55 Z" fill="#D5D8DC" />
        <ellipse cx={91.5} cy={47} rx={1.8} ry={1.4} fill={INK} />
        <circle cx={73} cy={42} r={1.9} fill={INK} />
        <path d="M8 66 Q12 63 16 62" {...det("#D5D8DC", 2.4)} />
      </>
    ),
  },
  bear: {
    tags: "медведь",
    draw: () => (
      <>
        {U([(p) => <ellipse cx={44} cy={54} rx={30} ry={20} {...p} />, (p) => <circle cx={77} cy={50} r={13} {...p} />, (p) => <ellipse cx={88} cy={55} rx={7} ry={5.5} {...p} />, (p) => <circle cx={72} cy={38} r={5} {...p} />, (p) => <rect x={20} y={60} width={12} height={28} rx={5} {...p} />, (p) => <rect x={36} y={62} width={12} height={26} rx={5} {...p} />, (p) => <rect x={54} y={60} width={12} height={28} rx={5} {...p} />], "#7B5236")}
        <circle cx={72} cy={38} r={2.4} fill="#5A3B26" />
        <ellipse cx={88} cy={55} rx={6} ry={4.5} fill="#B98A62" />
        <ellipse cx={92.5} cy={53.5} rx={2} ry={1.6} fill={INK} />
        <circle cx={80} cy={46} r={1.9} fill={INK} />
        <path d="M30 40 Q44 34 58 40" {...det("#9A6B48", 3)} />
      </>
    ),
  },
  lion: {
    tags: "лев хищник",
    draw: () => (
      <>
        <path d="M20 52 Q8 50 8 38" {...det(INK, 2.6)} />
        <ellipse cx={8} cy={36} rx={3.5} ry={5} fill="#8A4F22" stroke={INK} strokeWidth={1.8} />
        {U([(p) => <ellipse cx={44} cy={55} rx={26} ry={12} {...p} />, (p) => <rect x={24} y={57} width={7} height={31} rx={3.5} {...p} />, (p) => <rect x={34} y={59} width={7} height={29} rx={3.5} {...p} />, (p) => <rect x={56} y={57} width={7} height={31} rx={3.5} {...p} />, (p) => <rect x={64} y={59} width={7} height={29} rx={3.5} {...p} />], "#D9A55A")}
        {U([(p) => <circle cx={72} cy={44} r={17} {...p} />], "#A8642E")}
        {U([(p) => <circle cx={75} cy={46} r={10} {...p} />, (p) => <ellipse cx={84} cy={50} rx={6} ry={5} {...p} />], "#E2B46A")}
        <ellipse cx={88.5} cy={48.5} rx={2} ry={1.6} fill={INK} />
        <circle cx={78} cy={42} r={1.9} fill={INK} />
        <path d="M84 54 Q86 56 88 54" {...det(INK, 1.6)} />
      </>
    ),
  },
  rabbit: {
    tags: "кролик заяц",
    draw: () => (
      <>
        {U([(p) => <ellipse cx={46} cy={66} rx={24} ry={20} {...p} />, (p) => <circle cx={68} cy={48} r={13} {...p} />, (p) => <ellipse cx={62} cy={24} rx={5} ry={16} transform="rotate(-12 62 24)" {...p} />, (p) => <ellipse cx={71} cy={24} rx={5} ry={16} transform="rotate(10 71 24)" {...p} />, (p) => <ellipse cx={58} cy={86} rx={11} ry={4} {...p} />], "#B8B0A6")}
        <ellipse cx={62} cy={25} rx={2.3} ry={11} transform="rotate(-12 62 25)" fill="#F2B8B0" />
        <circle cx={22} cy={64} r={7} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
        <circle cx={72} cy={46} r={2} fill={INK} />
        <ellipse cx={80.5} cy={51} rx={1.6} ry={1.3} fill="#D9726A" />
        <path d="M40 64 Q46 72 56 70" {...det("#8F877D", 2)} />
      </>
    ),
  },
  bird: {
    tags: "птица",
    draw: (t) => (
      <>
        <path d="M24 56 L8 50 L12 60 L8 68 Z" fill="#4C7FB8" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        <ellipse cx={48} cy={56} rx={26} ry={18} fill="#5B9BD5" stroke={INK} strokeWidth={SW} />
        <path d="M30 62 Q48 76 66 62 Q48 70 30 62 Z" fill="#E8F2FA" />
        <circle cx={68} cy={42} r={13} fill="#5B9BD5" stroke={INK} strokeWidth={SW} />
        <path d="M80 40 L94 44 L80 48 Z" fill="#F7A23B" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={71} cy={39} r={2.2} fill={INK} />
        <path transform={`rotate(${f(Math.sin(t * 9) * 18)} 46 50)`} d="M30 50 Q46 32 62 50 Q46 60 30 50 Z" fill="#4C7FB8" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <path d="M46 74 L44 84 M54 74 L54 84" {...det(INK, 2.2)} />
      </>
    ),
  },
  // ── значки ──
  check: { tags: "галочка да верно", draw: () => thick("M18 54 L40 76 L84 24", "#3DAA4D", 12) },
  cross: { tags: "крест нет запрет", draw: () => <>{thick("M20 20 L80 80", C.red, 12)}{thick("M80 20 L20 80", C.red, 12)}</> },
  arrowRight: { tags: "стрелка", draw: () => <path d="M8 40 L58 40 L58 22 L92 50 L58 78 L58 60 L8 60 Z" fill={C.orange} {...o} /> },
  // ── быт, тело, опасность (для роликов «What if you…») ──
  coffee: {
    tags: "кофе чашка горячее",
    draw: (t) => (
      <>
        {[0, 1].map((i) => <path key={i} d={`M${40 + i * 14} ${30 - ((t * 12 + i * 6) % 8)} q 5 -7 0 -14 q -5 -7 0 -14`} {...det("#B9B4AA", 3)} />)}
        <path d="M66 46 Q84 46 82 60 Q80 72 64 70" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
        <path d="M66 46 Q84 46 82 60 Q80 72 64 70" fill="none" stroke={C.white} strokeWidth={5} strokeLinecap="round" />
        <path d="M22 38 L72 38 L68 82 Q66 90 58 90 L36 90 Q28 90 26 82 Z" fill={C.white} {...o} />
        <ellipse cx={47} cy={39} rx={25} ry={5} fill="#7A4A2A" {...o} />
        <path d="M30 50 L33 80" {...det("#DCD6CB", 3)} />
      </>
    ),
  },
  bandage: {
    tags: "пластырь бинт рана",
    draw: () => (
      <g transform="rotate(-30 50 50)">
        <rect x={8} y={36} width={84} height={28} rx={14} fill="#E9B98F" {...o} />
        <rect x={36} y={36} width={28} height={28} fill="#F6DCC4" {...o} />
        {[[42, 44], [50, 44], [58, 44], [42, 56], [50, 56], [58, 56]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.6} fill="#C99A70" />)}
      </g>
    ),
  },
  virus: {
    tags: "микроб вирус инфекция бактерия",
    draw: (t) => (
      <g transform={`rotate(${Math.sin(t * 1.5) * 8} 50 50)`}>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2, x = 50 + Math.cos(a) * 34, y = 50 + Math.sin(a) * 34;
          return <g key={i}><path d={`M${f(50 + Math.cos(a) * 24)} ${f(50 + Math.sin(a) * 24)} L${f(x)} ${f(y)}`} stroke={INK} strokeWidth={4} /><circle cx={x} cy={y} r={6} fill="#9BD86A" {...o} /></g>;
        })}
        <circle cx={50} cy={50} r={26} fill="#7CC84E" {...o} />
        <circle cx={42} cy={44} r={5} fill="#5FA83A" />
        <circle cx={58} cy={56} r={4} fill="#5FA83A" />
      </g>
    ),
  },
  money: {
    tags: "деньги купюры доллары",
    draw: () => (
      <>
        <rect x={10} y={40} width={76} height={40} rx={4} fill="#7FB86A" {...o} transform="rotate(-8 48 60)" />
        <rect x={14} y={30} width={76} height={40} rx={4} fill="#9BD07F" {...o} />
        <circle cx={52} cy={50} r={11} fill="#7FB86A" {...o} />
        <text x={52} y={56} textAnchor="middle" fontSize={16} fontWeight={900} fill={INK} fontFamily="Arial">$</text>
        <path d="M22 38 L30 38 M74 62 L82 62" {...det(INK, 2)} />
      </>
    ),
  },
  book: {
    tags: "книга учёба",
    draw: () => (
      <>
        <path d="M14 26 L50 32 L86 26 L86 80 L50 86 L14 80 Z" fill={C.cream} {...o} />
        <path d="M50 32 L50 86" {...det(INK, 2.4)} />
        <path d="M14 26 L50 32 L50 86 L14 80 Z" fill="#E36B5B" {...o} />
        {[44, 54, 64].map((y) => <path key={y} d={`M58 ${y - 6} L78 ${y - 9}`} {...det("#B9AE98", 2.4)} />)}
      </>
    ),
  },
  flame: {
    tags: "огонь пламя ожог жара",
    draw: (t) => {
      const w = Math.sin(t * 9) * 3;
      return (
        <>
          <path d={`M50 92 C24 92 18 70 28 54 C34 44 36 34 34 20 C48 30 54 38 56 50 C60 42 62 36 62 28 C78 42 86 62 76 80 C70 90 62 92 50 92 Z`} fill={C.orange} {...o} transform={`translate(${w * 0.3} 0)`} />
          <path d={`M50 90 C38 90 34 78 40 68 C44 62 46 56 46 48 C54 56 58 62 58 70 C62 66 64 62 64 58 C70 68 70 80 64 86 C60 89 56 90 50 90 Z`} fill={C.yellow} transform={`translate(${-w * 0.4} 0)`} />
        </>
      );
    },
  },
  shield: {
    tags: "щит защита",
    draw: () => (
      <>
        <path d="M50 8 L84 20 L82 52 Q78 78 50 92 Q22 78 18 52 L16 20 Z" fill={C.blue} {...o} />
        <path d="M50 18 L74 27 L72 52 Q69 70 50 81 Z" fill="#7FB3E3" />
        <path d="M36 50 L46 60 L66 38" {...det(C.white, 6)} />
      </>
    ),
  },
  lightning: {
    tags: "молния ток энергия",
    draw: () => <path d="M58 6 L22 56 L46 56 L38 94 L78 40 L54 40 Z" fill={C.yellow} {...o} />,
  },
  ice: {
    tags: "лёд кубик холод",
    draw: () => (
      <>
        <path d="M22 34 L52 22 L82 34 L82 70 L52 84 L22 70 Z" fill="#BFE6FA" {...o} />
        <path d="M22 34 L52 46 L82 34 M52 46 L52 84" {...det(INK, 2.2)} />
        <path d="M30 42 L30 58" {...det(C.white, 4)} />
      </>
    ),
  },
  bell: {
    tags: "колокол тревога сигнал будильник",
    draw: (t) => (
      <g transform={`rotate(${Math.sin(t * 14) * 10} 50 14)`}>
        <path d="M50 14 C30 14 26 34 26 52 L18 70 L82 70 L74 52 C74 34 70 14 50 14 Z" fill={C.yellow} {...o} />
        <circle cx={50} cy={78} r={7} fill={C.orange} {...o} />
        <path d="M34 34 Q36 26 42 24" {...det(C.white, 4)} />
      </g>
    ),
  },
};

export const CLIP_NAMES = Object.keys(ART);
/** Животные (встроенные и свои с теми же именами): с телефона мелкое животное не разглядеть — у них минимальный размер. */
const ANIMAL_NAMES = new Set(["bison", "antelope", "deer", "mammoth", "wolf", "bear", "lion", "rabbit", "bird", "sabertooth", "hyena", "boar", "horse",
  "vulture", "snake", "mosquito", "fish", "crocodile", "elephant", "camel"]);

// ───────────────────────── СВОИ КАРТИНКИ (папка clipart/) ─────────────────────────
const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9а-яё]+/g, "");
const userClip = (name: string): string | null => {
  const list = (getInputProps() as { clipart?: string[] }).clipart ?? [];
  const n = norm(name);
  return list.find((c) => norm(c) === n) ?? null;
};
/** Встроенный предмет по имени или по русскому слову из tags. */
const findArt = (name: string): Art | null => {
  if (ART[name]) return ART[name];
  const n = norm(name);
  const key = Object.keys(ART).find((k) => norm(k) === n) ?? Object.keys(ART).find((k) => (ART[k].tags ?? "").split(" ").some((w) => norm(w) === n));
  return key ? ART[key] : null;
};
const warned = new Set<string>();

/** Клипарт без анимаций, заполняет свою коробку (для руки персонажа, рамок). */
export const ClipArt: React.FC<{ name: string; size?: number | string; fallback?: string }> = ({ name, size = "100%", fallback }) => {
  const { t } = useClock();
  const id = React.useId().replace(/:/g, "");
  const own = userClip(name);
  if (own) return <Img src={`${serverUrl()}/clipart/${encodeURIComponent(own)}`} style={{ width: size, height: size, objectFit: "contain", display: "block" }} />;
  // своей картинки пока нет — встроенный предмет-замена (fallback), пока пользователь не сгенерирует нужную
  if (!findArt(name) && fallback && (findArt(fallback) || userClip(fallback))) return <ClipArt name={fallback} size={size} />;
  const art = findArt(name);
  if (!art) {
    if (!warned.has(name)) { warned.add(name); console.warn(`[NOCLIP] ${name}`); }
    return (
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: "block", overflow: "visible" }}>
        <rect x={8} y={8} width={84} height={84} rx={12} fill="#F4EFE4" stroke={INK} strokeWidth={2.4} strokeDasharray="6 5" />
        <text x={50} y={64} textAnchor="middle" fontSize={44} fontFamily="Patrick Hand SC, sans-serif" fill={INK}>?</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: "block", overflow: "visible" }}>
      {art.draw(t, id)}
    </svg>
  );
};
/** Точка хвата предмета (доли 0…1) — Stickman ставит её в ладонь. */
/** Размер предмета в руке относительно стандартного (40% роста): телефон маленький, копьё длинное. */
const HOLD_SCALE: Record<string, number> = {
  phone: 0.32, pill: 0.2, egg: 0.25, shell: 0.25, mushroom: 0.3, berries: 0.35, burger: 0.35, bottle: 0.4, rock: 0.35, handaxe: 0.4,
  meat: 0.5, bone: 0.45, fish: 0.55, knife: 0.55, waterskin: 0.45, necklace: 0.4, clock: 0.35, alarmclock: 0.4, thermometer: 0.45,
  calendar: 0.45, torch: 0.85, club: 0.8, stoneaxe: 0.8, bow: 0.9, arrow: 0.8, spear: 1.15, firewood: 0.6, basket: 0.5, pot: 0.45, grainpot: 0.5,
};
/** Куда смотрит остриё предмета (градусы: 0 — вправо, −90 — вверх) или null. */
export const clipTipDir = (name: string): number | null => findArt(name)?.dir ?? null;
export const clipHoldScale = (name: string) => HOLD_SCALE[name] ?? (userClip(name) ? 0.5 : findArt(name) ? 0.6 : 0.5);
export const clipHold = (name: string): [number, number] => {
  const a = findArt(name);
  return a?.hold ? [a.hold[0] / 100, a.hold[1] / 100] : [0.5, 0.5];
};

// ───────────────────────── АНИМИРОВАННЫЙ КЛИПАРТ ─────────────────────────
export type Fly = { at: number; to: [number, number]; dur?: number; arc?: number; spin?: number; stick?: boolean };

// ───────────────────────── ЖИВЫЕ ЖИВОТНЫЕ ─────────────────────────
/** Шаг животного: с момента t идёт (run — бежит галопом) в точку to (низ картинки — на земле, как y у Clip). */
export type AnimalWalk = { t: number; to: [number, number]; run?: boolean };
/** Бросок в атаку: в t пригибается и рывком несётся в to, тормозит с пылью. */
export type Charge = { t: number; to: [number, number] };
/** Как двигается: шаг/галоп (по умолч.), прыжки (кролик), полёт (птицы), ползёт (змея, крокодил), плывёт (рыба). */
const GAIT: Partial<Record<string, "hop" | "fly" | "crawl" | "swim">> = { rabbit: "hop", bird: "fly", vulture: "fly", mosquito: "fly", snake: "crawl", crocodile: "crawl", fish: "swim" };
/** Где животное в момент tt по маршруту: позиция, идёт ли, бежит ли, направление (1 вправо, −1 влево, 0 — как нарисовано), фаза шага. */
const animalRoute = (x: number, y: number, size: number, walk: AnimalWalk[]) => (tt: number) => {
  let wx = x, wy = y, fx = x, fy = y, on = false, run = false, d = 0, ph = 0;
  for (const w of [...walk].sort((a, b) => a.t - b.t)) {
    if (tt < w.t) break;
    const dist = Math.hypot(w.to[0] - fx, w.to[1] - fy);
    const dur = Math.max(0.3, dist / (size * (w.run ? 2.6 : 0.8)));
    const k = clamp((tt - w.t) / dur, 0, 1), kk = w.run ? k : Easing.inOut(Easing.sin)(k);
    wx = fx + (w.to[0] - fx) * kk; wy = fy + (w.to[1] - fy) * kk;
    if (w.to[0] !== fx) d = w.to[0] > fx ? 1 : -1; // стоит мордой туда, куда шло последним
    if (k < 1) { on = true; run = !!w.run; ph = (dist * kk) / (size * (run ? 0.9 : 0.45)) + w.t * 7.3; }
    fx = w.to[0]; fy = w.to[1];
  }
  return { wx, wy, on, run, d, ph };
};

type ClipProps = {
  name: string; x: number; y: number; size?: number; rot?: number; flip?: boolean;
  at?: number; until?: number;
  enter?: "pop" | "drop" | "slide" | "fade" | "none";
  idle?: boolean; // лёгкое покачивание (по умолчанию нет — предметы стоят ровно)
  count?: number; gap?: number; // несколько штук в ряд (по очереди)
  label?: string; labelPos?: "below" | "above"; labelSize?: number;
  cross?: number; check?: number; // время, когда перечеркнуть / отметить галочкой
  fly?: Fly; // бросок по дуге
  fallback?: string; // встроенный предмет-замена, пока своей картинки name нет в папке clipart/
  // животные: идёт/бежит по маршруту, пасётся (наклоняется к траве), бросается в атаку; faces — куда смотрит картинка
  walk?: AnimalWalk[]; graze?: [number, number][]; charge?: Charge; faces?: "left" | "right";
  z?: number;
};
/** Размер и низ предмета: животное не мельче ~0.38 кадра (в стаде 0.3), низ остаётся на той же земле. */
const clipSize = (p: ClipProps, FH: number) => {
  let size = p.size ?? 220, y = p.y;
  const nm = p.name.toLowerCase();
  if (ANIMAL_NAMES.has(nm) && !(p.walk?.length && GAIT[nm] === "fly")) {
    const min = FH * ((p.count ?? 1) > 1 ? 0.3 : 0.38);
    if (size < min) { y = p.y + size / 2 - min / 2; size = min; }
  }
  return { size, y };
};
const LABEL_FONT = "Patrick Hand SC";
const labelW = (label: string, fs: number) => measureText(label, LABEL_FONT, 400, fs) * 1.04 + label.length * fs * 0.04;
/**
 * Где подпись предмета: размер — не шире предмета в 1.35 раза (не мельче 44 px), чтобы подписи предметов в ряд
 * не налезали друг на друга; под предметом или над ним (внизу — субтитры: нет места — наверх); в кадре по бокам.
 */
const clipLabelPlace = (p: ClipProps, FW: number, FH: number) => {
  const { size, y } = clipSize(p, FH), label = p.label ?? "", count = p.count ?? 1;
  const span = count > 1 ? count * (p.gap ?? size * 1.08) : size;
  let fs = p.labelSize ?? Math.max(64, size * 0.4); // крупно — читается с телефона
  const w1 = labelW(label, 1);
  if (w1 > 0) fs = Math.max(44, Math.min(fs, (span * 1.35) / w1));
  const below = (p.labelPos ?? "below") === "below" && y + size * 0.55 + fs * 1.05 < FH * 0.78;
  const ly = below ? y + size * 0.55 + fs * 0.55 : Math.max(fs * 0.75, y - size * 0.55 - fs * 0.6); // и не выше края кадра
  const tw = w1 * fs, lx = Math.min(FW - tw / 2 - FW * 0.03, Math.max(tw / 2 + FW * 0.03, p.x)); // и не за боковой край
  return { fs, ly, lx, below, tw };
};
export const Clip: React.FC<ClipProps> = (props) => {
  const { fallback, name, x, y: y0, size: size0 = 220, rot = 0, flip, at = 0, until, enter = "pop", idle = false, count = 1, gap, label, cross, check, fly, walk, graze, charge, faces = "right", z } = props;
  const clk = useClock();
  const { t } = clk;
  const { W: FW, H: FH } = useUnits();
  // подпись: на картинке-фоне — светлая; не ложится на надписи выше по коду
  const pic = usePicture();
  const labelPlace = clipLabelPlace(props, FW, FH);
  const labBefore = useTextsBefore(label ? props : null, at + 0.15, until != null ? until + 0.3 : at + 1e6, FH * 0.012);
  if (t < at || (until != null && t > until + 0.35)) return null;
  // звуки: появление каждого предмета, крест двумя штрихами, галочка, бросок и попадание
  for (let i = 0; i < count; i++) {
    const t0 = at + i * 0.15;
    if (enter === "pop") sfx(clk, i % 2 ? "pop2" : "pop", t0, 0.7);
    else if (enter === "drop") sfx(clk, "land", t0 + 0.16, 0.9);
    else if (enter === "slide") sfx(clk, "swish", t0, 0.6);
  }
  // крест — два коротких штриха маркером (резкий «скрежет» cross1/cross2 был громче всего ролика)
  sfx(clk, "strike:0.22", cross, 0.6);
  sfx(clk, "strike:0.22", cross != null ? cross + 0.2 : null, 0.6);
  sfx(clk, "check", check, 0.7);
  if (fly) {
    const fd = fly.dur ?? clamp(Math.hypot(fly.to[0] - x, fly.to[1] - y0) / 1400, 0.35, 1.2);
    sfx(clk, "whoosh_soft", fly.at, 0.8);
    sfx(clk, findArt(name)?.tip && !fly.spin ? "wood" : "land", fly.at + fd, 0.9);
  }
  const art = findArt(name);
  // животное не мельче ~0.38 кадра (в стаде 0.3); низ остаётся на той же земле
  const { size, y } = clipSize(props, FH);
  void size0; void y0;
  const g = Math.max(gap ?? size * 1.08, ANIMAL_NAMES.has(name.toLowerCase()) ? size * 0.8 : 0);
  const out = until != null ? Easing.in(Easing.back(1.5))(clamp((t - until) / 0.3, 0, 1)) : 0;
  // живое животное: маршрут стада (центр), бросок в атаку; походка — по виду
  const gait: string = GAIT[name.toLowerCase()] ?? "quad"; // quad — шаг и галоп
  const moving = !!(walk?.length || charge);
  // маршрут до атаки и после неё (после — от места, куда животное добежало)
  const pre = (walk ?? []).filter((w) => !charge || w.t < charge.t), post = charge ? (walk ?? []).filter((w) => w.t >= charge.t) : [];
  const route = animalRoute(x, y, size, pre);
  const R = route(t);
  let mx = R.wx, my = R.wy, mDir = R.d, mOn = R.on, mRun = R.run, mPh = R.ph, lean = 0, dash = false;
  if (charge && t >= charge.t - 0.3) {
    const S = route(charge.t), dist = Math.hypot(charge.to[0] - S.wx, charge.to[1] - S.wy);
    const dur = clamp(dist / (size * 4.5), 0.25, 0.6), u = clamp((t - charge.t) / dur, 0, 1);
    mDir = charge.to[0] >= S.wx ? 1 : -1;
    if (t < charge.t) { mx = S.wx; my = S.wy; lean = -mDir * 7 * Easing.out(Easing.cubic)((t - charge.t + 0.3) / 0.3); } // пригнулся перед рывком
    else {
      const e = Easing.in(Easing.quad)(u);
      mx = S.wx + (charge.to[0] - S.wx) * e; my = S.wy + (charge.to[1] - S.wy) * e;
      if (u < 1) { mOn = true; mRun = true; dash = true; mPh = (dist * e) / (size * 0.9); lean = mDir * 4; }
      else lean = -mDir * 6 * Math.sin((t - charge.t - dur) * 30) * Math.exp(-(t - charge.t - dur) * 8); // тормозит
      if (u >= 1 && post.length && t >= Math.min(...post.map((w) => w.t))) {
        const P = animalRoute(charge.to[0], charge.to[1], size, post)(t);
        mx = P.wx; my = P.wy; mOn = P.on; mRun = P.run; mPh = P.ph; lean = 0; if (P.d) mDir = P.d;
      }
    }
    sfx(clk, "whoosh_soft", charge.t, 0.7);
    sfx(clk, "hit", charge.t + dur, 0.8);
  }
  // копыта стучат на беге, лапы — тихо на шаге
  if (moving && mOn && gait === "quad") {
    const p0 = (charge && dash ? null : route(t - 1 / clk.fps).ph) ?? mPh - 0.1;
    if (Math.floor(mPh * 2) > Math.floor(p0 * 2)) sfx(clk, `step${(Math.floor(mPh * 2) % 3) + 1}`, t, mRun ? 0.35 : 0.15);
  }

  const items = Array.from({ length: count }, (_, i) => {
    const t0 = at + i * 0.15, lt = t - t0;
    if (lt < 0) return null;
    let cx = (moving ? mx : x) + (i - (count - 1) / 2) * g, cy = moving ? my : y, r = rot, sc = 1, op = 1;
    let bob = 0, scx = 1, scy = 1;
    if (moving && mOn) {
      // походка: качается на шаге, на галопе — подскакивает и раскачивается; у стада шаги вразнобой
      const ph = mPh + i * 0.37, s1 = Math.abs(Math.sin(ph * Math.PI)), s2 = Math.sin(ph * Math.PI * 2);
      if (gait === "hop") { bob = -s1 * size * (mRun ? 0.32 : 0.2); r += -mDir * 6 * s2; }
      else if (gait === "fly") { bob = s2 * size * 0.06; r += mDir * 4 + s2 * 2; }
      else if (gait === "crawl") { scx = 1 + 0.05 * s2; r += s2 * 1; }
      else if (gait === "swim") { bob = s2 * size * 0.04; r += s2 * 5; }
      else if (mRun) { bob = -s1 * size * 0.07; r += s2 * 5; scy = 1 - 0.05 * (1 - s1); scx = 1 + 0.03 * (1 - s1); }
      else { bob = -s1 * size * 0.022; r += s2 * 1.8; }
    }
    // пасётся: наклоняется мордой к траве и поднимает голову
    const gz = graze?.find(([a, b]) => t >= a && t <= b);
    if (gz) r += (mDir || (faces === "right" ? 1 : -1)) * 8 * (0.5 - 0.5 * Math.cos(((t - gz[0]) / 1.6) * Math.PI * 2));
    r += lean;
    cy += bob;
    const k = clamp(lt / 0.4, 0, 1);
    if (enter === "pop") sc = Easing.out(Easing.back(2.2))(k), r += (1 - k) * -12;
    // «с места»: короткое падение с высоты в четверть предмета, проявляясь, с отскоком (не из-за верха кадра)
    else if (enter === "drop") { cy -= (1 - Easing.out(Easing.bounce)(clamp(lt / 0.45, 0, 1))) * size * 0.28; op = clamp(lt / 0.1, 0, 1); }
    else if (enter === "slide") { cx -= (1 - Easing.out(Easing.cubic)(k)) * size * 2; op = k; }
    else if (enter === "fade") op = k;
    if (idle && !fly) { cy += Math.sin((t + i) * 2.2) * size * 0.012; r += Math.sin((t + i * 1.3) * 1.7) * 2; }
    // бросок: парабола; копьё/стрела летит остриём вперёд, камень крутится; в конце втыкается и дрожит
    if (fly && t >= fly.at) {
      const dist = Math.hypot(fly.to[0] - x, fly.to[1] - y);
      const dur = fly.dur ?? clamp(dist / 1400, 0.35, 1.2), u = clamp((t - fly.at) / dur, 0, 1);
      const arc = fly.arc ?? dist * 0.22;
      const angAt = (uu: number) => {
        const vx = fly.to[0] - x, vy = fly.to[1] - y - Math.cos(uu * Math.PI) * Math.PI * arc;
        return (Math.atan2(vy, vx) * 180) / Math.PI - (art?.dir ?? 0);
      };
      // цель — точка, куда приходит остриё (и чуть входит в землю): центр предмета смещён назад по его оси
      let tx = fly.to[0], ty = fly.to[1];
      if (art?.tip && !fly.spin) {
        const rr = (angAt(1) * Math.PI) / 180, ox = ((art.tip[0] - 50) / 100) * size * 0.85, oy = ((art.tip[1] - 50) / 100) * size * 0.85;
        tx -= ox * Math.cos(rr) - oy * Math.sin(rr); ty -= ox * Math.sin(rr) + oy * Math.cos(rr);
      }
      cx = x + (tx - x) * u; cy = y + (ty - y) * u - Math.sin(u * Math.PI) * arc;
      if (fly.spin) r = rot + fly.spin * 360 * u;
      else if (art?.dir != null) r = angAt(u);
      if (u >= 1 && (fly.stick ?? true)) r += Math.sin((t - fly.at - dur) * 40) * 6 * Math.exp(-(t - fly.at - dur) * 6);
    }
    sc *= 1 - out;
    // картинка смотрит туда, куда идёт (свои животные нарисованы мордой вправо)
    const sx = moving && mDir !== 0 ? (mDir === (faces === "right" ? 1 : -1) ? 1 : -1) : flip ? -1 : 1;
    const dust = moving && mOn && (mRun || dash) && (gait === "quad" || gait === "hop") ? [0, 1, 2].map((j) => {
      const a = (mPh * 2 + j / 3 + i * 0.3) % 1, bx = cx - bob * 0 - mDir * size * (0.25 + a * 0.4), by = cy - bob + size * 0.42 - a * size * 0.08;
      const rr = size * (0.035 + a * 0.06);
      return <circle key={j} cx={f(bx)} cy={f(by)} r={f(rr)} fill="#E8DCC4" stroke={INK} strokeWidth={size * 0.006} opacity={(1 - a) * 0.7} />;
    }) : null;
    return (
      <React.Fragment key={i}>
        {dust ? <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z }}>{dust}</svg> : null}
        <div style={{ position: "absolute", left: cx - size / 2, top: cy - size / 2, width: size, height: size, opacity: op, transformOrigin: moving || gz ? "50% 88%" : undefined,
          transform: `rotate(${r}deg) scale(${sx * sc * scx}, ${sc * scy})`, zIndex: z }}>
          <ClipArt name={name} fallback={fallback} />
        </div>
      </React.Fragment>
    );
  });

  // перечёркивание / галочка — рисуются штрихами
  const mark = (tm: number | undefined, kind: "cross" | "check") => {
    if (tm == null || t < tm) return null;
    const k1 = clamp((t - tm) / 0.22, 0, 1), k2 = clamp((t - tm - 0.2) / 0.22, 0, 1);
    const w = count * g, hgt = size * 1.05, sw = Math.max(10, size * 0.06);
    const col = kind === "cross" ? "#E8352B" : "#3DAA4D";
    const seg = (x1: number, y1: number, x2: number, y2: number, kk: number) => kk > 0 && (
      <path d={`M${f(x1)} ${f(y1)} L${f(x1 + (x2 - x1) * kk)} ${f(y1 + (y2 - y1) * kk)}`} stroke={col} strokeWidth={sw} strokeLinecap="round" />
    );
    // крест и галочка — там, где предмет сейчас (идущее животное уходит со своего начального места)
    const L = (moving ? mx : x) - w / 2, T = (moving ? my : y) - hgt / 2;
    return (
      <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: (z ?? 0) + 1, opacity: 1 - out }}>
        {kind === "cross" ? (
          <>{seg(L + w * 0.08, T + hgt * 0.08, L + w * 0.92, T + hgt * 0.92, k1)}{seg(L + w * 0.92, T + hgt * 0.08, L + w * 0.08, T + hgt * 0.92, k2)}</>
        ) : (
          <>{seg(L + w * 0.62, T + hgt * 0.62, L + w * 0.76, T + hgt * 0.78, k1)}{seg(L + w * 0.76, T + hgt * 0.78, L + w * 1.02, T + hgt * 0.36, k2)}</>
        )}
      </svg>
    );
  };

  const lab = label && t >= at + 0.15 && (() => {
    const k = Easing.out(Easing.back(2))(clamp((t - at - 0.15) / 0.35, 0, 1)) * (1 - out);
    // место подписи и, если она легла на надпись выше по коду, — другая сторона предмета или мельче
    let { fs, ly } = labelPlace;
    const { lx } = labelPlace;
    const box = (s: number, yy: number) => { const w2 = labelW(label, s) / 2; return { x0: lx - w2, y0: yy - s * 0.6, x1: lx + w2, y1: yy + s * 0.6 }; };
    const hits = (s: number, yy: number) => labBefore.find((e) => overlapArea(box(s, yy), e.box) > 0);
    // сначала мельче (подписи ряда остаются на одной линии), потом — выше (ниже) той подписи, на которую легла,
    // потом — другая сторона предмета
    if (hits(fs, ly)) {
      const h0 = hits(fs, ly)!;
      const stack = labelPlace.below ? h0.box.y1 + fs * 0.65 : h0.box.y0 - fs * 0.65;
      const other = labelPlace.below ? Math.max(fs * 0.75, y - size * 0.55 - fs * 0.6) : y + size * 0.55 + fs * 0.55;
      const fits = (yy: number) => yy - fs * 0.6 > FH * 0.03 && yy + fs * 0.6 < FH * 0.78;
      if (fs * 0.75 >= 44 && !hits(fs * 0.75, ly)) fs *= 0.75;
      else if (fits(stack) && !hits(fs, stack)) ly = stack;
      else if (fits(other) && !hits(fs, other)) ly = other;
      // не вышло — останется как есть, наложение найдёт OverlapProbe (замечание для ИИ)
    }
    // на картинке-фоне — светлые буквы с толстой тёмной обводкой, на белом листе — тёмные с белой
    const color = inkOn(INK, pic);
    return (
      <div style={{ position: "absolute", left: lx - 1000, top: ly - fs * 0.6, width: 2000, textAlign: "center", fontFamily: "Patrick Hand SC", fontSize: fs, lineHeight: 1.2, color, letterSpacing: fs * 0.04, transform: `scale(${k})`, zIndex: z, ...halo(color, fs, pic) }}>
        <span {...textTag(label)}>{label}</span>
      </div>
    );
  })();

  return (
    <>
      {items}
      {mark(cross, "cross")}
      {mark(check, "check")}
      {lab}
    </>
  );
};

// подпись предмета — тоже надпись сцены: поздние надписи её обходят, она уходит от ранних
registerText(Clip, (p: ClipProps, W: number, H: number) => {
  if (!p.label) return null;
  const { fs, ly, lx, tw } = clipLabelPlace(p, W, H);
  return { x0: lx - tw / 2, y0: ly - fs * 0.6, x1: lx + tw / 2, y1: ly + fs * 0.6, text: p.label };
});
