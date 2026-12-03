// Chronicle: 16:9 storybook-history renderer. A shot is a camera on a painted diorama set,
// with cut-out puppets standing in it, weather/light particles, labels and code-drawn inserts.
// Everything that moves is animated here, so a long video needs few generated images.
import React from "react";
import { AbsoluteFill, Img, interpolate, random, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";

export const W = 1920;
export const H = 1080;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = Easing.bezier(0.33, 0, 0.2, 1);
/** Overshoot pop 0 → 1 over d seconds. */
export const pop = (t: number, d = 0.35) => {
  const x = clamp01(t / d);
  return x === 1 ? 1 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
};

// ───────────── data ─────────────
export type Eye = { x: number; y: number; rx: number; ry: number }; // fractions of the pose image
export type Pose = { file: string; w: number; h: number; eyes?: Eye[]; skin?: string };
export type Cam = { x: number; y: number; zoom: number }; // centre in set px (1920×1080 space)
export type Actor = {
  pose: Pose;
  x: number; // feet centre, set px
  y: number; // feet line, set px
  height: number; // set px
  flip?: boolean;
  enter?: "pop" | "walk-left" | "walk-right" | "none";
  walk?: { from: number; to: number; dur: number }; // walk across, set px
  run?: boolean;
  react?: number; // seconds into the shot for a squash-and-stretch hop
  light?: string; // colour wash that matches the set lighting
  show?: [number, number]; // visible between these shot-relative seconds
};
export type Particles = "dust" | "embers" | "glints" | "sparkles" | "bubbles" | "snow" | "stars" | "rain";
export type Label = { text: string; at: number; x: number; y: number; side?: "left" | "right" }; // x,y: arrow tip, screen px
export type Shot = {
  start: number; // seconds
  end: number;
  set?: string; // background file
  from: Cam;
  to: Cam;
  blur?: number; // background defocus px (depth of field for medium/close shots)
  actors?: Actor[];
  particles?: Particles[];
  grade?: string; // full-frame colour wash (soft-light)
  shade?: { color: string; opacity: number }; // full-frame multiply: night, gloom
  timelapse?: number; // number of day→night cycles during the shot
  labels?: Label[];
  insert?: (t: number, dur: number) => React.ReactNode; // a code-drawn full-frame insert instead of a set
  shake?: number;
  whip?: boolean; // whip-pan blur in from the previous shot
};

// ───────────── camera + set ─────────────
const camAt = (s: Shot, t: number): Cam => {
  const k = ease(clamp01(t / Math.max(0.01, s.end - s.start)));
  return { x: s.from.x + (s.to.x - s.from.x) * k, y: s.from.y + (s.to.y - s.from.y) * k, zoom: s.from.zoom + (s.to.zoom - s.from.zoom) * k };
};

/** Lay out a 1920×1080 "world" under a camera. depth < 1 moves slower than the set (far), > 1 faster (near). */
const World: React.FC<{ cam: Cam; depth?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ cam, depth = 1, children, style }) => {
  const z = 1 + (cam.zoom - 1) * depth;
  const dx = (W / 2 - cam.x) * depth;
  const dy = (H / 2 - cam.y) * depth;
  return (
    <AbsoluteFill style={{ transform: `translate(${W / 2}px,${H / 2}px) scale(${z}) translate(${-W / 2 + dx}px,${-H / 2 + dy}px)`, transformOrigin: "0 0", ...style }}>
      {children}
    </AbsoluteFill>
  );
};

