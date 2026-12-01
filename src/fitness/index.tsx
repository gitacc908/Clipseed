// «Фитнес» (личная ниша): кадры Blender фоном + заголовок, выноски к мышцам, таймер удержания, цифры-факты,
// наезды и субтитры; звуки — метками [SFX] (src/kit/sfx.ts). Сцену собирает сервер (server/fitness.js → Scene.tsx задачи).
import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Captions } from "../kit/core/captions";
import { textTag } from "../kit/core/hooks";
import { sfx } from "../kit/sfx";
import type { BaseProps } from "../types";

export type FitnessData = {
  frames: number;
  titles: { from: number; to: number; text: string }[];
  // track — сглаженный путь мышцы на экране (доли кадра) с кадра start; одна сторона мышцы на всю выноску
  labels: { muscle: string; from: number; to: number; text: string; color: string; start: number; track: [number, number][]; dim?: boolean }[];
  pops?: { at: number; text: string }[];
  punches?: number[];
  timers?: { from: number; to: number }[];
  cuts?: { at: number; cut: boolean }[];
};

const FONT = "Impact, 'Arial Black', 'Arial Narrow Bold', sans-serif";
const ACCENT = "#ffe14a";
const OUTLINE = (px: number) => `0 0 ${px}px rgba(0,0,0,0.9), 0 ${px / 2}px ${px}px rgba(0,0,0,0.8)`;
const clampI = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const out = (t: number, to: number, d = 0.25) => interpolate(t, [to - d, to], [1, 0], clampI);
/** Выскакивание: 0 → 1.12 → 1 за d секунд. */
const popScale = (s: number, d = 0.35) => interpolate(s, [0, d * 0.6, d], [0, 1.12, 1], { ...clampI, easing: Easing.out(Easing.quad) });

const Label: React.FC<{ l: FitnessData["labels"][number]; t: number; frame: number; W: number; H: number; slot: number }> = ({ l, t, frame, W, H, slot }) => {
  const p = l.track[Math.max(0, Math.min(l.track.length - 1, frame - l.start))];
  const left = l.track[0][0] < 0.5; // сторона подписи выбрана один раз — не перескакивает
  const ax = p[0] * W, ay = p[1] * H;
  const size = 64;
  const lx = left ? Math.max(W * 0.05, ax - W * 0.3) : Math.min(W * 0.95, ax + W * 0.3);
  const ly = Math.max(H * 0.25, ay - H * 0.1 - slot * size * 1.5);
  const s = t - l.from;
  const dot = popScale(s, 0.25);
  const draw = interpolate(s, [0.1, 0.38], [0, 1], { ...clampI, easing: Easing.out(Easing.cubic) });
  const txt = popScale(s - 0.25, 0.3);
  const o = out(t, l.to) * (l.dim ? 0.6 : 1);
  const ex = lx + (ax - lx) * (1 - draw), ey = ly + size * 0.6 + (ay - ly - size * 0.6) * (1 - draw);
  return (
    <>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, opacity: o }}>
        {draw > 0 ? <line x1={ax} y1={ay} x2={ex} y2={ey} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" /> : null}
        <circle cx={ax} cy={ay} r={26 * dot} fill={l.color} opacity={0.35 * (1 - Math.min(1, s / 0.6))} />
        <circle cx={ax} cy={ay} r={13 * dot} fill={l.color} stroke="#ffffff" strokeWidth={4} />
      </svg>
      {txt > 0 ? (
        <div {...textTag(l.text)} style={{
          position: "absolute", top: ly - size * 0.5, left: left ? lx : undefined, right: left ? undefined : W - lx,
          transform: `scale(${txt})`, transformOrigin: left ? "left bottom" : "right bottom",
          fontFamily: FONT, fontSize: size, lineHeight: 1.1, color: "#ffffff", letterSpacing: 2, whiteSpace: "nowrap",
          textShadow: OUTLINE(10), borderBottom: `8px solid ${l.color}`, paddingBottom: 4, opacity: o,
        }}>{l.text}</div>
      ) : null}
    </>
  );
};

