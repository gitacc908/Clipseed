// Стикманы — предметы: в руке (у каждого свой размер и хват) и вне руки — на земле, в полёте, при передаче,
// палочка для огня с дымком и искрами, пыль от падения. Вызывает <Stickman> (stick.tsx).
import React from "react";
import { sfx } from "./sfx";
import { Dust } from "./fx";
import { ClipArt, clipHold, clipHoldScale, clipTipDir } from "./clipart";
import { clamp, lerp, rad, type Peer, type V } from "./stickpose";

type Clk = { t: number; frame: number; fps: number };

/**
 * Предмет в руке: клипарт по имени (точка хвата — в ладонь, предмет чуть следует за предплечьем) или свой элемент.
 * Копьё в тычке — остриём по руке; ноша (carryHeavy) — ровно на обеих поднятых руках.
 */
export function heldItem(node: React.ReactNode | string, end: V, angle: number, side: -1 | 1, o: {
  h: number; holdSize?: number; holdRot: number; curName: unknown; bites: number; lean: number; armLEnd: V; armREnd: V;
}) {
  const { h, holdSize, holdRot, curName, bites } = o;
  // у каждого предмета свой размер в руке: телефон — в ладонь, копьё — длинное
  const sz = (holdSize ?? h * 0.4 * (typeof node === "string" ? clipHoldScale(node) : 1) * (curName === "carryHeavy" ? 1.8 : 1)) * (side === 1 && curName === "eat" ? Math.max(0.35, 1 - 0.16 * bites) : 1);
  const [gx, gy] = typeof node === "string" ? clipHold(node) : [0.5, 0.5];
  let deg = holdRot * side + (typeof node === "string" ? -(angle - side * 10) * 0.2 : -angle * 0.25);
  const tip = typeof node === "string" ? clipTipDir(node) : null;
  if (curName === "stab" && tip != null) deg = (Math.atan2(Math.cos(rad(angle)), Math.sin(rad(angle))) * 180) / Math.PI - tip; // копьё — остриём по руке
  // ноша: лежит на обеих поднятых руках (между ладонями, чуть выше них), ровно, а не висит центром на правой руке у головы
  if (curName === "carryHeavy" && side === 1) {
    const c: V = [(o.armLEnd[0] + o.armREnd[0]) / 2, Math.min(o.armLEnd[1], o.armREnd[1]) - sz * 0.08];
    return (
      <div style={{ position: "absolute", left: c[0] - sz / 2, top: c[1] - sz / 2, width: sz, height: sz, transform: `rotate(${(holdRot - o.lean * 0.5).toFixed(1)}deg)` }}>
        {typeof node === "string" ? <ClipArt name={node} /> : node}
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: end[0] - sz * gx, top: end[1] - sz * gy, width: sz, height: sz, transformOrigin: `${sz * gx}px ${sz * gy}px`, transform: `rotate(${deg}deg)` }}>
      {typeof node === "string" ? <ClipArt name={node} /> : node}
    </div>
  );
}

