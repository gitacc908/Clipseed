// Gym Comic: black-and-white manga pages with one red spot color. Each passage is a page of inked panels
// cut from the coach's registered illustrations, with bubbles, sound-effect lettering and timed reveals.
import type { CSSProperties, FC, ReactNode } from "react";
import { Img, staticFile } from "remotion";
import { useActive, useClock } from "../kit/core/hooks";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, beatPulse, beatTimes, CJK, clamp01, pop, revealAt, settle, Stage, loadFont, WordCaptions } from "../coach/common";

export type ComicShot = {
  layout: "splash" | "stack" | "grid" | "closeup";
  art: string[];
  bubble?: string;
  bubbleKind?: "speech" | "shout" | "think";
  /** How Goro reads this page aloud (narration only; the page looks the same). */
  tone?: "fired" | "steady" | "proud";
  caption?: string;
  sfx?: string;
  stat?: { value: string; label: string };
  count?: number;
  cue?: string;
};

loadFont("Dela Gothic One", "DelaGothicOne.ttf");
loadFont("Zen Kaku Gothic New", "ZenKakuGothicNew-Black.ttf", "900");

const PAPER = "#FFFFFF", INK = "#0B0B0B", RED = "#D91E18";
const HEAVY = `'Dela Gothic One', Impact, ${CJK}`;
const LETTER = `'Zen Kaku Gothic New', 'Arial Black', ${CJK}`;
const TOP = 174, BOTTOM = 1430, LEFT = 42, RIGHT = 1038;
type Coach = NonNullable<BaseProps["coach"]>;
type Box = { x: number; y: number; w: number; h: number; tilt?: number };

const halftone = (color: string, dot = "rgba(0,0,0,.24)"): CSSProperties => ({
  backgroundColor: color, backgroundImage: `radial-gradient(${dot} 4.5px, transparent 5.6px)`, backgroundSize: "22px 22px",
});

const Panel: FC<{ box: Box; at: number; t: number; children: ReactNode; style?: CSSProperties }> = ({ box, at, t, children, style }) => {
  const p = pop((t - at) / 0.32);
  return (
    <div style={{ ...abs, left: box.x, top: box.y, width: box.w, height: box.h, boxSizing: "border-box", border: `14px solid ${INK}`,
      overflow: "hidden", background: PAPER, opacity: clamp01((t - at) / 0.06),
      transform: `rotate(${(box.tilt ?? 0) + (1 - p) * 2.5}deg) scale(${1.08 - 0.08 * p})`, ...style }}>{children}</div>
  );
};

// The illustration inside a panel: cropped around its focus point with a slow push-in.
const Art: FC<{ coach?: Coach; id: string; zoom: number; t: number; start: number; end: number }> = ({ coach, id, zoom, t, start, end }) => {
  const art = coach?.poses[id];
  if (!coach || !art) return null;
  const [fx, fy] = art.focus ?? [0.5, 0.35];
  // A slow push-in with a slight drift keeps long passages moving.
  const k = clamp01((t - start) / Math.max(1, end - start));
  const push = zoom * (1 + 0.12 * k);
  const drift = Math.sin(k * Math.PI) * 18;
  return <Img src={staticFile(`gymcomic/${coach.id}/${id}.webp`)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block",
    objectPosition: `${fx * 100}% ${fy * 100}%`, transform: `translate(${drift}px, ${-drift * 0.5}px) scale(${push})`, transformOrigin: `${fx * 100}% ${fy * 100}%`, filter: "grayscale(1) contrast(1.08)" }} />;
};

