/**
 * ЖИВОЙ ГРАФИК ПО ДАННЫМ на листе миллиметровки (обе ниши):
 *
 *   import { PaperChart, chartPt } from "../src/kit/chart";
 *
 * Линия прорисовывается за dur, точки-события выскакивают на своих словах (с подписью), в конце — бирка с последним
 * значением. kind: "line" — линия · "area" — линия с заливкой · "candles" — биржевые свечи (из data или ohlc).
 * Лист сам берёт оформление ниши: гроссбух — кремовая миллиметровка, синька — калька с тёмно-синими линиями.
 * chartPt(chart, i) → [x, y] точки i в единицах кадра: для MarkerCircle, Route и полёта камеры CamPath вдоль линии.
 */
import React from "react";
import { Easing } from "remotion";
import { Item, LEDGER, measureText, useClock, useSafeBox, useTheme, type ExitKind } from "./index";
import { sfx } from "./sfx";

import { clamp } from "./core/theme";

export type ChartEvent = { i: number; t: number; text?: string; color?: string };
export type ChartProps = {
  x: number; y: number; w: number; h: number;
  /** значения по порядку (годы, месяцы) */
  data: number[];
  /** подписи по оси X (по одной на точку; показываются первая, последняя и несколько между) */
  labels?: string[];
  kind?: "line" | "area" | "candles";
  /** свечи явно: [открытие, максимум, минимум, закрытие]; без них свечи строятся из data */
  ohlc?: [number, number, number, number][];
  /** логарифмическая шкала (рост в разы: биткоин, вычисления, долг) */
  log?: boolean;
  at?: number; dur?: number; until?: number; out?: ExitKind;
  /** события на линии: точка i выскакивает в момент t с подписью */
  events?: ChartEvent[];
  prefix?: string; suffix?: string;
  /** цвет линии; по умолчанию рост — зелёный, падение — красный (по первой и последней точке) */
  color?: string;
  /** заголовок листа ("US CPI, %", "BTC, $") */
  title?: string;
  rot?: number; z?: number; free?: boolean;
};

/** Внутренняя геометрия: поля листа, масштаб значений. */
const geom = (p: Pick<ChartProps, "w" | "h" | "data" | "log" | "ohlc" | "kind" | "title">) => {
  const padL = Math.max(110, p.w * 0.1), padR = Math.max(150, p.w * 0.12), padT = p.title ? Math.max(90, p.h * 0.15) : Math.max(40, p.h * 0.07), padB = Math.max(70, p.h * 0.13);
  const vals = p.kind === "candles" && p.ohlc ? p.ohlc.flatMap((c) => [c[1], c[2]]) : p.data;
  const f = (v: number) => (p.log ? Math.log10(Math.max(1e-9, v)) : v);
  let lo = Math.min(...vals.map(f)), hi = Math.max(...vals.map(f));
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const m = (hi - lo) * 0.08;
  lo -= m; hi += m;
  const n = Math.max(1, (p.kind === "candles" && p.ohlc ? p.ohlc.length : p.data.length) - 1);
  const px = (i: number) => padL + ((p.w - padL - padR) * i) / n;
  const py = (v: number) => padT + (p.h - padT - padB) * (1 - (f(v) - lo) / (hi - lo));
  return { padL, padR, padT, padB, lo, hi, px, py, n, unf: (u: number) => (p.log ? 10 ** u : u) };
};

/** Точка i графика в единицах кадра (центр листа x, y; без поворота листа). */
export const chartPt = (c: Pick<ChartProps, "x" | "y" | "w" | "h" | "data" | "log" | "ohlc" | "kind" | "title">, i: number): [number, number] => {
  const g = geom(c);
  const v = c.kind === "candles" && c.ohlc ? c.ohlc[clamp(Math.round(i), 0, c.ohlc.length - 1)][3] : c.data[clamp(Math.round(i), 0, c.data.length - 1)];
  return [c.x - c.w / 2 + g.px(i), c.y - c.h / 2 + g.py(v)];
};

const fmt = (v: number, prefix = "", suffix = "") => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e4 ? `${Math.round(v / 1e3)}K` : a >= 100 ? `${Math.round(v)}` : `${+v.toFixed(a >= 10 ? 1 : 2)}`;
  return `${prefix}${s}${suffix}`;
};

