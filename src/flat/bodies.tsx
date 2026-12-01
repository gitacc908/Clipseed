// «Плоский» стиль — небесные тела в координатах мира: звёзды (Sun / Star), Земля, планеты разных видов (Planet),
// чёрная дыра. Светотень двухтоновая: тень со стороны от света (light — угол на источник, или sun — точка звезды),
// lit — 1 день / 0 полная ночь (свет погас), поверхность медленно вращается.
import React from "react";
import { FLAT, clamp01, useStage, useUid, lightFrom } from "./core";

// ───────── звёзды ─────────
export type StarKind = "sun" | "red" | "blue" | "white";
const STAR: Record<StarKind, { core: string; edge: string; spot: string; hi: string }> = {
  sun: { core: FLAT.sun, edge: FLAT.sun2, spot: "#FFB02E", hi: "#FFF6C9" },
  red: { core: "#FF7A59", edge: "#D9483B", spot: "#E85A40", hi: "#FFD2B8" }, // красный гигант
  blue: { core: "#9FE7FF", edge: "#4CC9F0", spot: "#7FD8FF", hi: "#FFFFFF" }, // голубая горячая
  white: { core: "#FFFFFF", edge: "#BFE0FF", spot: "#E6F4FF", hi: "#FFFFFF" }, // белый карлик
};

/**
 * Звезда: ядро с двухтоновой светотенью, вращающиеся лучи, слои свечения.
 * s — масштаб (0 — исчезла: появление/схлопывание), heat — белая вспышка (0..1), kind — вид звезды.
 */
export const Sun: React.FC<{ x: number; y: number; r: number; t?: number; s?: number; heat?: number; kind?: StarKind }> = ({ x, y, r, t: tp, s = 1, heat = 0, kind = "sun" }) => {
  const id = useUid("sun");
  const st = useStage();
  const t = tp ?? st.t;
  if (s <= 0.001) return null;
  const P = STAR[kind];
  const pulse = 1 + 0.025 * Math.sin(t * 2.2) + heat * 0.12;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * pulse})`}>
      <defs>
        <radialGradient id={`${id}g`}>
          <stop offset="0%" stopColor={P.core} stopOpacity={0.55 + heat * 0.3} />
          <stop offset="45%" stopColor={P.edge} stopOpacity={0.16 + heat * 0.15} />
          <stop offset="100%" stopColor={P.edge} stopOpacity={0} />
        </radialGradient>
        <clipPath id={`${id}c`}><circle r={r} /></clipPath>
      </defs>
      <circle r={r * 3.4} fill={`url(#${id}g)`} />
      <g transform={`rotate(${t * 8})`} opacity={0.55}>
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * 360, long = i % 2 ? 1.5 : 1.75;
          return <path key={i} transform={`rotate(${a})`} d={`M ${-r * 0.13} ${-r * 1.04} L 0 ${-r * long} L ${r * 0.13} ${-r * 1.04} Z`} fill={i % 2 ? P.edge : P.core} />;
        })}
      </g>
      <circle r={r * 1.12} fill={P.edge} opacity={0.35} />
      <g clipPath={`url(#${id}c)`}>
        <circle r={r} fill={P.core} />
        <circle cx={r * 0.38} cy={r * 0.38} r={r * 1.02} fill={P.edge} opacity={0.45} />
        {[[-0.35, -0.2, 0.16], [0.25, -0.45, 0.1], [0.1, 0.3, 0.13], [-0.45, 0.4, 0.08]].map(([cx, cy, rr], i) => (
          <circle key={i} cx={cx * r + Math.sin(t * 0.6 + i) * r * 0.03} cy={cy * r} r={rr * r} fill={P.spot} opacity={0.55} />
        ))}
        <ellipse cx={-r * 0.38} cy={-r * 0.42} rx={r * 0.28} ry={r * 0.16} transform={`rotate(-35 ${-r * 0.38} ${-r * 0.42})`} fill={P.hi} opacity={0.6} />
      </g>
      {heat > 0 && <circle r={r} fill="#FFFFFF" opacity={heat * 0.6} />}
    </g>
  );
};
/** Звезда любого вида — то же, что Sun (kind: "sun" | "red" | "blue" | "white"). */
export const Star = Sun;