// Manga focus lines rushing toward the subject.
const rays = Array.from({ length: 64 }, (_, i) => {
  const a = (i / 64) * Math.PI * 2 + (i % 3) * 0.013, inner = 330 + ((i * 53) % 160);
  const p = (ang: number, r: number) => `${500 + Math.cos(ang) * r},${500 + Math.sin(ang) * r}`;
  return [p(a - 0.018, 900), p(a, inner), p(a + 0.018, 900)].join(" ");
});
// The lines flicker a few times a second, the way animated manga keeps a held frame alive.
const FocusLines: FC<{ opacity: number; t?: number }> = ({ opacity, t = 0 }) =>
  <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{ ...abs, inset: 0, width: "100%", height: "100%", opacity,
    transform: `rotate(${[0, 1.6, -1.1][Math.floor(t * 8) % 3]}deg) scale(${1 + (Math.floor(t * 8) % 2) * 0.03})` }} aria-hidden>
    {rays.map((points, i) => <polygon key={i} points={points} fill={INK} />)}
  </svg>;

const BURST = "polygon(50% 0%,60% 16%,78% 4%,77% 25%,100% 24%,86% 44%,100% 62%,78% 66%,82% 92%,61% 80%,50% 100%,40% 81%,18% 95%,22% 68%,0% 64%,14% 45%,0% 26%,23% 26%,22% 4%,40% 17%)";

const Bubble: FC<{ text: string; kind: ComicShot["bubbleKind"]; x: number; y: number; at: number; t: number; beat?: number }> = ({ text, kind = "speech", x, y, at, t, beat = 0 }) => {
  const p = pop((t - at) / 0.3), chars = [...text].length;
  const shown = Math.ceil(chars * clamp01((t - at) / Math.max(0.35, chars * 0.03)));
  const typed = [...text].slice(0, shown).join("");
  const wrap: CSSProperties = { ...abs, left: x, top: y, opacity: clamp01((t - at) / 0.05), transform: `scale(${0.5 + 0.5 * p + 0.09 * beat}) rotate(${beat * (kind === "shout" ? 4 : 2)}deg)`, transformOrigin: "20% 20%" };
  if (kind === "shout") {
    const w = Math.min(640, 330 + chars * 14), h = w * 0.74;
    return <div style={{ ...wrap, width: w, height: h }}>
      <div style={{ ...abs, inset: 0, background: INK, clipPath: BURST }} />
      <div style={{ ...abs, inset: 12, background: RED, clipPath: BURST, display: "grid", placeItems: "center" }}>
        <span style={{ width: "58%", textAlign: "center", font: `400 ${chars > 22 ? 40 : 52}px/1.05 ${HEAVY}`, color: "#FFFFFF" }}>{typed}</span>
      </div>
    </div>;
  }
  const w = Math.min(600, 300 + chars * 12);
  return <div style={{ ...wrap, width: w }}>
    <div style={{ background: PAPER, border: `8px solid ${INK}`, borderRadius: kind === "think" ? 90 : "50% / 46%", padding: "44px 40px",
      textAlign: "center", font: `900 ${chars > 26 ? 40 : 48}px/1.18 ${LETTER}`, color: INK, minHeight: 60 }}>{typed}<span style={{ opacity: 0 }}>{[...text].slice(shown).join("")}</span></div>
    {kind === "think"
      ? <><div style={{ ...abs, left: 80, bottom: -46, width: 40, height: 40, borderRadius: "50%", background: PAPER, border: `7px solid ${INK}` }} />
        <div style={{ ...abs, left: 54, bottom: -84, width: 24, height: 24, borderRadius: "50%", background: PAPER, border: `6px solid ${INK}` }} /></>
      : <svg width="90" height="80" viewBox="0 0 90 80" style={{ ...abs, left: 70, bottom: -66 }} aria-hidden>
        <path d="M6 0 L84 0 L20 76 Z" fill={PAPER} stroke={INK} strokeWidth="8" strokeLinejoin="round" />
        <rect x="10" y="-6" width="70" height="12" fill={PAPER} />
      </svg>}
  </div>;
};

