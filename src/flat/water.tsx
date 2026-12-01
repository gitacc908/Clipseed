// «Плоский» стиль — вода и лёд на поверхности Земли (вид сбоку, земля — y = 0, вверх — минус):
// Water — общая толща воды (глубина градиентом, светлая полоса под поверхностью, пена на гребнях, блики, лучи света),
// Sea — море с берегом-склоном, Flood — вода поднимается в городе (рябь у стен, обломки на плаву),
// Iceberg — гранёный айсберг (подводная часть просвечивает, куски откалываются с брызгами), Glacier — ледник-обрыв,
// Wave — цунами (закрученный гребень, пена, брызги), Splash — брызги в точке.
import React from "react";
import { random } from "remotion";
import { FLAT, useStage, useUid, span, clamp01, lerp, easeIn, useClk, sfx } from "./core";

type P = [number, number];
const pts = (a: P[]) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** Высота поверхности воды в точке x: две бегущие волны вокруг top (amp — высота волны). */
const surf = (x: number, top: number, amp: number, t: number) =>
  top + Math.sin(x * 0.012 + t * 2.2) * amp + Math.sin(x * 0.031 - t * 1.4) * amp * 0.4;

/**
 * Толща воды от x0 до x1: поверхность на высоте top (минус — вверх) с бегущими волнами amp, дно — bottom.
 * left — левая граница снизу вверх (для берега-склона), по умолчанию вертикаль x0. opacity < 1 — сквозь воду видно,
 * что под ней (дома при потопе). Глубина — градиентом, под поверхностью светлая полоса, пена на гребнях, блики, лучи.
 */
