// GainScan Reel: a workout reel with one recurring faceless character, SCAN, in one dark neon-lime gym.
// Every passage plays its own looping clip (a Codex still animated by Wan 2.2) with a hard cut and a lime scan sweep.
// Exercise shots get the exercise name and a typed-in sets × reps tag; coach shots a short label; the first shot the
// hook title; the last passage is the GainScan end card. Nothing is placed over SCAN's head (art.head, padded).
import type { CSSProperties, FC } from "react";
import { OffthreadVideo, Sequence, staticFile } from "remotion";
import { useClock } from "../kit/core/hooks";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, CJK, clamp01, loadFont, pop, revealAt, settle, Stage, WordCaptions } from "../coach/common";

/** The first shot also carries the hook title. */
export type GainScanShot = (
  | { kind: "exercise"; exercise: string; view: string; dose?: string; cue?: string; clip: string }
  | { kind: "coach"; label?: string; view: string; cue?: string; clip: string }
  | { kind: "end"; headline: string; cta: string; view: string; clip: string }) & { title?: string };
type Clips = NonNullable<BaseProps["gainScan"]>["clips"];

loadFont("Anton", "Anton.ttf");
loadFont("DM Sans", "DMSans.ttf", "100 1000");
loadFont("Dela Gothic One", "DelaGothicOne.ttf");

const INK = "#0B0D08", LIME = "#C8FF00", WHITE = "#FFFFFF";
const DISPLAY = `Anton, 'Arial Narrow', Impact, ${CJK}`;
const WIDE = `'Dela Gothic One', Anton, Impact, ${CJK}`;
const SANS = `'DM Sans', Arial, ${CJK}`;
const SWEEP = 0.38;

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Rect, b: Rect | null) => !!b && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** Where SCAN's head travels during the clip (measured on frames through it) on the 1080×1920 stage, padded, or null. */
function headRect(clips: Clips | undefined, id: string): Rect | null {
  const h = clips?.[id]?.head;
  if (!h) return null;
  return { x0: h[0] * 1080 - 60, y0: h[1] * 1920 - 50, x1: h[2] * 1080 + 60, y1: h[3] * 1920 + 50 };
}

/** The shot on screen: passage i plays from its start (the first from 0) until the next passage. */
function shotSpan(segments: Segment[], i: number, duration: number) {
  return { from: i === 0 ? 0 : segments[i].start, to: segments[i + 1]?.start ?? duration };
}

/** A clip that repeats for as long as its passage lasts. Each loop restarts the video at its first frame. */
const LoopClip: FC<{ src: string; frames: number; startFrame: number; frame: number; style?: CSSProperties }> = ({ src, frames, startFrame, frame, style }) => {
  const length = Math.max(1, frames - 1);
  const loopStart = startFrame + Math.floor(Math.max(0, frame - startFrame) / length) * length;
  return <Sequence from={loopStart} durationInFrames={length} layout="none">
    <OffthreadVideo src={staticFile(src)} muted style={{ ...abs, inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }} />
  </Sequence>;
};

/** The GainScan mark: two nested upward chevrons, as on the app icon. */
const Mark: FC<{ size: number; color?: string }> = ({ size, color = LIME }) =>
  <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: "block" }}>
    <path d="M14 88 L50 14 L86 88" fill="none" stroke={color} strokeWidth="13" strokeLinejoin="miter" strokeLinecap="square" />
    <path d="M34 88 L50 56 L66 88" fill="none" stroke={color} strokeWidth="9" strokeLinejoin="miter" strokeLinecap="square" opacity="0.75" />
  </svg>;

/** Scan brackets in the corners of the frame, like the app's AI scan screens. */
const Brackets: FC<{ inset: number; size: number; t: number }> = ({ inset, size, t }) => {
  const glow = 0.55 + 0.25 * Math.sin(t * 2.2);
  const corner = (x: "left" | "right", y: "top" | "bottom"): CSSProperties => ({ ...abs, [x]: inset, [y]: inset, width: size, height: size,
    [`border${y === "top" ? "Top" : "Bottom"}`]: `6px solid ${LIME}`, [`border${x === "left" ? "Left" : "Right"}`]: `6px solid ${LIME}`, opacity: glow,
    filter: `drop-shadow(0 0 10px ${LIME})` });
  return <>{(["left", "right"] as const).flatMap((x) => (["top", "bottom"] as const).map((y) => <div key={x + y} style={corner(x, y)} />))}</>;
};