const Sfx: FC<{ text: string; at: number; t: number; x: number; y: number; beat?: number }> = ({ text, at, t, x, y, beat = 0 }) => {
  if (t < at) return null;
  const p = pop((t - at) / 0.25), shake = Math.sin((t - at) * 60) * 6 * clamp01(1 - (t - at) / 0.4) + Math.sin(t * 70) * 8 * beat;
  const vertical = /[\p{Script=Katakana}\p{Script=Hiragana}\p{Script=Han}]/u.test(text);
  return <div style={{ ...abs, left: x, top: y, font: `400 ${vertical ? 130 : 150}px/0.95 ${HEAVY}`, color: "#FFFFFF",
    WebkitTextStroke: `16px ${INK}`, paintOrder: "stroke fill", writingMode: vertical ? "vertical-rl" : undefined,
    textShadow: `10px 10px 0 ${RED}`, transform: `translate(${shake}px, 0) rotate(${vertical ? 0 : -10}deg) scale(${0.4 + 0.6 * p})`, whiteSpace: "nowrap" }}>{text}</div>;
};

const Caption: FC<{ text: string; x: number; y: number; at: number; t: number; w?: number }> = ({ text, x, y, at, t, w = 560 }) =>
  <div style={{ ...abs, left: x, top: y, maxWidth: w, background: PAPER, border: `6px solid ${INK}`, padding: "16px 22px",
    font: `900 40px/1.2 ${LETTER}`, color: INK, opacity: settle((t - at) / 0.25) }}>{text}</div>;

// ── Lettering layout: bubbles, captions and SFX never cover the coach's face ──
type Rect = { x0: number; y0: number; x1: number; y1: number };
const BORDER = 14;
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x0: x, y0: y, x1: x + w, y1: y + h });
const boxRect = (b: Box) => rect(b.x, b.y, b.w, b.h);
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
// The platform buttons sit on the right edge between 45% and 90% of the height.
const BUTTONS = rect(918, 864, 200, 864);

/** Where the coach's face lands on the page inside a panel, over the whole push-in and drift. */
function faceRect(coach: Coach | undefined, id: string, box: Box, zoom: number): Rect | null {
  const art = coach?.poses[id];
  if (!art?.face || art.size.length < 2) return null;
  const [iw, ih] = art.size, w = box.w - 2 * BORDER, h = box.h - 2 * BORDER;
  const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
  const [fx, fy] = art.focus ?? [0.5, 0.35];
  const ox = (w - dw) * fx, oy = (h - dh) * fy, cx = fx * w, cy = fy * h;
  const [a, b, c, d] = art.face;
  let r: Rect | null = null;
  for (const p of [zoom, zoom * 1.12]) {
    const q = { x0: cx + (ox + a * dw - cx) * p, x1: cx + (ox + c * dw - cx) * p, y0: cy + (oy + b * dh - cy) * p, y1: cy + (oy + d * dh - cy) * p };
    r = r ? { x0: Math.min(r.x0, q.x0), y0: Math.min(r.y0, q.y0), x1: Math.max(r.x1, q.x1), y1: Math.max(r.y1, q.y1) } : q;
  }
  const pad = 26, x = box.x + BORDER, y = box.y + BORDER;
  const out = { x0: Math.max(box.x, x + r!.x0 - pad), y0: Math.max(box.y, y + r!.y0 - pad), x1: Math.min(box.x + box.w, x + r!.x1 + pad), y1: Math.min(box.y + box.h, y + r!.y1 + pad) };
  return out.x1 > out.x0 && out.y1 > out.y0 ? out : null;
}

