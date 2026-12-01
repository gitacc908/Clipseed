/**
 * ИИ И ЖЕЛЕЗО (ниша «технологии», подходит и бумаге):
 *
 *   import { NeuralNet, Circuit } from "../src/kit/ai";
 *
 *   NeuralNet — слои нейронов: волна активации бежит слева направо, сильный путь подсвечивается, на выходе — ответ;
 *               train — «обучение»: толщина связей перестраивается
 *   Circuit   — плата: дорожки прорисовываются от краёв к чипу, по ним бежит ток; большая плата — мир для нырка камерой в чип
 *
 * На синьке всё рисуется калькой (светло-голубые узлы, тёмно-синие линии), подсветка — жёлтым акцентом темы.
 */
import React from "react";
import { Easing, random } from "remotion";
import { CutOut, Item, measureText, useClock, useFitW, useSafeBox, useTheme, type ExitKind } from "./index";
import { Chip } from "./icons";
import { sfx } from "./sfx";

import { clamp } from "./core/theme";

/** Цвета по теме: калька на синьке, бумага на остальных. */
const usePal = () => {
  const th = useTheme();
  const tech = th.pageInk === "#FFFFFF";
  return {
    node: tech ? "#DCE9F7" : th.card, line: tech ? "#DCE9F7" : th.ink, ink: tech ? "#163B6C" : th.ink,
    lit: th.accent, text: th.pageInk ?? th.ink, font: th.fontDisplay, tech,
  };
};

// ───────────────────────── НЕЙРОСЕТЬ ─────────────────────────

/**
 * Нейросеть: слои нейронов, связи между соседними слоями. В каждый момент из pulse по сети бежит волна (0.9 с):
 * связи и нейроны загораются, сильный путь — толще; в конце волны справа загорается ответ output.
 *   <NeuralNet x={W*0.5} y={H*0.45} w={W*0.7} h={H*0.6} layers={[3, 5, 5, 2]} at={s.start}
 *     input={<Envelope />} output="SPAM 97%" pulse={[cue(s, "reads")]} />
 * input — что подаётся на вход (иконка кита, слева); train={{ at, dur }} — веса перестраиваются (толщина связей меняется).
 */