/** The lime scan line that sweeps down the frame on every cut. */
const Sweep: FC<{ since: number }> = ({ since }) => {
  if (since < 0 || since > SWEEP) return null;
  const y = settle(since / SWEEP) * 1920;
  const fade = 1 - clamp01((since - SWEEP * 0.6) / (SWEEP * 0.4));
  return <>
    <div style={{ ...abs, left: 0, right: 0, top: 0, height: y, background: `linear-gradient(rgba(200,255,0,0), rgba(200,255,0,${0.16 * fade}))` }} />
    <div style={{ ...abs, left: 0, right: 0, top: y - 4, height: 8, background: LIME, opacity: fade, boxShadow: `0 0 40px 14px rgba(200,255,0,${0.55 * fade})` }} />
  </>;
};

/** The vertical brand watermark on an edge clear of SCAN's head and the tag: left, right, then lower down. */
const Watermark: FC<{ avoid: (Rect | null)[] }> = ({ avoid }) => {
  const spots = [["left", 980], ["right", 980], ["left", 1380], ["right", 1380]] as const;
  const [side, top] = spots.find(([side, y]) => {
    const zone = side === "left" ? { x0: 20, y0: y - 290, x1: 112, y1: y + 290 } : { x0: 968, y0: y - 290, x1: 1060, y1: y + 290 };
    return avoid.every((r) => !overlaps(zone, r));
  }) ?? spots[0];
  return <div style={{ ...abs, top, [side]: 64, transform: `translate(${side === "left" ? "-50%" : "50%"}, -50%) rotate(-90deg)`,
    whiteSpace: "nowrap", font: `400 54px/1 ${DISPLAY}`, letterSpacing: "0.06em", fontStyle: "italic" }}>
    <span style={{ color: LIME }}>GAIN</span><span style={{ color: WHITE }}>SCAN</span>
  </div>;
};

/** The headline face of the app: condensed, upright caps with a forward lean. */
const lean: CSSProperties = { transform: "skewX(-9deg)", textTransform: "uppercase" };

/**
 * Pick a tag box clear of SCAN's head: the calm top band of the frame first (the stills keep it empty), then the side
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

/** The exercise name and its sets × reps tag, typed in on the cue word like a reel overlay. */
const Tag: FC<{ name?: string; value?: string; at: number; t: number; box: Rect; align: "left" | "right" }> = ({ name, value, at, t, box, align }) => {
  if (t < at) return null;
  const chars = [...(value ?? "")];
  const shown = Math.ceil(chars.length * clamp01((t - at - 0.12) / Math.max(0.25, chars.length * 0.07)));
  const p = pop((t - at) / 0.3);
  return <div style={{ ...abs, left: box.x0, top: box.y0, width: box.x1 - box.x0, textAlign: align, transformOrigin: `${align} top` }}>
    {name && <div style={{ display: "inline-block", ...lean, background: LIME, color: INK, padding: "10px 22px 6px", font: `400 48px/1.05 ${DISPLAY}`,
      opacity: clamp01((t - at) / 0.15), transform: `skewX(-9deg) scale(${0.7 + 0.3 * p})`, transformOrigin: `${align} center`, maxWidth: box.x1 - box.x0 }}>{name}</div>}
    {value && <div style={{ marginTop: 14, font: `400 ${chars.length > 6 ? 92 : 124}px/1 ${WIDE}`, color: LIME, letterSpacing: "-0.02em",
      textShadow: "0 4px 0 rgba(0,0,0,.55), 0 0 26px rgba(0,0,0,.6)", whiteSpace: "nowrap" }}>
      {chars.slice(0, shown).join("")}{shown < chars.length && <span style={{ color: WHITE }}>|</span>}
    </div>}
  </div>;
};