const bubbleSize = (text: string, kind: ComicShot["bubbleKind"] = "speech"): [number, number] => {
  const chars = [...text].length;
  if (kind === "shout") { const w = Math.min(640, 330 + chars * 14); return [w, w * 0.74]; }
  const w = Math.min(600, 300 + chars * 12), size = chars > 26 ? 40 : 48;
  const lines = Math.ceil(chars / Math.max(1, Math.floor((w - 96) / (size * 0.56))));
  return [w, 104 + lines * size * 1.18 + (kind === "think" ? 84 : 66)];
};
const captionSize = (text: string, max: number): [number, number] => {
  const chars = [...text].length, w = Math.min(max, chars * 22 + 56);
  return [w, 44 + Math.ceil((chars * 22) / Math.max(1, w - 56)) * 48];
};
const sfxSize = (text: string, vertical: boolean): [number, number] => {
  const chars = [...text].length;
  return vertical ? [170, chars * 135 + 30] : [chars * 120 + 60, 200];
};

/**
 * Put a piece of lettering of size [w, h] inside `area`, trying corners and edges in order of
 * preference, and pick the spot that covers the least of the face, other lettering and the buttons.
 */
function place([w, h]: [number, number], area: Rect, faces: (Rect | null)[], others: Rect[], order: string[] = ["tl", "tr", "ml", "mr", "bl", "br", "tc", "bc"]) {
  const m = 18, xs = { l: area.x0 + m, c: (area.x0 + area.x1 - w) / 2, r: area.x1 - m - w };
  const ys = { t: area.y0 + m, m: (area.y0 + area.y1 - h) / 2, b: area.y1 - m - h };
  let best = { x: xs.l, y: ys.t }, score = Infinity;
  order.forEach((spot, i) => {
    const x = Math.max(LEFT, Math.min(RIGHT - w, xs[spot[1] as "l" | "c" | "r"])), y = Math.max(TOP, Math.min(BOTTOM - h, ys[spot[0] as "t" | "m" | "b"]));
    const r = rect(x, y, w, h);
    const cover = faces.reduce((sum, f) => sum + (f ? overlap(r, f) * 12 : 0), 0) + others.reduce((sum, o) => sum + overlap(r, o) * 3, 0)
      + overlap(r, BUTTONS) * 2 + i * 400;
    if (cover < score) { score = cover; best = { x, y }; }
  });
  return { ...best, r: rect(best.x, best.y, w, h) };
}