// ───────────── puppet ─────────────
const Puppet: React.FC<{ a: Actor; t: number; seed: number }> = ({ a, t, seed }) => {
  const { pose } = a;
  if (a.show && (t < a.show[0] || t >= a.show[1])) return null;
  if (a.show) t -= a.show[0];
  const h = a.height;
  const w = (pose.w / pose.h) * h;
  let x = a.x;
  let walking = false;
  if (a.walk) {
    const k = clamp01(t / a.walk.dur);
    x = a.walk.from + (a.walk.to - a.walk.from) * k;
    walking = k < 1;
  }
  const step = a.run ? 9 : 5.5; // steps per second
  const bob = walking ? Math.abs(Math.sin(t * Math.PI * step / 2)) * h * (a.run ? 0.05 : 0.03) : 0;
  const tilt = walking ? Math.sin(t * Math.PI * step / 2) * (a.run ? 4 : 2.5) + (a.run ? 6 : 0) : Math.sin(t * 1.3 + seed) * 0.9;
  const breathe = walking ? 1 : 1 + Math.sin(t * 2.1 + seed) * 0.012;
  let squash = 1;
  if (a.react != null && t >= a.react) {
    const r = t - a.react;
    squash = r < 0.12 ? 1 - r * 1.4 : 1 + Math.sin((r - 0.12) * 18) * Math.exp(-(r - 0.12) * 7) * 0.12;
  }
  const hop = a.react != null && t >= a.react + 0.1 ? Math.max(0, Math.sin(Math.min(1, (t - a.react - 0.1) / 0.32) * Math.PI)) * h * 0.12 : 0;
  const enter = a.enter === "pop" ? pop(t, 0.4) : 1;
  // Blink every 2.6–4.4 s, 0.16 s long.
  const period = 2.6 + random(`blink${seed}`) * 1.8;
  const ph = (t + random(`ph${seed}`) * period) % period;
  const lid = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: a.y - h, width: w, height: h }}>
      {/* contact shadow */}
      <div style={{ position: "absolute", left: w * 0.12, right: w * 0.12, bottom: -h * 0.02, height: h * 0.05, borderRadius: "50%",
        background: "radial-gradient(closest-side, rgba(20,12,8,0.45), rgba(20,12,8,0))", transform: `scaleX(${1 - hop / h})` }} />
      <div style={{ position: "absolute", inset: 0, transformOrigin: "50% 100%",
        transform: `translateY(${-bob - hop}px) rotate(${tilt}deg) scale(${(a.flip ? -1 : 1) * enter * (2 - squash) ** 0.5}, ${breathe * enter * squash})` }}>
        <Img src={staticFile(pose.file)} style={{ width: "100%", height: "100%", display: "block" }} />
        {a.light && <div style={{ position: "absolute", inset: 0, background: a.light, mixBlendMode: "soft-light",
          WebkitMaskImage: `url(${staticFile(pose.file)})`, WebkitMaskSize: "100% 100%" }} />}
        {lid > 0 && pose.eyes?.map((e, i) => (
          <div key={i} style={{ position: "absolute", left: (e.x - e.rx) * w, top: (e.y - e.ry) * h, width: e.rx * 2 * w, height: e.ry * 2 * h,
            borderRadius: "50%", overflow: "hidden" }}>
            <div style={{ width: "100%", height: `${lid * 104}%`, background: pose.skin ?? "#C49C77", borderBottom: `${Math.max(2, h * 0.004)}px solid rgba(40,25,15,0.8)` }} />
          </div>
        ))}
      </div>
    </div>
  );
};

