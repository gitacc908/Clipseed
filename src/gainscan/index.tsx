// The GainScan family: a workout reel with one recurring character per variation (SCAN in Variation 0's dark neon-lime
// gym; server/gainscan-looks.js lists the others). Every passage plays its own looping clip (a Codex still animated by
// Wan 2.2) with a hard cut and the look's transition. Exercise shots get the exercise name and a typed-in sets × reps tag;
// coach shots a short label; the first shot the hook title; the last passage is the GainScan end card.
// A beat reel (props.gainScan.beat, Variation 0) is cut to its soundtrack instead: no captions, the clips play a little
// fast, the picture bumps on the beat, the hook hits on the beat, and only the end card is spoken.
// This file places everything clear of the character's head (art.head, padded); ./looks.tsx draws it in each
// variation's fonts and palette, picked by the style ID in props.theme.
import type { CSSProperties, FC, ReactNode } from "react";
import { Freeze, Img, OffthreadVideo, Sequence, staticFile } from "remotion";
import { useClock } from "../kit/core/hooks";
import { cue } from "../kit/core/captions";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, clamp01, pop, revealAt, settle, Stage, WordCaptions } from "../coach/common";
import { lookOf, overlaps, type BoardShot, type Look, type Rect } from "./looks";

export { Mark } from "./looks";

/**
 * The first shot also carries the hook title. A hook shot opens the reel on a later exercise shot's clip; it, or a
 * first exercise shot with `muscle`, plays the hook: mid-rep, a freeze at the peak while a scan locks onto the muscle.
 */
export type GainScanShot = (
  | { kind: "hook"; exercise: string; muscle: string; view: string; clip: string }
  | { kind: "exercise"; exercise: string; view: string; dose?: string; cue?: string; muscle?: string; clip: string }
  | { kind: "coach"; label?: string; view: string; cue?: string; clip: string }
  | BoardShot
  | { kind: "end"; headline: string; cta: string; view?: string; clip?: string }) & { title?: string; aura?: string; track?: string };
type Clips = NonNullable<BaseProps["gainScan"]>["clips"];

/** The margin added around the measured head; effects fade back in across it (ClearOf). */
const HEAD_PAD = { x: 60, y: 50 };
/** Where the character's head travels during the clip (measured on frames through it) on the 1080×1920 stage, padded, or null. */
function headRect(clips: Clips | undefined, id: string): Rect | null {
  return padHead(clips?.[id]?.head);
}
/** A head box (fractions of the frame) on the stage, padded. */
const padHead = (h: number[] | null | undefined, pad = HEAD_PAD): Rect | null =>
  h ? { x0: h[0] * 1080 - pad.x, y0: h[1] * 1920 - pad.y, x1: h[2] * 1080 + pad.x, y1: h[3] * 1920 + pad.y } : null;
/** A still frame's head needs less room than a moving one. */
const FROZEN_PAD = { x: 32, y: 32 };

/** A box scaled by s about (cx, cy), as a CSS scale transform moves it. */
const scaleAbout = (r: Rect, cx: number, cy: number, s: number): Rect =>
  ({ x0: cx + (r.x0 - cx) * s, y0: cy + (r.y0 - cy) * s, x1: cx + (r.x1 - cx) * s, y1: cy + (r.y1 - cy) * s });
/** A padded head box with its padding (px, py), scaled together when the picture under them is. */
type Hole = Rect & { px: number; py: number };
const holeOf = (r: Rect | null): Hole | null => r && { ...r, px: HEAD_PAD.x, py: HEAD_PAD.y };
const scaleHole = (h: Hole | null, cx: number, cy: number, s: number): Hole | null =>
  h && { ...scaleAbout(h, cx, cy, s), px: h.px * s, py: h.py * s };

/**
 * An effect drawn everywhere but over the head (AGENTS.md: faces stay clear). Two mask gradients hide it inside the
 * measured head and fade it back in across the padding, so the cut-out has no hard edge. A mask isolates blending, so
 * an effect that blends with the picture passes its mode here.
 */
const ClearOf: FC<{ hole: Hole | null; blend?: CSSProperties["mixBlendMode"]; children: ReactNode }> = ({ hole, blend, children }) => {
  const mask = hole && [
    `linear-gradient(to right, #000 ${hole.x0}px, transparent ${hole.x0 + hole.px}px, transparent ${hole.x1 - hole.px}px, #000 ${hole.x1}px)`,
    `linear-gradient(to bottom, #000 ${hole.y0}px, transparent ${hole.y0 + hole.py}px, transparent ${hole.y1 - hole.py}px, #000 ${hole.y1}px)`,
  ].join(", ");
  return <div style={{ ...abs, inset: 0, mixBlendMode: blend, ...(mask ? { maskImage: mask, WebkitMaskImage: mask } : {}) }}>{children}</div>;
};

/** The shot on screen: passage i plays from its start (the first from 0) until the next passage. */
function shotSpan(segments: Segment[], i: number, duration: number) {
  return { from: i === 0 ? 0 : segments[i].start, to: segments[i + 1]?.start ?? duration };
}

const fill: CSSProperties = { ...abs, inset: 0, width: "100%", height: "100%", objectFit: "cover" };
/**
 * A clip that repeats for as long as its passage lasts. Each loop restarts the video at its first frame; `offset`
 * starts the first pass that many frames into the clip.
 */