export const Water: React.FC<{ x0: number; x1: number; top: number; bottom?: number; amp?: number; left?: P[]; opacity?: number; seed?: string; foam?: boolean }> = ({
  x0, x1, top, bottom = 20000, amp = 12, left, opacity = 1, seed = "w", foam = true,
}) => {
  const id = useUid("wat");
  const { t, cam } = useStage();
  const n = Math.min(220, Math.max(24, Math.round((x1 - x0) / 36)));
  const xs = Array.from({ length: n + 1 }, (_, i) => lerp(x0, x1, i / n));
  const ys = xs.map((x) => surf(x, top, amp, t));
  const top2 = xs.map((x, i) => [x, ys[i]] as P);
  const body: P[] = [...top2, [x1, bottom], ...(left ?? [[x0, bottom]])];
  const deep = Math.min(bottom, top + 900);
  const lw = Math.max(2, 3 / cam.z);
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1={top - amp} x2="0" y2={deep}>
          <stop offset="0%" stopColor="#5BB8F7" />
          <stop offset="7%" stopColor="#3D90E8" />
          <stop offset="45%" stopColor="#2766C9" />
          <stop offset="100%" stopColor="#14357F" />
        </linearGradient>
        <clipPath id={`${id}c`}><polygon points={pts(body)} /></clipPath>
      </defs>
      <polygon points={pts(body)} fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id}c)`}>
        {/* лучи света в толще: косые светлые полосы медленно плывут */}
        {Array.from({ length: 6 }, (_, i) => {
          const span0 = x1 - x0, bx = x0 + (((random(`${seed}rx${i}`) * span0 + t * 22) % span0) + span0) % span0;
          const w = 60 + random(`${seed}rw${i}`) * 90, len = 380 + random(`${seed}rl${i}`) * 300;
          return <polygon key={i} points={pts([[bx, top - 40], [bx + w, top - 40], [bx + w + len * 0.45, top + len], [bx + len * 0.45, top + len]])}
            fill="#FFFFFF" opacity={0.045 + 0.02 * Math.sin(t * 0.9 + i)} />;
        })}
        {/* светлая полоса под поверхностью */}
        <polyline points={pts(top2.map(([x, y]) => [x, y + 14] as P))} fill="none" stroke="#9FDBFF" strokeWidth={22} opacity={0.35} />
        {/* пузырьки */}
        {Array.from({ length: 10 }, (_, i) => {
          const ph = (t * 0.25 + random(`${seed}b${i}`)) % 1, bx = lerp(x0, x1, random(`${seed}bx${i}`)) + Math.sin(t * 2 + i) * 8;
          return <circle key={`b${i}`} cx={bx} cy={top + 420 * (1 - ph) + 20} r={4 + random(`${seed}br${i}`) * 6} fill="none" stroke="#CFEFFF" strokeWidth={2} opacity={0.5 * ph} />;
        })}
      </g>
      {foam && <>
        {/* пенная кромка: белая линия по поверхности, рваная пунктиром */}
        <polyline points={pts(top2)} fill="none" stroke="#FFFFFF" strokeWidth={lw * 1.8} strokeLinecap="round" strokeDasharray="70 18 26 32" strokeDashoffset={-t * 44} opacity={0.85} />
        {/* барашки на гребнях */}
        {ys.map((y, i) => (i > 0 && i < n && y < ys[i - 1] && y <= ys[i + 1] ? (
          <g key={`c${i}`} transform={`translate(${xs[i]} ${y})`}>
            <ellipse rx={30} ry={7} fill="#FFFFFF" opacity={0.85} />
            <circle cx={-16} cy={-4} r={7} fill="#FFFFFF" opacity={0.9} />
            <circle cx={10} cy={-5} r={9} fill="#FFFFFF" opacity={0.9} />
          </g>
        ) : null))}
        {/* блики: мерцают на поверхности */}
        {Array.from({ length: 12 }, (_, i) => {
          const bx = lerp(x0, x1, random(`${seed}g${i}`)), tw = Math.max(0, Math.sin(t * 3 + i * 1.7));
          return <ellipse key={`g${i}`} cx={bx} cy={surf(bx, top, amp, t) + 18 + random(`${seed}gy${i}`) * 40} rx={18 * tw} ry={3} fill="#FFFFFF" opacity={0.7 * tw} />;
        })}
      </>}
    </g>
  );
};

/**
 * Море от берега x0 до x1 (разрез: земля уходит под воду склоном с полосой песка). level — высота воды над сушей:
 * 0 — вровень с берегом, больше — море поднимается (по span на слове). wave — высота волн.
 */
export const Sea: React.FC<{ x0: number; x1: number; level?: number; wave?: number }> = ({ x0, x1, level = 8, wave = 14 }) => {
  const beach = Math.max(level * 2.5, 220), D = beach * 1.2;
  return (
    <g>
      <polygon points={pts([[x0 - beach, 0], [x0 + beach * 0.9, D], [x0 + beach * 0.9, 20000], [x0 + beach * 2, 20000], [x0 + beach * 2, 0]])} fill="#163A86" />
      <line x1={x0 - beach} y1={0} x2={x0 + beach * 0.9} y2={D} stroke="#E9D3A0" strokeWidth={Math.max(18, beach * 0.16)} strokeLinecap="round" />
      <Water x0={x0 - beach} x1={x1} top={-level} amp={wave} left={[[x0 + beach * 0.9, 20000], [x0 + beach * 0.9, D]]} seed={`sea${x0}`} />
    </g>
  );
};

/**
 * Потоп в городе: вода поднимается от земли до высоты level (по span на слове) на отрезке x0…x1 — дома видны сквозь неё
 * с синим оттенком; у стен — круги ряби, на поверхности качаются обломки (доски, ящики, бочки).
 * Ставь ПОСЛЕ City; walls — x стен домов для ряби (необязательно).
 */
export const Flood: React.FC<{ x0: number; x1: number; level: number; walls?: number[]; debris?: number; seed?: string }> = ({ x0, x1, level, walls = [], debris = 6, seed = "fl" }) => {
  const id = useUid("fld");
  const { t } = useStage();
  if (level <= 1) return null;
  const top = -level, edge = Math.min(0.12, 160 / Math.max(1, x1 - x0));
  return (
    <g>
      {/* мягкие края: вода растекается, а не стоит стенкой */}
      <defs>
        <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={x0} y1="0" x2={x1} y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity={0} /><stop offset={`${edge * 100}%`} stopColor="#fff" stopOpacity={1} />
          <stop offset={`${(1 - edge) * 100}%`} stopColor="#fff" stopOpacity={1} /><stop offset="100%" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <mask id={`${id}m`}><rect x={x0} y={top - 200} width={x1 - x0} height={level + 400} fill={`url(#${id}f)`} /></mask>
      </defs>
      <g mask={`url(#${id}m)`}>
        <Water x0={x0} x1={x1} top={top} bottom={30} amp={Math.min(10, level * 0.06)} opacity={0.82} seed={seed} />
      </g>
      {/* рябь у стен: расходящиеся овалы */}
      {walls.map((wx, i) => {
        const ph = (t * 0.9 + i * 0.37) % 1;
        return <ellipse key={i} cx={wx} cy={surf(wx, top, Math.min(10, level * 0.06), t)} rx={20 + ph * 70} ry={4 + ph * 8} fill="none" stroke="#FFFFFF" strokeWidth={3} opacity={0.7 * (1 - ph)} />;
      })}
      {/* обломки на плаву */}
      {Array.from({ length: debris }, (_, i) => {
        const kind = i % 3, dx = lerp(x0 + 60, x1 - 60, random(`${seed}d${i}`)) + Math.sin(t * 0.4 + i) * 30;
        const y = surf(dx, top, Math.min(10, level * 0.06), t), rot = Math.sin(t * 1.5 + i * 2) * 10;
        return (
          <g key={`d${i}`} transform={`translate(${dx} ${y + 2}) rotate(${rot})`}>
            {kind === 0 && <><rect x={-38} y={-7} width={76} height={14} rx={3} fill="#9A6A42" /><rect x={-38} y={-7} width={76} height={5} rx={2} fill="#B9845A" /></>}
            {kind === 1 && <><rect x={-16} y={-24} width={32} height={30} rx={3} fill="#C08A55" /><path d="M -16 -24 L 16 6 M 16 -24 L -16 6" stroke="#8C6038" strokeWidth={3} /></>}
            {kind === 2 && <><rect x={-14} y={-30} width={28} height={36} rx={8} fill={FLAT.hot} /><rect x={-14} y={-20} width={28} height={5} fill="#C23B3B" /><rect x={-14} y={-6} width={28} height={5} fill="#C23B3B" /></>}
          </g>
        );
      })}
    </g>
  );
};