// ───────────── particles ─────────────
const ParticleLayer: React.FC<{ kind: Particles; t: number; seed: number }> = ({ kind, t, seed }) => {
  const n = { dust: 46, embers: 40, glints: 34, sparkles: 26, bubbles: 30, snow: 120, stars: 70, rain: 140 }[kind];
  const out: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const r = (k: string) => random(`${kind}${seed}${i}${k}`);
    const life = kind === "bubbles" ? 2.4 + r("l") * 1.6 : 4 + r("l") * 5;
    const p = ((t + r("o") * life) % life) / life; // 0..1 through its life
    const fade = Math.sin(p * Math.PI);
    let x = r("x") * W, y = r("y") * H, s = 3 + r("s") * 5, bg = "", glow = "", op = fade;
    if (kind === "dust") { x += Math.sin(t * 0.4 + i) * 30; y += -p * 60; s = 2 + r("s") * 4; bg = "rgba(255,236,190,0.85)"; glow = "0 0 8px rgba(255,220,150,0.9)"; op *= 0.7; }
    if (kind === "embers") { x = (r("x") * 0.5) * W + Math.sin(t * 2 + i) * 20; y = H * (0.75 - p * 0.75); s = 2 + r("s") * 4; bg = "#FFB347"; glow = "0 0 10px #FF7A1A"; }
    if (kind === "glints") { y = H * (0.47 + r("y") * 0.2); s = 3 + r("s") * 6; op = Math.pow(Math.max(0, Math.sin((t * 1.7 + r("o") * 9) * Math.PI)), 6); bg = "#fff"; glow = "0 0 10px #fff"; }
    if (kind === "sparkles") { s = 6 + r("s") * 14; op = Math.pow(Math.max(0, Math.sin((t * 1.3 + r("o") * 7) * Math.PI)), 3); }
    if (kind === "bubbles") { x += Math.sin(t * 3 + i) * 14; y = H * (1.05 - p * 0.9); s = 14 + r("s") * 34; op = Math.min(1, fade * 2) * 0.85; }
    if (kind === "snow") { x += Math.sin(t * 0.8 + i) * 40; y = H * (p * 1.1 - 0.05); s = 3 + r("s") * 6; bg = "#fff"; op = 0.85; }
    if (kind === "rain") {
      const fall = ((t * 1.6 + r("o")) % 1);
      out.push(<div key={i} style={{ position: "absolute", left: x + fall * 60, top: fall * H * 1.1 - 80, width: 2.5, height: 46, borderRadius: 2,
        background: "linear-gradient(rgba(220,235,255,0), rgba(220,235,255,0.75))", transform: "rotate(8deg)" }} />);
      continue;
    }
    if (kind === "stars") { y = r("y") * H * 0.55; s = 2 + r("s") * 4; op = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + r("f") * 2) + i)); bg = "#fff"; glow = "0 0 6px #fff"; }
    if (kind === "sparkles") {
      out.push(<svg key={i} viewBox="-10 -10 20 20" style={{ position: "absolute", left: x - s, top: y - s, width: s * 2, height: s * 2, opacity: op, transform: `rotate(${t * 40 + i * 20}deg)`, filter: "drop-shadow(0 0 6px #FFE58A)" }}>
        <path d="M0 -10 L2 -2 L10 0 L2 2 L0 10 L-2 2 L-10 0 L-2 -2 Z" fill="#FFF3B0" /></svg>);
    } else if (kind === "bubbles") {
      out.push(<div key={i} style={{ position: "absolute", left: x - s / 2, top: y - s / 2, width: s, height: s, borderRadius: "50%", opacity: op,
        background: "radial-gradient(circle at 32% 30%, rgba(255,255,255,0.95) 0 14%, rgba(220,240,255,0.25) 30%, rgba(180,220,255,0.15) 70%, rgba(255,255,255,0.7) 100%)",
        border: "2px solid rgba(255,255,255,0.6)" }} />);
    } else {
      out.push(<div key={i} style={{ position: "absolute", left: x - s / 2, top: y - s / 2, width: s, height: s, borderRadius: "50%", background: bg, boxShadow: glow, opacity: op }} />);
    }
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{out}</AbsoluteFill>;
};

// ───────────── labels ─────────────
const NameLabel: React.FC<{ l: Label; t: number }> = ({ l, t }) => {
  const lt = t - l.at;
  if (lt < 0 || lt > 2.8) return null;
  const inK = pop(lt, 0.3);
  const outK = 1 - clamp01((lt - 2.45) / 0.3);
  const draw = clamp01((lt - 0.12) / 0.35);
  const left = l.side !== "right"; // text sits to the left of the tip
  const tx = left ? l.x - 330 : l.x + 60;
  const ty = l.y - 150;
  const path = left ? `M ${tx + 150} ${ty + 70} C ${tx + 190} ${ty + 150}, ${l.x - 80} ${l.y + 10}, ${l.x - 10} ${l.y}` :
    `M ${tx + 60} ${ty + 70} C ${tx + 20} ${ty + 150}, ${l.x + 80} ${l.y + 10}, ${l.x + 10} ${l.y}`;
  return (
    <AbsoluteFill style={{ opacity: outK }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.45))" }}>
        <path d={path} fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
        {draw > 0.95 && <path d={left ? `M ${l.x - 42} ${l.y - 24} L ${l.x - 8} ${l.y} L ${l.x - 44} ${l.y + 18}` : `M ${l.x + 42} ${l.y - 24} L ${l.x + 8} ${l.y} L ${l.x + 44} ${l.y + 18}`}
          fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <div style={{ position: "absolute", left: tx, top: ty - 40, width: 300, whiteSpace: "nowrap", direction: left ? "rtl" : "ltr", textAlign: left ? "right" : "left", fontFamily: "Luckiest Guy", fontSize: 76,
        color: "#fff", letterSpacing: 1, transform: `scale(${inK}) rotate(${left ? -4 : 4}deg)`, transformOrigin: left ? "100% 60%" : "0 60%",
        textShadow: "0 4px 0 rgba(60,35,20,0.55), 0 8px 18px rgba(0,0,0,0.35)", textTransform: "lowercase" }}>{l.text}</div>
    </AbsoluteFill>
  );
};