const LoopClip: FC<{ src: string; frames: number; startFrame: number; frame: number; offset?: number; speed?: number; once?: boolean; style?: CSSProperties }> =
  ({ src, frames, startFrame, frame, offset = 0, speed = 1, once = false, style }) => {
    const length = Math.max(1, frames - 1);
    // A clip played once holds its last frame.
    if (once) return <Freeze frame={Math.min(length, Math.max(0, frame - startFrame))}>
      <OffthreadVideo src={staticFile(src)} muted style={{ ...fill, ...style }} />
    </Freeze>;
    // A sped-up clip shows the clip frame each moment calls for (a beat reel plays its reps a little fast).
    if (speed !== 1) return <Freeze frame={Math.floor((Math.max(0, frame - startFrame) * speed + offset) % length)}>
      <OffthreadVideo src={staticFile(src)} muted style={{ ...fill, ...style }} />
    </Freeze>;
    const loopStart = startFrame - offset + Math.floor((Math.max(0, frame - startFrame) + offset) / length) * length;
    return <Sequence from={loopStart} durationInFrames={length} layout="none">
      <OffthreadVideo src={staticFile(src)} muted style={{ ...fill, ...style }} />
    </Sequence>;
  };

// ── The hook ─────────────────────────────────────────────────────────────────
// The reel opens mid-rep: the clip plays up to the peak of the rep (the frame furthest from the pose, measured by
// server/gainscan-art.js), freezes there while a scan line sweeps the body and brackets snap onto the trained muscle,
// the title slams in, and then the reps play on from the peak. Everything lands in the first 1.3 seconds; the hook
// line keeps playing for its 3–4 seconds with the title and the muscle tag on screen.
// A beat reel hits on the beat instead: the title is on screen from the first frame (it is also the cover), the
// picture freezes on the first beat, the brackets lock on the second, and the reps play on from the fourth.
type HookTime = { pre: number; freeze: number; sweep: number; lock: number; title: number; resume: number };
// A look may stage its own hook (look.hook): BRUNO's fills the whole hook line, with the title up from the first frame.
const hookTime = (unit?: number, own?: Look["hook"]): HookTime => {
  const h = unit ? { pre: unit, freeze: 3 * unit, sweep: unit, lock: 2 * unit, title: 0 } : own ?? { pre: 0.4, freeze: 0.9, sweep: 0.42, lock: 0.62, title: 0.82 };
  return { ...h, resume: h.pre + h.freeze };
};
/** How far the frozen frame pushes in; the lock-on rides that zoom, so its layout holds at every scale up to this. */
const HOOK_PUSH = 1.045;
/** The lock-on fades out over the last moment of the freeze, so it is never over a moving picture. */
const LOCK_OUT = 0.2;
type Target = { frame: number; box: number[] | null; head?: number[] };

const HookClip: FC<{ src: string; frames: number; peak: number; startFrame: number; frame: number; fps: number; h: HookTime; speed?: number }> =
  ({ src, frames, peak, startFrame, frame, fps, h, speed = 1 }) => {
    if (speed !== 1) {
      // The run-up covers what the clip shows in that time at its speed, and arrives at the peak as the picture freezes.
      const pre = Math.round(h.pre * fps), lead = Math.min(Math.round(pre * speed), peak);
      const frozen = startFrame + pre, resume = startFrame + Math.round(h.resume * fps);
      if (frame < frozen) return <Freeze frame={peak - lead + Math.floor((frame - startFrame) * lead / Math.max(1, pre))}>
        <OffthreadVideo src={staticFile(src)} muted style={fill} /></Freeze>;
      if (frame < resume) return <Freeze frame={peak}><OffthreadVideo src={staticFile(src)} muted style={fill} /></Freeze>;
      return <LoopClip src={src} frames={frames} startFrame={resume} offset={peak} speed={speed} frame={frame} />;
    }
    const pre = Math.min(Math.round(h.pre * fps), peak), hold = Math.round(h.freeze * fps);
    const frozen = startFrame + pre, resume = frozen + hold;
    if (frame < frozen) return <LoopClip src={src} frames={frames} startFrame={startFrame} offset={peak - pre} frame={frame} />;
    if (frame < resume) return <Freeze frame={peak}><OffthreadVideo src={staticFile(src)} muted style={fill} /></Freeze>;
    return <LoopClip src={src} frames={frames} startFrame={resume} offset={peak} frame={frame} />;
  };

/** The muscle box on the stage (unzoomed), padded for the brackets. */
function lockBox(target: Target | undefined): Rect | null {
  const b = target?.box;
  return b ? { x0: b[0] * 1080 - 26, y0: b[1] * 1920 - 26, x1: b[2] * 1080 + 26, y1: b[3] * 1920 + 26 } : null;
}
const area = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0);
/**
 * A box cut back until it is clear of every blocker: where it overlaps one, the largest of the pieces left of, right of,
 * above or below that blocker is kept. Null when no piece big enough for brackets is left.
 */
function clearOf(r: Rect | null, blockers: (Rect | null)[], min = 72, gap = 10): Rect | null {
  let out = r;
  for (const b of blockers) {
    if (!out || !b || !overlaps(out, b)) continue;
    const o: Rect = out;
    out = [{ ...o, x1: Math.min(o.x1, b.x0 - gap) }, { ...o, x0: Math.max(o.x0, b.x1 + gap) },
      { ...o, y1: Math.min(o.y1, b.y0 - gap) }, { ...o, y0: Math.max(o.y0, b.y1 + gap) }]
      .filter((q) => q.x1 - q.x0 >= min && q.y1 - q.y0 >= min).sort((p, q) => area(q) - area(p))[0] ?? null;
  }
  return out;
}
/** Rect `r` together with its copy scaled by `k` about the stage centre: what it sweeps over as the zoom moves. */
const zoomHull = (r: Rect | null, k: number): Rect | null => {
  if (!r) return null;
  const s = scaleAbout(r, 540, 960, k);
  return { x0: Math.min(r.x0, s.x0), y0: Math.min(r.y0, s.y0), x1: Math.max(r.x1, s.x1), y1: Math.max(r.y1, s.y1) };
};
/** The unzoomed region that lands on screen rect `r` at some zoom from 1 to HOOK_PUSH (the lock-on layer zooms). */
const underZoom = (r: Rect | null) => zoomHull(r, 1 / HOOK_PUSH);
/** The screen region unzoomed rect `r` covers at some zoom from 1 to HOOK_PUSH. */
const overZoom = (r: Rect | null) => zoomHull(r, HOOK_PUSH);
/** The band the captions may fill when they start at y. */
const captionBand = (y: number): Rect => ({ x0: 50, y0: y - 20, x1: 1030, y1: y + 200 });
/** True when unzoomed rect `r` stays inside the safe frame at every zoom from 1 to HOOK_PUSH. */
const inFrame = (r: Rect) => [r, scaleAbout(r, 540, 960, HOOK_PUSH)].every((q) => q.x0 >= 40 && q.x1 <= 1040 && q.y0 >= 60 && q.y1 <= 1860);
/**
 * Where the muscle label goes (unzoomed): beside, below or above the brackets, clear of them and of every blocker. A
 * label that only fits beside them shrinks to as little as 60 %.
 */
