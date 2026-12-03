// Chronicle (16:9 long-form storybook history): Studio's storyboard → engine shots. Each narration passage is a
// shot with beats that cut on spoken words. Scene beats place cut-out puppets on a diorama set and frame them
// automatically; inserts, years and chapter titles are drawn here. See server/board/chronicle.js.
import React from "react";
import { AbsoluteFill, Img, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BaseProps, Segment } from "../types";
import { cue } from "../kit/core/captions";
import { sfx, shotMark } from "../kit/sfx";
import { loadFont } from "../coach/common";
import { H, Ink, Parchment, ShotView, Stamp, W, pop, type Actor, type Cam, type Label, type Particles, type Pose, type Shot } from "./engine";

loadFont("Luckiest Guy", "LuckiestGuy.ttf");
loadFont("Cinzel", "Cinzel.ttf", "400 900");

export type ChronicleCast = { art: string; pose: string; do?: "enter" | "run" | "hop" | "exit" };
export type ChronicleInsert =
  | { kind: "note"; title: string; lines: string[]; stamp?: string }
  | { kind: "list"; title: string; items: string[] }
  | { kind: "number"; value: string; label: string }
  | { kind: "year"; value: string; label: string };
export type ChronicleBeat = {
  cue?: string;
  set?: string; framing?: "wide" | "medium" | "close"; cast?: ChronicleCast[];
  light?: "day" | "dusk" | "night" | "fire" | "gloom"; fx?: Particles[]; move?: "push" | "pull" | "pan";
  label?: { text: string; on: string };
  insert?: ChronicleInsert;
  title?: string;
};
export type ChronicleShot = { mood: string; beats: ChronicleBeat[] };
export type ChronicleArt = {
  sets: Record<string, { file: string }>;
  cast: Record<string, { name: string; poses: Record<string, { file: string; w: number; h: number; eyes?: Pose["eyes"]; skin?: string }> }>;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const FEET = 1010;
const HEIGHT = 560;
const SLOTS = [[960], [700, 1220], [560, 960, 1360]];
const LIGHT: Record<string, { grade: string; tint: string; shade?: Shot["shade"]; fx?: Particles[] }> = {
  day: { grade: "linear-gradient(180deg, rgba(255,230,180,0.22), rgba(255,200,140,0.12))", tint: "rgba(255,230,190,0.35)" },
  dusk: { grade: "linear-gradient(180deg, rgba(150,80,160,0.35), rgba(255,140,60,0.3))", tint: "rgba(255,160,120,0.55)" },
  night: { grade: "linear-gradient(180deg, rgba(60,80,170,0.4), rgba(30,40,90,0.3))", tint: "rgba(110,140,255,0.6)", shade: { color: "#2a3570", opacity: 0.45 } },
  fire: { grade: "linear-gradient(180deg, rgba(255,120,40,0.35), rgba(255,60,20,0.3))", tint: "rgba(255,140,60,0.65)", fx: ["embers"] },
  gloom: { grade: "linear-gradient(180deg, rgba(90,100,110,0.35), rgba(40,45,55,0.3))", tint: "rgba(150,160,175,0.5)", shade: { color: "#59606b", opacity: 0.35 } },
};

/** When each beat starts: the passage start, then each cue word, kept at least 0.7 s apart and inside the passage. */
export function beatTimes(shots: ChronicleShot[], segments: Segment[], total: number) {
  const out: { start: number; end: number; beat: ChronicleBeat; passage: number; index: number }[] = [];
  shots.forEach((shot, p) => {
    const seg = segments[p];
    if (!seg) return;
    const start = p === 0 ? 0 : seg.start;
    let last = start;
    shot.beats.forEach((beat, k) => {
      let at = k === 0 ? start : cue(seg, beat.cue ?? "");
      const left = shot.beats.length - k;
      if (k > 0 && (at < last + 0.7 || at > seg.end - 0.5 * left)) at = Math.min(seg.end - 0.5 * left, last + Math.max(0.9, (seg.end - last) / (left + 1)));
      at = Math.max(at, last + (k ? 0.5 : 0));
      out.push({ start: at, end: total, beat, passage: p, index: out.length });
      last = at;
    });
  });
  out.forEach((b, i) => { if (out[i + 1]) b.end = out[i + 1].start; });
  return out;
}

const clampCam = (c: Cam): Cam => {
  const hw = W / 2 / c.zoom, hh = H / 2 / c.zoom;
  return { zoom: c.zoom, x: Math.min(W - hw + 40, Math.max(hw - 40, c.x)), y: Math.min(H - hh + 30, Math.max(hh - 30, c.y)) };
};

/** A scene beat as an engine shot: actors placed in slots, the camera framed on the subject. */
function sceneShot(b: ChronicleBeat, start: number, end: number, art: ChronicleArt, seed: number, prevSet?: string): Shot {
  const dur = end - start;
  // A close-up shows only its subject: a second puppet would stick half into the frame.
  const all = (b.cast ?? []).filter((c) => art.cast[c.art]);
  const cast = b.framing === "close" ? all.slice(0, 1) : all;
  const slots = SLOTS[Math.max(0, cast.length - 1)] ?? SLOTS[0];
  const tint = LIGHT[b.light ?? "day"] ?? LIGHT.day;
  const actors: Actor[] = [];
  cast.forEach((c, i) => {
    const poses = art.cast[c.art].poses;
    const pose = poses[c.pose] ?? poses.stand ?? Object.values(poses)[0];
    const walk = poses.walk;
    const x = slots[i];
    const base = { x, y: FEET, height: HEIGHT, light: tint.tint, flip: x > 1000 && ["point", "think", "talk", "proud"].includes(c.pose) } as const;
    if (c.do === "enter" && walk) {
      const d = Math.min(1.4, dur * 0.5);
      actors.push({ ...base, pose: walk, flip: false, walk: { from: x - 900, to: x, dur: d }, show: [0, d] });
      actors.push({ ...base, pose, show: [d, 999] });
    } else if (c.do === "exit" && walk) {
      const d = Math.max(0.5, dur * 0.4);
      actors.push({ ...base, pose, show: [0, d] });
      actors.push({ ...base, pose: walk, flip: false, walk: { from: x, to: x + 1100, dur: 1.3 }, show: [d, 999] });
    } else if (c.do === "run" && walk) {
      actors.push({ ...base, pose: walk, flip: false, walk: { from: -250, to: W + 250, dur: Math.min(1.5, dur) }, run: true, height: HEIGHT * 0.9 });
    } else actors.push({ ...base, pose, ...(c.do === "hop" ? { react: 0.15 } : {}) });
  });
  const r = (k: string) => random(`cam${seed}${k}`);
  const subject = cast.length && cast[0].do !== "run" ? slots[0] : 600 + r("x") * 700;
  let from: Cam, to: Cam, blur = 0;
  if (b.framing === "close") {
    const y = cast.length ? FEET - HEIGHT * 0.78 : 420 + r("y") * 220;
    from = { x: subject, y, zoom: 2.35 }; to = { x: subject, y: y - 10, zoom: 2.6 }; blur = 7;
  } else if (b.framing === "medium" && cast.length > 1) {
    // A group in medium: frame everyone, from the knees up.
    const xs = slots.slice(0, cast.length), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const zoom = Math.min(1.5, (W * 0.86) / (Math.max(...xs) - Math.min(...xs) + HEIGHT * 0.9));
    const y = FEET - HEIGHT * 0.55;
    from = { x: mid, y, zoom }; to = { x: mid, y: y - 6, zoom: zoom * 1.07 }; blur = 3;
  } else if (b.framing === "medium") {
    const y = cast.length ? FEET - HEIGHT * 0.6 : 450 + r("y") * 200;
    from = { x: subject, y, zoom: 1.65 }; to = { x: subject + (r("d") - 0.5) * 40, y: y - 8, zoom: 1.82 }; blur = 4;
  } else {
    from = { x: 960, y: 560, zoom: 1.04 }; to = { x: 960, y: 560, zoom: 1.13 };
  }
  if (b.move === "pull") [from, to] = [to, from];
  if (b.move === "pan") { const s = r("p") < 0.5 ? -1 : 1; from = { ...from, x: from.x - s * 70 / from.zoom }; to = { ...from, x: from.x + s * 140 / from.zoom }; }
  from = clampCam(from); to = clampCam(to);
  const fx = [...new Set([...(b.fx ?? []), ...(tint.fx ?? [])])].slice(0, 3);
  const labels: Label[] = [];
  if (b.label && (b.label.on === "set" || cast.some((c) => c.art === b.label!.on))) {
    const at = Math.min(0.35, dur * 0.2);
    const k = clamp01(at / Math.max(0.01, dur));
    const cam = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, zoom: from.zoom + (to.zoom - from.zoom) * k };
    const who = b.label.on === "set" ? -1 : cast.findIndex((c) => c.art === b.label!.on);
    // Arrow tip: beside the person's head, or a spot in the upper set.
    const wx = who >= 0 ? slots[who] + HEIGHT * 0.26 : 960 + (r("lx") - 0.5) * 600;
    const wy = who >= 0 ? FEET - HEIGHT * 0.8 : 330;
    let x = (wx - cam.x) * cam.zoom + W / 2, y = (wy - cam.y) * cam.zoom + H / 2;
    x = Math.min(W - 120, Math.max(120, x)); y = Math.min(H - 200, Math.max(230, y));
    labels.push({ text: b.label.text, at, x, y, side: x > W * 0.62 ? "left" : "right" });
  }
  return { start, end, set: art.sets[b.set!]?.file, from, to, blur, actors, particles: fx, grade: tint.grade, shade: tint.shade, labels,
    whip: cast.some((c) => c.do === "run") && prevSet === b.set };
}