// ───────── Земля ─────────
// материки: группы овалов на развёртке шириной 2 (в долях радиуса), повторяются по кругу при вращении
const CONTINENTS: [number, number, number, number][][] = [
  [[-0.7, -0.35, 0.32, 0.22], [-0.55, -0.1, 0.22, 0.3], [-0.45, 0.25, 0.14, 0.24]],
  [[0.1, -0.45, 0.3, 0.16], [0.2, -0.15, 0.2, 0.26], [0.32, 0.2, 0.17, 0.28], [0.05, 0.05, 0.12, 0.12]],
  [[0.75, -0.2, 0.26, 0.2], [0.85, 0.1, 0.18, 0.18], [0.62, 0.45, 0.14, 0.1]],
];
const CITIES: [number, number][] = [[-0.62, -0.3], [-0.5, -0.05], [0.18, -0.4], [0.25, -0.1], [0.3, 0.18], [0.78, -0.18], [0.85, 0.08], [-0.44, 0.28], [0.08, 0.02]];

/** Земля: океан, плывущие материки и облака, атмосфера; тень ночи со стороны от света (light — угол на источник,
 * lit — 1 день / 0 полная ночь), огни городов в темноте, frost — лёд и иней.
 * water 0..1 — вода уходит к полюсам: по экватору проступает сплошной материк, океаны остаются шапками на полюсах;
 * flood −1..1 — уровень моря: 1 — материки почти под водой, −1 — океаны мелеют, суши всё больше. */
