// Stick Story: an interactive "what would you do?" story. One recurring ink stick figure lives in painted scenes.
// Each passage cuts between 1–3 painted frames on spoken words. Frames in a new place arrive with an ink-brush wipe.
// Paper cards are taped onto the frame for numbers, lists, messages, calls and clocks; a burning fuse marks the time
// left in the story, and the last passage splits into an A/B choice for the comments.
import type { CSSProperties, FC } from "react";
import { Img, staticFile } from "remotion";
import { useClock } from "../kit/core/hooks";
import { cue as cueTime } from "../kit/core/captions";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, CJK, clamp01, loadFont, pop, revealAt, settle, spread, Stage, WordCaptions } from "../coach/common";

export type StickFrame = { art: string; framing: string; move?: "push" | "pull" | "left" | "right" | "shake"; cue?: string };
export type StickCard =
  | { kind: "stat"; label: string; value: string; note?: string; cue?: string }
  | { kind: "clock"; label: string; value: string; note?: string; cue?: string }
  | { kind: "list"; label: string; items: string[]; cue?: string }
  | { kind: "text"; from: string; text: string; cue?: string }
  | { kind: "call"; from: string; cue?: string };
export type StickShot = {
  /** How the narrator reads this passage (narration only). */
  tone: "calm" | "tense" | "urgent";
  frames: StickFrame[];
  card?: StickCard;
  choice?: { ask: string; a: string; aNote?: string; b: string; bNote?: string };
};

loadFont("Anton", "Anton.ttf");
loadFont("DM Sans", "DMSans.ttf", "100 1000");

const INK = "#121014", PAPER = "#F4EBD8", SCARF = "#F2B705", ALERT = "#D8432E";
const DISPLAY = `Anton, 'Arial Narrow', Impact, ${CJK}`;
const SANS = `'DM Sans', Arial, ${CJK}`;
type Art = NonNullable<BaseProps["stickStory"]>["art"];

/** Every frame of the reel with the time it appears. */
type Cut = { art: string; move: StickFrame["move"]; at: number; end: number; shot: number; place: string };
function timeline(shots: StickShot[], segments: Segment[], art: Art | undefined, duration: number): Cut[] {
  const cuts: Cut[] = [];
  shots.forEach((shot, i) => {
    const seg = segments[i];
    if (!seg) return;
    let last = i === 0 ? 0 : seg.start;
    shot.frames.forEach((f, k) => {
      let at = k === 0 ? last : cueTime(seg, f.cue ?? "");
      // A cue that cannot be timed, or one too close to the last cut, still gets a fair share of the passage.
      if (k > 0 && (!(at > last + 0.6) || at > seg.end - 0.5)) at = Math.min(seg.end - 0.5, last + Math.max(0.8, (seg.end - seg.start) / shot.frames.length));
      cuts.push({ art: f.art, move: f.move, at, end: duration, shot: i, place: art?.[f.art]?.place ?? f.art });
      last = at;
    });
  });
  cuts.forEach((c, i) => { if (cuts[i + 1]) c.end = cuts[i + 1].at; });
  return cuts;
}

// The camera on a painted frame.
function camera(move: StickFrame["move"], u: number, since: number): CSSProperties {
  const k = settle(u);
  const quake = move === "shake" ? Math.max(0, 1 - since / 0.55) : 0;
  const qx = Math.sin(since * 70) * 22 * quake, qy = Math.cos(since * 53) * 16 * quake;
  const scale = move === "pull" ? 1.2 - 0.12 * k : move === "left" || move === "right" ? 1.12 : 1.04 + 0.12 * k;
  const drift = move === "left" ? 36 - 72 * k : move === "right" ? -36 + 72 * k : 0;
  return { transform: `translate(${drift + qx}px, ${qy}px) scale(${scale})`, transformOrigin: "50% 42%" };
}

const Painting: FC<{ src: string; style: CSSProperties }> = ({ src, style }) =>
  <Img src={staticFile(src)} style={{ ...abs, inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }} />;