export const NeuralNet: React.FC<{
  x: number; y: number; w: number; h: number; layers?: number[]; at?: number; until?: number; out?: ExitKind;
  input?: React.ReactNode; output?: string; pulse?: number[]; train?: { at: number; dur?: number }; seed?: string; z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w: w0, h: h0, layers = [3, 5, 5, 2], at = 0, until, out, input, output, pulse, train, seed = "nn", z = 16, free }) => {
  const [w, h] = useFitW(w0, h0);
  const clk = useClock();
  const { t } = clk;
  const pal = usePal();
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  const pulses = pulse ?? [at + 1.2];
  for (const p of pulses) { sfx(clk, "whoosh_soft", p, 0.5); for (let i = 0; i < layers.length; i++) sfx(clk, "blip", p + (i / (layers.length - 1)) * 0.9, 0.45); }
  if (output) for (const p of pulses) sfx(clk, "done", p + 0.95, 0.7);
  // раскладка: вход слева (если есть), слои по ширине, ответ справа
  const inW = input ? Math.min(h * 0.4, w * 0.18) : 0;
  const outW = output ? Math.max(260, measureText(output, pal.font, 700, 54) + 60) : 0;
  const left = inW ? inW + 70 : 40, right = w - (outW ? outW + 70 : 40);
  const lx = (i: number) => left + ((right - left) * i) / Math.max(1, layers.length - 1);
  const ny = (i: number, j: number) => { const n = layers[i]; const span = h * Math.min(0.85, 0.16 * (n + 1)); return h / 2 - span / 2 + (span * (j + 0.5)) / n; };
  const r = Math.max(18, Math.min(34, h * 0.045));
  // веса: стабильные (seed), при обучении плавно переходят к новым
  const tr = train ? Easing.inOut(Easing.cubic)(clamp((t - train.at) / (train.dur ?? 2), 0, 1)) : 0;
  const wgt = (i: number, a: number, b: number) => {
    const w0 = random(`${seed}-w-${i}-${a}-${b}`), w1 = random(`${seed}-w2-${i}-${a}-${b}`);
    return w0 + (w1 - w0) * tr;
  };
  // сильный путь: из каждого слоя — нейрон с наибольшим весом к следующему
  const strong: number[] = [];
  for (let i = 0; i < layers.length; i++) {
    if (i === 0) { strong.push(Math.floor(layers[0] / 2)); continue; }
    let best = 0, bw = -1;
    for (let b = 0; b < layers[i]; b++) { const v = wgt(i - 1, strong[i - 1], b); if (v > bw) { bw = v; best = b; } }
    strong.push(best);
  }
  // фронт волны: доля ширины 0..1 (последняя начавшаяся волна)
  const live = pulses.filter((p) => t >= p).pop();
  const front = live != null ? clamp((t - live) / 0.9, 0, 1.2) : -1;
  const fade = live != null ? 1 - clamp((t - live - 1.6) / 0.6, 0, 1) : 0;
  const appear = (i: number) => clamp((t - at - 0.15 - i * 0.12) / 0.35, 0, 1);
  const links: React.ReactNode[] = [];
  for (let i = 0; i < layers.length - 1; i++) for (let a = 0; a < layers[i]; a++) for (let b = 0; b < layers[i + 1]; b++) {
    const k = appear(i + 1);
    if (k <= 0) continue;
    const v = wgt(i, a, b);
    const onPath = strong[i] === a && strong[i + 1] === b;
    const reached = front >= (i + 0.5) / (layers.length - 1);
    const lit = reached && fade > 0;
    links.push(<line key={`${i}-${a}-${b}`} x1={lx(i)} y1={ny(i, a)} x2={lx(i + 1)} y2={ny(i + 1, b)}
      stroke={lit && onPath ? pal.lit : pal.line} strokeWidth={(lit && onPath ? 9 : 1.5 + v * 5) * 1} strokeLinecap="round"
      opacity={k * (lit ? (onPath ? 1 : 0.55 + 0.3 * v) : 0.25 + 0.45 * v)} />);
  }
  const nodes: React.ReactNode[] = [];
  layers.forEach((n, i) => {
    for (let j = 0; j < n; j++) {
      const k = Easing.out(Easing.back(1.8))(appear(i));
      if (k <= 0) continue;
      const reached = front >= i / (layers.length - 1) && fade > 0;
      const hot = reached && strong[i] === j;
      nodes.push(<circle key={`n${i}-${j}`} cx={lx(i)} cy={ny(i, j)} r={r * k * (hot ? 1.25 : 1)} fill={hot ? pal.lit : pal.node}
        stroke={pal.ink} strokeWidth={5} opacity={reached || !live ? 1 : 0.9} />);
      if (reached && !hot) nodes.push(<circle key={`g${i}-${j}`} cx={lx(i)} cy={ny(i, j)} r={r * 0.45} fill={pal.lit} opacity={0.7 * fade} />);
    }
  });
  // ответ загорается в конце первой волны и остаётся; каждая новая волна снова «щёлкает» им
  const lastAns = output && pulses.some((p) => t >= p + 0.9);
  const pop = live != null ? Easing.out(Easing.back(2.2))(clamp((t - live - 0.9) / 0.25, 0, 1)) : 1;
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} z={z} free from="cut">
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {input ? <path d={`M${inW + 10} ${h / 2} H${lx(0) - r - 10}`} stroke={pal.line} strokeWidth={6} strokeDasharray="12 10" opacity={appear(0)} /> : null}
        {links}
        {nodes}
        {output ? <path d={`M${lx(layers.length - 1) + r + 10} ${ny(layers.length - 1, strong[layers.length - 1])} L${right + 50} ${h / 2}`} stroke={lastAns ? pal.lit : pal.line} strokeWidth={6} opacity={appear(layers.length - 1)} /> : null}
      </svg>
      {input ? <CutOut x={inW / 2} y={h / 2} w={inW} h={inW} at={at + 0.1} free z={3}>{input}</CutOut> : null}
      {output && lastAns ? (
        <div style={{ position: "absolute", left: right + 60, top: h / 2 - 46, width: outW, height: 92, display: "flex", alignItems: "center", justifyContent: "center",
          background: pal.lit, border: `6px solid ${pal.ink}`, borderRadius: 12, fontFamily: pal.font, fontWeight: 700, fontSize: 54, color: "#14161A",
          transform: `scale(${(0.7 + 0.3 * pop).toFixed(3)})`, boxShadow: "4px 8px 12px rgba(0,0,0,0.3)", whiteSpace: "nowrap" }}>{output}</div>
      ) : null}
    </Item>
  );
};

// ───────────────────────── ПЛАТА ─────────────────────────

