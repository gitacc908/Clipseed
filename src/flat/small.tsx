// «Плоский» стиль — мелкие тела и техника в координатах мира: астероид, комета, орбита, путь, ракета, спутник.
// Толщина линий орбит и путей — постоянная на экране (делится на увеличение камеры).
import React from "react";
import { random } from "remotion";
import { FLAT, clamp01, useStage, useUid } from "./core";

/**
 * Астероид: неровный камень с двухтоновой светотенью и кратерами, крутится (rot — оборотов в секунду).
 * fire 0..1 — вход в атмосферу: раскалённый край и огненный хвост против направления dir (угол полёта, рад).
 */
export const Asteroid: React.FC<{ x: number; y: number; r: number; seed?: string; rot?: number; fire?: number; dir?: number; light?: number; s?: number }> = ({
  x, y, r, seed = "a", rot = 0.05, fire = 0, dir = 0, light = -2.4, s = 1,
}) => {
  const id = useUid("ast");
  const { t } = useStage();
  if (s <= 0.001) return null;
  const n = 11;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 0.78 + random(`${seed}r${i}`) * 0.32;
    return [Math.cos(a) * r * k, Math.sin(a) * r * k] as const;
  });
  const d = "M" + pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" L") + " Z";
  const lx = Math.cos(light), ly = Math.sin(light);
  const bx = -Math.cos(dir), by = -Math.sin(dir); // хвост — назад по полёту
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {fire > 0 && (
        <g opacity={fire}>
          {[[3.4, FLAT.hot, 0.35], [2.5, FLAT.sun2, 0.6], [1.6, FLAT.sun, 0.9]].map(([len, col, op], i) => (
            <path key={i} d={`M ${-by * r * 0.9} ${bx * r * 0.9} L ${bx * r * (len as number) * (1 + 0.08 * Math.sin(t * 20 + i))} ${by * r * (len as number)} L ${by * r * 0.9} ${-bx * r * 0.9} Z`}
              fill={col as string} opacity={op as number} />
          ))}
        </g>
      )}
      <g transform={`rotate(${t * rot * 360})`}>
        <clipPath id={`${id}c`}><path d={d} /></clipPath>
        <path d={d} fill={FLAT.rock} />
        <g clipPath={`url(#${id}c)`}>
          <circle cx={-lx * r * 0.55} cy={-ly * r * 0.55} r={r * 1.05} fill={FLAT.rock2} opacity={0.6} />
          {[[-0.3, -0.2, 0.22], [0.3, 0.25, 0.16], [0.25, -0.35, 0.1], [-0.25, 0.4, 0.09]].map(([cx, cy, rr], i) => (
            <g key={i}>
              <circle cx={cx * r} cy={cy * r} r={rr * r} fill={FLAT.rock2} opacity={0.75} />
              <circle cx={cx * r + rr * r * 0.2} cy={cy * r + rr * r * 0.2} r={rr * r * 0.65} fill="#A39280" />
            </g>
          ))}
          {fire > 0 && <circle cx={-bx * r * 0.6} cy={-by * r * 0.6} r={r * 0.9} fill={FLAT.sun2} opacity={fire * 0.7} />}
        </g>
      </g>
    </g>
  );
};

/**
 * Комета: ядро, светящаяся кома и два хвоста — пыльный (жёлтый, чуть изогнут) и ионный (голубой, прямой) —
 * всегда от звезды: sun — точка звезды или dir — угол хвоста (рад). len — длина хвоста в радиусах комы.
 */
export const Comet: React.FC<{ x: number; y: number; r: number; sun?: [number, number]; dir?: number; len?: number; s?: number }> = ({ x, y, r, sun, dir, len = 9, s = 1 }) => {
  const id = useUid("cm");
  const { t } = useStage();
  if (s <= 0.001) return null;
  const a = dir ?? (sun ? Math.atan2(y - sun[1], x - sun[0]) : 0);
  const deg = (a * 180) / Math.PI;
  const L = r * len;
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${deg})`}>
      <defs>
        <linearGradient id={`${id}d`} x1="0" x2="1"><stop offset="0%" stopColor={FLAT.sun} stopOpacity={0.8} /><stop offset="100%" stopColor={FLAT.sun} stopOpacity={0} /></linearGradient>
        <linearGradient id={`${id}i`} x1="0" x2="1"><stop offset="0%" stopColor={FLAT.cyan} stopOpacity={0.85} /><stop offset="100%" stopColor={FLAT.cyan} stopOpacity={0} /></linearGradient>
        <radialGradient id={`${id}c`}><stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.9} /><stop offset="40%" stopColor={FLAT.cyan} stopOpacity={0.5} /><stop offset="100%" stopColor={FLAT.cyan} stopOpacity={0} /></radialGradient>
      </defs>
      {/* пыльный хвост: широкий, изогнутый */}
      <path d={`M 0 ${-r * 0.9} Q ${L * 0.5} ${-r * 1.2} ${L} ${L * 0.18} L ${L * 0.92} ${L * 0.3} Q ${L * 0.45} ${r * 1.4} 0 ${r * 0.9} Z`} fill={`url(#${id}d)`} />
      {/* ионный хвост: узкий, прямой, мерцает */}
      <path d={`M 0 ${-r * 0.4} L ${L * 1.15} ${-r * 0.15} L ${L * 1.15} ${r * 0.15} L 0 ${r * 0.4} Z`} fill={`url(#${id}i)`} opacity={0.75 + 0.25 * Math.sin(t * 6)} />
      <circle r={r * 2.2} fill={`url(#${id}c)`} />
      <circle r={r * 0.45} fill="#E9EEFF" />
      <circle cx={r * 0.1} cy={r * 0.1} r={r * 0.3} fill={FLAT.moon2} />
    </g>
  );
};

