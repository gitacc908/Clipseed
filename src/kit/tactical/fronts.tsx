// Стиль «Тактика» — строй фишек, рой, линии фронта, стрелки ударов.
import React from "react";
import { Easing, random } from "remotion";
import { Item, markLive, useClock, useUnits } from "../index";
import { type Pt, RED, SIDE_LINE, Z_UNITS, catmull, clamp, cumLen, fadeIn, pointAt, resample, sideColor, useView } from "./base";
import { Unit, type UnitLook, type UnitType, lookBox, posAt } from "./units";
import { FlagBox, type FlagCode } from "./flags";

/**
 * Строй фишек вдоль линии (линия фронта, колонна на марше): n фишек равномерно по точкам points, появляются по очереди за span секунд.
 *   <Front points={[map.pt("Sedan"), map.pt("Dinant")]} n={5} side="red" type="armor" echelon="XX" at={cue(s, "panzer")} />
 */
export const Front: React.FC<{
  points: Pt[]; n?: number; side?: string; type?: UnitType; types?: UnitType[]; echelon?: string; size?: number; at?: number; span?: number; until?: number; z?: number; labels?: string[];
  flag?: FlagCode | string; look?: UnitLook;
}> = ({ points, n = 5, side = "blue", type = "infantry", types, echelon, size = 50, at = 0, span = 1, until, z, labels, flag, look = "icon" }) => {
  const v = useView();
  const pts = n > 1 ? resample(points, n) : [points[0]];
  // на дальнем плане фишки строя не крупнее шага между ними (иначе слипаются в стопку), но не меньше 16 px
  const gap = n > 1 ? Math.min(...pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))) * v.zoom : 999;
  const minPx = clamp(gap * 0.95, 16, 24);
  return (
    <>
      {pts.map(([x, y], i) => (
        <Unit key={i} id={`front-${at}-${i}`} x={x} y={y} side={side} type={types ? types[i % types.length] : type} echelon={echelon} size={size} minPx={minPx}
          at={at + (n > 1 ? (i / (n - 1)) * span : 0)} until={until} z={z} label={labels?.[i]} look={look}
          flag={look === "icon" ? (i === Math.floor((pts.length - 1) / 2) ? flag : undefined) : flag} />
      ))}
    </>
  );
};

/**
 * Масса войск: n фишек ровным строем (ряды × колонны, как дивизии на карте) вокруг x,y, появляются волной за span секунд,
 * потом (если задан to) всем строем идут к точке to, колонны трогаются друг за другом — «сотни тысяч перешли Ялу».
 * flag — флаг стороны над каждой фишкой. cols — сколько фишек в ряду (по умолч. по числу n).
 * formation="scatter" — толпа вразброс по кругу радиуса r с одним крупным флагом над ней.
 *   <Swarm x={yx} y={yy} n={12} side="red" flag="cn" at={cue(s, "poured")} to={map.pt([126.2, 39.6])} moveAt={cue(s, "across")} moveDur={2.5} />
 */