// The ink-brush wipe: a ragged diagonal edge sweeps across and leaves the new place behind it.
const WIPE = 0.42;
function brushEdge(p: number) {
  const pts: string[] = [];
  const x = (y: number) => -260 + (1080 + 520) * p + Math.sin(y * 0.021 + 1.3) * 38 + Math.sin(y * 0.07) * 14 - (y - 960) * 0.18;
  for (let y = 0; y <= 1920; y += 60) pts.push(`${x(y).toFixed(1)}px ${y}px`);
  return pts;
}
const InkWipe: FC<{ p: number; children: React.ReactNode }> = ({ p, children }) => {
  const edge = brushEdge(p);
  const reveal = `polygon(0 0, ${edge.join(", ")}, 0 1920px)`;
  const band = brushEdge(Math.min(1, p + 0.07));
  const stroke = `polygon(${edge.join(", ")}, ${[...band].reverse().join(", ")})`;
  return <>
    <div style={{ ...abs, inset: 0, clipPath: reveal }}>{children}</div>
    {p < 1 && <div style={{ ...abs, inset: 0, background: INK, clipPath: stroke }} />}
  </>;
};

// ── Paper cards ──────────────────────────────────────────────────────────────
const Tape: FC<{ left: number; tilt: number }> = ({ left, tilt }) =>
  <div style={{ ...abs, top: -26, left, width: 150, height: 52, background: "rgba(242,183,5,.82)", transform: `rotate(${tilt}deg)`,
    boxShadow: "0 2px 0 rgba(0,0,0,.12)", clipPath: "polygon(3% 0,97% 4%,100% 50%,96% 100%,2% 95%,0 50%)" }} />;

const Note: FC<{ at: number; t: number; tilt: number; children: React.ReactNode; box: Box }> = ({ at, t, tilt, children, box }) => {
  if (t < at) return null;
  const p = pop((t - at) / 0.34), width = box.w;
  return (
    <div style={{ ...abs, left: box.x, top: box.y, width, opacity: clamp01((t - at) / 0.08),
      transform: `rotate(${tilt}deg) scale(${1.25 - 0.25 * p})`, transformOrigin: "50% 0%" }}>
      <div style={{ position: "relative", background: PAPER, border: `6px solid ${INK}`, borderRadius: 6, padding: "40px 48px 36px",
        boxShadow: `12px 14px 0 rgba(18,16,20,.55)` }}>
        <Tape left={width / 2 - 75} tilt={-tilt * 2} />
        {children}
      </div>
    </div>
  );
};
const Label: FC<{ children: React.ReactNode; color?: string }> = ({ children, color = INK }) =>
  <div style={{ font: `800 30px/1.1 ${SANS}`, letterSpacing: "0.16em", textTransform: "uppercase", color, opacity: 0.85 }}>{children}</div>;

// ── Keeping faces clear ──────────────────────────────────────────────────────
// Each painted frame records its characters' head boxes (server/stickstory-art.js). Cards and the ending are
// placed where they cover no face for as long as they are on screen, including every camera move on the frame.
type Box = { x: number; y: number; w: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };
const ORIGIN = { x: 540, y: 1920 * 0.42 };
const area = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/** Where a frame's faces can be on the stage over its whole camera move (with the cut's punch-in and a margin). */
function faceRects(art: Art | undefined, cut: Cut): Rect[] {
  const scales = cut.move === "pull" ? [1.08, 1.2] : cut.move === "left" || cut.move === "right" ? [1.12] : [1.04, 1.16];
  const drift = cut.move === "left" || cut.move === "right" ? 36 : cut.move === "shake" ? 22 : 0;
  return (art?.[cut.art]?.faces ?? []).map(([a, b, c, d]) => {
    const xs: number[] = [], ys: number[] = [];
    for (const s of scales) for (const [x, y] of [[a, b], [c, d]]) {
      xs.push(ORIGIN.x + (x * 1080 - ORIGIN.x) * s * 1.035 - drift, ORIGIN.x + (x * 1080 - ORIGIN.x) * s * 1.035 + drift);
      ys.push(ORIGIN.y + (y * 1920 - ORIGIN.y) * s * 1.035 - drift, ORIGIN.y + (y * 1920 - ORIGIN.y) * s * 1.035 + drift);
    }
    const pad = 28;
    return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad };
  });
}
const facesDuring = (cuts: Cut[], art: Art | undefined, from: number, to: number) =>
  cuts.filter((c) => c.at < to && c.end > from).flatMap((c) => faceRects(art, c));