const Page: FC<{ shot: ComicShot; seg: Segment; t: number; coach?: Coach; clock: { frame: number; fps: number }; opening?: boolean; beat?: number }> = ({ shot, seg, t, coach, clock, opening, beat = 0 }) => {
  // The opening shot is already built at frame 0, so the reel's first frame works as its thumbnail.
  const start = opening ? seg.start - 1.4 : seg.start, reveal = revealAt(seg, shot.cue);
  const art = (id: string, zoom = 1) => <Art coach={coach} id={id} zoom={zoom} t={t} start={start} end={seg.end} />;
  const bubbleAt = start + 0.3;
  if (shot.bubble) sfx(clock, shot.bubbleKind === "shout" ? "hit" : "pop", bubbleAt, 0.6);
  if (shot.sfx) sfx(clock, "slam", reveal, 0.8);
  const vertical = !!shot.sfx && /[\p{Script=Katakana}\p{Script=Hiragana}\p{Script=Han}]/u.test(shot.sfx);
  // Lay out caption, bubble and SFX in turn, each avoiding the faces and what was placed before it.
  const letter = (area: Rect, faces: (Rect | null)[], blocked: Rect[] = [], captionMax = 560, sfxArea = area) => {
    const taken: Rect[] = [...blocked];
    const caption = shot.caption ? place(captionSize(shot.caption, captionMax), area, faces, taken, ["tl", "bl", "tr", "br"]) : null;
    if (caption) taken.push(caption.r);
    const bubble = shot.bubble ? place(bubbleSize(shot.bubble, shot.bubbleKind), area, faces, taken) : null;
    if (bubble) taken.push(bubble.r);
    const effect = shot.sfx ? place(sfxSize(shot.sfx, vertical), sfxArea, faces, taken, ["tr", "mr", "br", "tl", "ml", "bl"]) : null;
    return { caption, bubble, effect };
  };
  const lettering = (l: ReturnType<typeof letter>, captionMax: number, sfxAt: number) => <>
    {shot.caption && l.caption && <Caption text={shot.caption} x={l.caption.x} y={l.caption.y} at={start + 0.2} t={t} w={captionMax} />}
    {shot.bubble && l.bubble && <Bubble text={shot.bubble} kind={shot.bubbleKind} x={l.bubble.x} y={l.bubble.y} at={bubbleAt} t={t} beat={beat} />}
    {shot.sfx && l.effect && <Sfx text={shot.sfx} at={sfxAt} t={t} x={l.effect.x} y={l.effect.y} beat={beat} />}
  </>;

  if (shot.layout === "splash" || shot.layout === "closeup") {
    const close = shot.layout === "closeup", zoom = close ? 1.6 : 1;
    const box: Box = { x: LEFT, y: TOP, w: RIGHT - LEFT, h: BOTTOM - TOP, tilt: close ? 0.8 : -1.2 };
    const l = letter(boxRect(box), [faceRect(coach, shot.art[0], box, zoom)]);
    return <>
      <Panel box={box} at={start} t={t}>
        {art(shot.art[0], zoom)}
        <FocusLines t={t} opacity={close ? 0.8 : (shot.bubbleKind === "shout" ? 0.45 : 0.28) * settle((t - start) / 0.4)} />
      </Panel>
      {lettering(l, 560, reveal)}
    </>;
  }
  if (shot.layout === "stack") {
    const [a, b] = shot.art, mid = 860, same = a === b;
    // The second panel lands on the cue, but never later than mid-passage, so the page keeps moving.
    const land = Math.min(reveal, start + Math.max(1, (seg.end - start) * 0.45));
    sfx(clock, "hit", land, 0.8);
    const upper: Box = { x: LEFT, y: TOP, w: RIGHT - LEFT, h: mid - TOP }, lower: Box = { x: LEFT, y: mid + 30, w: RIGHT - LEFT, h: BOTTOM - mid - 30, tilt: 0.9 };
    const zoomB = same ? 2.1 : 1.15;
    // Caption and bubble belong to the upper panel; the SFX may cross into the lower one.
    const l = letter(boxRect(upper), [faceRect(coach, a, upper, 1), faceRect(coach, b, lower, zoomB)], [], 600, rect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP));
    return <>
      <Panel box={upper} at={start} t={t}>{art(a)}<FocusLines t={t} opacity={0.2} /></Panel>
      {t >= land && <Panel box={lower} at={land} t={t} style={{ boxShadow: `16px 16px 0 ${INK}` }}>
        {art(b, zoomB)}
        <div style={{ ...abs, right: 0, top: 0, bottom: 0, width: 220, ...halftone(RED, "rgba(0,0,0,.2)"), opacity: 0.85 }} />
      </Panel>}
      {lettering(l, 600, land)}
    </>;
  }
  // grid: a tall art panel, a red stat panel and a black count panel
  const stat = shot.stat, n = shot.count ?? 0;
  const statSize = Math.min(210, Math.round(820 / Math.max(2, [...(stat?.value ?? "")].length)));
  const tall: Box = { x: LEFT, y: TOP, w: 520, h: BOTTOM - TOP };
  const statBox = rect(592, TOP, 446, 620), countBox = rect(592, 824, 330, BOTTOM - 824);
  const l = letter(rect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP), [faceRect(coach, shot.art[0], tall, 1.05)], [statBox, countBox], 470);
  return <>
    <Panel box={tall} at={start} t={t}>{art(shot.art[0], 1.05)}<FocusLines t={t} opacity={0.2} /></Panel>
    <Panel box={{ x: 592, y: TOP, w: 446, h: 620 }} at={reveal} t={t}
      style={{ ...halftone(RED), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18 }}>
      <span style={{ font: `400 ${statSize}px/1 ${HEAVY}`, color: "#FFFFFF", WebkitTextStroke: `12px ${INK}`, paintOrder: "stroke fill" }}>{stat?.value}</span>
      {stat?.label && <span style={{ font: `900 40px/1.1 ${LETTER}`, color: "#FFFFFF", textAlign: "center", padding: "0 20px" }}>{stat.label}</span>}
    </Panel>
    {n > 0
      ? <Panel box={{ x: 592, y: 824, w: 330, h: BOTTOM - 824 }} at={reveal + 0.2} t={t}
        style={{ background: INK, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 }}>
        {Array.from({ length: n }, (_, i) => {
          const at = reveal + 0.4 + i, on = t >= at;
          sfx(clock, "tick", at, 0.7);
          return <span key={i} style={{ font: `400 ${n > 4 ? 76 : 104}px/1 ${HEAVY}`, color: on ? (i === n - 1 ? RED : "#FFFFFF") : "#3A3A3A",
            transform: `scale(${on ? 0.8 + 0.2 * pop((t - at) / 0.25) : 0.8})` }}>{i + 1}</span>;
        })}
      </Panel>
      : <Panel box={{ x: 592, y: 824, w: 330, h: BOTTOM - 824 }} at={reveal + 0.2} t={t} style={halftone(PAPER, "rgba(0,0,0,.35)")}>{null}</Panel>}
    {lettering(l, 470, reveal)}
  </>;
};

