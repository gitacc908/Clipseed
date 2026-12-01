// «Плоский» стиль — поверхность Земли, вид сбоку: <Land> вместо <Space> (небо, дальние холмы с параллаксом, земля),
// внутри — предметы в координатах мира: земля — линия y = 0, вверх — минус (дом высотой 200 стоит от y = 0 до y = −200).
// Вода и лёд (Sea, Flood, Iceberg, Glacier, Wave) — в water.tsx. Камера та же (look / fit / hold). Космос и поверхность в одном ролике — opacity у Space и Land по span на слове.
import React from "react";
import { random } from "remotion";
import { FLAT, Stars, useStage, useUid, clamp01, useClk, sfx } from "./core";
import { ambient } from "../kit/sfx";
import { Flood, Glacier } from "./water";

/** Старое имя ледника — то же, что Glacier. */
export const IceSheet = Glacier;

export type SkyKind = "day" | "sunset" | "night" | "storm";
const SKY: Record<SkyKind, { top: string; low: string; hill1: string; hill2: string; ground: string; ground2: string }> = {
  day: { top: "#2F6FD0", low: "#9FD8F5", hill1: "#7CC4C9", hill2: "#5FAF9A", ground: FLAT.land, ground2: FLAT.land2 },
  sunset: { top: "#2B2E6B", low: "#FF9A62", hill1: "#8C4A7A", hill2: "#5E3566", ground: "#3E8E5E", ground2: "#2E6E4A" },
  night: { top: FLAT.bg0, low: FLAT.bg1, hill1: "#1E2A5E", hill2: "#162048", ground: "#163A3A", ground2: "#0F2A2C" },
  storm: { top: "#262B40", low: "#5B6378", hill1: "#3D4560", hill2: "#2E354D", ground: "#2F5E4A", ground2: "#234A3A" },
};

/** Дальние холмы: силуэт по сумме синусов, сдвигается за камерой медленнее мира (параллакс). */
const hills = (w: number, base: number, amp: number, phase: number, seed: number) => {
  const n = 48, pts: string[] = [`0,${base + 400}`];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * w, u = (x + phase) / w;
    const y = base - amp * (0.55 + 0.25 * Math.sin(u * 6.3 + seed) + 0.2 * Math.sin(u * 15.7 + seed * 2.1));
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  pts.push(`${w},${base + 400}`);
  return pts.join(" ");
};

/**
 * Поверхность: небо sky ("day" | "sunset" | "night" со звёздами | "storm"), дальние холмы с параллаксом, земля ниже y = 0.
 * sun — солнце / луна на небе: доля кадра [x, y] (0..1), например [0.8, 0.22]; opacity — для перехода из космоса.
 * Внутри — предметы на земле (Mountain, City, Sea…) и космонавт.
 */
export const Land: React.FC<React.PropsWithChildren<{ sky?: SkyKind; sun?: [number, number]; opacity?: number }>> = ({ sky = "day", sun, opacity = 1, children }) => {
  const id = useUid("land");
  const { cam, t, W: w, H: h } = useStage();
  if (opacity <= 0.001) return null;
  const P = SKY[sky];
  const horizon = h / 2 + (0 - cam.y) * cam.z; // где на экране линия земли
  const night = sky === "night";
  return (
    <svg data-world="1" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0, opacity }}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={P.top} />
          <stop offset="100%" stopColor={P.low} />
        </linearGradient>
        <radialGradient id={`${id}g`}><stop offset="0%" stopColor={night ? "#FFFFFF" : FLAT.sun} stopOpacity={0.5} /><stop offset="100%" stopColor={FLAT.sun} stopOpacity={0} /></radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${id}s)`} />
      {night && <Stars cam={cam} t={t} dim={0.9} />}
      {sun && (
        <g transform={`translate(${sun[0] * w} ${sun[1] * h})`}>
          <circle r={260} fill={`url(#${id}g)`} />
          <circle r={night ? 62 : 80} fill={night ? "#F2F4FF" : FLAT.sun} />
          {night ? <circle cx={-18} cy={-14} r={14} fill="#C9CDE0" opacity={0.8} /> : <circle cx={22} cy={22} r={70} fill={FLAT.sun2} opacity={0.35} />}
        </g>
      )}
      {/* дальние холмы: два слоя, медленнее мира */}
      <polygon points={hills(w, horizon + 2, 150, cam.x * 0.08 * cam.z, 1.3)} fill={P.hill1} opacity={0.9} />
      <polygon points={hills(w, horizon + 4, 90, cam.x * 0.2 * cam.z, 4.1)} fill={P.hill2} />
      {/* земля мира: полоса у горизонта и толща */}
      <g transform={`translate(${w / 2} ${h / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`}>
        <rect x={-40000} y={0} width={80000} height={20000} fill={P.ground} />
        <rect x={-40000} y={0} width={80000} height={18} fill={P.ground2} opacity={0.8} />
        {children}
      </g>
      {sky === "storm" && <rect width={w} height={h} fill="#FFFFFF" opacity={Math.max(0, Math.sin(t * 9) * Math.sin(t * 2.3) - 0.85) * 3} />}
    </svg>
  );
};