/**
 * Орбита: пунктирный круг (или эллипс, ry) вокруг (cx, cy). draw 0..1 — прорисовка от угла from (рад);
 * width — толщина на экране; opacity — яркость. Пунктир медленно бежит по орбите.
 */
export const Orbit: React.FC<{ cx: number; cy: number; r: number; ry?: number; draw?: number; from?: number; color?: string; width?: number; opacity?: number }> = ({
  cx, cy, r, ry, draw = 1, from = -Math.PI / 2, color = FLAT.dim, width = 4, opacity = 0.55,
}) => {
  const { cam, t } = useStage();
  if (draw <= 0.001 || opacity <= 0) return null;
  const R2 = ry ?? r, z = cam.z;
  const n = 120, m = Math.max(2, Math.round(n * clamp01(draw)));
  const pts = Array.from({ length: m + 1 }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * R2).toFixed(1)}`;
  });
  return <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={width / z} strokeLinecap="round"
    strokeDasharray={`${18 / z} ${22 / z}`} strokeDashoffset={-t * 14 / z} opacity={opacity} />;
};

/**
 * Путь по точкам мира: пунктир прорисовывается (draw 0..1) и бежит вперёд (flow — скорость), arrow — стрелка на конце.
 * Для траектории, маршрута ракеты, «вот сюда улетит».
 */
export const Trail: React.FC<{ points: [number, number][]; draw?: number; color?: string; width?: number; flow?: number; arrow?: boolean; opacity?: number }> = ({
  points, draw = 1, color = FLAT.sun, width = 5, flow = 1, arrow = true, opacity = 1,
}) => {
  const { cam, t } = useStage();
  if (draw <= 0.001 || points.length < 2) return null;
  const z = cam.z;
  // длины отрезков → часть пути
  const seg = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = seg.reduce((a, b) => a + b, 0), want = total * clamp01(draw);
  const out: [number, number][] = [points[0]];
  let acc = 0;
  for (let i = 0; i < seg.length; i++) {
    if (acc + seg[i] >= want) { const k = (want - acc) / seg[i]; out.push([points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k]); break; }
    acc += seg[i]; out.push(points[i + 1]);
  }
  const [ex, ey] = out[out.length - 1], [px, py] = out[out.length - 2];
  const a = Math.atan2(ey - py, ex - px), h = 22 / z;
  return (
    <g opacity={opacity}>
      <polyline points={out.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={width / z} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={`${26 / z} ${20 / z}`} strokeDashoffset={(-t * 60 * flow) / z} />
      {arrow && <path d={`M ${ex + Math.cos(a) * h} ${ey + Math.sin(a) * h} L ${ex + Math.cos(a + 2.5) * h} ${ey + Math.sin(a + 2.5) * h} L ${ex + Math.cos(a - 2.5) * h} ${ey + Math.sin(a - 2.5) * h} Z`} fill={color} />}
    </g>
  );
};

/**
 * Ось вращения планеты: пунктир через (x, y) под наклоном tilt (град от вертикали), длина len в радиусах r;
 * spin — стрелка вращения у верхнего конца (направление 1 / -1, 0 — без неё). Для «наклон оси», «Земля перестанет вращаться».
 */
export const Axis: React.FC<{ x: number; y: number; r: number; tilt?: number; len?: number; spin?: number; color?: string; s?: number }> = ({
  x, y, r, tilt = 23.4, len = 1.55, spin = 1, color = FLAT.text, s = 1,
}) => {
  const { t, cam } = useStage();
  if (s <= 0.001) return null;
  const L = r * len * s, w = Math.max(3 / cam.z, r * 0.03);
  const ph = (t * 1.6) % 1;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`} opacity={s}>
      <line x1={0} y1={-L} x2={0} y2={L} stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${w * 4} ${w * 3}`} opacity={0.85} />
      <circle cy={-L} r={w * 1.6} fill={color} />
      <circle cy={L} r={w * 1.6} fill={color} />
      {spin !== 0 && (
        <g transform={`translate(0 ${-L * 0.86})`}>
          <ellipse rx={r * 0.34} ry={r * 0.1} fill="none" stroke={FLAT.sun} strokeWidth={w} opacity={0.9} strokeDasharray={`${r * 0.9} ${r * 0.2}`} strokeDashoffset={-ph * r * 1.1 * spin} />
          <path transform={`translate(${r * 0.34 * spin} 0) scale(${spin} 1)`} d={`M ${-w * 2.5} ${-w * 2} L ${w * 1.5} 0 L ${-w * 2.5} ${w * 2} Z`} fill={FLAT.sun} />
        </g>
      )}
    </g>
  );
};

/**
 * Оболочка вокруг тела: прозрачный овал (rx, ry), повёрнутый на rot (град) — приливная вода, атмосфера, магнитное поле,
 * облако газа. wobble — лёгкое колыхание края.
 */
export const Halo: React.FC<{ x: number; y: number; rx: number; ry?: number; rot?: number; color?: string; opacity?: number; wobble?: boolean }> = ({
  x, y, rx, ry, rot = 0, color = FLAT.cyan, opacity = 0.35, wobble = true,
}) => {
  const { t } = useStage();
  if (opacity <= 0.01) return null;
  const k = wobble ? 1 + 0.02 * Math.sin(t * 2.2) : 1;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <ellipse rx={rx * k} ry={(ry ?? rx) / k} fill={color} opacity={opacity * 0.55} />
      <ellipse rx={rx * k} ry={(ry ?? rx) / k} fill="none" stroke={color} strokeWidth={Math.max(2, rx * 0.025)} opacity={opacity} />
    </g>
  );
};

/** Ракета: корпус, нос и стабилизаторы, иллюминатор; angle — куда летит (град, 0 — вверх), thrust 0..1 — пламя. size — длина. */
export const Rocket: React.FC<{ x: number; y: number; size: number; angle?: number; thrust?: number; s?: number }> = ({ x, y, size, angle = 0, thrust = 1, s = 1 }) => {
  const { t } = useStage();
  if (s <= 0.001) return null;
  const u = size / 100; // корпус 100 единиц: от носа (-50) до сопла (+50)
  const fl = thrust * (1 + 0.15 * Math.sin(t * 40) + 0.08 * Math.sin(t * 23));
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${u * s})`}>
      {thrust > 0 && <>
        <path d={`M -12 44 Q 0 ${44 + 70 * fl} 12 44 Z`} fill={FLAT.hot} opacity={0.85} />
        <path d={`M -8 44 Q 0 ${44 + 48 * fl} 8 44 Z`} fill={FLAT.sun} />
        <path d={`M -4 44 Q 0 ${44 + 26 * fl} 4 44 Z`} fill="#FFF6C9" />
      </>}
      <path d="M -16 30 L -30 48 L -30 54 L -14 46 Z" fill={FLAT.hot} />
      <path d="M 16 30 L 30 48 L 30 54 L 14 46 Z" fill="#D9483B" />
      <path d="M 0 -50 C 22 -30 18 20 15 46 L -15 46 C -18 20 -22 -30 0 -50 Z" fill="#F2F4FF" />
      <path d="M 0 -50 C 22 -30 18 20 15 46 L 4 46 C 6 10 8 -28 0 -50 Z" fill="#C9CDE0" />
      <path d="M 0 -50 C 9 -42 13 -34 15 -26 L -15 -26 C -13 -34 -9 -42 0 -50 Z" fill={FLAT.hot} />
      <circle cy={-6} r={9} fill={FLAT.ink} />
      <circle cy={-6} r={6.5} fill={FLAT.cyan} />
      <circle cx={-2} cy={-8} r={2.2} fill="#FFFFFF" opacity={0.8} />
      <rect x={-15} y={44} width={30} height={5} rx={2} fill="#8C92B0" />
    </g>
  );
};