function labelSpot(box: Rect, avoid: (Rect | null)[], w: number, h: number): { rect: Rect; scale: number } | null {
  const cy = (box.y0 + box.y1) / 2, cx = (box.x0 + box.x1) / 2;
  const at = (x0: number, y0: number, k = 1) => ({ rect: { x0, y0, x1: x0 + w * k, y1: y0 + h * k }, scale: k });
  const mid = (x: number) => Math.max(60, Math.min(1020 - w, x));
  const below = box.y1 + 20, above = box.y0 - 20 - h;
  const spots = [
    at(box.x1 + 24, cy - h / 2), at(box.x0 - 24 - w, cy - h / 2),
    at(mid(cx - w / 2), below), at(mid(cx - w / 2), above),
    at(mid(box.x0), below), at(mid(box.x1 - w), below), at(mid(box.x0), above), at(mid(box.x1 - w), above),
  ];
  for (const k of [0.85, 0.7, 0.6]) spots.push(at(box.x1 + 24, cy - (h * k) / 2, k), at(box.x0 - 24 - w * k, cy - (h * k) / 2, k));
  return spots.find(({ rect }) => inFrame(rect) && !overlaps(rect, box) && avoid.every((a) => !overlaps(rect, a))) ?? null;
}

/** The scan: a sweep down the frozen frame, then brackets that snap onto the muscle with its label beside them. */
const Lock: FC<{ look: Look; muscle: string; box: Rect | null; anchor: Rect | null; spot: { rect: Rect; scale: number } | null; since: number; h: HookTime }> =
  ({ look, muscle, box, anchor, spot, since, h }) => {
  const color = look.lock?.color ?? "#FFFFFF", glow = look.lock?.glow ?? "rgba(255,255,255,.45)";
  const out = 1 - clamp01((since - (h.resume - LOCK_OUT)) / LOCK_OUT);
  // The label is laid out at full size and shrunk toward the brackets when its spot is tight.
  const k = spot?.scale ?? 1, side = spot && anchor ? (spot.rect.x0 >= anchor.x1 ? "right" : spot.rect.x1 <= anchor.x0 ? "left" : "mid") : "mid";
  const label = spot && (() => {
    const r = spot.rect, w = (r.x1 - r.x0) / k, h = (r.y1 - r.y0) / k, cy = (r.y0 + r.y1) / 2;
    const x0 = side === "left" ? r.x1 - w : r.x0;
    return { x0, y0: cy - h / 2, x1: x0 + w, y1: cy + h / 2 };
  })();
  if (since < h.pre || out <= 0) return null;
  const snap = pop((since - h.lock) / 0.22), grow = 1 + 0.9 * (1 - settle((since - h.lock) / 0.22));
  const flash = since >= h.lock && since < h.lock + 0.12 ? 1 : 0, sinceLock = since - h.lock;
  return <>
    {box && since >= h.lock && (() => {
      const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
      // A look's own mark (BRUNO's telestrator ring) is drawn at the box's size instead of snapping in like brackets.
      if (look.lock?.mark) return <div style={{ ...abs, left: box.x0, top: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0, opacity: out,
        filter: `drop-shadow(0 0 14px ${glow})` }}>{look.lock.mark(box.x1 - box.x0, box.y1 - box.y0, sinceLock)}</div>;
      const w = (box.x1 - box.x0) * grow, h = (box.y1 - box.y0) * grow;
      const arm = Math.min(90, Math.min(w, h) * 0.32);
      const corner = (x: "left" | "right", y: "top" | "bottom"): CSSProperties => ({ ...abs, [x]: 0, [y]: 0, width: arm, height: arm,
        [`border${y === "top" ? "Top" : "Bottom"}`]: `7px solid ${color}`, [`border${x === "left" ? "Left" : "Right"}`]: `7px solid ${color}` });
      return <div style={{ ...abs, left: cx - w / 2, top: cy - h / 2, width: w, height: h, opacity: clamp01(snap) * out,
        filter: `drop-shadow(0 0 ${12 + 18 * flash}px ${glow})` }}>
        {(["left", "right"] as const).flatMap((x) => (["top", "bottom"] as const).map((y) => <div key={x + y} style={corner(x, y)} />))}
        <div style={{ ...abs, inset: 0, background: glow, opacity: 0.25 * flash }} />
      </div>;
    })()}
    {label && since >= h.lock + 0.1 && <div style={{ ...abs, left: label.x0, top: label.y0, width: label.x1 - label.x0, height: label.y1 - label.y0,
      display: "flex", alignItems: "center", justifyContent: side === "right" ? "flex-start" : side === "left" ? "flex-end" : "center",
      opacity: clamp01((since - h.lock - 0.1) / 0.12) * out, transformOrigin: side === "right" ? "left center" : side === "left" ? "right center" : "center",
      transform: `scale(${k * (0.8 + 0.2 * pop((since - h.lock - 0.1) / 0.25))})` }}>
      {look.lock ? look.lock.label(muscle) : <div style={{ background: "#FFF", color: "#111", padding: "8px 18px", font: "800 46px/1.1 Arial, sans-serif",
        textTransform: "uppercase", whiteSpace: "nowrap" }}>{muscle}</div>}
    </div>}
  </>;
};
/** The sweep line over the frozen frame (drawn under ClearOf, so it passes behind the head). */
const ScanSweep: FC<{ look: Look; since: number; h: HookTime }> = ({ look, since, h }) => {
  const color = look.lock?.color ?? "#FFFFFF", glow = look.lock?.glow ?? "rgba(255,255,255,.45)";
  const k = (since - h.pre) / h.sweep;
  if (k < 0 || k > 1.25) return null;
  const y = settle(k) * 1920, fade = 1 - clamp01((k - 0.85) / 0.4);
  return <>
    <div style={{ ...abs, left: 0, right: 0, top: y - 360, height: 360, background: `linear-gradient(rgba(0,0,0,0), ${glow})`, opacity: 0.3 * fade }} />
    <div style={{ ...abs, left: 0, right: 0, top: y - 4, height: 8, background: color, opacity: fade, boxShadow: `0 0 40px 14px ${glow}` }} />
  </>;
};