type Seg = [number, number][];
/** Дорожки от краёв к ножкам чипа: от ножки — наружу, поворот вдоль, снова наружу до края. Стабильно по seed. */
const traces = (w: number, h: number, cs: number, n: number, seed: string): Seg[] => {
  const cx = w / 2, cy = h / 2, out: Seg[] = [];
  const perSide = Math.max(2, Math.round(n / 4));
  for (let s = 0; s < 4; s++) for (let k = 0; k < perSide; k++) {
    const u = (k + 1) / (perSide + 1) - 0.5; // положение ножки вдоль стороны
    const r1 = random(`${seed}-a-${s}-${k}`), r2 = random(`${seed}-b-${s}-${k}`);
    const d1 = 60 + r1 * 160, d2 = (r2 - 0.5) * 500;
    let pts: Seg;
    if (s === 0 || s === 2) { // верх / низ
      const dir = s === 0 ? -1 : 1, px = cx + u * cs * 0.9, py = cy + dir * cs / 2;
      const y1 = py + dir * d1, x2 = clamp(px + d2, 40, w - 40);
      pts = [[px, py], [px, y1], [x2, y1], [x2, dir < 0 ? 0 : h]];
    } else { // право / лево
      const dir = s === 1 ? 1 : -1, py = cy + u * cs * 0.9, px = cx + dir * cs / 2;
      const x1 = px + dir * d1, y2 = clamp(py + d2, 40, h - 40);
      pts = [[px, py], [x1, py], [x1, y2], [dir > 0 ? w : 0, y2]];
    }
    out.push(pts.reverse() as Seg); // от края к чипу — так бежит ток
  }
  return out;
};
const segLen = (s: Seg) => s.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0);
const along = (s: Seg, u: number): [number, number] => {
  let d = clamp(u, 0, 1) * segLen(s);
  for (let i = 1; i < s.length; i++) {
    const l = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
    if (d <= l) { const k = l ? d / l : 0; return [s[i - 1][0] + (s[i][0] - s[i - 1][0]) * k, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * k]; }
    d -= l;
  }
  return s[s.length - 1];
};

/**
 * Плата: от краёв к чипу в центре прорисовываются дорожки с контактными площадками; с момента power по ним бежит ток
 * и чип подсвечивается. Большая плата (w: W * 2) внутри CamPath — мир для нырка: камера летит к чипу, zoom 4–6,
 * следующий Shot transition="zoom". chip — надпись на чипе ("AI", "GPU"); board — настоящая зелёная плата вместо чертежа.
 *   <Circuit x={W*0.5} y={H*0.45} w={W*0.9} h={H*0.7} at={s.start} power={cue(s, "power")} chip="AI" />
 */
export const Circuit: React.FC<{
  x: number; y: number; w: number; h: number; at?: number; until?: number; out?: ExitKind; power?: number; chip?: string;
  traces?: number; board?: boolean; seed?: string; z?: number; free?: boolean;
}> = ({ x: x0, y: y0, w, h, at = 0, until, out, power, chip = "AI", traces: count = 16, board = false, seed = "pcb", z = 14, free }) => {
  const clk = useClock();
  const { t } = clk;
  const pal = usePal();
  const [x, y] = useSafeBox(x0, y0, w, h, free);
  sfx(clk, "marker:1.20", at + 0.1, 0.4);
  if (power != null) sfx(clk, "beep_ok", power + 0.2, 0.7);
  const cs = Math.min(w, h) * 0.3;
  const segs = traces(w, h, cs, count, seed);
  const lineC = board ? "#C9A24A" : pal.line;
  const litC = board ? "#FFD84D" : pal.lit; // на зелёной плате ток — золотой
  const draw = (i: number) => Easing.out(Easing.cubic)(clamp((t - at - 0.1 - i * 0.04) / 0.9, 0, 1));
  const on = power != null && t >= power;
  return (
    <Item x={x} y={y} w={w} h={h} at={at} until={until} out={out} z={z} free from="cut">
      {board ? <div style={{ position: "absolute", inset: 0, background: "#1F5E3A", border: "8px solid #FBF8F0", borderRadius: 18, boxShadow: "0 14px 30px rgba(0,0,0,0.35)" }} /> : null}
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {segs.map((s, i) => {
          const d = s.map((p, j) => `${j ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
          const k = draw(i);
          if (k <= 0) return null;
          const [ex, ey] = s[0];
          const pulses = on ? [0, 0.5].map((ph) => {
            const u = ((t - (power as number)) * 0.7 + ph + random(`${seed}-ph-${i}`)) % 1;
            const [px, py] = along(s, u);
            return <circle key={ph} cx={px} cy={py} r={10} fill={litC} stroke={pal.ink} strokeWidth={3} />;
          }) : null;
          return (
            <g key={i}>
              <path d={d} fill="none" stroke={board ? "#0E2F1C" : pal.ink} strokeWidth={13} strokeLinejoin="round" opacity={board ? 0.6 : 0.35} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
              <path d={d} fill="none" stroke={on ? litC : lineC} strokeWidth={6} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} opacity={on ? 0.95 : 1} />
              <circle cx={ex} cy={ey} r={13 * k} fill={board ? "#E8C46A" : pal.node} stroke={board ? "#0E2F1C" : pal.ink} strokeWidth={4} />
              {pulses}
            </g>
          );
        })}
      </svg>
      {on ? <div style={{ position: "absolute", left: w / 2 - cs * 0.62, top: h / 2 - cs * 0.62, width: cs * 1.24, height: cs * 1.24, borderRadius: cs * 0.18, zIndex: 3,
        background: litC, opacity: 0.35 + 0.15 * Math.sin(t * 8), filter: "blur(18px)" }} /> : null}
      <CutOut x={w / 2} y={h / 2} w={cs} h={cs} at={at + 0.5} free z={4}>
        <Chip line={pal.tech && !board} text={chip} />
      </CutOut>
    </Item>
  );
};