const Timer: React.FC<{ from: number; to: number; t: number; W: number; H: number }> = ({ from, to, t, W, H }) => {
  const left = Math.max(0, Math.ceil(to - t - 1e-6));
  const k = interpolate(t, [from, to], [1, 0], clampI);
  const o = interpolate(t, [from, from + 0.3], [0, 1], clampI) * out(t, to + 0.4, 0.4);
  const last = left <= 3 && left > 0;
  const beat = last ? 1 + 0.12 * Math.max(0, 1 - ((to - t) % 1) * 4) : 1;
  const text = `0:${String(left).padStart(2, "0")}`;
  return (
    <div style={{ position: "absolute", top: H * 0.15, left: W * 0.3, width: W * 0.4, textAlign: "center", opacity: o }}>
      <div {...textTag(text)} style={{ fontFamily: FONT, fontSize: 88, lineHeight: 1, color: last ? ACCENT : "#ffffff", textShadow: OUTLINE(12), transform: `scale(${beat})` }}>{text}</div>
      <div style={{ marginTop: 14, height: 14, borderRadius: 7, background: "rgba(255,255,255,0.25)", overflow: "hidden" }}>
        <div style={{ width: `${k * 100}%`, height: "100%", background: last ? ACCENT : "#ffffff" }} />
      </div>
    </div>
  );
};

export const FitnessScene: React.FC<BaseProps & { data: FitnessData }> = (p) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const clk = { frame, fps };
  const t = frame / fps;
  const d = p.data;
  const n = Math.min(d.frames, frame + 1);
  const title = d.titles.find((x) => t >= x.from && t < x.to);
  const labels = d.labels.filter((l) => t >= l.from && t < l.to);
  // звуки: склейка — вжух, переезд — мягкий вжух, выноска — щелчок, цифра — удар, смена заголовка — свист, последние секунды таймера — тик
  for (const c of d.cuts ?? []) sfx(clk, c.cut ? "whoosh" : "whoosh_soft", c.at, c.cut ? 0.55 : 0.4);
  for (const l of d.labels) sfx(clk, "pop", l.from, 0.7);
  for (const x of d.pops ?? []) sfx(clk, "impact_digital", x.at, 0.7);
  for (const x of d.titles) if (x.from > 0.2) sfx(clk, "swish", x.from, 0.6);
  for (const x of d.punches ?? []) sfx(clk, "thump", x, 0.6);
  for (const tm of d.timers ?? []) for (let s = 3; s >= 1; s--) sfx(clk, "tick", tm.to - s, 0.6);
  // наезд: на метке — резкий толчок 1 → 1.08 и обратно; на склейке — лёгкий
  let zoom = 1;
  for (const x of d.punches ?? []) zoom += interpolate(t - x, [0, 0.08, 0.6], [0, 0.08, 0], clampI);
  for (const c of d.cuts ?? []) if (c.cut) zoom += interpolate(t - c.at, [0, 0.35], [0.035, 0], clampI);
  const timer = (d.timers ?? []).find((x) => t >= x.from && t < x.to + 0.4);
  const pop = (d.pops ?? []).find((x) => t >= x.at && t < x.at + 1.4);
  const titleS = title ? popScale(t - title.from, 0.3) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000000", overflow: "hidden" }}>
      <Img src={staticFile(`fitness/frames/frame_${String(n).padStart(4, "0")}.png`)}
        style={{ position: "absolute", width: W, height: H, objectFit: "cover", transform: `scale(${zoom})`, transformOrigin: "50% 55%" }} />
      {title ? (
        <div {...textTag(title.text)} style={{
          position: "absolute", top: H * 0.06, left: W * 0.05, width: W * 0.9, textAlign: "center",
          fontFamily: FONT, fontSize: 100, lineHeight: 1.05, color: "#ffffff", letterSpacing: 3,
          textShadow: OUTLINE(14), transform: `scale(${titleS})`, opacity: out(t, title.to),
        }}>{title.text}</div>
      ) : null}
      {timer ? <Timer from={timer.from} to={timer.to} t={t} W={W} H={H} /> : null}
      {labels.map((l, i) => <Label key={l.muscle + l.from} l={l} t={t} frame={frame} W={W} H={H} slot={i} />)}
      {pop ? (
        <div {...textTag(pop.text)} style={{
          // ниже персонажа и выше субтитров: выноски живут в верхней половине кадра
          position: "absolute", top: H * 0.62, left: W * 0.05, width: W * 0.9, textAlign: "center",
          fontFamily: FONT, fontSize: 120, lineHeight: 1, color: ACCENT, letterSpacing: 2, textShadow: OUTLINE(16),
          transform: `scale(${popScale(t - pop.at, 0.3)}) rotate(-4deg)`, opacity: out(t, pop.at + 1.4, 0.3),
        }}>{pop.text}</div>
      ) : null}
      <Captions segments={p.segments} size={58} />
    </AbsoluteFill>
  );
};
