// The GainScan family: a workout reel with one recurring character per variation (SCAN in Variation 0's dark neon-lime
// gym; server/gainscan-looks.js lists the others). Every passage plays its own looping clip (a Codex still animated by
// Wan 2.2) with a hard cut and the look's transition. Exercise shots get the exercise name and a typed-in sets × reps tag;
// coach shots a short label; the first shot the hook title; the last passage is the GainScan end card.
// This file places everything clear of the character's head (art.head, padded); ./looks.tsx draws it in each
// variation's fonts and palette, picked by the style ID in props.theme.
import type { CSSProperties, FC } from "react";
import { OffthreadVideo, Sequence, staticFile } from "remotion";
import { useClock } from "../kit/core/hooks";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, clamp01, pop, revealAt, settle, Stage, WordCaptions } from "../coach/common";
import { lookOf, overlaps, type Look, type Rect } from "./looks";

export { Mark } from "./looks";

/** The first shot also carries the hook title. */
export type GainScanShot = (
  | { kind: "exercise"; exercise: string; view: string; dose?: string; cue?: string; clip: string }
  | { kind: "coach"; label?: string; view: string; cue?: string; clip: string }
  | { kind: "end"; headline: string; cta: string; view: string; clip: string }) & { title?: string };
type Clips = NonNullable<BaseProps["gainScan"]>["clips"];

/** Where the character's head travels during the clip (measured on frames through it) on the 1080×1920 stage, padded, or null. */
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
/** The card corner for the wordmark that keeps clear of the head as the clip shows it inside the card. */
function brandCorner(head: Rect | null): CSSProperties {
  const k = CARD.w / 1080;
  const inCard = head && { x0: CARD.x + head.x0 * k, y0: CARD.y + head.y0 * k, x1: CARD.x + head.x1 * k, y1: CARD.y + head.y1 * k };
  const spots: [CSSProperties, Rect][] = [
    [{ left: 30, top: 28 }, { x0: CARD.x, y0: CARD.y, x1: CARD.x + 420, y1: CARD.y + 110 }],
    [{ right: 30, top: 28 }, { x0: CARD.x + CARD.w - 420, y0: CARD.y, x1: CARD.x + CARD.w, y1: CARD.y + 110 }],
    [{ left: 30, bottom: 28 }, { x0: CARD.x, y0: CARD.y + CARD.h - 110, x1: CARD.x + 420, y1: CARD.y + CARD.h }],
    [{ right: 30, bottom: 28 }, { x0: CARD.x + CARD.w - 420, y0: CARD.y + CARD.h - 110, x1: CARD.x + CARD.w, y1: CARD.y + CARD.h }],
  ];
  return (spots.find(([, zone]) => !overlaps(zone, inCard)) ?? spots[2])[0];
}

const EndCard: FC<{ look: Look; shot: Extract<GainScanShot, { kind: "end" }>; head: Rect | null; src: string; frames: number; start: number; frame: number; t: number; at: number; until: number }> =
  ({ look, shot, head, src, frames, start, frame, t, at, until }) => {
    const p = settle((t - at) / 0.5), q = pop((t - at - 0.35) / 0.35);
    // The card keeps moving while it holds: a slow push-in and a pulsing call to action.
    const hold = clamp01((t - at) / Math.max(1, until - at));
    const pulse = t >= at + 0.7 ? 1 + 0.035 * Math.sin((t - at) * 5.2) : 1;
    const { end } = look;
    return <>
      <LoopClip src={src} frames={frames} startFrame={start} frame={frame} style={{ filter: end.backdrop, transform: "scale(1.15)" }} />
      {end.tint && <div style={{ ...abs, inset: 0, background: end.tint }} />}
      <div style={{ ...abs, left: CARD.x, top: CARD.y, width: CARD.w, height: CARD.h, overflow: "hidden", ...end.frame,
        transform: `scale(${(0.92 + 0.08 * p) * (1 + 0.035 * hold)})`, opacity: p }}>
        <LoopClip src={src} frames={frames} startFrame={start} frame={frame} style={{ transform: `scale(${1 + 0.06 * hold})` }} />
        {end.CardFx && <end.CardFx t={t} at={at} />}
        <div style={{ ...abs, ...brandCorner(head) }}>{end.brand}</div>
      </div>
      <div style={{ ...abs, left: 60, right: 60, top: 1480, textAlign: "center", opacity: p }}>
        {end.headline(shot.headline.split(/\s+/))}
        <div style={{ marginTop: 34, transform: `scale(${t >= at + 0.35 ? (0.75 + 0.25 * q) * pulse : 0})` }}>{end.cta(shot.cta)}</div>
      </div>
    </>;
  };

export const GainScanReel: FC<BaseProps & { shots: GainScanShot[] }> = (props) => {
  const look = lookOf(props.theme);
  look.fonts();
  const clock = useClock(), { t, frame, fps } = clock;
  const clips = props.gainScan?.clips;
  let index = 0;
  props.segments.forEach((s, i) => { if (t >= s.start && i < props.shots.length) index = i; });
  const seg = props.segments[index], shot = props.shots[index];
  if (!seg || !shot) return <Stage background={look.background}>{null}</Stage>;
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
  const titleSpot = index === 0 && title ? titlePlace(head) : null;
  const titleRect = titleSpot?.rect ?? null;
  const box = tagBox(head, titleRect, 560, look.tagHeight ?? 220);
  const tagShown = (shot.kind === "exercise") || (shot.kind === "coach" && !!shot.label);
  const align = box.x0 < 300 ? "left" : "right";
  if (shot.kind === "exercise" && shot.dose) sfx(clock, "typekey", tagAt + 0.12, 0.5);
  if (shot.kind !== "end") sfx(clock, "pop", tagAt, 0.45);
  // Captions sit low unless the head is there; then they move above it.
  const captionTop = [1520, 1650].find((y) => !overlaps({ x0: 50, y0: y - 20, x1: 1030, y1: y + 200 }, head)) ?? Math.max(120, (head?.y0 ?? 400) - 300);

  return (
    <Stage background={look.background}>
      {clip && (ending
        ? <EndCard look={look} shot={shot} head={head} src={clip.file} frames={clip.frames} start={start} frame={frame} t={t} at={span.from} until={span.to} />
        : <div style={{ ...abs, inset: 0, transform: `scale(${punch})` }}>
          <LoopClip src={clip.file} frames={clip.frames} startFrame={start} frame={frame} />
        </div>)}
      {!ending && <>
        {look.vignette && <>
          {/* A soft vignette keeps the labels readable on any frame. */}
          <div style={{ ...abs, inset: 0, background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(5,6,3,.55) 100%)" }} />
          <div style={{ ...abs, left: 0, right: 0, bottom: 0, height: 560, background: "linear-gradient(rgba(5,6,3,0), rgba(5,6,3,.6))" }} />
        </>}
        {look.Decor && <look.Decor t={t} avoid={[head, tagShown ? box : null, titleRect]} />}
        {titleSpot && title && <look.Title title={title} t={t} top={titleSpot.top} size={titleSpot.size} />}
        {shot.kind === "exercise" && <look.Tag name={shot.exercise} value={shot.dose} at={tagAt} t={t} box={box} align={align} />}
        {shot.kind === "coach" && shot.label && <look.Tag name={shot.label} at={tagAt} t={t} box={box} align={align} />}
        <div style={{ ...abs, left: 60, right: 60, top: captionTop, display: "flex", justifyContent: "center" }}>
          <WordCaptions seg={seg} t={t} render={look.caption} />
        </div>
      </>}
      <look.Cut since={since} />
    </Stage>
  );
};