/** Гора: треугольник с двухтоновой светотенью; snow — снежная шапка (доля высоты, 0 — без снега). x — центр основания. */
export const Mountain: React.FC<{ x: number; w: number; h: number; snow?: number; color?: string; s?: number }> = ({ x, w, h, snow = 0.28, color = "#7C86A8", s = 1 }) => {
  if (s <= 0.001) return null;
  const H = h * s, c = snow * H;
  return (
    <g transform={`translate(${x} 0)`}>
      <polygon points={`${-w / 2},0 0,${-H} ${w / 2},0`} fill={color} />
      <polygon points={`0,${-H} ${w / 2},0 ${w * 0.08},0`} fill="#000" opacity={0.18} />
      {snow > 0 && <polygon points={`${(-w / 2) * (c / H)},${-H + c} 0,${-H} ${(w / 2) * (c / H)},${-H + c} ${(w / 4) * (c / H)},${-H + c * 0.75} ${0},${-H + c * 0.95} ${(-w / 5) * (c / H)},${-H + c * 0.7}`} fill="#F2F7FF" />}
    </g>
  );
};

/**
 * Вулкан: конус с кратером; erupt 0..1 — сила извержения (столб пепла, лава по склонам, раскалённые камни);
 * at — начало извержения: в этот момент удар и звук. x — центр основания.
 */
export const Volcano: React.FC<{ x: number; w: number; h: number; erupt?: number; at?: number; seed?: string }> = ({ x, w, h, erupt = 0, at, seed = "vol" }) => {
  const { t } = useStage();
  const clk = useClk();
  if (at !== undefined) sfx(clk, "boom_low", at, 0.9);
  const cw = w * 0.16; // ширина кратера
  const lava = clamp01(erupt * 1.4);
  return (
    <g transform={`translate(${x} 0)`}>
      {/* столб пепла и дыма */}
      {erupt > 0.01 && Array.from({ length: 14 }, (_, i) => {
        const ph = ((t * 0.35 + random(`${seed}p${i}`)) % 1);
        const r = (40 + random(`${seed}r${i}`) * 50) * (0.6 + ph * 1.6) * (h / 500);
        const dx = (random(`${seed}x${i}`) - 0.5) * cw * 2 * ph + Math.sin(t + i) * 10;
        return <circle key={i} cx={dx} cy={-h - ph * h * 1.3 * erupt} r={r * erupt} fill={i % 3 ? "#5A5560" : "#76717C"} opacity={(1 - ph) * 0.9} />;
      })}
      <polygon points={`${-w / 2},0 ${-cw / 2},${-h} ${cw / 2},${-h} ${w / 2},0`} fill="#6E5A55" />
      <polygon points={`${cw / 2},${-h} ${w / 2},0 ${w * 0.05},0`} fill="#000" opacity={0.2} />
      {/* лава по склонам */}
      {lava > 0 && [-0.22, 0.08, 0.3].map((k, i) => (
        <path key={i} d={`M ${k * cw} ${-h} Q ${k * w * 0.9} ${-h * 0.55} ${k * w * 1.15} ${-h * (1 - lava) * 0.9}`} fill="none" stroke={i % 2 ? FLAT.sun2 : FLAT.hot} strokeWidth={w * 0.03} strokeLinecap="round" opacity={0.95} />
      ))}
      <ellipse cy={-h} rx={cw / 2} ry={cw * 0.12} fill={erupt > 0 ? FLAT.sun2 : "#3B2E2E"} />
      {erupt > 0.01 && <circle cy={-h} r={cw * (0.9 + 0.2 * Math.sin(t * 8))} fill={FLAT.sun} opacity={0.35 * erupt} />}
      {/* раскалённые камни: летят по дугам */}
      {erupt > 0.2 && Array.from({ length: 8 }, (_, i) => {
        const ph = (t * 0.8 + random(`${seed}b${i}`)) % 1, dir = (random(`${seed}d${i}`) - 0.5) * 2;
        return <circle key={`b${i}`} cx={dir * w * 0.45 * ph} cy={-h - h * 0.9 * (ph * 2 - ph * ph * 2.2) * erupt} r={w * 0.012} fill={FLAT.sun2} />;
      })}
    </g>
  );
};