/** Where the hook title goes: high in the calm top band, a little smaller when SCAN's head is high, else low. */
function titlePlace(head: Rect | null) {
  const place = (top: number, size: number) => ({ top, size, rect: { x0: 60, y0: top, x1: 1020, y1: top + size * 2 + 10 } });
  if (!overlaps({ x0: 60, y0: 150, x1: 1020, y1: 470 }, head)) return place(170, 136);
  if (!overlaps({ x0: 60, y0: 110, x1: 1020, y1: 320 }, head)) return place(110, 100);
  return place(1140, 110);
}
/** The hook title over the first shot. */
const Title: FC<{ title: string; t: number; head: Rect | null }> = ({ title, t, head }) => {
  const words = title.split(/\s+/);
  const { top, size } = titlePlace(head);
  const p = settle(t / 0.45);
  return <div style={{ ...abs, left: 70, right: 70, top, textAlign: "center", opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
    <div style={{ ...lean, font: `400 ${size}px/0.95 ${DISPLAY}`, color: WHITE, textShadow: "0 6px 0 rgba(0,0,0,.6), 0 0 40px rgba(0,0,0,.55)" }}>
      {words.map((w, i) => <span key={i} style={{ color: i === words.length - 1 ? LIME : WHITE }}>{i ? " " : ""}{w}</span>)}
    </div>
  </div>;
};

/** The closing card: the clip framed over its own blurred copy, the headline and the GainScan call to action. */
const EndCard: FC<{ shot: Extract<GainScanShot, { kind: "end" }>; src: string; frames: number; start: number; frame: number; t: number; at: number; until: number }> =
  ({ shot, src, frames, start, frame, t, at, until }) => {
    const p = settle((t - at) / 0.5), q = pop((t - at - 0.35) / 0.35);
    // The card keeps moving while it holds: a slow push-in, a scan line passing over SCAN and a pulsing call to action.
    const hold = clamp01((t - at) / Math.max(1, until - at));
    const scanY = (((t - at - 0.6) % 1.8) + 1.8) % 1.8 / 1.8;
    const pulse = t >= at + 0.7 ? 1 + 0.035 * Math.sin((t - at) * 5.2) : 1;
    const words = shot.headline.split(/\s+/);
    return <>
      <LoopClip src={src} frames={frames} startFrame={start} frame={frame} style={{ filter: "blur(34px) brightness(0.45)", transform: "scale(1.15)" }} />
      <div style={{ ...abs, left: 170, top: 120, width: 740, height: 1316, borderRadius: 34, overflow: "hidden",
        border: `5px solid ${LIME}`, boxShadow: `0 0 60px rgba(200,255,0,.35), 0 30px 80px rgba(0,0,0,.7)`, transform: `scale(${(0.92 + 0.08 * p) * (1 + 0.035 * hold)})`, opacity: p }}>
        <LoopClip src={src} frames={frames} startFrame={start} frame={frame} style={{ transform: `scale(${1 + 0.06 * hold})` }} />
        {t >= at + 0.6 && <div style={{ ...abs, left: 0, right: 0, top: `${scanY * 100}%`, height: 6, background: LIME, opacity: 0.75 * Math.sin(scanY * Math.PI),
          boxShadow: `0 0 30px 10px rgba(200,255,0,.35)` }} />}
        <div style={{ ...abs, left: 30, top: 28, display: "flex", alignItems: "center", gap: 14 }}>
          <Mark size={54} />
          <div style={{ font: `400 46px/1 ${DISPLAY}`, color: WHITE, letterSpacing: "0.08em" }}>GAINSCAN</div>
        </div>
      </div>
      <div style={{ ...abs, left: 60, right: 60, top: 1480, textAlign: "center", opacity: p }}>
        <div style={{ ...lean, font: `400 118px/0.98 ${DISPLAY}`, color: WHITE, textShadow: "0 6px 0 rgba(0,0,0,.6)" }}>
          {words.map((w, i) => <span key={i} style={{ color: i === words.length - 1 ? LIME : WHITE }}>{i ? " " : ""}{w}</span>)}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 20, marginTop: 34, background: LIME, color: INK, borderRadius: 999,
          padding: "22px 46px", font: `700 50px/1 ${SANS}`, transform: `scale(${t >= at + 0.35 ? (0.75 + 0.25 * q) * pulse : 0})` }}>
          {shot.cta}<span style={{ font: `700 54px/1 ${SANS}` }}>→</span>
        </div>
      </div>
    </>;
  };