const lines = (text: string, width: number, px: number) => Math.max(1, Math.ceil([...text].length * px * 0.52 / Math.max(1, width)));
const statSize = (value: string, w: number) => Math.round(Math.min(170, 1300 / Math.max(5, [...value].length)) * Math.min(1, (w - 108) / 712));
function cardHeight(card: StickCard, w: number) {
  const inner = w - 108, pad = 88;
  if (card.kind === "stat" || card.kind === "clock") return pad + 43 + statSize(card.value, w) * 1.05 + (card.note ? 52 : 0);
  if (card.kind === "list") return pad + 33 + card.items.reduce((h, item) => h + 18 + Math.max(46, lines(item, inner - 68, 46) * 53), 0);
  if (card.kind === "text") return pad + 51 + lines(card.text, inner, 54) * 66;
  return pad + 110;
}
/** The card position that covers the least face, preferring the top of the frame. */
function placeCard(card: StickCard, faces: Rect[]): Box {
  const spots: [number, number, number][] = [];
  for (const y of ["top", "mid", "low"] as const) for (const [x, w] of [[130, 820], [44, 600], [436, 600]]) spots.push([x, y === "top" ? 200 : y === "mid" ? 760 : -1, w]);
  let best: Box = { x: 130, y: 200, w: 820 }, score = Infinity;
  spots.forEach(([x, y0, w], i) => {
    const h = cardHeight(card, w) + 30, y = y0 < 0 ? 1370 - h : y0;
    const r = { x0: x - 20, y0: y - 30, x1: x + w + 20, y1: y + h };
    const cover = faces.reduce((sum, f) => sum + area(r, f), 0) * 1000 + i;
    if (cover < score) { score = cover; best = { x, y, w }; }
  });
  return best;
}
/** Captions sit low; on a frame whose face reaches down there, they move below it or above it. */
function captionTop(faces: Rect[], ending: boolean) {
  const spots = ending ? [1440, 1600] : [1400, 1600, 220];
  let best = spots[0], score = Infinity;
  spots.forEach((y, i) => {
    const r = { x0: 50, y0: y - 10, x1: 1030, y1: y + 200 };
    const cover = faces.reduce((sum, f) => sum + area(r, f), 0) * 1000 + i;
    if (cover < score) { score = cover; best = y; }
  });
  return best;
}
type ChoiceLayout = { banner: number; tiles: number; h: number; top: boolean };
function placeChoice(faces: Rect[]): ChoiceLayout {
  const options: ChoiceLayout[] = [
    { banner: 640, tiles: 880, h: 470, top: false }, { banner: 150, tiles: 300, h: 470, top: true },
    { banner: 110, tiles: 230, h: 330, top: true }, { banner: 900, tiles: 1030, h: 330, top: false },
  ];
  let best = options[0], score = Infinity;
  options.forEach((o, i) => {
    const r = [{ x0: 200, y0: o.banner - 10, x1: 880, y1: o.banner + 100 }, { x0: 30, y0: o.tiles - 10, x1: 1050, y1: o.tiles + o.h + 20 }];
    const cover = faces.reduce((sum, f) => sum + area(r[0], f) + area(r[1], f), 0) * 1000 + i;
    if (cover < score) { score = cover; best = o; }
  });
  return best;
}