/** Дерево: kind "pine" (ель) | "round" (лиственное); h — высота; sway — качается на ветру (сила 0..1). */
export const Tree: React.FC<{ x: number; h: number; kind?: "pine" | "round"; sway?: number; color?: string }> = ({ x, h, kind = "round", sway = 0.2, color }) => {
  const { t } = useStage();
  const a = Math.sin(t * 2.4 + x) * 4 * sway;
  return (
    <g transform={`translate(${x} 0) rotate(${a})`}>
      <rect x={-h * 0.05} y={-h * 0.4} width={h * 0.1} height={h * 0.4} fill="#7A5236" />
      {kind === "pine" ? (
        <>
          <polygon points={`${-h * 0.3},${-h * 0.3} 0,${-h * 1.02} ${h * 0.3},${-h * 0.3}`} fill={color ?? "#2E8B5E"} />
          <polygon points={`0,${-h * 1.02} ${h * 0.3},${-h * 0.3} ${h * 0.05},${-h * 0.3}`} fill="#000" opacity={0.15} />
        </>
      ) : (
        <>
          <circle cy={-h * 0.68} r={h * 0.32} fill={color ?? FLAT.land} />
          <circle cx={h * 0.1} cy={-h * 0.6} r={h * 0.22} fill={FLAT.land2} opacity={0.6} />
        </>
      )}
    </g>
  );
};

/** Облако: пухлые круги на плоском дне; drift — скорость сноса вправо (единиц/с); dark — тёмное (гроза). */
export const Cloud: React.FC<{ x: number; y: number; w: number; drift?: number; dark?: boolean; opacity?: number }> = ({ x, y, w, drift = 12, dark = false, opacity = 0.95 }) => {
  const { t } = useStage();
  const cx = x + t * drift, c = dark ? "#59627C" : "#FFFFFF";
  return (
    <g transform={`translate(${cx} ${y})`} opacity={opacity}>
      <rect x={-w / 2} y={-w * 0.12} width={w} height={w * 0.22} rx={w * 0.11} fill={c} />
      <circle cx={-w * 0.18} cy={-w * 0.14} r={w * 0.2} fill={c} />
      <circle cx={w * 0.12} cy={-w * 0.2} r={w * 0.26} fill={c} />
      <rect x={-w / 2} y={w * 0.02} width={w} height={w * 0.08} rx={w * 0.04} fill="#000" opacity={0.08} />
    </g>
  );
};

/**
 * Город: ряд плоских домов от x на ширину w, высоты до h (seed — свой силуэт); ночью (night 0..1) в окнах свет;
 * flood 0..1 — вода поднимается до этой доли высоты самого высокого дома.
 */