export const Earth: React.FC<{ x: number; y: number; r: number; t?: number; light: number; lit?: number; frost?: number; water?: number; flood?: number }> = ({
  x, y, r, t: tp, light, lit = 1, frost = 0, water = 0, flood = 0,
}) => {
  const id = useUid("earth");
  const st = useStage();
  const t = tp ?? st.t;
  const spin = (t * 0.045) % 2, cloud = (t * 0.07) % 2; // сдвиг развёртки материков и облаков (период 2 радиуса)
  const lx = Math.cos(light), ly = Math.sin(light);
  const land = flood >= 0 ? 1 - flood * 0.75 : 1 - flood * 0.6; // размер материков от уровня моря
  const strip = (dx: number) => (
    <g transform={`translate(${dx * r} 0)`}>
      {CONTINENTS.map((c, i) => (
        <g key={i}>
          {c.map(([cx, cy, rx, ry], j) => <ellipse key={j} cx={cx * r} cy={cy * r} rx={rx * r * land} ry={ry * r * land} fill={FLAT.land} />)}
          {c.map(([cx, cy, rx, ry], j) => <ellipse key={`s${j}`} cx={cx * r + rx * r * 0.25} cy={cy * r + ry * r * 0.3} rx={rx * r * 0.6 * land} ry={ry * r * 0.5 * land} fill={FLAT.land2} opacity={0.6} />)}
        </g>
      ))}
      {/* вода ушла к полюсам: волнистый пояс суши по экватору */}
      {water > 0.01 && (() => {
        const hh = r * 0.62 * water, n = 16;
        const edge = (sgn: number) => Array.from({ length: n + 1 }, (_, i) => {
          const px = -r + (i / n) * 2 * r;
          return `${px.toFixed(1)},${(sgn * (hh + Math.sin(i * 1.7) * r * 0.06 * water)).toFixed(1)}`;
        });
        return (
          <g>
            <polygon points={[...edge(-1), ...edge(1).reverse()].join(" ")} fill={FLAT.land} />
            <polygon points={[...edge(-1), ...edge(1).reverse()].join(" ")} fill={FLAT.land2} opacity={0.45} transform={`translate(${r * 0.08} ${r * 0.05}) scale(0.92 0.6)`} />
          </g>
        );
      })()}
    </g>
  );
  const clouds = (dx: number) => (
    <g transform={`translate(${dx * r} 0)`} opacity={0.88}>
      {[[-0.8, -0.6, 0.4], [-0.2, 0.42, 0.5], [0.4, -0.7, 0.35], [0.7, 0.55, 0.42], [0, -0.05, 0.28]].map(([cx, cy, w], i) => (
        <g key={i}>
          <rect x={(cx - w / 2) * r} y={cy * r - r * 0.02} width={w * r} height={r * 0.11} rx={r * 0.055} fill="#FFFFFF" />
          <circle cx={(cx - w * 0.12) * r} cy={cy * r} r={r * 0.09} fill="#FFFFFF" />
          <circle cx={(cx + w * 0.14) * r} cy={cy * r + r * 0.01} r={r * 0.065} fill="#FFFFFF" />
        </g>
      ))}
    </g>
  );
  const cityOp = clamp01(1 - lit * 1.6);
  const cityStrip = (dx: number) => (
    <g transform={`translate(${dx * r} 0)`}>
      {CITIES.map(([cx, cy], i) => (
        <g key={i}>
          <circle cx={cx * r} cy={cy * r} r={r * 0.07} fill={FLAT.sun} opacity={0.25 * cityOp} />
          <circle cx={cx * r} cy={cy * r} r={r * 0.025} fill="#FFE9A0" opacity={cityOp * (0.75 + 0.25 * Math.sin(t * 7 + i))} />
        </g>
      ))}
    </g>
  );
  // светлая часть — круг, смещённый к свету (тень — серп с обратной стороны); без света весь шар уходит в тень
  const litR = r * 1.12;
  const litCx = lx * r * 0.42, litCy = ly * r * 0.42;
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs>
        <clipPath id={`${id}c`}><circle r={r} /></clipPath>
        <radialGradient id={`${id}a`}>
          <stop offset="70%" stopColor={FLAT.cyan} stopOpacity={0.3} />
          <stop offset="100%" stopColor={FLAT.cyan} stopOpacity={0} />
        </radialGradient>
        <mask id={`${id}n`}>
          <rect x={-r * 2} y={-r * 2} width={r * 4} height={r * 4} fill="#fff" />
          <circle cx={litCx} cy={litCy} r={litR} fill="#000" />
        </mask>
        <mask id={`${id}d`}>
          <circle cx={litCx} cy={litCy} r={litR} fill="#fff" />
        </mask>
      </defs>
      <circle r={r * 1.32} fill={`url(#${id}a)`} opacity={0.4 + 0.6 * lit} />
      <g clipPath={`url(#${id}c)`}>
        <circle r={r} fill={FLAT.ocean} />
        <circle cx={-lx * r * 0.5} cy={-ly * r * 0.5} r={r * 1.05} fill={FLAT.ocean2} opacity={0.35} />
        {strip(-spin)}
        {strip(-spin + 2)}
        {/* лёд: шапки на полюсах растут, всё бледнеет */}
        <ellipse cx={0} cy={-r} rx={r * (0.55 + frost * 0.9)} ry={r * (0.18 + frost * 0.75)} fill={FLAT.ice} />
        <ellipse cx={0} cy={r} rx={r * (0.5 + frost * 0.9)} ry={r * (0.15 + frost * 0.7)} fill={FLAT.ice} />
        <circle r={r} fill={FLAT.ice} opacity={frost * 0.75} />
        {clouds(-cloud)}
        {clouds(-cloud + 2)}
        {/* ночь */}
        <circle r={r} fill={FLAT.ink} opacity={0.68 * lit} mask={`url(#${id}n)`} />
        {/* без света — глубокая тень; иней потом чуть проступает (лёд отражает звёзды) */}
        <circle r={r} fill={FLAT.ink} opacity={(1 - lit) * (0.74 - frost * 0.4)} />
        {cityStrip(-spin)}
        {cityStrip(-spin + 2)}
        {/* блик на дневной стороне */}
        <g mask={`url(#${id}d)`} opacity={lit}>
          <ellipse cx={lx * r * 0.5} cy={ly * r * 0.5 - r * 0.2} rx={r * 0.35} ry={r * 0.2} fill="#FFFFFF" opacity={0.18} />
        </g>
      </g>
      <circle r={r * 1.02} fill="none" stroke={FLAT.cyan} strokeWidth={r * 0.04} opacity={0.35 + 0.4 * lit} />
    </g>
  );
};