const Card: FC<{ card: StickCard; seg: Segment; t: number; clock: { frame: number; fps: number }; tilt: number; box: Box }> = ({ card, seg, t, clock, tilt, box }) => {
  const at = revealAt(seg, card.cue);
  const sound = { stat: "tape", clock: "tick", list: "paper", text: "pop", call: "bell" }[card.kind];
  sfx(clock, sound, at, card.kind === "call" ? 0.5 : 0.75);
  if (card.kind === "stat" || card.kind === "clock") {
    const size = statSize(card.value, box.w);
    return <Note at={at} t={t} tilt={tilt} box={box}>
      <Label color={card.kind === "clock" ? ALERT : INK}>{card.label}</Label>
      <div style={{ font: `400 ${size}px/1.05 ${DISPLAY}`, color: card.kind === "clock" ? ALERT : INK, marginTop: 10, letterSpacing: "0.01em" }}>{card.value}</div>
      {card.note && <div style={{ display: "inline-block", marginTop: 12, font: `700 32px/1.2 ${SANS}`, color: INK,
        background: `linear-gradient(transparent 55%, ${SCARF} 55%)` }}>{card.note}</div>}
    </Note>;
  }
  if (card.kind === "list") {
    const times = spread(seg, card.items.length, at + 0.35);
    times.forEach((x) => sfx(clock, "pencil", x, 0.5));
    return <Note at={at} t={t} tilt={tilt} box={box}>
      <Label>{card.label}</Label>
      {card.items.map((item, i) => {
        const on = t >= times[i], k = settle((t - times[i]) / 0.3);
        return <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, marginTop: 18, opacity: on ? 1 : 0.18 }}>
          <div style={{ width: 46, height: 46, border: `5px solid ${INK}`, borderRadius: 6, flex: "none", display: "grid", placeItems: "center" }}>
            {on && <svg width="38" height="38" viewBox="0 0 38 38"><path d="M5 20 L15 30 L34 6" fill="none" stroke={ALERT} strokeWidth="7"
              strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" strokeDashoffset={60 * (1 - k)} /></svg>}
          </div>
          <div style={{ font: `700 46px/1.15 ${SANS}`, color: INK }}>{item}</div>
        </div>;
      })}
    </Note>;
  }
  if (card.kind === "text") {
    const chars = [...card.text], shown = Math.ceil(chars.length * clamp01((t - at - 0.2) / Math.max(0.5, chars.length * 0.035)));
    return <Note at={at} t={t} tilt={tilt} box={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 18, height: 18, borderRadius: 9, background: ALERT, opacity: 0.5 + 0.5 * Math.abs(Math.sin(t * 4)) }} />
        <Label color={ALERT}>{card.from}</Label>
      </div>
      <div style={{ marginTop: 18, font: `700 54px/1.22 ${SANS}`, color: INK }}>
        {chars.slice(0, shown).join("")}<span style={{ opacity: 0 }}>{chars.slice(shown).join("")}</span>
      </div>
    </Note>;
  }
  // call: the card rings until the passage ends
  const ring = Math.sin((t - at) * 26) * 2.2 * (Math.floor((t - at) / 0.7) % 2 === 0 ? 1 : 0);
  return <Note at={at} t={t} tilt={tilt + ring} box={box}>
    <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
      <div style={{ width: 110, height: 110, borderRadius: 55, background: ALERT, display: "grid", placeItems: "center", flex: "none",
        boxShadow: `0 0 0 ${10 + 10 * Math.abs(Math.sin(t * 5))}px rgba(216,67,46,.25)` }}>
        <svg width="58" height="58" viewBox="0 0 24 24"><path fill={PAPER} d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" /></svg>
      </div>
      <div>
        <Label>Incoming call</Label>
        <div style={{ font: `400 76px/1.05 ${DISPLAY}`, color: INK, marginTop: 6 }}>{card.from}</div>
      </div>
    </div>
  </Note>;
};