export const City: React.FC<{ x: number; w: number; h: number; seed?: string; night?: number; flood?: number }> = ({ x, w, h, seed = "city", night = 0, flood = 0 }) => {
  const n = Math.max(4, Math.round(w / (h * 0.32)));
  const bw = w / n;
  const cols = ["#5B6BA8", "#6E7DBE", "#4C5A94", "#8592C9", "#5F5A9E"];
  return (
    <g transform={`translate(${x} 0)`}>
      {Array.from({ length: n }, (_, i) => {
        const bh = h * (0.35 + random(`${seed}h${i}`) * 0.65), bx = i * bw + bw * 0.06, ww = bw * 0.88;
        const rows = Math.max(2, Math.floor(bh / (ww * 0.42))), wc = 3;
        return (
          <g key={i}>
            <rect x={bx} y={-bh} width={ww} height={bh} fill={cols[i % cols.length]} />
            <rect x={bx + ww * 0.62} y={-bh} width={ww * 0.38} height={bh} fill="#000" opacity={0.15} />
            {i % 3 === 1 && <line x1={bx + ww / 2} y1={-bh} x2={bx + ww / 2} y2={-bh - h * 0.12} stroke="#C9CDE0" strokeWidth={ww * 0.04} />}
            {Array.from({ length: rows * wc }, (_, j) => {
              const r = Math.floor(j / wc), c = j % wc, lit = random(`${seed}w${i}-${j}`) < 0.55;
              return <rect key={j} x={bx + ww * (0.14 + c * 0.27)} y={-bh + ww * 0.18 + r * (bh - ww * 0.3) / rows} width={ww * 0.16} height={ww * 0.16}
                fill={lit && night > 0 ? "#FFE9A0" : "#DCE4FF"} opacity={lit && night > 0 ? 0.35 + 0.65 * night : 0.35 * (1 - night) + 0.1} />;
            })}
          </g>
        );
      })}
      {/* потоп: вода с рябью у стен и обломками, дома видны сквозь неё */}
      <Flood x0={-bw * 0.5} x1={w + bw * 0.5} level={h * flood} walls={Array.from({ length: n + 1 }, (_, i) => i * bw)} seed={`${seed}f`} />
    </g>
  );
};

/** Дождь (экран, поверх всего): косые штрихи; power 0..1. Ставь после Land / Space в FlatStage. Звук — шум дождя фоном. */
export const Rain: React.FC<{ power?: number }> = ({ power = 1 }) => {
  const { t, W: w, H: h } = useStage();
  const clk = useClk();
  ambient(clk, "amb_rain", power > 0.01, 0.4 + 0.5 * Math.min(1, power));
  if (power <= 0.01) return null;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: Math.round(90 * power) }, (_, i) => {
        const sp = 900 + random(`rn${i}`) * 500, x = (random(`rx${i}`) * (w + 200) + t * 120) % (w + 200) - 100;
        const y = ((random(`ry${i}`) * h + t * sp) % (h + 60)) - 30;
        return <line key={i} x1={x} y1={y} x2={x - 10} y2={y + 34} stroke="#CFE6FF" strokeWidth={3} opacity={0.55} />;
      })}
    </svg>
  );
};

/** Снег (экран): хлопья падают и колышутся; power 0..1. Звук — ветер фоном. */
export const Snow: React.FC<{ power?: number }> = ({ power = 1 }) => {
  const { t, W: w, H: h } = useStage();
  const clk = useClk();
  ambient(clk, "amb_wind", power > 0.01, 0.3 + 0.4 * Math.min(1, power));
  if (power <= 0.01) return null;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: Math.round(80 * power) }, (_, i) => {
        const sp = 40 + random(`sn${i}`) * 70, x = random(`sx${i}`) * w + Math.sin(t * 0.8 + i) * 24;
        const y = ((random(`sy${i}`) * h + t * sp) % (h + 40)) - 20;
        return <circle key={i} cx={x} cy={y} r={3 + random(`sr${i}`) * 5} fill="#FFFFFF" opacity={0.8} />;
      })}
    </svg>
  );
};