export const Swarm: React.FC<{
  x: number; y: number; r?: number; n?: number; side?: string; type?: UnitType; types?: UnitType[]; size?: number; at?: number; span?: number;
  to?: Pt; moveAt?: number; moveDur?: number; until?: number; z?: number; seed?: string;
  /** флаг стороны: в строю — над каждой фишкой, вразброс — один крупный над массой */
  flag?: FlagCode | string;
  formation?: "grid" | "scatter";
  cols?: number;
  /** "icon" (по умолч.) — значки без своих флагов и один крупный флаг над строем; "square" / "nato" — фишки, флаг над каждой */
  look?: UnitLook;
}> = ({ x, y, r = 140, n = 12, side = "red", type = "infantry", types, size = 60, at = 0, span = 1.2, to, moveAt, moveDur = 2.5, until, z, seed = "swarm", flag, formation = "grid", cols, look = "icon" }) => {
  const { t } = useClock();
  const v = useView();
  const fw = v.fit(64, 26, 96);
  const moving = to != null && moveAt != null;
  if (formation === "grid") {
    // строй: шаг по размеру фишки на экране (как у Unit), с местом под флаг над каждой
    const icon = look === "icon";
    const [bw, bh] = lookBox(look, v.fit(size, 23, 110));
    const c = Math.max(1, cols ?? Math.ceil(Math.sqrt(n * 1.6)));
    const rows = Math.ceil(n / c);
    // значки — плотнее и без своих флагов; фишки — с местом под флаг над каждой
    const dx = bw * (icon ? 1.12 : 1.32), dy = bh * (icon ? 1.35 : flag ? 2.05 : 1.35);
    const units = Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / c), col = i % c;
      const inRow = row === rows - 1 ? n - row * c : c; // последний ряд — по центру
      const ux = x + (col - (inRow - 1) / 2) * dx, uy = y + (row - (rows - 1) / 2) * dy;
      const appear = at + (n > 1 ? (i / (n - 1)) * span : 0);
      const lag = col * 0.08 + row * 0.04; // колонны трогаются друг за другом
      const keys = moving ? [{ t: (moveAt as number) + lag, x: ux, y: uy }, { t: (moveAt as number) + lag + moveDur, x: ux + (to as Pt)[0] - x, y: uy + (to as Pt)[1] - y }] : undefined;
      return { ux, uy, keys, appear, i };
    });
    return (
      <>
        {units.map((u) => (
          <Unit key={u.i} id={`${seed}-${at}-${u.i}`} x={u.ux} y={u.uy} keys={u.keys} side={side} type={types ? types[u.i % types.length] : type}
            size={size} minPx={23} at={u.appear} until={until} z={z} look={look} flag={icon ? undefined : flag} />
        ))}
        {icon && flag ? (() => {
          // один крупный флаг над строем (идёт вместе с ним)
          const top = y - ((rows - 1) / 2) * dy - bh * 0.5;
          const [fx, fy] = moving ? posAt([{ t: (moveAt as number) + 0.15, x, y: top }, { t: (moveAt as number) + 0.15 + moveDur, x: x + (to as Pt)[0] - x, y: top + (to as Pt)[1] - y }], t) : [x, top];
          return (
            <Item x={fx} y={fy - fw * 0.42} w={fw} h={fw * 0.667} at={at} until={until} out="fade" z={(z ?? Z_UNITS) + 1} jkey={`${seed}-flag`}
              style={{ filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.6))" }}>
              <FlagBox code={flag} w={fw} />
            </Item>
          );
        })() : null}
      </>
    );
  }
  // вразброс: на дальнем плане фишки мельчают под плотность массы, но не меньше 14 px
  const minPx = clamp((r * v.zoom * 1.6) / Math.sqrt(n), 14, 34);
  const units = Array.from({ length: n }, (_, i) => {
    // равномерно по кругу (подсолнух) + немного случайности — не сетка
    const a = i * 2.39996 + random(`${seed}-a${i}`) * 0.6, d = r * Math.sqrt((i + 0.5) / n) * (0.85 + random(`${seed}-d${i}`) * 0.3);
    const ux = x + Math.cos(a) * d, uy = y + Math.sin(a) * d * 0.75;
    const lag = random(`${seed}-l${i}`) * 0.6;
    const appear = at + (n > 1 ? (d / r) * span : 0);
    const keys = moving ? [{ t: (moveAt as number) + lag, x: ux, y: uy }, { t: (moveAt as number) + lag + moveDur, x: ux + (to as Pt)[0] - x, y: uy + (to as Pt)[1] - y }] : undefined;
    return { ux, uy, keys, appear, i };
  });
  return (
    <>
      {units.map((u) => (
        <Unit key={u.i} id={`${seed}-${at}-${u.i}`} x={u.ux} y={u.uy} keys={u.keys} side={side} type={types ? types[u.i % types.length] : type} size={Math.min(size, 34)} minPx={minPx} at={u.appear} until={until} look={look} z={z} />
      ))}
      {flag ? (() => {
        const [fx, fy] = moving ? posAt([{ t: (moveAt as number) + 0.3, x, y }, { t: (moveAt as number) + 0.3 + moveDur, x: (to as Pt)[0], y: (to as Pt)[1] }], t) : [x, y];
        return (
          <Item x={fx} y={fy - r * 0.75 - fw * 0.4} w={fw} h={fw * 0.667} at={at} until={until} out="fade" z={(z ?? Z_UNITS) + 1} jkey={`${seed}-flag`}
            style={{ filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.6))" }}>
            <FlagBox code={flag} w={fw} />
          </Item>
        );
      })() : null}
    </>
  );
};

/**
 * Линия фронта с зубцами (зубцы смотрят в сторону противника: teeth=1 — влево по ходу линии, -1 — вправо).
 * Прорисовывается за dur. Сдвиг фронта: to — новые точки, moveAt — когда начать, moveDur — за сколько.
 */