/** Брызги в точке (x, y) в момент at: капли разлетаются дугами, кольцо пены; size — размах. Звук всплеска. */
export const Splash: React.FC<{ x: number; y: number; at: number; size?: number; seed?: string }> = ({ x, y, at, size = 120, seed = "sp" }) => {
  const { t } = useStage();
  sfx(useClk(), "plop", at, 0.7);
  const k = (t - at) / 0.9;
  if (k <= 0 || k >= 1) return null;
  return (
    <g>
      <ellipse cx={x} cy={y} rx={size * (0.3 + k * 0.9)} ry={size * (0.08 + k * 0.12)} fill="none" stroke="#FFFFFF" strokeWidth={6 * (1 - k)} opacity={1 - k} />
      {Array.from({ length: 16 }, (_, i) => {
        const a = -Math.PI * (0.15 + random(`${seed}a${i}`) * 0.7), v = size * (0.8 + random(`${seed}v${i}`) * 0.9);
        const px = x + Math.cos(a) * v * k, py = y + Math.sin(a) * v * k + size * 1.6 * k * k;
        return <circle key={i} cx={px} cy={py} r={size * 0.05 * (1 - k * 0.6)} fill={i % 3 ? "#FFFFFF" : "#9FDBFF"} opacity={1 - k * 0.8} />;
      })}
    </g>
  );
};

// ───────── лёд ─────────
const ICE = ["#F6FCFF", "#DDF2FE", "#BFE3F9", "#9FD0F1", "#86BFE8"]; // от освещённой грани к теневой
/** Тон грани по её направлению от центра: к свету (вверх-влево) — светлее. */
const facetTone = (cx: number, cy: number, a: P, b: P) => {
  const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy, l = Math.hypot(mx, my) || 1;
  const d = (mx / l) * -0.6 + (my / l) * -0.8; // −1…1, 1 — к свету
  return ICE[Math.min(4, Math.max(0, Math.round((1 - d) * 2)))];
};