/** Спутник: золотой корпус, синие панели, антенна; angle — поворот (град), size — размах панелей. */
export const Satellite: React.FC<{ x: number; y: number; size: number; angle?: number; s?: number }> = ({ x, y, size, angle = 0, s = 1 }) => {
  const { t } = useStage();
  if (s <= 0.001) return null;
  const u = size / 100;
  const panel = (sx: number) => (
    <g>
      <rect x={sx > 0 ? 16 : -50} y={-12} width={34} height={24} rx={2} fill={FLAT.ocean} />
      {[0, 1, 2].map((i) => <rect key={i} x={(sx > 0 ? 16 : -50) + 2 + i * 11} y={-10} width={9} height={20} fill={FLAT.ocean2} />)}
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle + Math.sin(t * 0.5) * 3}) scale(${u * s})`}>
      <rect x={-50} y={-1.5} width={100} height={3} fill="#8C92B0" />
      {panel(-1)}{panel(1)}
      <rect x={-14} y={-14} width={28} height={28} rx={3} fill={FLAT.sun} />
      <rect x={-14} y={-14} width={14} height={28} rx={3} fill="#FFD978" />
      <line x1={0} y1={-14} x2={0} y2={-30} stroke="#C9CDE0" strokeWidth={2.5} />
      <circle cy={-32} r={4} fill={FLAT.hot} opacity={0.6 + 0.4 * Math.sin(t * 4)} />
    </g>
  );
};