export const GainScanReel: FC<BaseProps & { shots: GainScanShot[] }> = (props) => {
  const clock = useClock(), { t, frame, fps } = clock;
  const clips = props.gainScan?.clips;
  let index = 0;
  props.segments.forEach((s, i) => { if (t >= s.start && i < props.shots.length) index = i; });
  const seg = props.segments[index], shot = props.shots[index];
  if (!seg || !shot) return <Stage background={INK}>{null}</Stage>;
  const span = shotSpan(props.segments, index, props.durationInSeconds);
  const clip = clips?.[shot.clip];
  const start = Math.round(span.from * fps);
  shotMark(clock, seg.start);
  props.shots.forEach((_, i) => { if (i) sfx(clock, "swish2", shotSpan(props.segments, i, props.durationInSeconds).from, 0.45); });

  const head = headRect(clips, shot.clip);
  const since = t - span.from;
  // Cuts land with a short punch-in, like an edit on the beat.
  const punch = index ? 1 + 0.04 * (1 - settle(since / 0.22)) : 1;
  const ending = shot.kind === "end";
  const tagAt = shot.kind === "end" ? Infinity : revealAt(seg, shot.cue);
  const title = props.shots[0]?.title;
  const titleRect = index === 0 && title ? titlePlace(head).rect : null;
  const box = tagBox(head, titleRect);
  const tagShown = (shot.kind === "exercise") || (shot.kind === "coach" && !!shot.label);
  const align = box.x0 < 300 ? "left" : "right";
  if (shot.kind === "exercise" && shot.dose) sfx(clock, "typekey", tagAt + 0.12, 0.5);
  if (shot.kind !== "end") sfx(clock, "pop", tagAt, 0.45);
  // Captions sit low unless SCAN's head is there; then they move above him.
  const captionTop = [1520, 1650].find((y) => !overlaps({ x0: 50, y0: y - 20, x1: 1030, y1: y + 200 }, head)) ?? Math.max(120, (head?.y0 ?? 400) - 300);

  return (
    <Stage background={INK}>
      {clip && (ending
        ? <EndCard shot={shot} src={clip.file} frames={clip.frames} start={start} frame={frame} t={t} at={span.from} until={span.to} />
        : <div style={{ ...abs, inset: 0, transform: `scale(${punch})` }}>
          <LoopClip src={clip.file} frames={clip.frames} startFrame={start} frame={frame} />
        </div>)}
      {!ending && <>
        {/* A soft vignette keeps the labels readable on any frame. */}
        <div style={{ ...abs, inset: 0, background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(5,6,3,.55) 100%)" }} />
        <div style={{ ...abs, left: 0, right: 0, bottom: 0, height: 560, background: "linear-gradient(rgba(5,6,3,0), rgba(5,6,3,.6))" }} />
        <Brackets inset={44} size={86} t={t} />
        <Watermark avoid={[head, tagShown ? box : null, titleRect]} />
        {index === 0 && title && <Title title={title} t={t} head={head} />}
        {shot.kind === "exercise" && <Tag name={shot.exercise} value={shot.dose} at={tagAt} t={t} box={box} align={align} />}
        {shot.kind === "coach" && shot.label && <Tag name={shot.label} at={tagAt} t={t} box={box} align={align} />}
        <div style={{ ...abs, left: 60, right: 60, top: captionTop, display: "flex", justifyContent: "center" }}>
          <WordCaptions seg={seg} t={t} render={(words, joiner) => (
            <div style={{ textAlign: "center", font: `400 78px/1.08 ${DISPLAY}`, color: WHITE, textTransform: "uppercase",
              WebkitTextStroke: `10px ${INK}`, paintOrder: "stroke fill", maxWidth: 940 }}>
              {words.map((w, i) => <span key={i}>{i ? joiner : ""}<span style={w.active ? { color: LIME } : undefined}>{w.text}</span></span>)}
            </div>
          )} />
        </div>
      </>}
      <Sweep since={since} />
    </Stage>
  );
};