// ───────────── code-drawn beats ─────────────
const ink = "#3B2614";
const NoteCard: React.FC<{ i: Extract<ChronicleInsert, { kind: "note" }>; t: number; dur: number }> = ({ i, t, dur }) => (
  <Parchment t={t} tilt={1.2}>
    <svg viewBox="0 0 1500 900" style={{ position: "absolute", inset: 0 }}>
      <Ink d="M 380 250 L 1120 250" t={t} from={0.3} dur={0.5} w={4} color="#8A5A2B" />
    </svg>
    <div style={{ position: "absolute", top: 120, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 900, fontSize: 64, color: ink, letterSpacing: 4 }}>{i.title.toUpperCase()}</div>
    {i.lines.map((l, k) => (
      <div key={k} style={{ position: "absolute", top: 320 + k * 110, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 700, fontSize: 62, color: "#5A3A20",
        opacity: clamp01((t - 0.45 - k * 0.45) / 0.35), transform: `translateY(${(1 - clamp01((t - 0.45 - k * 0.45) / 0.35)) * 14}px)` }}>{l}</div>
    ))}
    {i.stamp && <Stamp text={i.stamp.toUpperCase()} t={t} at={Math.min(dur * 0.6, 0.6 + i.lines.length * 0.45 + 0.4)} x={1150} y={760} />}
  </Parchment>
);
const ListCard: React.FC<{ i: Extract<ChronicleInsert, { kind: "list" }>; t: number; dur: number }> = ({ i, t, dur }) => {
  const gap = Math.min(0.9, Math.max(0.35, (dur - 0.8) / i.items.length));
  return (
    <Parchment t={t}>
      <div style={{ position: "absolute", top: 90, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 900, fontSize: 62, color: ink, letterSpacing: 4 }}>{i.title.toUpperCase()}</div>
      {i.items.map((item, k) => {
        const at = 0.5 + k * gap;
        return (
          <div key={k} style={{ position: "absolute", left: 330, top: 260 + k * 140, display: "flex", alignItems: "center", gap: 36, opacity: clamp01((t - at) / 0.25) }}>
            <svg width={70} height={70} viewBox="0 0 70 70"><rect x={6} y={6} width={58} height={58} rx={8} fill="none" stroke={ink} strokeWidth={5} />
              <Ink d="M 16 36 L 30 50 L 56 16" t={t} from={at + 0.15} dur={0.25} w={8} color="#8A2A1A" /></svg>
            <span style={{ fontFamily: "Cinzel", fontWeight: 700, fontSize: 62, color: "#5A3A20" }}>{item}</span>
          </div>
        );
      })}
    </Parchment>
  );
};
const NumberCard: React.FC<{ i: Extract<ChronicleInsert, { kind: "number" }>; t: number }> = ({ i, t }) => {
  const m = i.value.match(/^(\D*)([\d,.]+)(.*)$/);
  let shown = i.value;
  if (m) {
    const n = Number(m[2].replace(/,/g, ""));
    if (Number.isFinite(n) && !m[2].includes(".")) shown = m[1] + Math.round(n * (1 - (1 - clamp01(t / 0.9)) ** 3)).toLocaleString("en-US") + m[3];
  }
  return (
    <Parchment t={t}>
      <div style={{ position: "absolute", top: 230, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 900, fontSize: 230, color: "#8A2A1A", transform: `scale(${pop(t, 0.5)})` }}>{shown}</div>
      <div style={{ position: "absolute", top: 580, width: "100%", textAlign: "center", fontFamily: "Cinzel", fontWeight: 700, fontSize: 64, color: "#5A3A20", opacity: clamp01((t - 0.5) / 0.4) }}>{i.label}</div>
    </Parchment>
  );
};
/** A darkened, defocused set behind a year or chapter card: the place the story is about to show. */
const Backdrop: React.FC<{ file?: string; t: number; tint: string }> = ({ file, t, tint }) => file ? (
  <AbsoluteFill>
    <Img src={staticFile(file)} style={{ position: "absolute", left: -60, top: -40, width: W + 120, height: H + 80, objectFit: "cover", filter: "blur(10px) saturate(0.8)",
      transform: `scale(${1.05 + t * 0.015})` }} />
    <AbsoluteFill style={{ background: tint }} />
  </AbsoluteFill>
) : null;
const YearCard: React.FC<{ i: Extract<ChronicleInsert, { kind: "year" }>; t: number; seed: number; bg?: string }> = ({ i, t, seed, bg }) => (
  <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, #2b2350, #0f0c1e)" }}>
    <Backdrop file={bg} t={t} tint="radial-gradient(circle at 50% 45%, rgba(43,35,80,0.62), rgba(15,12,30,0.88))" />
    {Array.from({ length: 80 }, (_, k) => (
      <div key={k} style={{ position: "absolute", left: random(`ys${seed}${k}x`) * W, top: random(`ys${seed}${k}y`) * H, width: 3, height: 3, borderRadius: 3, background: "#fff",
        opacity: 0.3 + 0.7 * Math.abs(Math.sin(t * (1 + random(`ys${seed}${k}f`) * 2) + k)) }} />
    ))}
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + t * 0.025})` }}>
      <div style={{ fontFamily: "Cinzel", fontWeight: 900, fontSize: 210, color: "#E8B84A", letterSpacing: 10, transform: `scale(${pop(t, 0.5)})`, textShadow: "0 8px 40px rgba(232,184,74,0.45)" }}>{i.value}</div>
      <div style={{ fontFamily: "Cinzel", fontWeight: 700, fontSize: 58, color: "#D9C6A0", letterSpacing: 6, marginTop: 6, opacity: clamp01((t - 0.45) / 0.4) }}>{i.label.toUpperCase()}</div>
    </AbsoluteFill>
  </AbsoluteFill>
);
const TitleCard: React.FC<{ text: string; t: number; dur: number; bg?: string }> = ({ text, t, dur, bg }) => {
  const k = clamp01(t / 0.35) * clamp01((dur - t) / 0.3);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, #3a2416, #140c07)", alignItems: "center", justifyContent: "center" }}>
      <Backdrop file={bg} t={t} tint="radial-gradient(circle at 50% 45%, rgba(58,36,22,0.6), rgba(20,12,7,0.9))" />
      <div style={{ opacity: k, textAlign: "center" }}>
        <svg width={520} height={30} viewBox="0 0 520 30"><Ink d="M 10 15 L 510 15" t={t} from={0.1} dur={0.6} w={3} color="#E8B84A" /></svg>
        <div style={{ fontFamily: "Cinzel", fontWeight: 900, fontSize: 120, color: "#E8B84A", letterSpacing: 8, margin: "18px 0", transform: `scale(${0.96 + 0.04 * pop(t, 0.6)})` }}>{text.toUpperCase()}</div>
        <svg width={520} height={30} viewBox="0 0 520 30"><Ink d="M 510 15 L 10 15" t={t} from={0.1} dur={0.6} w={3} color="#E8B84A" /></svg>
      </div>
    </AbsoluteFill>
  );
};

const still: Cam = { x: W / 2, y: H / 2, zoom: 1 };

export const Chronicle: React.FC<BaseProps & { shots: ChronicleShot[] }> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = frame / fps;
  const art: ChronicleArt = props.chronicle ?? { sets: {}, cast: {} };
  const beats = React.useMemo(() => beatTimes(props.shots, props.segments, props.durationInSeconds), [props.shots, props.segments, props.durationInSeconds]);
  const shots = React.useMemo(() => {
    let prevSet: string | undefined;
    return beats.map((b): Shot => {
      const { beat, start, end, index } = b;
      if (beat.set) {
        const s = sceneShot(beat, start, end, art, index, prevSet);
        prevSet = beat.set;
        return s;
      }
      prevSet = undefined;
      const i = beat.insert;
      // Year and chapter cards sit on the next set of the story (or the last one shown).
      const near = beats.slice(index + 1).find((n) => n.beat.set)?.beat.set ?? [...beats.slice(0, index)].reverse().find((n) => n.beat.set)?.beat.set;
      const bg = near ? art.sets[near]?.file : undefined;
      const draw = (t: number, dur: number) => beat.title ? <TitleCard text={beat.title} t={t} dur={dur} bg={bg} />
        : i?.kind === "note" ? <NoteCard i={i} t={t} dur={dur} />
        : i?.kind === "list" ? <ListCard i={i} t={t} dur={dur} />
        : i?.kind === "number" ? <NumberCard i={i} t={t} />
        : i?.kind === "year" ? <YearCard i={i} t={t} seed={index} bg={bg} /> : null;
      return { start, end, from: still, to: still, insert: draw };
    });
  }, [beats, art]);
  const clk = { frame, fps };
  // Sound: a soft whoosh when the place changes, paper and stamps on inserts, pops on labels and hops.
  beats.forEach((b, i) => {
    const prev = beats[i - 1]?.beat;
    if (i === 0 || b.passage !== beats[i - 1].passage) shotMark(clk, b.start);
    if (b.beat.set && prev && prev.set !== b.beat.set) sfx(clk, "whoosh_soft", b.start, 0.35);
    if (b.beat.insert) sfx(clk, b.beat.insert.kind === "year" ? "whoosh_soft" : "paper", b.start, 0.6);
    if (b.beat.insert?.kind === "note" && b.beat.insert.stamp) sfx(clk, "stamp", b.start + Math.min((b.end - b.start) * 0.6, 0.6 + b.beat.insert.lines.length * 0.45 + 0.4), 0.7);
    if (b.beat.title) sfx(clk, "whoosh", b.start, 0.45);
    if (b.beat.label) sfx(clk, "pop", b.start + Math.min(0.35, (b.end - b.start) * 0.2), 0.35);
    for (const c of b.beat.cast ?? []) {
      if (c.do === "hop") sfx(clk, c.pose === "shocked" ? "huh" : "pop", b.start + 0.15, 0.45);
      if (c.do === "run") sfx(clk, "whoosh", b.start, 0.45);
    }
  });
  const i = shots.findIndex((s) => T >= s.start && T < s.end);
  const fadeOut = clamp01((props.durationInSeconds - T) / 0.6);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {i >= 0 && <ShotView key={i} shot={shots[i]} index={i} />}
      {fadeOut < 1 && <AbsoluteFill style={{ background: "#000", opacity: 1 - fadeOut }} />}
    </AbsoluteFill>
  );
};