export const FrontLine: React.FC<{
  points: Pt[]; to?: Pt[]; moveAt?: number; moveDur?: number; color?: string; side?: string; teeth?: 1 | -1; at?: number; dur?: number; until?: number; width?: number; z?: number;
}> = ({ points, to, moveAt = 0, moveDur = 2, color: color0, side, teeth = 1, at = 0, dur = 1, until, width: width0 = 6, z }) => {
  const color = sideColor(SIDE_LINE, side, color0, RED);
  const { t } = useClock();
  const { W, H } = useUnits();
  const width = useView().fit(width0, 4, 12);
  if (t < at || (until != null && t > until + 0.4)) return null;
  markLive(`fl:${at}:${points[0]}`, "линия фронта");
  const N = 80;
  let pts = resample(points, N);
  if (to && t > moveAt) {
    const b = resample(to, N);
    const e = Easing.inOut(Easing.cubic)(clamp((t - moveAt) / moveDur, 0, 1));
    pts = pts.map((p, i) => [p[0] + (b[i][0] - p[0]) * e, p[1] + (b[i][1] - p[1]) * e] as Pt);
  }
  const p = Easing.out(Easing.cubic)(fadeIn(t, at, dur));
  const op = until != null ? 1 - fadeIn(t, until, 0.4) : 1;
  const L = cumLen(pts), total = L[L.length - 1], vis = total * p;
  const d = pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
  const spacing = width * 4.2, tl = width * 2.1;
  const teethPolys: string[] = [];
  for (let s = spacing / 2; s < vis; s += spacing) {
    const a = pointAt(pts, L, s - width * 0.9), c = pointAt(pts, L, s + width * 0.9), m = pointAt(pts, L, s);
    const dx = c[0] - a[0], dy = c[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = (dy / len) * teeth, ny = (-dx / len) * teeth;
    teethPolys.push(`${a[0].toFixed(1)},${a[1].toFixed(1)} ${(m[0] + nx * tl).toFixed(1)},${(m[1] + ny * tl).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`);
  }
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: op, filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.5))" }}>
      <path d={d} fill="none" stroke="rgba(15,12,9,0.7)" strokeWidth={width + 3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      {teethPolys.map((pp, i) => <polygon key={i} points={pp} fill={color} stroke="rgba(15,12,9,0.6)" strokeWidth={1.2} />)}
    </svg>
  );
};

/**
 * Стрелка манёвра: толстая, сужается к хвосту, прорастает от начала к острию за dur (как у Tactical Genius).
 * points — путь (2–6 точек, сглаживается). color: красная/белая/синяя; width — толщина у острия.
 *   <BattleArrow points={[map.pt("Sedan"), [x, y], map.pt("Abbeville")]} color="#C0392B" at={cue(s, "sickle")} dur={2} />
 */
export const BattleArrow: React.FC<{ points: Pt[]; color?: string; side?: string; width?: number; at?: number; dur?: number; until?: number; z?: number; dashedTail?: boolean }> = ({
  points, color: color0, side, width: width0 = 46, at = 0, dur = 1.4, until, z,
}) => {
  const color = sideColor(SIDE_LINE, side, color0, "#C23A2B");
  const { t } = useClock();
  const { W, H } = useUnits();
  // на экране стрелка всегда толстая (26–84 px), как у Tactical Genius, при любом зуме
  const width = useView().fit(width0, 26, 84);
  if (t < at || (until != null && t > until + 0.4)) return null;
  markLive(`ba:${at}:${points[0]}`, "стрелка");
  const pts = catmull(points, 24);
  const L = cumLen(pts), total = L[L.length - 1];
  const p = Easing.inOut(Easing.cubic)(fadeIn(t, at, dur));
  const op = until != null ? 1 - fadeIn(t, until, 0.4) : 1;
  const vis = Math.max(1, total * p);
  const hl = Math.min(width * 1.7, vis * 0.6);
  const body = Math.max(0, vis - hl);
  const left: Pt[] = [], right: Pt[] = [];
  const step = Math.max(4, total / 120);
  const normalAt = (s: number): Pt => {
    const a = pointAt(pts, L, Math.max(0, s - 2)), b = pointAt(pts, L, Math.min(total, s + 2));
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  };
  for (let s = 0; s <= body; s += step) {
    const c = pointAt(pts, L, s), nrm = normalAt(s);
    const w = width * (0.32 + 0.38 * (s / Math.max(1, total)));  // хвост уже, к острию шире
    left.push([c[0] + nrm[0] * w / 2, c[1] + nrm[1] * w / 2]);
    right.push([c[0] - nrm[0] * w / 2, c[1] - nrm[1] * w / 2]);
  }
  const base = pointAt(pts, L, body), tip = pointAt(pts, L, vis), nb = normalAt(body);
  const hw = width * 1.25;
  const poly = [
    ...left,
    [base[0] + nb[0] * hw / 2, base[1] + nb[1] * hw / 2] as Pt,
    tip,
    [base[0] - nb[0] * hw / 2, base[1] - nb[1] * hw / 2] as Pt,
    ...right.reverse(),
  ].map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z, opacity: op, filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.5))" }}>
      <polygon points={poly} fill={color} fillOpacity={0.93} stroke="rgba(12,10,8,0.75)" strokeWidth={3} strokeLinejoin="round" />
      <polygon points={poly} fill="url(#arrowSheen)" opacity={0.25} />
      <defs>
        <linearGradient id="arrowSheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
      </defs>
    </svg>
  );
};