// ───────── планеты ─────────
export type PlanetKind = "earth" | "moon" | "mars" | "gas" | "ice" | "lava" | "rock";
// цвета вида: основа, тень, детали; rim — тонкий ободок (атмосфера / край)
const PAL: Record<Exclude<PlanetKind, "earth">, { base: string; shade: string; detail: string; rim: string }> = {
  moon: { base: FLAT.moon, shade: FLAT.moon2, detail: "#AEB3CC", rim: "#E6E9F7" },
  rock: { base: FLAT.rock, shade: FLAT.rock2, detail: "#9E8D78", rim: "#D9CDBE" },
  mars: { base: FLAT.mars, shade: FLAT.mars2, detail: "#9C3A26", rim: "#FF9C7A" },
  gas: { base: "#E9B97A", shade: "#C98A4B", detail: "#F6DDB0", rim: "#FFE1B0" },
  ice: { base: "#CFEFFF", shade: "#8FC6E8", detail: "#7FB8DD", rim: "#FFFFFF" },
  lava: { base: FLAT.lava, shade: "#22121C", detail: FLAT.lava2, rim: FLAT.lava2 },
};
// кратеры [x, y, r] на развёртке шириной 2
const CRATERS: [number, number, number][] = [[-0.7, -0.4, 0.14], [-0.35, 0.3, 0.2], [0.05, -0.55, 0.1], [0.3, 0.1, 0.16], [0.6, -0.25, 0.09], [0.82, 0.45, 0.13], [-0.1, 0.62, 0.08], [-0.85, 0.2, 0.07]];
const MARIA: [number, number, number, number][] = [[-0.5, -0.15, 0.32, 0.22], [0.2, 0.25, 0.26, 0.18], [0.7, -0.4, 0.2, 0.14]];
const CRACKS: [number, number][][] = [
  [[-0.9, -0.5], [-0.6, -0.2], [-0.65, 0.15], [-0.4, 0.5]], [[-0.2, -0.8], [0, -0.4], [0.15, -0.1], [0.05, 0.3]],
  [[0.35, -0.6], [0.55, -0.15], [0.9, 0.1]], [[0.3, 0.45], [0.55, 0.3], [0.75, 0.7]], [[-0.45, -0.75], [-0.1, -0.55]],
];

/**
 * Планета вида kind в координатах мира: "earth" (как Earth) | "moon" | "mars" | "gas" (полосы и вихрь) | "ice" | "lava" | "rock".
 * Свет: light — угол на звезду или sun — точка звезды [x, y]; lit — 1 день / 0 свет погас.
 * rings — кольца (true или цвет), tilt — наклон колец (град), color — свой основной цвет (газовому гиганту),
 * s — масштаб (появление пружиной / исчезновение), frost — лёд (только earth).
 */