/**
 * Айсберг на воде: x — центр по ватерлинии (y = 0 или уровень моря waterline), w — ширина, h — высота над водой.
 * Гранёный (тона граней — от света), снег сверху, подводная часть (в ~2 раза больше) просвечивает сквозь воду; качается.
 * melt 0..1 — тает (ниже, стекают капли); calve — моменты, когда откалывается кусок и падает в воду с брызгами.
 * Ставь ПОСЛЕ Sea / Water.
 */
export const Iceberg: React.FC<{ x: number; w: number; h: number; waterline?: number; melt?: number; calve?: number[]; seed?: string }> = ({
  x, w, h, waterline = 0, melt = 0, calve = [], seed = "ib",
}) => {
  const { t } = useStage();
  const H = h * (1 - melt * 0.55), bob = Math.sin(t * 1.1) * h * 0.02, y0 = waterline + bob;
  // силуэт над водой (доли): с каждым отколом правый край отламывается
  const broken = calve.filter((c) => t >= c + 0.15).length;
  const shape: P[] = [[-0.5, 0], [-0.44, -0.32], [-0.27, -0.6], [-0.1, -1], [0.1, -0.8], [0.26, -0.9], [0.42, -0.46], [0.5, 0]];
  const cut = shape.map(([px, py], i) => (i >= 5 && broken ? [px - 0.1 * broken, py * (1 - 0.25 * broken)] : [px, py]) as P);
  const S: P[] = cut.map(([px, py]) => [px * w, py * H]);
  const C: P = [0.02 * w, -0.34 * H];
  const under: P[] = [[-0.55, 0], [-0.72, 0.55], [-0.45, 1.5], [0.15, 1.85], [0.62, 1.15], [0.58, 0]].map(([px, py]) => [px * w, py * h]);
  return (
    <g transform={`translate(${x} ${y0})`}>
      {/* подводная часть: светлая, сквозь воду */}
      <polygon points={pts(under)} fill="#CFEFFF" opacity={0.32} />
      <polyline points={pts([[-0.3 * w, 0.2 * h], [-0.05 * w, 1.2 * h], [0.4 * w, 0.9 * h]])} fill="none" stroke="#FFFFFF" strokeWidth={4} opacity={0.18} />
      {/* грани над водой */}
      {S.slice(0, -1).map((a, i) => {
        const b = S[i + 1];
        return <polygon key={i} points={pts([C, a, b])} fill={facetTone(C[0], C[1], a, b)} stroke={facetTone(C[0], C[1], a, b)} strokeWidth={1} />;
      })}
      <polygon points={pts([C, S[S.length - 1], S[0]])} fill={ICE[2]} />
      {/* снег на вершинах и блик по ребру */}
      <polygon points={pts([S[2], S[3], S[4], [lerp(S[4][0], C[0], 0.25), lerp(S[4][1], C[1], 0.25)], [lerp(S[3][0], C[0], 0.2), lerp(S[3][1], C[1], 0.2)], [lerp(S[2][0], C[0], 0.25), lerp(S[2][1], C[1], 0.25)]])} fill="#FFFFFF" />
      <polyline points={pts([S[1], S[2], S[3]])} fill="none" stroke="#FFFFFF" strokeWidth={Math.max(3, w * 0.012)} strokeLinecap="round" opacity={0.9} />
      <polygon points={pts(S)} fill="none" stroke="#7FB8E0" strokeWidth={2} opacity={0.6} />
      {/* пена у ватерлинии */}
      {[-0.5, 0.5].map((side, i) => (
        <ellipse key={i} cx={side * w} cy={2} rx={w * 0.12 * (1 + 0.15 * Math.sin(t * 3 + i))} ry={w * 0.025} fill="#FFFFFF" opacity={0.8} />
      ))}
      {/* таяние: капли стекают по граням */}
      {melt > 0.05 && Array.from({ length: 5 }, (_, i) => {
        const ph = (t * 0.9 + i / 5) % 1, px = lerp(-0.35 * w, 0.3 * w, i / 4);
        return <circle key={`m${i}`} cx={px} cy={-H * 0.5 * (1 - ph)} r={Math.max(3, w * 0.012)} fill="#9FDBFF" opacity={melt * (1 - ph)} />;
      })}
      {/* откалывающиеся куски: падают с вращением, всплеск */}
      {calve.map((c, i) => {
        const k = (t - c) / 0.75;
        const bx = (0.36 - 0.1 * i) * w, by = -0.62 * H;
        return (
          <g key={`c${i}`}>
            {k > 0 && k < 1 && (
              <g transform={`translate(${bx + k * w * 0.18} ${by + k * k * (-by + h * 0.25)}) rotate(${k * 70})`}>
                <polygon points={pts([[-w * 0.08, -h * 0.12], [w * 0.07, -h * 0.16], [w * 0.09, h * 0.08], [-w * 0.06, h * 0.1]])} fill={ICE[1]} />
                <polygon points={pts([[w * 0.07, -h * 0.16], [w * 0.09, h * 0.08], [0, 0]])} fill={ICE[3]} />
              </g>
            )}
            <Splash x={bx + w * 0.18} y={0} at={c + 0.75} size={w * 0.32} seed={`${seed}s${i}`} />
          </g>
        );
      })}
    </g>
  );
};