// ── The A/B ending ───────────────────────────────────────────────────────────
const Choice: FC<{ choice: NonNullable<StickShot["choice"]>; at: number; t: number; clock: { frame: number; fps: number }; layout: ChoiceLayout }> = ({ choice, at, t, clock, layout }) => {
  const compact = layout.h < 400;
  sfx(clock, "stamp", at, 0.8);
  sfx(clock, "stamp", at + 0.35, 0.8);
  const scrim = settle((t - at) / 0.4);
  const tile = (letter: string, label: string, note: string | undefined, i: number) => {
    const p = pop((t - at - i * 0.35) / 0.34), on = t >= at + i * 0.35;
    // The options take turns glowing, like a vote being weighed.
    const lit = Math.floor((t - at - 0.9) / 0.9) % 2 === i && t > at + 0.9;
    return <div style={{ ...abs, top: layout.tiles, left: i ? 556 : 44, width: 480, height: layout.h, opacity: on ? 1 : 0,
      transform: `rotate(${i ? 1.6 : -1.6}deg) scale(${(on ? 0.6 + 0.4 * p : 0.6) * (lit ? 1.04 : 1)})`,
      background: i ? PAPER : SCARF, border: `7px solid ${INK}`, borderRadius: 10, boxShadow: `14px 16px 0 ${INK}`,
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 28, boxSizing: "border-box", textAlign: "center" }}>
      <div style={{ width: compact ? 104 : 150, height: compact ? 104 : 150, borderRadius: 75, background: INK, color: i ? PAPER : SCARF, display: "grid", placeItems: "center",
        font: `400 ${compact ? 78 : 112}px/1 ${DISPLAY}` }}>{letter}</div>
      <div style={{ font: `400 ${compact ? 56 : 68}px/1.05 ${DISPLAY}`, color: INK, marginTop: compact ? 14 : 22, textTransform: "uppercase" }}>{label}</div>
      {note && <div style={{ font: `700 30px/1.2 ${SANS}`, color: INK, marginTop: 12, opacity: 0.8 }}>{note}</div>}
    </div>;
  };
  return <>
    <div style={{ ...abs, inset: 0, opacity: scrim, background: layout.top
      ? `linear-gradient(rgba(18,16,20,.9), rgba(18,16,20,.7) ${Math.round((layout.tiles + layout.h) / 19.2)}%, rgba(18,16,20,.1) ${Math.round((layout.tiles + layout.h) / 19.2) + 12}%, rgba(18,16,20,.6))`
      : `linear-gradient(rgba(18,16,20,.1), rgba(18,16,20,.1) ${Math.round(layout.banner / 19.2) - 10}%, rgba(18,16,20,.8) ${Math.round(layout.banner / 19.2)}%, rgba(18,16,20,.9))` }} />
    {t >= at && <div style={{ ...abs, top: layout.banner, left: 0, right: 0, textAlign: "center", opacity: scrim }}>
      <span style={{ display: "inline-block", background: SCARF, color: INK, padding: "16px 36px", border: `6px solid ${INK}`,
        font: `400 72px/1 ${DISPLAY}`, textTransform: "uppercase", transform: "rotate(-2deg)" }}>{choice.ask}</span>
    </div>}
    {tile("A", choice.a, choice.aNote, 0)}
    {tile("B", choice.b, choice.bNote, 1)}
  </>;
};

// The fuse: a thin line that burns across the top of the reel; the spark is the story's clock.
const Fuse: FC<{ t: number; total: number }> = ({ t, total }) => {
  const p = clamp01(t / Math.max(1, total));
  return <div style={{ ...abs, left: 60, right: 60, top: 70, height: 8 }}>
    <div style={{ ...abs, inset: 0, background: "rgba(244,235,216,.28)", borderRadius: 4 }} />
    <div style={{ ...abs, left: `${p * 100}%`, right: 0, top: 0, bottom: 0, background: PAPER, borderRadius: 4 }} />
    <div style={{ ...abs, left: `calc(${p * 100}% - 13px)`, top: -9, width: 26, height: 26, borderRadius: 13,
      background: `radial-gradient(#FFF6C8 20%, ${SCARF} 55%, rgba(242,183,5,0) 72%)`, transform: `scale(${1 + 0.25 * Math.sin(t * 19)})` }} />
  </div>;
};