export const Planet: React.FC<{
  x: number; y: number; r: number; kind?: PlanetKind; light?: number; sun?: [number, number]; lit?: number;
  rings?: boolean | string; tilt?: number; color?: string; s?: number; frost?: number; spin?: number; water?: number; flood?: number;
}> = ({ x, y, r, kind = "rock", light, sun, lit = 1, rings, tilt = -18, color, s = 1, frost = 0, spin: spinK = 1, water = 0, flood = 0 }) => {
  const id = useUid("pl");
  const { t } = useStage();
  const L = light ?? (sun ? lightFrom(x, y, sun[0], sun[1]) : -2.4);
  if (s <= 0.001) return null;
  if (kind === "earth") return <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}><Earth x={x} y={y} r={r} light={L} lit={lit} frost={frost} water={water} flood={flood} /></g>;
  const P = { ...PAL[kind], ...(color ? { base: color } : {}) };
  const lx = Math.cos(L), ly = Math.sin(L);
  const spin = ((t * 0.04 * spinK) % 2 + 2) % 2;
  const litCx = lx * r * 0.42, litCy = ly * r * 0.42, litR = r * 1.12;
  const ringCol = typeof rings === "string" ? rings : "#F2DDB4";
  const surface = (dx: number) => (
    <g transform={`translate(${dx * r} 0)`}>
      {(kind === "moon" || kind === "rock") && <>
        {kind === "moon" && MARIA.map(([cx, cy, rx, ry], i) => <ellipse key={`m${i}`} cx={cx * r} cy={cy * r} rx={rx * r} ry={ry * r} fill={P.shade} opacity={0.45} />)}
        {CRATERS.map(([cx, cy, rr], i) => (
          <g key={i}>
            <circle cx={cx * r} cy={cy * r} r={rr * r} fill={P.shade} opacity={0.7} />
            <circle cx={cx * r + rr * r * 0.18} cy={cy * r + rr * r * 0.18} r={rr * r * 0.72} fill={P.detail} opacity={0.8} />
          </g>
        ))}
      </>}
      {kind === "mars" && <>
        {MARIA.map(([cx, cy, rx, ry], i) => <ellipse key={i} cx={cx * r} cy={cy * r} rx={rx * r * 1.2} ry={ry * r * 0.8} fill={P.detail} opacity={0.55} />)}
        {CRATERS.slice(0, 5).map(([cx, cy, rr], i) => <circle key={`c${i}`} cx={cx * r} cy={cy * r} r={rr * r * 0.6} fill={P.shade} opacity={0.5} />)}
      </>}
      {kind === "ice" && CRACKS.map((pts, i) => (
        <polyline key={i} points={pts.map(([a, b]) => `${a * r},${b * r}`).join(" ")} fill="none" stroke={P.detail} strokeWidth={r * 0.035} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {kind === "lava" && <>
        {CRACKS.map((pts, i) => (
          <polyline key={i} points={pts.map(([a, b]) => `${a * r},${b * r}`).join(" ")} fill="none" stroke={P.detail} strokeWidth={r * 0.05} strokeLinecap="round" strokeLinejoin="round"
            opacity={0.75 + 0.25 * Math.sin(t * 3 + i)} />
        ))}
        {CRATERS.slice(0, 4).map(([cx, cy, rr], i) => <circle key={`g${i}`} cx={cx * r} cy={cy * r} r={rr * r * 0.7} fill={P.detail} opacity={0.35 + 0.2 * Math.sin(t * 2.4 + i * 2)} />)}
      </>}
      {kind === "gas" && <ellipse cx={0.35 * r} cy={0.28 * r} rx={r * 0.24} ry={r * 0.13} fill={FLAT.hot} opacity={0.75} />}
    </g>
  );
  // полосы газового гиганта (не крутятся, чуть волнуются)
  const bands = kind === "gas" ? [-0.72, -0.45, -0.18, 0.08, 0.5, 0.78].map((by, i) => (
    <path key={i} d={`M ${-r * 1.1} ${by * r} Q ${-r * 0.4} ${(by + 0.05 * Math.sin(t * 0.8 + i)) * r} 0 ${by * r} T ${r * 1.1} ${by * r} L ${r * 1.1} ${(by + 0.11) * r} L ${-r * 1.1} ${(by + 0.11) * r} Z`}
      fill={i % 2 ? P.detail : P.shade} opacity={0.65} />
  )) : null;
  const ring = (half: "back" | "front") => rings ? (
    <g transform={`rotate(${tilt})`}>
      <clipPath id={`${id}${half}`}><rect x={-r * 3} y={half === "back" ? -r * 3 : 0} width={r * 6} height={r * 3} /></clipPath>
      <g clipPath={`url(#${id}${half})`}>
        <ellipse rx={r * 2.15} ry={r * 0.5} fill="none" stroke={ringCol} strokeWidth={r * 0.2} opacity={0.85} />
        <ellipse rx={r * 1.78} ry={r * 0.4} fill="none" stroke={ringCol} strokeWidth={r * 0.12} opacity={0.55} />
        <ellipse rx={r * 2.45} ry={r * 0.58} fill="none" stroke={ringCol} strokeWidth={r * 0.06} opacity={0.4} />
      </g>
    </g>
  ) : null;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <clipPath id={`${id}c`}><circle r={r} /></clipPath>
        <mask id={`${id}n`}>
          <rect x={-r * 2} y={-r * 2} width={r * 4} height={r * 4} fill="#fff" />
          <circle cx={litCx} cy={litCy} r={litR} fill="#000" />
        </mask>
        {kind === "lava" && <radialGradient id={`${id}g`}><stop offset="60%" stopColor={FLAT.lava2} stopOpacity={0.35} /><stop offset="100%" stopColor={FLAT.lava2} stopOpacity={0} /></radialGradient>}
      </defs>
      {kind === "lava" && <circle r={r * 1.35} fill={`url(#${id}g)`} />}
      {ring("back")}
      <g clipPath={`url(#${id}c)`}>
        <circle r={r} fill={P.base} />
        {bands}
        <circle cx={-lx * r * 0.5} cy={-ly * r * 0.5} r={r * 1.05} fill={P.shade} opacity={0.35} />
        {surface(-spin)}
        {surface(-spin + 2)}
        {kind === "mars" && <ellipse cx={0} cy={-r} rx={r * 0.45} ry={r * 0.16} fill={FLAT.ice} />}
        {kind === "ice" && <ellipse cx={lx * r * 0.45} cy={ly * r * 0.45 - r * 0.15} rx={r * 0.3} ry={r * 0.16} fill="#FFFFFF" opacity={0.45} />}
        {/* ночь и погасший свет (лава светится и в темноте) */}
        <circle r={r} fill={FLAT.ink} opacity={0.62 * lit} mask={`url(#${id}n)`} />
        <circle r={r} fill={FLAT.ink} opacity={(1 - lit) * (kind === "lava" ? 0.45 : 0.74)} />
      </g>
      <circle r={r * 1.02} fill="none" stroke={P.rim} strokeWidth={r * 0.035} opacity={(0.25 + 0.35 * lit) * (kind === "lava" ? 1.4 : 1)} />
      {ring("front")}
    </g>
  );
};

/**
 * Чёрная дыра (как в «Интерстелларе», плоско): тонкий раскалённый диск — белый у дыры, оранжевый к краям, левый бок ярче
 * (вещество летит на нас); дальняя часть диска, изогнутая гравитацией, — светящееся кольцо вокруг тени (сверху толще);
 * тонкое кольцо фотонов. Диск вращается. s — масштаб, tilt — наклон диска (град).
 */
export const BlackHole: React.FC<{ x: number; y: number; r: number; tilt?: number; s?: number }> = ({ x, y, r, tilt = -8, s = 1 }) => {
  const id = useUid("bh");
  const { t } = useStage();
  if (s <= 0.001) return null;
  const RX = r * 2.7, RY = r * 0.34;
  const band = (half: "back" | "front") => (
    <g clipPath={`url(#${id}${half})`}>
      <ellipse rx={RX} ry={RY} fill="none" stroke={`url(#${id}d)`} strokeWidth={r * 0.34} />
      <ellipse rx={RX * 0.84} ry={RY * 0.84} fill="none" stroke={`url(#${id}d)`} strokeWidth={r * 0.16} opacity={0.75} />
      <ellipse rx={RX} ry={RY} fill="none" stroke="#FFFFFF" strokeWidth={r * 0.04} strokeDasharray={`${r * 0.42} ${r * 0.5}`} strokeDashoffset={-t * r * 2.4} opacity={0.55} />
      <ellipse rx={RX * 0.84} ry={RY * 0.84} fill="none" stroke="#FFF6C9" strokeWidth={r * 0.03} strokeDasharray={`${r * 0.25} ${r * 0.45}`} strokeDashoffset={-t * r * 3.2} opacity={0.6} />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <radialGradient id={`${id}g`}><stop offset="25%" stopColor={FLAT.sun2} stopOpacity={0.32} /><stop offset="100%" stopColor={FLAT.sun2} stopOpacity={0} /></radialGradient>
        <linearGradient id={`${id}d`} x1="0" x2="1">
          <stop offset="0%" stopColor={FLAT.sun} /><stop offset="18%" stopColor="#FFF6C9" /><stop offset="40%" stopColor={FLAT.sun} />
          <stop offset="70%" stopColor={FLAT.sun2} /><stop offset="100%" stopColor={FLAT.hot} />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FFF6C9" /><stop offset="55%" stopColor={FLAT.sun} /><stop offset="100%" stopColor={FLAT.sun2} /></linearGradient>
        <clipPath id={`${id}back`}><rect x={-r * 4} y={-r * 4} width={r * 8} height={r * 4} /></clipPath>
        <clipPath id={`${id}front`}><rect x={-r * 4} y={0} width={r * 8} height={r * 4} /></clipPath>
      </defs>
      <circle r={r * 3.4} fill={`url(#${id}g)`} />
      <g transform={`rotate(${tilt})`}>
        {band("back")}
        {/* дальняя часть диска, изогнутая гравитацией: кольцо вокруг тени — сверху толще, снизу тонкое */}
        <circle r={r * 1.3} fill="none" stroke={`url(#${id}l)`} strokeWidth={r * 0.17} opacity={0.9} clipPath={`url(#${id}back)`} />
        <circle r={r * 1.42} fill="none" stroke={FLAT.sun} strokeWidth={r * 0.05} opacity={0.4} clipPath={`url(#${id}back)`} />
        <circle r={r * 1.22} fill="none" stroke={FLAT.sun2} strokeWidth={r * 0.08} opacity={0.8} clipPath={`url(#${id}front)`} />
      </g>
      <circle r={r} fill="#000000" />
      <circle r={r * 1.03} fill="none" stroke="#FFF6C9" strokeWidth={r * 0.035} opacity={0.8 + 0.2 * Math.sin(t * 3)} />
      <g transform={`rotate(${tilt})`}>{band("front")}</g>
    </g>
  );
};