/**
 * Pick a tag box clear of the head: the calm top band of the frame first (the stills keep it empty), then the side
 * away from the head lower down.
 */
function tagBox(head: Rect | null, title: Rect | null, w = 560, h = 220): Rect {
  const headX = head ? (head.x0 + head.x1) / 2 : 540;
  const xs = headX > 540 ? [70, 1010 - w] : [1010 - w, 70];
  for (const y of [110, 820, 1140, 1300]) for (const x of xs) {
    const box = { x0: x, y0: y, x1: x + w, y1: y + h };
    if (!overlaps(box, head) && !overlaps(box, title)) return box;
  }
  return { x0: xs[0], y0: 1300, x1: xs[0] + w, y1: 1300 + h };
}

/** Where the hook title goes: high in the calm top band, a little smaller when the head is high, else low. */
function titlePlace(head: Rect | null) {
  const place = (top: number, size: number) => ({ top, size, rect: { x0: 60, y0: top, x1: 1020, y1: top + size * 2 + 10 } });
  if (!overlaps({ x0: 60, y0: 150, x1: 1020, y1: 470 }, head)) return place(170, 136);
  if (!overlaps({ x0: 60, y0: 110, x1: 1020, y1: 320 }, head)) return place(110, 100);
  return place(1140, 110);
}

// The end card: the clip framed at (170, 120), 740 × 1316, over its own blurred copy; the headline and call to action below.
const CARD = { x: 170, y: 120, w: 740, h: 1316 };
/** The card settles in over half a second, then keeps moving while it holds: a slow push-in of the card and of the clip in it. */
function cardMotion(t: number, at: number, until: number) {
  const p = settle((t - at) / 0.5), hold = clamp01((t - at) / Math.max(1, until - at));
  return { p, hold, card: (0.92 + 0.08 * p) * (1 + 0.035 * hold), clip: 1 + 0.06 * hold };
}
/** The head as the card shows it: in the card's own pixels (for effects inside the card) and on the stage. */
function cardHead(head: Rect | null, m: ReturnType<typeof cardMotion>) {
  const inside = scaleHole(scaleHole(holeOf(head), 0, 0, CARD.w / 1080), CARD.w / 2, CARD.h / 2, m.clip);
  const onStage = inside && scaleHole({ ...inside, x0: CARD.x + inside.x0, y0: CARD.y + inside.y0, x1: CARD.x + inside.x1, y1: CARD.y + inside.y1 },
    CARD.x + CARD.w / 2, CARD.y + CARD.h / 2, m.card);
  return { inside, onStage };
}
/** The card corner for the wordmark that keeps clear of the head as the clip shows it inside the card. */
function brandCorner(head: Rect | null, phone: Rect | null): CSSProperties {
  const k = CARD.w / 1080;
  const inCard = head && { x0: CARD.x + head.x0 * k, y0: CARD.y + head.y0 * k, x1: CARD.x + head.x1 * k, y1: CARD.y + head.y1 * k };
  const spots: [CSSProperties, Rect][] = [
    [{ left: 30, top: 28 }, { x0: CARD.x, y0: CARD.y, x1: CARD.x + 420, y1: CARD.y + 110 }],
    [{ right: 30, top: 28 }, { x0: CARD.x + CARD.w - 420, y0: CARD.y, x1: CARD.x + CARD.w, y1: CARD.y + 110 }],
    [{ left: 30, bottom: 28 }, { x0: CARD.x, y0: CARD.y + CARD.h - 110, x1: CARD.x + 420, y1: CARD.y + CARD.h }],
    [{ right: 30, bottom: 28 }, { x0: CARD.x + CARD.w - 420, y0: CARD.y + CARD.h - 110, x1: CARD.x + CARD.w, y1: CARD.y + CARD.h }],
  ];
  return (spots.find(([, zone]) => !overlaps(zone, inCard) && !overlaps(zone, phone)) ?? spots[2])[0];
}
/** The end card's phone leans on a bottom corner of the card, tilted outwards; the look draws it at 330 × 640 and it shows at `scale`. */
const PHONE = { w: 330, h: 640, scale: 0.92, y: 846, tilt: 5 };
/** A look may show its phone larger (end.phoneScale): it still stands on the card's bottom edge. */
const phoneTop = (scale: number) => PHONE.y + PHONE.h * (PHONE.scale - scale);
/** When the phone lands, in seconds after the end card starts. */
const PHONE_AT = 0.45;
/** The corner for the phone: the right one unless the head comes near it at any point of the card's motion; null when both are taken. */
function phoneSpot(head: Rect | null, at: number, until: number, scale = PHONE.scale): { rect: Rect; side: 1 | -1 } | null {
  const heads = [at + 0.5, until].map((time) => cardHead(head, cardMotion(time, at, until)).onStage);
  for (const side of [1, -1] as const) {
    const w = PHONE.w * scale, x0 = side > 0 ? CARD.x + CARD.w - w + 100 : CARD.x - 100;
    const rect = { x0, y0: phoneTop(scale), x1: x0 + w, y1: phoneTop(scale) + PHONE.h * scale };
    const reach = { x0: rect.x0 - 20, y0: rect.y0 - 30, x1: rect.x1 + 20, y1: rect.y1 }; // the tilt leans away from the card; the pop overshoots
    if (!heads.some((h) => overlaps(reach, h))) return { rect, side };
  }
  return null;
}