export const StickStory: FC<BaseProps & { shots: StickShot[] }> = (props) => {
  const clock = useClock(), { t } = clock;
  const art = props.stickStory?.art;
  const cuts = timeline(props.shots, props.segments, art, props.durationInSeconds);
  let k = 0;
  cuts.forEach((c, i) => { if (t >= c.at) k = i; });
  const cut = cuts[k];
  let index = 0;
  props.segments.forEach((s, i) => { if (t >= s.start) index = i; });
  const seg = props.segments[index], shot = props.shots[Math.min(index, props.shots.length - 1)];
  if (!cut || !seg || !shot) return <Stage background={INK}>{null}</Stage>;
  shotMark(clock, seg.start);

  const file = (id: string) => art?.[id]?.file ?? "";
  const since = t - cut.at, u = (t - cut.at) / Math.max(0.5, cut.end - cut.at);
  const prev = cuts[k - 1];
  const wipe = !!prev && prev.place !== cut.place && since < WIPE;
  cuts.forEach((c, i) => {
    if (!i) return;
    if (cuts[i - 1].place !== c.place) sfx(clock, "whoosh_soft", c.at, 0.7);
    else sfx(clock, c.move === "shake" ? "thump" : "swish2", c.at, c.move === "shake" ? 0.8 : 0.35);
  });
  // Same-place cuts land with a short punch-in.
  const punch = prev && !wipe ? 1 + 0.035 * (1 - settle(since / 0.25)) : 1;
  const current = <Painting src={file(cut.art)} style={camera(cut.move, u, since)} />;
  const choiceAt = shot.choice ? revealAt(seg) : Infinity;
  const ending = !!shot.choice && t >= choiceAt;

  return (
    <Stage background={INK}>
      <div style={{ ...abs, inset: 0, transform: `scale(${punch})` }}>
        {wipe && prev && <Painting src={file(prev.art)} style={camera(prev.move, 1, t - prev.at)} />}
        {wipe ? <InkWipe p={settle(since / WIPE)}>{current}</InkWipe> : current}
      </div>
      {/* A painted vignette keeps cards and captions readable on any frame. */}
      <div style={{ ...abs, inset: 0, background: "radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 52%, rgba(10,8,12,.55) 100%)" }} />
      <div style={{ ...abs, left: 0, right: 0, bottom: 0, height: 620, background: "linear-gradient(rgba(10,8,12,0), rgba(10,8,12,.62))" }} />
      <Fuse t={t} total={props.durationInSeconds} />
      {shot.card && !ending && <Card key={index} card={shot.card} seg={seg} t={t} clock={clock} tilt={index % 2 ? 1.4 : -1.4}
        box={placeCard(shot.card, facesDuring(cuts, art, revealAt(seg, shot.card.cue), seg.end))} />}
      {shot.choice && <Choice choice={shot.choice} at={choiceAt} t={t} clock={clock}
        layout={placeChoice(facesDuring(cuts, art, choiceAt, props.durationInSeconds))} />}
      <div style={{ ...abs, left: 50, right: 50, top: captionTop(faceRects(art, cut), ending), display: "flex", justifyContent: "center" }}>
        <WordCaptions seg={seg} t={t} render={(words, joiner) => (
          <div style={{ textAlign: "center", font: `400 86px/1.08 ${DISPLAY}`, color: "#FFFFFF", textTransform: "uppercase",
            WebkitTextStroke: `12px ${INK}`, paintOrder: "stroke fill", maxWidth: 940, letterSpacing: "0.01em" }}>
            {words.map((w, i) => <span key={i}>{i ? joiner : ""}<span style={w.active
              ? { color: SCARF, display: "inline-block", transform: "rotate(-2deg) scale(1.06)" } : undefined}>{w.text}</span></span>)}
          </div>
        )} />
      </div>
    </Stage>
  );
};