export const PaperChart: React.FC<ChartProps> = (p) => {
  const { x: x0, y: y0, w, h, data, labels, kind = "line", log, at = 0, dur = 1.6, until, out, events = [], prefix = "", suffix = "", title, rot = -1, z = 18, free } = p;
  const clk = useClock();
  const { t } = clk;
  const th = useTheme();
  sfx(clk, `marker:${Math.min(2, dur).toFixed(2)}`, at + 0.2, 0.4);
  for (const e of events) sfx(clk, "pop", e.t, 0.6);
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const g = geom(p);
  const tech = th.pageInk === "#FFFFFF"; // синька: лист-калька
  const paper = tech ? { bg: "#DCE9F7", grid: "rgba(22,59,108,0.20)", grid2: "rgba(22,59,108,0.08)", ink: "#163B6C" } : { bg: "#FBF7EA", grid: "rgba(46,107,74,0.28)", grid2: "rgba(46,107,74,0.10)", ink: "#1E2A24" };
  const up = data[data.length - 1] >= data[0];
  const lineColor = p.color ?? (up ? (tech ? "#2E8B57" : LEDGER.green) : (tech ? "#D9473B" : LEDGER.red));
  const k = Easing.inOut(Easing.cubic)(clamp((t - at - 0.2) / dur, 0, 1));
  const fs = Math.max(34, Math.min(46, h * 0.07));
  const font = th.fontDisplay;
  // линия по точкам
  const pts = data.map((v, i) => [g.px(i), g.py(v)] as [number, number]);
  const path = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const base = h - g.padB;
  const area = `${path} L${pts[pts.length - 1][0].toFixed(1)} ${base} L${pts[0][0].toFixed(1)} ${base} Z`;
  const reachX = g.padL + (w - g.padL - g.padR) * k; // докуда дошла линия
  // свечи: из ohlc или из data (открытие = прошлое значение, тени — небольшой разброс)
  const candles = kind === "candles" ? (p.ohlc ?? data.map((v, i) => {
    // тени — доля от самих цен (а не от скачка), чтобы низ свечи не уходил под ось
    const o = i ? data[i - 1] : v, c = v, top = Math.max(o, c), bot = Math.min(o, c);
    return [o, top * 1.06, bot * (bot > 0 ? 0.92 : 1.08), c] as [number, number, number, number];
  })) : [];
  const cw = Math.min(46, ((w - g.padL - g.padR) / Math.max(1, candles.length)) * 0.6);
  // ось Y: круглые значения — степени 10 на лог-шкале, «красивый» шаг (1, 2, 5 × 10ⁿ) на обычной
  const yt: number[] = [];
  if (log) {
    for (let e = Math.ceil(g.lo); e <= Math.floor(g.hi); e++) yt.push(e);
  } else {
    const raw = (g.hi - g.lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? raw;
    for (let v = Math.ceil(g.lo / st) * st; v <= g.hi; v += st) yt.push(+v.toFixed(10));
  }
  // ось X: первая, последняя и до 3 между
  const xl = labels ? labels.map((s, i) => ({ s, i })).filter(({ i }, _, a) => a.length <= 5 || i === 0 || i === a.length - 1 || i % Math.ceil(a.length / 4) === 0) : [];
  const last = pts[pts.length - 1];
  const tagOn = clamp((t - at - 0.2 - dur) / 0.3, 0, 1);
  const tagText = fmt(data[data.length - 1], prefix, suffix);
  const tagW = measureText(tagText, font, 700, fs * 1.1) + fs * 0.9;
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} rot={rot} z={z} free>
      <div style={{ position: "absolute", inset: 0, background: paper.bg, border: "7px solid #FBF8F0", boxShadow: "0 12px 26px rgba(20,15,10,0.32)",
        backgroundImage: `linear-gradient(${paper.grid} 2px, transparent 2px), linear-gradient(90deg, ${paper.grid} 2px, transparent 2px), linear-gradient(${paper.grid2} 1px, transparent 1px), linear-gradient(90deg, ${paper.grid2} 1px, transparent 1px)`,
        backgroundSize: "100px 100px, 100px 100px, 20px 20px, 20px 20px" }} />
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <defs>
          <clipPath id={`reach-${at}-${x0}`}><rect x={0} y={0} width={reachX} height={h} /></clipPath>
        </defs>
        {title ? <text x={g.padL} y={g.padT * 0.62} fontFamily={font} fontWeight={700} fontSize={fs * 1.2} fill={paper.ink}>{title}</text> : null}
        <path d={`M${g.padL} ${g.padT * 0.9} V${base} H${w - g.padR * 0.6}`} fill="none" stroke={paper.ink} strokeWidth={4} strokeLinecap="round" />
        {yt.map((u, j) => (
          <text key={j} x={g.padL - 14} y={g.py(g.unf(u)) + fs * 0.35} textAnchor="end" fontFamily={font} fontWeight={700} fontSize={fs * 0.8} fill={paper.ink} opacity={0.75}>{fmt(g.unf(u), prefix, suffix)}</text>
        ))}
        {xl.map(({ s, i }) => (
          <text key={i} x={g.px(i)} y={base + fs * 1.15} textAnchor="middle" fontFamily={font} fontWeight={700} fontSize={fs * 0.8} fill={paper.ink} opacity={0.8}>{s}</text>
        ))}
        <g clipPath={`url(#reach-${at}-${x0})`}>
          {kind === "area" ? <path d={area} fill={lineColor} opacity={0.22} /> : null}
          {kind === "candles"
            ? candles.map(([o, hi, lo, c], i) => {
              const cx = g.px(i), upC = c >= o, col = upC ? (tech ? "#2E8B57" : LEDGER.green) : (tech ? "#D9473B" : LEDGER.red);
              return (
                <g key={i}>
                  <path d={`M${cx} ${g.py(hi)} V${g.py(lo)}`} stroke={paper.ink} strokeWidth={3} />
                  <rect x={cx - cw / 2} y={Math.min(g.py(o), g.py(c))} width={cw} height={Math.max(3, Math.abs(g.py(o) - g.py(c)))} fill={col} stroke={paper.ink} strokeWidth={3} />
                </g>
              );
            })
            : <>
              <path d={path} fill="none" stroke={paper.ink} strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
              <path d={path} fill="none" stroke={lineColor} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
            </>}
        </g>
        {events.map((e, j) => {
          const a = Easing.out(Easing.back(2))(clamp((t - e.t) / 0.3, 0, 1));
          if (a <= 0) return null;
          const [ex, ey] = pts[clamp(Math.round(e.i), 0, pts.length - 1)];
          const col = e.color ?? th.accent;
          const above = ey > g.padT + (base - g.padT) * 0.35;
          const ty = above ? ey - fs * 1.6 : ey + fs * 2.1;
          return (
            <g key={j} opacity={Math.min(1, a)}>
              <circle cx={ex} cy={ey} r={15 * a} fill={col} stroke={paper.ink} strokeWidth={4} />
              {e.text ? (
                <>
                  <path d={`M${ex} ${ey + (above ? -18 : 18)} L${ex} ${ty + (above ? fs * 0.3 : -fs * 1.1)}`} stroke={paper.ink} strokeWidth={3} strokeDasharray="6 6" />
                  <text x={clamp(ex, g.padL + 120, w - 120)} y={ty} textAnchor="middle" fontFamily={font} fontWeight={700} fontSize={fs} fill={paper.ink}
                    stroke={paper.bg} strokeWidth={8} paintOrder="stroke">{e.text}</text>
                </>
              ) : null}
            </g>
          );
        })}
        {tagOn > 0 && kind !== "candles" ? (
          <g transform={`translate(${last[0] + 18} ${last[1] - fs * 0.75}) scale(${Easing.out(Easing.back(1.8))(tagOn).toFixed(3)})`}>
            <rect x={0} y={0} width={tagW} height={fs * 1.5} rx={8} fill={lineColor} stroke={paper.ink} strokeWidth={4} />
            <text x={tagW / 2} y={fs * 1.08} textAnchor="middle" fontFamily={font} fontWeight={700} fontSize={fs * 1.1} fill="#FFFFFF">{tagText}</text>
          </g>
        ) : null}
      </svg>
    </Item>
  );
};