/**
 * The look's app screen over the blank screen of the held phone, inside the card. It is laid out on the clip's own
 * picture (9:16, covering the card inside its border, as the video does), a touch larger than the screen, with its
 * round corners; the SVG scales the look's 330 × 640 drawing to whatever size that is.
 */
const HeldScreen: FC<{ box: number[]; opacity: number; children: ReactNode }> = ({ box, opacity, children }) => {
  const pad = 0.0015, pct = (v: number) => `${v * 100}%`;
  return <div style={{ ...abs, inset: 0, containerType: "size" }}>
    <div style={{ ...abs, left: "50%", top: "50%", width: "max(100cqw, 56.25cqh)", height: "max(100cqh, 177.78cqw)", transform: "translate(-50%, -50%)" }}>
      <svg viewBox={`0 0 ${PHONE.w} ${PHONE.h}`} preserveAspectRatio="none" style={{ ...abs, left: pct(box[0] - pad), top: pct(box[1] - pad),
        width: pct(box[2] - box[0] + 2 * pad), height: pct(box[3] - box[1] + 2 * pad), borderRadius: "15% / 8%", overflow: "hidden", opacity }}>
        <foreignObject x={0} y={0} width={PHONE.w} height={PHONE.h}><div style={{ width: PHONE.w, height: PHONE.h }}>{children}</div></foreignObject>
      </svg>
    </div>
  </div>;
};

/** How long a card that animates once shows its card effect (a look's scan line sweeps once in it). */
const CARD_FX_ONCE = 2.4;
const EndCard: FC<{ look: Look; shot: Extract<GainScanShot, { kind: "end" }>; head: Rect | null; src: string; frames: number; start: number; frame: number; t: number; at: number; until: number;
  screen?: number[][]; log?: { exercise: string; dose?: string; muscle?: string; count?: string }; once?: boolean }> =
  ({ look, shot, head, src, frames, start, frame, t, at, until, screen, log, once = false }) => {
    const m = cardMotion(t, at, until), p = m.p, q = pop((t - at - 0.35) / 0.35);
    const { end } = look;
    // The call to action pulses while the card holds, unless the look closes softly or the card animates once.
    // Every variation's card animates once (2026-12-12): its clip, card effect and phone play once, then the card holds
    // still however long the closing line runs, so the end never visibly repeats. Only the slow push-in keeps going.
    const pulse = t >= at + 0.7 && !end.soft && !once ? 1 + 0.035 * Math.sin((t - at) * 5.2) : 1;
    // A look's larger phone steps down to the usual size, then a small one, before it is left out for lack of room.
    const sizes = [...new Set([end.phoneScale ?? PHONE.scale, PHONE.scale, 0.76])].filter((x) => x <= (end.phoneScale ?? PHONE.scale));
    const fits = end.Phone ? sizes.flatMap((size) => { const spot = phoneSpot(head, at, until, size); return spot ? [{ ...spot, size }] : []; })[0] : undefined;
    const phone = fits ?? null, ps = fits?.size ?? PHONE.scale, phoneAt = at + PHONE_AT, k = pop((t - phoneAt) / 0.4);
    // The phone the character holds shows the same app: its blank screen was found on every frame of the clip (LoopClip's frame).
    const held = end.Phone && end.heldScreen !== false && screen?.[once ? Math.min(Math.max(0, frame - start), Math.max(0, frames - 2)) : Math.max(0, frame - start) % Math.max(1, frames - 1)];
    return <>
      <LoopClip src={src} frames={frames} startFrame={start} frame={frame} once={once} style={{ filter: end.backdrop, transform: "scale(1.15)" }} />
      {end.tint && <div style={{ ...abs, inset: 0, background: end.tint }} />}
      <div style={{ ...abs, left: CARD.x, top: CARD.y, width: CARD.w, height: CARD.h, overflow: "hidden", ...end.frame,
        transform: `scale(${m.card})`, opacity: p }}>
        <LoopClip src={src} frames={frames} startFrame={start} frame={frame} once={once} style={{ transform: `scale(${m.clip})` }} />
        {end.Phone && held && t >= phoneAt && <div style={{ ...abs, inset: 0, transform: `scale(${m.clip})` }}>
          <HeldScreen box={held} opacity={clamp01((t - phoneAt) / 0.25)}><end.Phone t={t} at={phoneAt} {...log} bare /></HeldScreen></div>}
        {end.CardFx && (!once || t < at + CARD_FX_ONCE) && <ClearOf hole={cardHead(head, m).inside}><end.CardFx t={t} at={at} /></ClearOf>}
        <div style={{ ...abs, ...brandCorner(head, phone?.rect ?? null) }}>{end.brand}</div>
      </div>
      {end.Phone && phone && t >= phoneAt && <div style={{ ...abs, left: phone.rect.x0, top: phone.rect.y0, width: PHONE.w * ps, height: PHONE.h * ps,
        transformOrigin: "50% 100%", transform: `translateY(${(1 - k) * 80 + (once ? 0 : 5 * Math.sin((t - at) * 2.1))}px) rotate(${phone.side * PHONE.tilt}deg) scale(${0.6 + 0.4 * k})` }}>
        <div style={{ width: PHONE.w, height: PHONE.h, transformOrigin: "0 0", transform: `scale(${ps})` }}>
          <end.Phone t={t} at={phoneAt} {...log} /></div></div>}
      <div style={{ ...abs, left: 60, right: 60, top: 1480, textAlign: "center", opacity: p }}>
        {end.headline(shot.headline.split(/\s+/))}
        <div style={{ marginTop: 34, transform: `scale(${t >= at + 0.35 ? (0.75 + 0.25 * q) * pulse : 0})` }}>{end.cta(shot.cta)}</div>
      </div>
    </>;
  };