/** Предметы вне руки (координаты кадра): огонь трением, пыль от падения, поднять / положить / передать / бросить. */
export function looseItems(o: {
  clk: Clk; h: number; z?: number; ink: string; sw: number; curName: unknown; curStart: number; lt: number; dir: number;
  px: number; py: number; offX: number; offY: number; toFrame: (p: V) => V; armLEnd: V; armREnd: V;
  rItem: React.ReactNode | string | undefined; holdSize?: number;
  pickup?: { t: number; at?: [number, number] }; putdown?: { t: number; at?: [number, number] };
  give?: { t: number; to: string }; toss?: { t: number; to: [number, number]; vanish?: boolean };
  groundAt: (op: { t: number; at?: [number, number] }) => [number, number]; peer: (oid: string, tt: number) => Peer;
}): React.ReactNode[] {
  const { clk, h, z, curName, curStart, lt, dir, px, py, offX, offY, toFrame, pickup, putdown, give, toss, groundAt, peer } = o;
  const { t } = clk;
  const loose: React.ReactNode[] = [];
  if (curName === "firestarter") {
    // палочка между ладонями упирается в дощечку; дымок густеет, потом летят искры
    const d = dir || 1, a = toFrame(o.armLEnd), b = toFrame(o.armREnd);
    const top: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], G: V = [top[0] + d * h * 0.02, py + offY];
    const sm = clamp((lt - 0.8) / 1.6, 0, 1), sp = lt > 1.8;
    loose.push(
      <svg key="fire-drill" width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", zIndex: z }}>
        <rect x={G[0] - h * 0.11} y={G[1] - h * 0.035} width={h * 0.22} height={h * 0.035} rx={h * 0.01} fill="#9A6B3F" stroke={o.ink} strokeWidth={o.sw * 0.7} />
        <line x1={top[0]} y1={top[1] - h * 0.06} x2={G[0]} y2={G[1] - h * 0.03} stroke="#8A5A32" strokeWidth={o.sw * 1.4} strokeLinecap="round" />
        {sm > 0 ? [0, 1, 2].map((j) => {
          const u = ((lt * 0.7 + j / 3) % 1);
          return <circle key={j} cx={G[0] + Math.sin(u * 6 + j) * h * 0.03} cy={G[1] - h * 0.05 - u * h * 0.3} r={h * (0.02 + u * 0.05)} fill="#D9D4CC" stroke={o.ink} strokeWidth={o.sw * 0.4} opacity={sm * (1 - u) * 0.85} />;
        }) : null}
        {sp ? [0, 1, 2, 3].map((j) => {
          const u = ((lt * 3 + j / 4) % 1);
          return <circle key={`s${j}`} cx={G[0] + (j - 1.5) * h * 0.03 * u * 3} cy={G[1] - h * 0.04 - u * h * 0.12} r={h * 0.008} fill={j % 2 ? "#FFB020" : "#FF6A00"} opacity={1 - u} />;
        }) : null}
      </svg>,
    );
    sfx(clk, "marker:1.00", curStart + 0.2, 0.25);
    sfx(clk, "click", curStart + 1.8, 0.3);
  }
  if (curName === "fall" && lt >= 0.45) loose.push(<Dust key="fall-dust" x={px + offX + (dir || 1) * h * 0.35} y={py + offY} size={h * 0.7} at={curStart + 0.47} z={z} />);
  const nm = typeof o.rItem === "string" ? o.rItem : "";
  // вне руки предмет крупнее, чем в ладони: на земле и в полёте его должно быть видно с телефона
  const isz = nm ? Math.max(o.holdSize ?? h * 0.4 * clipHoldScale(nm), h * 0.34) : 0;
  const put = (key: string, cx: number, cy: number, sc = 1, deg = 0) => loose.push(
    <div key={key} style={{ position: "absolute", left: cx - (isz * sc) / 2, top: cy - (isz * sc) / 2, width: isz * sc, height: isz * sc, transform: `rotate(${deg.toFixed(1)}deg)`, zIndex: z }}>
      <ClipArt name={nm} />
    </div>,
  );
  const handF = toFrame(o.armREnd);
  if (nm && pickup) {
    const G = groundAt(pickup), gy = G[1] - isz * 0.35;
    sfx(clk, "pop2", pickup.t, 0.4);
    if (t < pickup.t) put("pk", G[0], gy);
    else if (t < pickup.t + 0.15) { const u = (t - pickup.t) / 0.15; put("pk", lerp(G[0], handF[0], u), lerp(gy, handF[1], u)); }
  }
  if (nm && putdown && t >= putdown.t) {
    const G = groundAt(putdown), gy = G[1] - isz * 0.35, u = clamp((t - putdown.t) / 0.15, 0, 1);
    sfx(clk, "land", putdown.t + 0.15, 0.5);
    put("pd", lerp(handF[0], G[0], u), lerp(handF[1], gy, u));
  }
  if (nm && give && t >= give.t + 0.05 && t < give.t + 0.25) {
    const p = peer(give.to, give.t);
    if (p) {
      const d = p.x >= px ? 1 : -1, u = (t - give.t - 0.05) / 0.2;
      const R: V = [p.x - d * p.h * 0.3, p.y - p.h * 0.5];
      put("gv", lerp(handF[0], R[0], u), lerp(handF[1], R[1], u) - Math.sin(u * Math.PI) * h * 0.05);
    }
  }
  if (nm && toss && t >= toss.t) {
    const d = toss.to[0] >= px ? 1 : -1;
    const S: V = [px + d * h * 0.2, py - h * 0.8]; // рука вверху в момент броска
    const dist = Math.hypot(toss.to[0] - S[0], toss.to[1] - S[1]), dur = clamp(dist / 1400, 0.4, 0.9);
    const u = clamp((t - toss.t) / dur, 0, 1);
    sfx(clk, "whoosh_soft", toss.t, 0.7);
    sfx(clk, toss.vanish ? "plop" : "land", toss.t + dur, 0.7);
    const fx = lerp(S[0], toss.to[0], u), fy = lerp(S[1], toss.to[1] - isz * 0.35, u) - Math.sin(u * Math.PI) * Math.max(60, dist * 0.3);
    const sc = toss.vanish ? (u < 0.85 ? 1 : Math.max(0, (1 - u) / 0.15)) : 1;
    if (!(toss.vanish && u >= 1)) put("ts", fx, fy, sc, u < 1 ? u * 420 * d : 0);
  }
  return loose;
}