/**
 * Ледник: ледяной щит от x0 до обрыва x1 (обрыв смотрит вправо) высотой h над основанием base (земля или вода, по умолчанию 0).
 * Толща — градиентом с волнистыми слоями и голубым свечением, сверху снег с наплывами и трещины-клинья, обрыв — неровные
 * колонны-сераки со светлой и теневой гранью. melt 0..1 — тает (ниже, с обрыва бегут ручьи); calve — моменты обвала
 * глыбы с обрыва (брызги).
 */
export const Glacier: React.FC<{ x0: number; x1: number; h: number; base?: number; melt?: number; calve?: number[]; seed?: string }> = ({
  x0, x1, h, base = 0, melt = 0, calve = [], seed = "gl",
}) => {
  const id = useUid("glc");
  const { t } = useStage();
  const H = h * (1 - melt * 0.6);
  const broken = calve.filter((c) => t >= c + 0.15).length;
  const cw = h * 0.75, cols = 3; // зона обрыва у края; обвал отъедает треть
  const xf = x1 - broken * (cw / cols); // обрыв отступает после каждого обвала
  const n = 12;
  const topY = (x: number) => base - H * (0.84 + 0.08 * Math.sin((x - x0) * 0.005) + 0.06 * Math.sin((x - x0) * 0.017 + 1));
  const xc = xf - cw; // где кромка начинает ломаться к обрыву
  const topPts: P[] = Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, xc, i / n); return [x, topY(x)]; });
  const tail: P = [x0 - h * 0.55, base];
  // кромка у обрыва — ломаными ступенями вниз, край обрыва зубчатый (как у айсберга: гранёный лёд)
  const yt = topY(xc);
  const edge: P[] = [[xc + cw * 0.18, yt + H * 0.05], [xc + cw * 0.3, yt + H * 0.02], [xc + cw * 0.5, yt + H * 0.12], [xc + cw * 0.66, yt + H * 0.09],
    [xc + cw * 0.84, yt + H * 0.2], [xf, yt + H * 0.18]];
  const face: P[] = [[xf + h * 0.03, yt + H * 0.42], [xf - h * 0.02, yt + H * 0.58], [xf + h * 0.04, yt + H * 0.8], [xf, base]];
  const front = true;
  const outline: P[] = [tail, ...topPts, ...edge, ...face];
  const FC: P = [xc + cw * 0.55, base - H * 0.38]; // центр граней обрыва
  const cliff: P[] = [[xc, yt], ...edge, ...face];
  return (
    <g>
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1={base - H} x2="0" y2={base}>
          <stop offset="0%" stopColor={ICE[1]} /><stop offset="55%" stopColor={ICE[2]} /><stop offset="100%" stopColor={ICE[3]} />
        </linearGradient>
        <clipPath id={`${id}c`}><polygon points={pts(outline)} /></clipPath>
      </defs>
      <polygon points={pts(outline)} fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id}c)`}>
        {/* голубое свечение изнутри */}
        {[0.25, 0.6].map((k, i) => <ellipse key={i} cx={lerp(x0, xf, k)} cy={base - H * 0.45} rx={(xf - x0) * 0.25} ry={H * 0.28} fill="#FFFFFF" opacity={0.18} />)}
        {/* волнистые годовые слои */}
        {[0.3, 0.5, 0.68, 0.84].map((k, i) => (
          <polyline key={`l${i}`} points={pts(Array.from({ length: 30 }, (_, j) => { const x = lerp(tail[0], xf, j / 29); return [x, lerp(topY(Math.max(x, x0)), base, k) + Math.sin(x * 0.02 + i * 2) * H * 0.025] as P; }))}
            fill="none" stroke={i % 2 ? ICE[3] : "#FFFFFF"} strokeWidth={Math.max(3, H * (0.015 + i * 0.006))} opacity={i % 2 ? 0.45 : 0.35} />
        ))}
        {/* обрыв: грани от общего центра, тон — по свету (как у айсберга) */}
        {cliff.slice(0, -1).map((p, i) => <polygon key={`c${i}`} points={pts([FC, p, cliff[i + 1]])} fill={facetTone(FC[0], FC[1], p, cliff[i + 1])} stroke={facetTone(FC[0], FC[1], p, cliff[i + 1])} strokeWidth={1} />)}
        <polygon points={pts([FC, cliff[cliff.length - 1], [xc - cw * 0.1, base]])} fill={ICE[3]} />
        <polyline points={pts(face)} fill="none" stroke={ICE[4]} strokeWidth={Math.max(3, H * 0.015)} opacity={0.7} />
      </g>
      {/* снег с наплывами по верху */}
      <polygon points={pts([...topPts, ...topPts.slice().reverse().map(([x, y]) => [x, y + H * 0.07 + Math.sin(x * 0.045) * H * 0.02] as P)])} fill="#FFFFFF" />
      {topPts.slice(1, -1).map(([x, y], i) => <circle key={`d${i}`} cx={x} cy={y + H * 0.075} r={H * (0.018 + (i % 3) * 0.006)} fill="#FFFFFF" />)}
      <polyline points={pts([[xc, yt], ...edge])} fill="none" stroke="#FFFFFF" strokeWidth={Math.max(6, H * 0.05)} strokeLinejoin="round" strokeLinecap="round" />
      {/* трещины-клинья */}
      {Array.from({ length: 4 }, (_, i) => {
        const cx = lerp(x0 + 60, xc - 60, (i + 0.5) / 4 + (random(`${seed}k${i}`) - 0.5) * 0.12), cy = topY(cx) + H * 0.05, w = H * 0.05;
        return (
          <g key={`k${i}`}>
            <polygon points={pts([[cx - w, cy], [cx + w, cy], [cx + w * 0.2, cy + H * 0.22]])} fill={ICE[4]} />
            <polygon points={pts([[cx - w * 0.3, cy], [cx + w * 0.4, cy], [cx + w * 0.1, cy + H * 0.15]])} fill="#5E94C9" />
          </g>
        );
      })}
      {/* ручьи талой воды с обрыва */}
      {melt > 0.05 && front && [0.2, 0.55, 0.85].map((k, i) => {
        const sx = lerp(xc, xf, k), sy = topY(xc) + H * 0.12;
        return (
          <g key={`s${i}`} opacity={clamp01(melt * 2)}>
            <line x1={sx} y1={sy} x2={sx + 6} y2={base} stroke="#5BB8F7" strokeWidth={Math.max(5, H * 0.025)} strokeDasharray="22 10" strokeDashoffset={-t * 120} />
            <ellipse cx={sx + 6} cy={base} rx={20} ry={5} fill="#FFFFFF" opacity={0.6 + 0.3 * Math.sin(t * 8 + i)} />
          </g>
        );
      })}
      {/* обвал глыбы с обрыва */}
      {calve.map((c, i) => {
        const k = (t - c) / 0.8, bx = x1 - (i + 0.5) * (cw / cols), by = topY(xc) + H * 0.3;
        const gw = cw / cols;
        return (
          <g key={`f${i}`}>
            {k > 0 && k < 1 && (
              <g transform={`translate(${bx + k * h * 0.3} ${by + k * k * (base - by + h * 0.2)}) rotate(${k * 60})`}>
                <polygon points={pts([[-gw * 0.5, -H * 0.3], [gw * 0.1, -H * 0.4], [gw * 0.5, -H * 0.28], [gw * 0.5, H * 0.3], [-gw * 0.5, H * 0.32]])} fill={ICE[1]} />
                <polygon points={pts([[gw * 0.1, -H * 0.4], [gw * 0.5, -H * 0.28], [gw * 0.5, H * 0.3], [gw * 0.15, H * 0.3]])} fill={ICE[3]} />
              </g>
            )}
            <Splash x={bx + h * 0.3} y={base} at={c + 0.8} size={h * 0.5} seed={`${seed}s${i}`} />
          </g>
        );
      })}
    </g>
  );
};

/**
 * Цунами: волна высотой h идёт из from в to (x) с at до until: тело с глубиной градиентом, закрученный гребень
 * с тенью внутри, пена по кромке, брызги летят вперёд; дойдя — рушится (0.7 с) с брызгами. Звук удара в until.
 * waterline — уровень моря (y), по умолчанию 0.
 */
export const Wave: React.FC<{ from: number; to: number; h: number; at: number; until: number; waterline?: number; seed?: string }> = ({
  from, to, h, at, until, waterline = 0, seed = "tsu",
}) => {
  const id = useUid("tsu");
  const { t } = useStage();
  sfx(useClk(), "boom_low", until, 0.8);
  if (t < at || t > until + 0.8) return null;
  const k = span(t, at, until), fall = span(t, until, until + 0.7, easeIn);
  const x = lerp(from, to, k), d = Math.sign(to - from) || 1, H = h * (0.55 + 0.45 * k) * (1 - fall * 0.85), w0 = waterline;
  const X = (u: number) => x + d * u * h; // вдоль хода волны, в долях h
  const Y = (v: number) => w0 - v * H; // вверх, в долях H
  // тело — тяжёлая масса воды: длинный тыл поднимается к толстому гребню, губа нависает вперёд и загибается вниз,
  // передняя стена уходит к основанию; под губой — тёмная полость-капля
  const body = `M ${X(-3.4)} ${w0 + 60} L ${X(-3.4)} ${Y(0)} C ${X(-2.4)} ${Y(0.08)} ${X(-1.5)} ${Y(0.45)} ${X(-0.9)} ${Y(0.82)}
    C ${X(-0.6)} ${Y(1.0)} ${X(-0.15)} ${Y(1.08)} ${X(0.25)} ${Y(0.98)} C ${X(0.55)} ${Y(0.9)} ${X(0.72)} ${Y(0.72)} ${X(0.62)} ${Y(0.56)}
    C ${X(0.55)} ${Y(0.46)} ${X(0.42)} ${Y(0.5)} ${X(0.36)} ${Y(0.58)} C ${X(0.22)} ${Y(0.48)} ${X(0.2)} ${Y(0.2)} ${X(0.42)} ${Y(0)} L ${X(0.5)} ${w0 + 60} Z`;
  const cavity = `M ${X(0.6)} ${Y(0.55)} C ${X(0.52)} ${Y(0.47)} ${X(0.42)} ${Y(0.5)} ${X(0.36)} ${Y(0.58)} C ${X(0.27)} ${Y(0.5)} ${X(0.26)} ${Y(0.32)} ${X(0.38)} ${Y(0.24)}
    C ${X(0.5)} ${Y(0.2)} ${X(0.62)} ${Y(0.36)} ${X(0.6)} ${Y(0.55)} Z`;
  const lip: P = [X(0.66), Y(0.62)];
  return (
    <g>
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1={w0 - H * 1.1} x2="0" y2={w0 + 40}>
          <stop offset="0%" stopColor="#6CC4FA" /><stop offset="35%" stopColor="#3D90E8" /><stop offset="100%" stopColor="#1A4596" />
        </linearGradient>
      </defs>
      <path d={body} fill={`url(#${id}g)`} />
      {/* тень передней стены под губой — объём */}
      <path d={`M ${X(0.36)} ${Y(0.58)} C ${X(0.22)} ${Y(0.48)} ${X(0.2)} ${Y(0.2)} ${X(0.42)} ${Y(0)} L ${X(0.12)} ${Y(0)} C ${X(0.02)} ${Y(0.2)} ${X(0.1)} ${Y(0.5)} ${X(0.36)} ${Y(0.58)} Z`}
        fill="#163A86" opacity={0.45} />
      {/* полосы течения вдоль тела к гребню */}
      {[0.22, 0.42, 0.62].map((q, i) => (
        <path key={i} d={`M ${X(-3 + q)} ${Y(q * 0.12)} C ${X(-1.8)} ${Y(0.2 + q * 0.4)} ${X(-0.9)} ${Y(0.5 + q * 0.4)} ${X(-0.2 + q * 0.3)} ${Y(0.72 + q * 0.2)}`}
          fill="none" stroke="#9FDBFF" strokeWidth={h * 0.028} strokeLinecap="round" opacity={0.4} strokeDasharray={`${h * 0.3} ${h * 0.14}`} strokeDashoffset={-t * h * 0.9 * d} />
      ))}
      <path d={cavity} fill="#122F72" />
      <path d={`M ${X(0.38)} ${Y(0.26)} C ${X(0.5)} ${Y(0.23)} ${X(0.58)} ${Y(0.34)} ${X(0.58)} ${Y(0.48)}`} fill="none" stroke="#5BB8F7" strokeWidth={h * 0.02} opacity={0.6} />
      {/* пенная шапка по гребню и губе */}
      <path d={`M ${X(-0.85)} ${Y(0.84)} C ${X(-0.55)} ${Y(1.02)} ${X(-0.15)} ${Y(1.1)} ${X(0.25)} ${Y(1.0)} C ${X(0.55)} ${Y(0.92)} ${X(0.72)} ${Y(0.74)} ${X(0.62)} ${Y(0.56)}`}
        fill="none" stroke="#FFFFFF" strokeWidth={h * 0.08} strokeLinecap="round" />
      {Array.from({ length: 12 }, (_, i) => {
        const q = i / 11, px = lerp(X(-0.8), X(0.62), q), py = lerp(Y(0.86), Y(0.6), q * q) - Math.sin(q * Math.PI) * H * 0.2;
        return <circle key={i} cx={px} cy={py} r={h * (0.04 + 0.025 * Math.sin(t * 9 + i * 1.3))} fill="#FFFFFF" />;
      })}
      {/* брызги летят вперёд с губы */}
      {Array.from({ length: 14 }, (_, i) => {
        const ph = (t * 1.6 + random(`${seed}p${i}`)) % 1, v = h * (0.4 + random(`${seed}v${i}`) * 0.6);
        return <circle key={`s${i}`} cx={lip[0] + d * v * ph} cy={lip[1] - v * 0.5 * ph + v * 1.1 * ph * ph} r={h * 0.018 * (1 - ph * 0.5)} fill="#FFFFFF" opacity={(1 - ph) * (1 - fall)} />;
      })}
      {/* пена у основания */}
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={`f${i}`} cx={X(0.05 + i * 0.09)} cy={w0 - h * 0.02 * Math.abs(Math.sin(i * 1.7))} r={h * (0.05 + 0.03 * Math.abs(Math.sin(t * 5 + i * 2.1)))} fill="#FFFFFF" opacity={0.9} />
      ))}
      <Splash x={X(0.45)} y={w0} at={until} size={h * 0.9} seed={`${seed}x`} />
    </g>
  );
};