// ── Board shots ──────────────────────────────────────────────────────────────
// A passage that explains instead of demonstrating plays no clip: the character's empty board fills the frame (a
// Codex picture, public/gainscan/<character>/board.png) and the look draws the explainer on its surface, one item at
// a time. No character is on screen, so there is no face to keep clear.
type BoardArt = NonNullable<NonNullable<BaseProps["gainScan"]>["board"]>;
const boardItems = (shot: BoardShot) =>
  shot.board === "muscles" ? shot.muscles?.length ?? 0 : shot.board === "compare" ? (shot.wrong?.length ?? 0) + (shot.right?.length ?? 0)
    : shot.board === "week" ? shot.days?.length ?? 0 : shot.board === "points" ? shot.points?.length ?? 0 : shot.board === "flow" ? shot.flow?.length ?? 0 : shot.board === "fact" ? 1 : shot.steps?.length ?? 0;
/** When each item appears: on its cue word when the passage has one in time, else spread evenly through the passage. */
function boardReveals(shot: BoardShot, seg: Segment, from: number, to: number) {
  const n = boardItems(shot), first = from + 0.7, step = n > 1 ? Math.max(0.3, Math.min(0.9, (to - 1 - first) / (n - 1))) : 0;
  const times: number[] = [];
  for (let k = 0; k < n; k++) {
    const word = shot.cues?.[k], at = word ? cue(seg, word) : -1;
    const time = at >= from + 0.4 && at < to - 0.6 ? at : first + k * step;
    times.push(Math.max(time, k ? times[k - 1] + 0.18 : from + 0.4));
  }
  return times;
}
/** Monday-first day letters in the reel's language. */
function dayLetters(language?: string) {
  try {
    const format = new Intl.DateTimeFormat(language || "en", { weekday: "narrow", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i)))); // 1 January 2024 was a Monday
  } catch { return ["M", "T", "W", "T", "F", "S", "S"]; }
}
const BoardView: FC<{ look: Look; shot: BoardShot; art?: BoardArt; seg: Segment; from: number; to: number; language?: string }> =
  ({ look, shot, art, seg, from, to, language }) => {
    const clock = useClock(), { t } = clock, since = t - from;
    const a = art?.area ?? [0.1, 0.1, 0.9, 0.7];
    const area: Rect = { x0: a[0] * 1080, y0: a[1] * 1920, x1: a[2] * 1080, y1: a[3] * 1920 };
    const reveal = boardReveals(shot, seg, from, to);
    reveal.forEach((at) => sfx(clock, "pop", at, 0.4));
    // A slow push-in keeps the board alive while it is read.
    const push = 1 + 0.03 * clamp01(since / Math.max(1, to - from)) + 0.04 * (1 - settle(since / 0.22));
    const figure = shot.figure && art?.figures[shot.figure];
    return <Stage background={look.background}>
      <div style={{ ...abs, inset: 0, transform: `scale(${push})`, transformOrigin: "540px 760px" }}>
        {art && <Img src={staticFile(art.backdrop)} style={fill} />}
        {look.Board && <look.Board shot={shot} area={area} t={t} at={from} reveal={reveal} days={dayLetters(language)}
          figure={figure ? <Img src={staticFile(figure)} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : undefined} />}
      </div>
      <div style={{ ...abs, left: 60, right: 60, top: art?.caption ?? 1440, display: "flex", justifyContent: "center" }}>
        <WordCaptions seg={seg} t={t} render={look.caption} />
      </div>
      <look.Cut since={since} />
    </Stage>;
  };

/** How much a beat reel's picture bumps on every other beat, and how fast its clips play. */
const BUMP = 0.02, BEAT_SPEED = 1.25;