// ───────────── the shot ─────────────
export const ShotView: React.FC<{ shot: Shot; index: number }> = ({ shot, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = frame / fps;
  const t = T - shot.start;
  const dur = shot.end - shot.start;
  const cam = camAt(shot, t);
  const shake = shot.shake ? shot.shake * Math.exp(-t * 3) : 0;
  const sx = shake * Math.sin(t * 70), sy = shake * Math.cos(t * 53);
  const whip = shot.whip ? clamp01(1 - t / 0.22) : 0;
  // Time-lapse: night falls and lifts `timelapse` times.
  const night = shot.timelapse ? Math.pow(Math.sin((t / dur) * Math.PI * shot.timelapse), 2) : 0;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#120d0a", transform: `translate(${sx}px,${sy}px) translateX(${-whip * 140}px)`, filter: whip ? `blur(${whip * 18}px)` : undefined }}>
      {shot.insert ? shot.insert(t, dur) : (
        <>
          <World cam={cam} depth={0.92}>
            {shot.set && <Img src={staticFile(shot.set)} style={{ position: "absolute", left: -W * 0.03, top: -H * 0.03, width: W * 1.06, height: H * 1.06, objectFit: "cover",
              filter: shot.blur ? `blur(${shot.blur}px)` : undefined }} />}
          </World>
          {shot.shade && <AbsoluteFill style={{ background: shot.shade.color, mixBlendMode: "multiply", opacity: shot.shade.opacity }} />}
          {night > 0 && <AbsoluteFill style={{ background: "rgba(20,30,80,1)", mixBlendMode: "multiply", opacity: night * 0.75 }} />}
          {night > 0 && <AbsoluteFill style={{ background: "radial-gradient(circle at 42% 38%, rgba(255,170,70,0.55), rgba(255,170,70,0) 45%)", opacity: night }} />}
          <World cam={cam}>
            {shot.actors?.map((a, i) => <Puppet key={i} a={a} t={t} seed={index * 7 + i} />)}
          </World>
          {shot.particles?.map((p, i) => <ParticleLayer key={p} kind={p} t={T} seed={index * 3 + i} />)}
        </>
      )}
      {shot.grade && <AbsoluteFill style={{ background: shot.grade, mixBlendMode: "soft-light" }} />}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%)" }} />
      {shot.labels?.map((l, i) => <NameLabel key={i} l={l} t={t} />)}
    </AbsoluteFill>
  );
};

export const Timeline: React.FC<{ shots: Shot[] }> = ({ shots }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = frame / fps;
  const i = shots.findIndex((s) => T >= s.start && T < s.end);
  if (i < 0) return null;
  return <ShotView key={i} shot={shots[i]} index={i} />;
};

// ───────────── code-drawn inserts ─────────────
export const Parchment: React.FC<{ children: React.ReactNode; t: number; tilt?: number }> = ({ children, t, tilt = -1.5 }) => {
  const k = pop(t, 0.45);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #5a3a24, #2a1a10)" }}>
      <div style={{ position: "absolute", left: 210, top: 90, width: 1500, height: 900, transform: `translateY(${(1 - k) * 500}px) rotate(${tilt + Math.sin(t * 0.6) * 0.4}deg) scale(${1 + t * 0.012})`,
        background: "radial-gradient(ellipse at 50% 45%, #F7E9C8 0%, #EED9AE 60%, #D9BC85 100%)", borderRadius: 18,
        boxShadow: "0 30px 60px rgba(0,0,0,0.5), inset 0 0 80px rgba(140,90,40,0.35)" }}>
        {children}
      </div>
    </AbsoluteFill>
  );
};

export const Ink: React.FC<{ d: string; t: number; from: number; dur?: number; w?: number; color?: string }> = ({ d, t, from, dur = 0.7, w = 8, color = "#3B2614" }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1}
    strokeDashoffset={1 - clamp01((t - from) / dur)} />
);

export const Stamp: React.FC<{ text: string; t: number; at: number; x: number; y: number }> = ({ text, t, at, x, y }) => {
  const k = t - at;
  if (k < 0) return null;
  const s = k < 0.12 ? 2.4 - (k / 0.12) * 1.4 : 1;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) rotate(-12deg) scale(${s})`, opacity: Math.min(1, k * 10),
      border: "10px solid rgba(178,34,34,0.85)", borderRadius: 14, padding: "6px 30px", fontFamily: "Cinzel", fontWeight: 900, fontSize: 92,
      color: "rgba(178,34,34,0.85)", letterSpacing: 6, mixBlendMode: "multiply" }}>{text}</div>
  );
};

export const fade = interpolate;
