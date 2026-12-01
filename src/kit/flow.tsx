/**
 * СЕТИ И ПОТОКИ: узлы-вырезки, связи прорисовываются, по связям бегут точки.
 *
 *   import { NetGraph, MoneyFlow } from "../src/kit/flow";
 *
 *   NetGraph  — сеть компьютеров (технологии): пакеты по связям, волна заражения infect, DDoS flood, разрыв cut
 *   MoneyFlow — деньги между участниками (финансы): монеты едут по связям, толщина связи = сумма, подпись суммы
 *
 * Узлы: { id, x, y, icon?, label? } — x, y в долях коробки (0..1); без x, y узлы встают по кругу.
 * Иконка узла — любая иконка кита (<Laptop line />, <Bank text="CB" />); без неё — кружок с подписью.
 */
import React from "react";
import { Easing } from "remotion";
import { CutOut, Item, useClock, useFitW, useSafeBox, useTheme, type ExitKind } from "./index";
import { sfx } from "./sfx";

import { clamp } from "./core/theme";

export type GraphNode = { id: string; x?: number; y?: number; icon?: React.ReactNode; label?: string };
type Pt = [number, number];

/** Квадратичная кривая между узлами с лёгким изгибом (знак изгиба — от пары узлов, стабилен). */
const curve = (a: Pt, b: Pt, k: number) => {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c: Pt = [mx - dy * k, my + dx * k];
  const at = (u: number): Pt => [(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]];
  return { d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`, at, mid: at(0.5) };
};

/** Раскладка: заданные доли или круг. */
const layout = (nodes: GraphNode[], w: number, h: number): Record<string, Pt> => {
  const out: Record<string, Pt> = {};
  nodes.forEach((n, i) => {
    const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    const fx = n.x ?? 0.5 + Math.cos(a) * 0.38, fy = n.y ?? 0.5 + Math.sin(a) * 0.36;
    out[n.id] = [fx * w, fy * h];
  });
  return out;
};

/** Общий каркас: лист-коробка, связи (рисуются по очереди), узлы-вырезки с подписями. */
const Frame: React.FC<{
  w: number; h: number; nodes: GraphNode[]; pos: Record<string, Pt>; size: number; at: number; nodeTint?: (id: string) => string | null;
  shake?: (id: string) => number; children: React.ReactNode; linkLayer: React.ReactNode;
}> = ({ w, h, nodes, pos, size, at, nodeTint, shake, children, linkLayer }) => {
  const th = useTheme();
  const { t } = useClock();
  const ink = th.pageInk ?? th.ink;
  return (
    <>
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>{linkLayer}</svg>
      {nodes.map((n, i) => {
        const [nx, ny] = pos[n.id];
        const tint = nodeTint?.(n.id);
        const dx = shake?.(n.id) ?? 0;
        return (
          <React.Fragment key={n.id}>
            {n.icon
              ? <CutOut x={nx + dx} y={ny} w={size} h={size} at={at + 0.1 + i * 0.08} free z={5}>{n.icon}</CutOut>
              : <Item x={nx + dx} y={ny} w={size * 0.6} h={size * 0.6} at={at + 0.1 + i * 0.08} free z={5}>
                <div style={{ width: "100%", height: "100%", borderRadius: "50%", background: th.card, border: `6px solid ${th.ink}` }} />
              </Item>}
            {tint ? (
              <div style={{ position: "absolute", left: nx + dx - size * 0.58, top: ny - size * 0.58, width: size * 1.16, height: size * 1.16, borderRadius: "50%", zIndex: 6,
                border: `8px solid ${tint}`, boxShadow: `0 0 24px 6px ${tint}`, background: `${tint}33`, pointerEvents: "none" }} />
            ) : null}
            {n.label ? (
              <div style={{ position: "absolute", left: nx + dx - 200, width: 400, top: ny + size * 0.56, textAlign: "center", zIndex: 7, fontFamily: th.fontDisplay, fontWeight: 700,
                fontSize: Math.max(34, size * 0.22), color: ink, opacity: clamp((t - (at + 0.3 + i * 0.08)) / 0.3, 0, 1), whiteSpace: "nowrap" }}>{n.label}</div>
            ) : null}
          </React.Fragment>
        );
      })}
      {children}
    </>
  );
};

// ───────────────────────── СЕТЬ (технологии) ─────────────────────────

/**
 * Сеть узлов: связи прорисовываются, по ним бегут пакеты.
 *   infect — волна заражения: { from: "id", at, step? } — узел from краснеет в at, соседи — через step с (по умолч. 0.35) по связям
 *   flood  — DDoS: { to: "id", at } — со всех узлов к цели летят красные пакеты, цель трясёт
 *   cut    — разрыв: { link: ["a", "b"], at } — связь рвётся (красный крест), пакеты по ней больше не идут
 *   <NetGraph x={W*0.5} y={H*0.45} w={W*0.8} h={H*0.6} at={s.start} nodes={[
 *     { id: "pc1", x: 0.1, y: 0.3, icon: <Laptop line /> }, { id: "srv", x: 0.5, y: 0.5, icon: <ServerRack line />, label: "SERVER" }, …
 *   ]} links={[["pc1", "srv"], …]} infect={{ from: "pc1", at: cue(s, "infected") }} />
 */
export const NetGraph: React.FC<{
  x: number; y: number; w: number; h: number; nodes: GraphNode[]; links: [string, string][];
  at?: number; until?: number; out?: ExitKind; size?: number; packets?: boolean;
  infect?: { from: string; at: number; step?: number }; flood?: { to: string; at: number }; cut?: { link: [string, string]; at: number };
  z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w: w0, h: h0, nodes, links, at = 0, until, out, size: sizeProp, packets = true, infect, flood, cut, z = 16, free }) => {
  const [w, h] = useFitW(w0, h0);
  const clk = useClock();
  const { t } = clk;
  const th = useTheme();
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const size = sizeProp ?? Math.min(w, h) * 0.28;
  const pos = layout(nodes, w, h);
  const ink = th.pageInk ?? th.ink;
  const RED = "#E8473B";
  // заражение: расстояние по связям от источника
  const dist: Record<string, number> = {};
  if (infect) {
    dist[infect.from] = 0;
    const q = [infect.from];
    while (q.length) {
      const a = q.shift()!;
      for (const [u, v] of links) for (const [p1, p2] of [[u, v], [v, u]]) if (p1 === a && dist[p2] == null) { dist[p2] = dist[a] + 1; q.push(p2); }
    }
  }
  const infAt = (id: string) => (infect && dist[id] != null ? infect.at + dist[id] * (infect.step ?? 0.35) : Infinity);
  for (const n of nodes) if (infAt(n.id) < Infinity) sfx(clk, "thump", infAt(n.id), 0.35);
  if (flood) sfx(clk, "impact_digital", flood.at + 1.1, 0.8);
  if (cut) sfx(clk, "cross1", cut.at, 0.48); // на 40% тише: «скрежет» громче остальных звуков
  const isCut = (a: string, b: string) => !!cut && t >= cut.at && ((cut.link[0] === a && cut.link[1] === b) || (cut.link[0] === b && cut.link[1] === a));
  const linkLayer = (
    <>
      {links.map(([a, b], i) => {
        const c = curve(pos[a], pos[b], 0.12 * (i % 2 ? 1 : -1));
        const k = clamp((t - at - 0.3 - i * 0.07) / 0.4, 0, 1);
        if (k <= 0) return null;
        const red = t >= Math.max(infAt(a), infAt(b));
        const broken = isCut(a, b);
        const dots = packets && k >= 1 && !broken ? [0, 0.5].map((ph) => {
          const red2 = t >= Math.min(infAt(a), infAt(b)) + 0.1;
          const u = ((t * 0.55 + ph + i * 0.13) % 1);
          const [px, py] = c.at(u);
          return <circle key={ph} cx={px} cy={py} r={9} fill={red2 ? RED : "#FFFFFF"} stroke={th.ink} strokeWidth={3} />;
        }) : null;
        return (
          <g key={i}>
            <path d={c.d} fill="none" stroke={th.ink} strokeWidth={11} strokeLinecap="round" opacity={broken ? 0.25 : 0.55} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
            {broken
              ? <path d={c.d} fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" strokeDasharray="14 12" opacity={0.6} />
              : <path d={c.d} fill="none" stroke={red ? RED : ink} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />}
            {broken ? <g transform={`translate(${c.mid[0]} ${c.mid[1]})`} stroke={RED} strokeWidth={9} strokeLinecap="round"><path d="M-22 -22 L22 22 M22 -22 L-22 22" /></g> : null}
            {dots}
          </g>
        );
      })}
      {flood ? nodes.filter((n) => n.id !== flood.to).flatMap((n, i) => [0, 1, 2, 3].map((j) => {
        const u = clamp((t - flood.at - j * 0.18 - i * 0.05) / 0.7, 0, 1);
        if (u <= 0 || u >= 1) return null;
        const c = curve(pos[n.id], pos[flood.to], 0.1);
        const [px, py] = c.at(Easing.in(Easing.quad)(u));
        return <circle key={`f${i}-${j}`} cx={px} cy={py} r={11} fill={RED} stroke={th.ink} strokeWidth={3} />;
      })) : null}
    </>
  );
  const tint = (id: string) => (t >= infAt(id) ? RED : flood && id === flood.to && t >= flood.at + 1.1 ? RED : null);
  const shake = (id: string) => (flood && id === flood.to && t >= flood.at + 0.6 && t < flood.at + 2 ? Math.sin(t * 70) * 10 : 0);
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} z={z} free from="cut">
      <Frame w={w} h={h} nodes={nodes} pos={pos} size={size} at={at} nodeTint={tint} shake={shake} linkLayer={linkLayer}>{null}</Frame>
    </Item>
  );
};

// ───────────────────────── ПОТОК ДЕНЕГ (финансы) ─────────────────────────

/**
 * Деньги между участниками: монеты едут по связям, толщина связи — сумма amount (1–5), у связи — подпись label.
 * Каждый поток включается в своё время t (по умолчанию — вслед за появлением).
 *   <MoneyFlow x={W*0.5} y={H*0.45} w={W*0.8} h={H*0.6} at={s.start} nodes={[
 *     { id: "fed", x: 0.12, y: 0.5, icon: <Bank text="CB" />, label: "FED" }, { id: "banks", x: 0.5, y: 0.3, icon: <Bank />, label: "BANKS" }, …
 *   ]} flows={[{ from: "fed", to: "banks", amount: 4, label: "$4T", t: cue(s, "printed") }, …]} />
 */
export const MoneyFlow: React.FC<{
  x: number; y: number; w: number; h: number; nodes: GraphNode[]; flows: { from: string; to: string; amount?: number; label?: string; t?: number }[];
  at?: number; until?: number; out?: ExitKind; size?: number; coin?: string; z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w: w0, h: h0, nodes, flows, at = 0, until, out, size: sizeProp, coin = "$", z = 16, free }) => {
  const [w, h] = useFitW(w0, h0);
  const clk = useClock();
  const { t } = clk;
  const th = useTheme();
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const size = sizeProp ?? Math.min(w, h) * 0.28;
  const pos = layout(nodes, w, h);
  const GOLD = "#E8B93A", GREEN = "#2E6B4A";
  const starts = flows.map((f, i) => f.t ?? at + 0.6 + i * 0.4);
  starts.forEach((s0) => { for (let j = 0; j < 3; j++) sfx(clk, "plop", s0 + 0.5 + j * 0.45, 0.35); });
  const linkLayer = (
    <>
      {flows.map((f, i) => {
        const c = curve(pos[f.from], pos[f.to], 0.14 * (i % 2 ? 1 : -1));
        const k = clamp((t - starts[i]) / 0.5, 0, 1);
        if (k <= 0) return null;
        const amt = clamp(f.amount ?? 2, 1, 5);
        const sw = 6 + amt * 5;
        const n = 1 + Math.round(amt);
        const coins = k >= 1 ? Array.from({ length: n }, (_, j) => {
          const u = ((t - starts[i]) * 0.45 + j / n) % 1;
          const [px, py] = c.at(u);
          return (
            <g key={j} transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
              <circle r={18 + amt * 1.5} fill={GOLD} stroke={th.ink} strokeWidth={4} />
              <text y={8 + amt * 0.4} textAnchor="middle" fontFamily="'Arial Black',sans-serif" fontSize={22 + amt * 2} fill={th.ink}>{coin}</text>
            </g>
          );
        }) : null;
        // стрелка-наконечник у получателя
        const [ex, ey] = c.at(0.86), [fx, fy] = c.at(0.8);
        const ang = (Math.atan2(ey - fy, ex - fx) * 180) / Math.PI;
        // подпись суммы — сбоку от середины связи, по нормали (на вертикальной связи не налезает на значки)
        const [ax, ay] = pos[f.from], [bx, by] = pos[f.to], len = Math.hypot(bx - ax, by - ay) || 1;
        let nx = -(by - ay) / len, ny = (bx - ax) / len;
        if (ny > 0) { nx = -nx; ny = -ny; } // наружу — вверх
        const half = f.label ? f.label.length * 15 + 22 : 0; // полуширина таблички
        const off = sw + 40 + Math.abs(nx) * half;
        const lx = clamp(c.mid[0] + nx * off, half, w - half), ly = c.mid[1] + ny * off; // табличка не выходит за коробку
        return (
          <g key={i}>
            <path d={c.d} fill="none" stroke={th.ink} strokeWidth={sw + 8} strokeLinecap="round" opacity={0.75} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
            <path d={c.d} fill="none" stroke={GREEN} strokeWidth={sw} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
            {k >= 1 ? <path d="M-18 -16 L12 0 L-18 16 Z" fill={GREEN} stroke={th.ink} strokeWidth={4} strokeLinejoin="round" transform={`translate(${ex} ${ey}) rotate(${ang}) scale(${1 + amt * 0.12})`} /> : null}
            {coins}
            {f.label && k >= 1 ? (
              <g transform={`translate(${lx.toFixed(1)} ${ly.toFixed(1)})`}>
                <rect x={-f.label.length * 15 - 22} y={-34} width={f.label.length * 30 + 44} height={60} rx={8} fill="#FBF7EA" stroke={th.ink} strokeWidth={4} />
                <text y={10} textAnchor="middle" fontFamily={th.fontDisplay} fontWeight={700} fontSize={42} fill={th.ink}>{f.label}</text>
              </g>
            ) : null}
          </g>
        );
      })}
    </>
  );
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} z={z} free from="cut">
      <Frame w={w} h={h} nodes={nodes} pos={pos} size={size} at={at} linkLayer={linkLayer}>{null}</Frame>
    </Item>
  );
};