export const GainScanReel: FC<BaseProps & { shots: GainScanShot[] }> = (props) => {
  const look = lookOf(props.theme);
  look.fonts();
  const clock = useClock(), { t, frame, fps } = clock;
  const clips = props.gainScan?.clips;
  // A beat reel (server/pipeline/beat.js) is cut on `unit`-second steps of its soundtrack, counted from 0.
  const beat = props.gainScan?.beat?.unit ? props.gainScan.beat : undefined;
  const unit = beat?.unit ?? 0, speed = beat ? BEAT_SPEED : 1;
  const h = hookTime(beat?.unit, look.hook);
  let index = 0;
  props.segments.forEach((s, i) => { if (t >= s.start && i < props.shots.length) index = i; });
  const seg = props.segments[index], shot = props.shots[index];
  if (!seg || !shot) return <Stage background={look.background}>{null}</Stage>;
  const span = shotSpan(props.segments, index, props.durationInSeconds);
  const start = Math.round(span.from * fps);
  shotMark(clock, seg.start);
  props.shots.forEach((_, i) => { if (i) sfx(clock, "swish2", shotSpan(props.segments, i, props.durationInSeconds).from, beat ? 0.35 : 0.45); });
  if (shot.kind === "board")
    return <BoardView look={look} shot={shot} art={props.gainScan?.board} seg={seg} from={span.from} to={span.to} language={props.language} />;
  const clip = shot.clip ? clips?.[shot.clip] : undefined;

  const head0 = shot.clip ? headRect(clips, shot.clip) : null;
  const since = t - span.from;
  // The hook: the first shot with a muscle whose clip has a measured peak (older reels open as before).
  const muscle = index === 0 && (shot.kind === "hook" || shot.kind === "exercise") ? shot.muscle?.trim() ?? "" : "";
  const target = muscle ? clip?.targets?.[muscle.toLowerCase()] : undefined;
  const hooked = !!target;
  // A beat reel, or a look whose hook has the title first (look.hook.title 0), shows the title from the first frame.
  const titleFirst = !!beat || (hooked && h.title === 0);
  // With the title up, a spoken hook opens less zoomed in, and the title is placed clear of the head at that zoom too.
  const open = titleFirst && !beat ? 1.06 : 1.12;
  const freezing = hooked ? settle((since - h.pre) / 0.15) * (1 - settle((since - h.resume) / 0.25)) : 0;
  // Cuts land with a short punch-in, like an edit on the beat. The hook opens zoomed in, eases out into the peak and
  // pushes in a little while frozen.
  const punch = hooked
    ? since < h.pre ? open - (open - 1) * settle(since / h.pre) : 1 + (HOOK_PUSH - 1) * settle((since - h.pre) / h.freeze) * (1 - settle((since - h.resume) / 0.3))
    : index ? 1 + 0.04 * (1 - settle(since / 0.22)) : 1;
  // A beat reel's picture bumps on every other beat, except while the hook is frozen.
  const kick = beat ? t % (2 * unit) : Infinity;
  const still = hooked && since >= h.pre && since < h.resume + 0.1;
  const bump = beat && !still ? 1 + BUMP * (1 - settle(kick / 0.18)) : 1;
  // Overlays avoid the head where the zoom puts it, at the top of each bump too, so they hold still through the beat.
  const headNow = head0 && scaleAbout(head0, 540, 960, punch);
  const head = beat ? zoomHull(headNow, 1 + BUMP) : headNow;
  const ending = shot.kind === "end";
  // The end card's phone logs the reel's last exercise with a dose, or else its last exercise.
  const drills = props.shots.flatMap((x) => x.kind === "exercise" ? [{ exercise: x.exercise, dose: x.dose }] : []);
  // It prefers one with sets × reps (a phone row needs both) over a looser dose like "2 sets" or "30s".
  const logged = [...drills].reverse().find((x) => /\d\s*[x×]\s*\d/.test(x.dose ?? "")) ?? [...drills].reverse().find((x) => x.dose) ?? drills[drills.length - 1];
  const first = props.shots[0];
  const log = logged && { ...logged, muscle: first?.kind === "hook" || first?.kind === "exercise" ? first.muscle : undefined,
    count: `${drills.indexOf(logged) + 1}/${drills.length}` };
  // Each set the end card's phone logs lands with a soft tick.
  if (ending && clip && look.end.Phone) look.end.phoneTicks?.(log?.dose).forEach((at) => sfx(clock, "tick", span.from + PHONE_AT + at, 0.5));
  // On the hook the tag waits for the lock-on label to fade, so the two never show together. A beat reel has no
  // spoken cue, so its tags land half a step after the cut.
  const tagAt = shot.kind === "end" ? Infinity : shot.kind === "hook" ? span.from + h.resume + (beat ? 0.1 : 0.3)
    : beat ? Math.max(span.from + unit / 2, hooked ? span.from + h.resume + 0.1 : -Infinity)
    : Math.max(revealAt(seg, shot.cue), hooked ? span.from + h.resume + 0.3 : -Infinity);
  const title = props.shots[0]?.title;
  // A title shown from the first frame is placed once, clear of the head at every zoom of the hook (and of a beat
  // reel's bumps), so it never jumps between bands as the opening zoom eases out.
  const titleSpot = index === 0 && title ? titlePlace(titleFirst ? zoomHull(head0, beat ? open * (1 + BUMP) : open) : head) : null;
  const titleRect = titleSpot?.rect ?? null;
  // A beat reel numbers its exercise demos (2/4), so a viewer knows how many are coming.
  const demos = beat ? props.shots.flatMap((s, i) => (s.kind === "exercise" ? [i] : [])) : [];
  const count = shot.kind === "exercise" && demos.includes(index) && demos.length > 1 ? `${demos.indexOf(index) + 1}/${demos.length}` : undefined;
  const box = tagBox(head, titleRect, 560, (look.tagHeight ?? 220) + (count ? 56 : 0));
  const tagShown = shot.kind === "exercise" || shot.kind === "hook" || (shot.kind === "coach" && !!shot.label);
  const align = box.x0 < 300 ? "left" : "right";
  if (!beat && shot.kind === "exercise" && shot.dose) sfx(clock, "typekey", tagAt + 0.12, 0.5);
  if (!beat && shot.kind !== "end") sfx(clock, "pop", tagAt, 0.45);
  // Captions sit low unless the head is there; then they move above it.
  const captionLow = [1520, 1650].find((y) => !overlaps(captionBand(y), head)) ?? Math.max(120, (head?.y0 ?? 400) - 300);
  // On the hook the captions keep clear of the muscle when they can; when they cannot, they step aside while the
  // lock-on shows. A beat reel has no captions: nobody speaks over its demos.
  const muscleZone = hooked ? overZoom(lockBox(target)) : null;
  const captionTop = muscleZone ? [1520, 1650].find((y) => !overlaps(captionBand(y), head) && !overlaps(captionBand(y), muscleZone)) ?? captionLow : captionLow;
  const captionYields = !!muscleZone && overlaps(captionBand(captionTop), muscleZone);
  const captions = !beat;
  // The lock-on shows only on the frozen frame and zooms with it, so it is laid out unzoomed: clear of the head in that
  // frame (or of the clip's head box when that frame's head is unknown), and of the title and captions at every zoom.
  // The muscle tag only shows once the freeze ends, so the label beside the brackets may use its place.
  const frozenHead = target?.head ? padHead(target.head, FROZEN_PAD) : head0;
  const screen = [titleRect, captionYields || !captions ? null : captionBand(captionTop)].map(underZoom);
  const locked = hooked ? clearOf(lockBox(target), [frozenHead, ...screen]) : null;
  const lockSize = look.lock?.size(muscle) ?? [40 + 34 * [...muscle].length, 70];
  // Without room for the brackets the label still points out the muscle, from beside it.
  const anchor = locked ?? (hooked ? lockBox(target) : null);
  const lockLabel = anchor && labelSpot(anchor, [frozenHead, ...screen], lockSize[0], lockSize[1]);
  if (hooked) {
    sfx(clock, "boom_low", span.from, 0.7);
    if (!beat && look.hook?.open) sfx(clock, look.hook.open, span.from, 0.55);
    sfx(clock, "shutter", span.from + h.pre, 0.45);
    if (locked || lockLabel) sfx(clock, "beep_ok", span.from + h.lock, 0.45);
    if (title && !beat) sfx(clock, "slam", span.from + h.title, 0.4);
  }
  // A beat reel's title is on screen from the first frame: it lands with a short slam and kicks with the beat while
  // the hook plays. The slam stays inside the title band's margin, so it keeps clear of the head.
  // A look whose hook has the title first shows it the same way, without the beat.
  const titleKick = beat && index === 0 ? 1 + 0.035 * (1 - settle(since / 0.15)) + (still ? 0 : 0.015 * (1 - settle(kick / 0.15)))
    : titleFirst ? 1 + 0.05 * (1 - settle(since / 0.18)) : 1;

  return (
    <Stage background={look.background}>
      {clip && (ending
        ? <EndCard look={look} shot={shot} head={head0} src={clip.file} frames={clip.frames} start={start} frame={frame} t={t} at={span.from} until={span.to} screen={clip.screen} log={log} once />
        : <div style={{ ...abs, inset: 0, transform: `scale(${punch * bump})`,
          filter: freezing ? `saturate(${1 - 0.4 * freezing}) contrast(${1 + 0.12 * freezing})` : undefined }}>
          {hooked && target
            ? <HookClip src={clip.file} frames={clip.frames} peak={target.frame} startFrame={start} frame={frame} fps={fps} h={h} speed={speed} />
            : <LoopClip src={clip.file} frames={clip.frames} startFrame={start} frame={frame} speed={speed} />}
        </div>)}
      {!ending && <>
        {look.vignette && <>
          {/* A soft vignette keeps the labels readable on any frame. */}
          <div style={{ ...abs, inset: 0, background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(5,6,3,.55) 100%)" }} />
          <div style={{ ...abs, left: 0, right: 0, bottom: 0, height: 560, background: "linear-gradient(rgba(5,6,3,0), rgba(5,6,3,.6))" }} />
        </>}
        {look.Decor && <look.Decor t={t} avoid={[head, tagShown ? box : null, titleRect]} />}
        {hooked && <ClearOf hole={scaleHole(holeOf(head0), 540, 960, punch)}><ScanSweep look={look} since={since} h={h} /></ClearOf>}
        {hooked && <div style={{ ...abs, inset: 0, transform: `scale(${punch})` }}>
          <Lock look={look} muscle={muscle} box={locked} anchor={anchor} spot={lockLabel} since={since} h={h} /></div>}
        {titleSpot && title && (titleFirst
          ? <div style={{ ...abs, inset: 0, transformOrigin: `540px ${titleSpot.top + titleSpot.size}px`, transform: `scale(${titleKick})` }}>
            <look.Title title={title} t={10} top={titleSpot.top} size={titleSpot.size} />
          </div>
          : hooked
          // The title slams in once the scan has locked on.
          ? since >= h.title && <div style={{ ...abs, inset: 0, transformOrigin: `540px ${titleSpot.top + titleSpot.size}px`,
            transform: `scale(${1 + 0.35 * (1 - settle((since - h.title) / 0.18))})` }}>
            <look.Title title={title} t={(since - h.title) * 3} top={titleSpot.top} size={titleSpot.size} />
          </div>
          : <look.Title title={title} t={t} top={titleSpot.top} size={titleSpot.size} />)}
        {shot.kind === "hook" && <look.Tag name={shot.muscle} role="muscle" at={tagAt} t={t} box={box} align={align} />}
        {shot.kind === "exercise" && <look.Tag name={shot.exercise} value={shot.dose} count={count} role="move" at={tagAt} t={t} box={box} align={align} />}
        {shot.kind === "coach" && shot.label && <look.Tag name={shot.label} role="tip" at={tagAt} t={t} box={box} align={align} />}
        {captions && <div style={{ ...abs, left: 60, right: 60, top: captionTop, display: "flex", justifyContent: "center",
          opacity: captionYields && (locked || lockLabel) ? 1 - clamp01((since - h.lock + 0.12) / 0.12) * (1 - clamp01((since - h.resume) / 0.2)) : 1 }}>
          <WordCaptions seg={seg} t={t} render={look.caption} />
        </div>}
      </>}
      {/* The cut lands on the new shot, so it keeps clear of that shot's head where the punch-in or the end card puts it. */}
      <ClearOf blend={look.cutBlend}
        hole={ending ? cardHead(head0, cardMotion(t, span.from, span.to)).onStage : scaleHole(holeOf(head0), 540, 960, punch * bump)}>
        {!hooked && <look.Cut since={since} />}
      </ClearOf>
    </Stage>
  );
};