export const GymComic: FC<BaseProps & { shots: ComicShot[] }> = (props) => {
  const clock = useClock(), { t } = clock;
  const { index, seg } = useActive(props.segments);
  const shot = props.shots[Math.min(index, props.shots.length - 1)];
  if (!seg || !shot) return <Stage background={PAPER}>{null}</Stage>;
  shotMark(clock, seg.start);
  if (index > 0) sfx(clock, "swish", seg.start, 0.6);
  const flash = index > 0 ? 1 - clamp01((t - seg.start) / 0.16) : 0;
  // Impact beats on spoken words about every two seconds: the page punches in like a manga camera hit.
  // Beats start early so a long opening line never holds still.
  const beats = beatTimes(seg, seg.start + 0.9, 1.7);
  const beat = beatPulse(t, beats);
  for (const at of beats) sfx(clock, "hit", at, 0.22);
  return (
    <Stage background={PAPER}>
      <div style={{ ...abs, left: LEFT, top: 92, font: `400 40px/1 ${HEAVY}`, color: INK, letterSpacing: "0.04em" }}>
        {(props.coach?.name ?? "COACH").toUpperCase()} <span style={{ color: RED }}>#{index + 1}</span>
      </div>
      <div key={index} style={{ ...abs, inset: 0, transform: `scale(${1 + 0.035 * beat}) rotate(${beat * (index % 2 ? 0.7 : -0.7)}deg)`, transformOrigin: "50% 40%" }}>
        <Page shot={shot} seg={seg} t={t} coach={props.coach} clock={clock} opening={index === 0} beat={beat} />
      </div>
      {flash > 0 && <div style={{ ...abs, inset: 0, background: PAPER, opacity: flash }} />}
      <div style={{ ...abs, left: 40, right: 40, top: 1490, display: "flex", justifyContent: "center" }}>
        <WordCaptions seg={seg} t={t} render={(words, joiner) => (
          <div style={{ textAlign: "center", background: PAPER, border: `7px solid ${INK}`, boxShadow: `14px 14px 0 ${INK}`, padding: "18px 30px",
            font: `900 64px/1.2 ${LETTER}`, color: INK, maxWidth: 960 }}>
            {words.map((w, i) => <span key={i}>{i ? joiner : ""}<span style={w.active ? { color: RED } : undefined}>{w.text}</span></span>)}
          </div>
        )} />
      </div>
    </Stage>
  );
};
