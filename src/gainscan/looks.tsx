// The look of each GainScan variation (style IDs in server/gainscan-looks.js): fonts, palette and the overlays drawn
// over the clips. GainScanReel (./index.tsx) decides where things go — every box it hands a look is already clear of
// the character's head — and the look decides how they look. A look draws only inside the box it is given:
// the title in the title band (two lines), the tag in its box (560 × tagHeight), captions at most two lines.
import type { CSSProperties, FC, ReactNode } from "react";
import { Fragment } from "react";
import { abs, CJK, clamp01, loadFont, pop, settle } from "../coach/common";

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Word = { text: string; active: boolean };
export type TitleProps = { title: string; t: number; top: number; size: number };
export type TagProps = { name?: string; value?: string; at: number; t: number; box: Rect; align: "left" | "right" };
/** A board shot (server/board/gainscan.js): an explainer drawn on the character's board instead of a clip. */
export type BoardShot = { kind: "board"; board: "muscles" | "compare" | "week" | "steps" | "points" | "fact"; heading: string; muscles?: string[];
  view?: string; note?: string; wrong?: string[]; right?: string[]; days?: number[]; steps?: string[]; points?: string[]; value?: string;
  cues?: string[]; figure?: string };
/**
 * `area` is the board's surface; `at` is when the shot starts and `reveal` when each item appears, in the order
 * muscles, wrong then right lines, training days, steps, points, or the fact's value. `figure` is the muscles board's mannequin, on white.
 */
export type BoardProps = { shot: BoardShot; area: Rect; t: number; at: number; reveal: number[]; figure?: ReactNode; days: string[] };
export type Look = {
  background: string;
  fonts: () => void;
  /** V0 darkens the edges of every clip so its lime labels read on any frame. */
  vignette?: boolean;
  tagHeight?: number;
  Title: FC<TitleProps>;
  Tag: FC<TagProps>;
  caption: (words: Word[], joiner: string) => ReactNode;
  /** The transition drawn as each shot starts (`since` seconds after the cut). index.tsx cuts the head out of it. */
  Cut: FC<{ since: number }>;
  /** How the cut blends with the picture, when not normally (set here: inside the head cut-out it can only blend there). */
  cutBlend?: CSSProperties["mixBlendMode"];
  /** The explainer drawn on the board of a board shot. Only looks whose character has a board image need it. */
  Board?: FC<BoardProps>;
  /** Overlays that stay on screen; each one checks `avoid` (the head, the tag and the title). */
  Decor?: FC<{ t: number; avoid: (Rect | null)[] }>;
  /** The hook's body scan (index.tsx, Lock): the sweep and bracket colours and the muscle label beside the brackets. */
  lock?: { color: string; glow: string; label: (text: string) => ReactNode; size: (text: string) => [number, number] };
  end: {
    backdrop: string; // CSS filter for the blurred copy of the clip behind the card
    tint?: string; // a colour or gradient over that copy
    frame: CSSProperties; // the card around the clip
    brand: ReactNode; // the wordmark in a corner of the card, placed clear of the head
    CardFx?: FC<{ t: number; at: number }>; // drawn inside the card with the head cut out
    headline: (words: string[]) => ReactNode;
    cta: (text: string) => ReactNode;
  };
};

export const overlaps = (a: Rect, b: Rect | null) => !!b && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** The characters of a value typed in after `at`, and whether the caret still shows. */
function typed(value: string, t: number, at: number) {
  const chars = [...value];
  const shown = Math.ceil(chars.length * clamp01((t - at - 0.12) / Math.max(0.25, chars.length * 0.07)));
  return { text: chars.slice(0, shown).join(""), typing: shown < chars.length, long: chars.length > 6 };
}
// Lines break only between words, never at a hyphen inside one ("PULL- / UP"): each word is a nowrap span and the
// space between words stays outside it.
const lastAccent = (words: string[], accent: CSSProperties, base?: CSSProperties) =>
  words.map((w, i) => <Fragment key={i}>{i ? " " : ""}<span style={{ ...(i === words.length - 1 ? accent : base), whiteSpace: "nowrap" }}>{w}</span></Fragment>);
const activeAccent = (words: Word[], joiner: string, accent: CSSProperties) =>
  words.map((w, i) => <span key={i}>{i ? joiner : ""}<span style={{ ...(w.active ? accent : undefined), whiteSpace: "nowrap" }}>{w.text}</span></span>);
/** A tag's outer box: the look's content sits at the box's top, aligned away from the head. */
const TagBox: FC<{ box: Rect; align: "left" | "right"; style?: CSSProperties; children: ReactNode }> = ({ box, align, style, children }) =>
  <div style={{ ...abs, left: box.x0, top: box.y0, width: box.x1 - box.x0, textAlign: align, transformOrigin: `${align} top`, ...style }}>{children}</div>;
/** A thin line that sweeps down the frame on a cut (V0's lime sweep, in other colours and steps). */
const SweepLine: FC<{ since: number; color: string; glow: string; length?: number; steps?: number; thick?: number }> =
  ({ since, color, glow, length = 0.38, steps, thick = 8 }) => {
    if (since < 0 || since > length) return null;
    let k = settle(since / length);
    if (steps) k = Math.floor(k * steps) / steps;
    const y = k * 1920, fade = 1 - clamp01((since - length * 0.6) / (length * 0.4));
    return <>
      <div style={{ ...abs, left: 0, right: 0, top: 0, height: y, background: `linear-gradient(rgba(0,0,0,0), ${glow})`, opacity: fade * 0.5 }} />
      <div style={{ ...abs, left: 0, right: 0, top: y - thick / 2, height: thick, background: color, opacity: fade, boxShadow: `0 0 40px 14px ${glow}` }} />
    </>;
  };

// ── Variation 0 · SCAN: near-black, neon lime, condensed caps with a forward lean, scan brackets ─────────────────────
const INK = "#0B0D08", LIME = "#C8FF00", WHITE = "#FFFFFF";
const DISPLAY = `Anton, 'Arial Narrow', Impact, ${CJK}`;
const WIDE = `'Dela Gothic One', Anton, Impact, ${CJK}`;
const SANS = `'DM Sans', Arial, ${CJK}`;
const lean: CSSProperties = { transform: "skewX(-9deg)", textTransform: "uppercase" };

/** The GainScan mark: two nested upward chevrons, as on the app icon. */
export const Mark: FC<{ size: number; color?: string }> = ({ size, color = LIME }) =>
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

/** The vertical brand watermark on an edge clear of the head and the tag: left, right, then lower down. */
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

const scan: Look = {
  background: INK,
  fonts: () => { loadFont("Anton", "Anton.ttf"); loadFont("DM Sans", "DMSans.ttf", "100 1000"); loadFont("Dela Gothic One", "DelaGothicOne.ttf"); },
  vignette: true,
  Title: ({ title, t, top, size }) => {
    const p = settle(t / 0.45);
    return <div style={{ ...abs, left: 70, right: 70, top, textAlign: "center", opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
      <div style={{ ...lean, font: `400 ${size}px/0.95 ${DISPLAY}`, color: WHITE, textShadow: "0 6px 0 rgba(0,0,0,.6), 0 0 40px rgba(0,0,0,.55)" }}>
        {lastAccent(title.split(/\s+/), { color: LIME }, { color: WHITE })}
      </div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), p = pop((t - at) / 0.3);
    return <TagBox box={box} align={align}>
      {name && <div style={{ display: "inline-block", ...lean, background: LIME, color: INK, padding: "10px 22px 6px", font: `400 48px/1.05 ${DISPLAY}`,
        opacity: clamp01((t - at) / 0.15), transform: `skewX(-9deg) scale(${0.7 + 0.3 * p})`, transformOrigin: `${align} center`, maxWidth: box.x1 - box.x0 }}>{name}</div>}
      {value && <div style={{ marginTop: 14, font: `400 ${v.long ? 92 : 124}px/1 ${WIDE}`, color: LIME, letterSpacing: "-0.02em",
        textShadow: "0 4px 0 rgba(0,0,0,.55), 0 0 26px rgba(0,0,0,.6)", whiteSpace: "nowrap" }}>
        {v.text}{v.typing && <span style={{ color: WHITE }}>|</span>}
      </div>}
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ textAlign: "center", font: `400 78px/1.08 ${DISPLAY}`, color: WHITE, textTransform: "uppercase",
    WebkitTextStroke: `10px ${INK}`, paintOrder: "stroke fill", maxWidth: 940 }}>{activeAccent(words, joiner, { color: LIME })}</div>,
  Cut: ({ since }) => <SweepLine since={since} color={LIME} glow="rgba(200,255,0,.45)" />,
  Decor: ({ t, avoid }) => <><Brackets inset={44} size={86} t={t} /><Watermark avoid={avoid} /></>,
  lock: { color: LIME, glow: "rgba(200,255,0,.5)", size: (text) => [170 + 24 * [...text].length, 70],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "center", gap: 12, ...lean, background: LIME, color: INK, padding: "8px 18px 4px",
      font: `400 50px/1.05 ${DISPLAY}`, whiteSpace: "nowrap", boxShadow: "0 0 30px rgba(200,255,0,.45)" }}>
      <span style={{ font: `700 26px/1 ${SANS}`, letterSpacing: "0.12em", opacity: 0.8 }}>TARGET</span>{text}</div> },
  end: {
    backdrop: "blur(34px) brightness(0.45)",
    frame: { border: `5px solid ${LIME}`, borderRadius: 34, boxShadow: "0 0 60px rgba(200,255,0,.35), 0 30px 80px rgba(0,0,0,.7)" },
    brand: <div style={{ display: "flex", alignItems: "center", gap: 14 }}><Mark size={54} />
      <div style={{ font: `400 46px/1 ${DISPLAY}`, color: WHITE, letterSpacing: "0.08em" }}>GAINSCAN</div></div>,
    CardFx: ({ t, at }) => {
      const y = (((t - at - 0.6) % 1.8) + 1.8) % 1.8 / 1.8;
      return t >= at + 0.6 ? <div style={{ ...abs, left: 0, right: 0, top: `${y * 100}%`, height: 6, background: LIME, opacity: 0.75 * Math.sin(y * Math.PI),
        boxShadow: "0 0 30px 10px rgba(200,255,0,.35)" }} /> : null;
    },
    headline: (words) => <div style={{ ...lean, font: `400 118px/0.98 ${DISPLAY}`, color: WHITE, textShadow: "0 6px 0 rgba(0,0,0,.6)" }}>
      {lastAccent(words, { color: LIME }, { color: WHITE })}</div>,
    cta: (text) => <div style={{ display: "inline-flex", alignItems: "center", gap: 20, background: LIME, color: INK, borderRadius: 999,
      padding: "22px 46px", font: `700 50px/1 ${SANS}` }}>{text}<span style={{ font: `700 54px/1 ${SANS}` }}>→</span></div>,
  },
};

// ── Variation 1 · KILO: white studio, electric blue, frosted glass, Space Grotesk ──────────────────────────────────────
const C1 = { ink: "#0A1630", blue: "#1F5BFF", grey: "#51607E" }, F1 = `'Space Grotesk', ${CJK}`;
const glass: CSSProperties = { background: "rgba(255,255,255,.86)", border: "2px solid rgba(31,91,255,.28)", boxShadow: "0 18px 50px rgba(10,22,48,.16)" };
const chrome: Look = {
  background: "#F4F7FB",
  fonts: () => loadFont("Space Grotesk", "SpaceGrotesk.ttf", "300 700"),
  Title: ({ title, t, top, size }) => {
    const p = settle(t / 0.45);
    return <div style={{ ...abs, left: 70, right: 70, top, textAlign: "center", opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
      <div style={{ display: "inline-block", ...glass, borderRadius: 40, padding: "22px 36px", font: `700 ${Math.round(size * 0.68)}px/1.05 ${F1}`,
        letterSpacing: "-0.02em", color: C1.ink }}>{lastAccent(title.split(/\s+/), { color: C1.blue })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), p = pop((t - at) / 0.3);
    return <TagBox box={box} align={align} style={{ opacity: clamp01((t - at) / 0.15), transform: `scale(${0.85 + 0.15 * p})` }}>
      <div style={{ display: "inline-block", ...glass, borderRadius: 40, padding: "18px 30px", textAlign: "left", maxWidth: box.x1 - box.x0 }}>
        {name && <div style={{ font: `500 40px/1.15 ${F1}`, color: C1.grey }}>{name}</div>}
        {value && <div style={{ font: `700 ${v.long ? 84 : 112}px/1.05 ${F1}`, color: C1.blue, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>
          {v.text}{v.typing && <span style={{ color: C1.ink }}>|</span>}</div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ ...glass, borderRadius: 28, padding: "14px 30px", textAlign: "center", font: `700 60px/1.12 ${F1}`,
    color: C1.ink, maxWidth: 940 }}>{activeAccent(words, joiner, { color: C1.blue })}</div>,
  lock: { color: C1.blue, glow: "rgba(31,91,255,.32)", size: (text) => [180 + 28 * [...text].length, 80],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "baseline", gap: 14, ...glass, borderRadius: 32, padding: "12px 26px", whiteSpace: "nowrap" }}>
      <span style={{ font: `500 26px/1 ${F1}`, color: C1.grey, letterSpacing: "0.08em" }}>TARGET</span>
      <span style={{ font: `700 46px/1.05 ${F1}`, color: C1.blue, letterSpacing: "-0.02em" }}>{text}</span></div> },
  Cut: ({ since }) => <SweepLine since={since} color={C1.blue} glow="rgba(31,91,255,.25)" thick={6} />,
  end: {
    backdrop: "blur(34px) brightness(1.05) saturate(0.9)", tint: "rgba(244,247,251,.55)",
    frame: { border: `5px solid ${C1.blue}`, borderRadius: 40, boxShadow: "0 30px 80px rgba(10,22,48,.25)" },
    brand: <div style={{ ...glass, borderRadius: 16, padding: "10px 18px", font: `700 46px/1 ${F1}`, color: C1.ink }}>GainScan<span style={{ color: C1.blue }}>.</span></div>,
    headline: (words) => <div style={{ font: `700 104px/1.02 ${F1}`, color: C1.ink, letterSpacing: "-0.03em" }}>{lastAccent(words, { color: C1.blue })}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C1.blue, color: "#fff", borderRadius: 28, padding: "24px 48px", font: `700 50px/1 ${F1}`,
      boxShadow: "0 16px 40px rgba(31,91,255,.35)" }}>{text}</div>,
  },
};

// ── Variation 2 · POPPY: claymation pastel home gym, chunky outlined stickers, Fredoka ────────────────────────────────
const C2 = { cocoa: "#5A2E1E", teal: "#1E7A72", mint: "#BFE8D6" }, F2 = `Fredoka, ${CJK}`;
const sticker: CSSProperties = { background: "#fff", border: `8px solid ${C2.cocoa}`, boxShadow: `0 12px 0 ${C2.cocoa}`, color: C2.cocoa };
/** A board item popping in at `at`: hidden before, then a quick squash up to size. */
const popIn = (t: number, at: number, turn = 0): CSSProperties =>
  ({ opacity: clamp01((t - at) / 0.12), transform: `scale(${t < at ? 0 : 0.6 + 0.4 * pop((t - at) / 0.35)}) rotate(${turn}deg)` });
const clayChip: CSSProperties = { display: "inline-block", border: `7px solid ${C2.cocoa}`, borderRadius: 40, padding: "12px 38px", whiteSpace: "nowrap" };
const ClayBoard: FC<BoardProps> = ({ shot, area, t, at, reveal, figure, days }) => {
  const w = area.x1 - area.x0, heading = shot.heading.split(/\s+/);
  const body = (() => {
    if (shot.board === "muscles") return <>
      <div style={{ width: 620, height: 620, mixBlendMode: "multiply", ...popIn(t, at + 0.3) }}>{figure}</div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 22, marginTop: 6 }}>
        {(shot.muscles ?? []).map((m, i) => <div key={i} style={{ ...clayChip, background: C2.teal, color: "#fff", font: `700 66px/1.1 ${F2}`,
          boxShadow: `0 10px 0 ${C2.cocoa}`, ...popIn(t, reveal[i], i % 2 ? 2 : -3) }}>{m}</div>)}
      </div>
      {shot.note && <div style={{ font: `600 52px/1.15 ${F2}`, marginTop: 40, ...popIn(t, (reveal[reveal.length - 1] ?? at) + 0.35) }}>{shot.note}</div>}
    </>;
    if (shot.board === "compare") {
      const wrong = shot.wrong ?? [], right = shot.right ?? [];
      const card = (lines: string[], from: number, good: boolean) =>
        <div style={{ width: w - 20, border: `7px solid ${C2.cocoa}`, borderRadius: 44, padding: "30px 26px 36px", background: good ? "#E6F6EE" : "#FFF3EA",
          boxShadow: `0 10px 0 ${C2.cocoa}`, ...popIn(t, reveal[from] - 0.25, good ? 1.5 : -1) }}>
          <div style={{ display: "inline-flex", width: 116, height: 116, borderRadius: "50%", border: `7px solid ${C2.cocoa}`, alignItems: "center",
            justifyContent: "center", background: good ? C2.teal : "#F58B7A", color: "#fff", font: `700 78px/1 ${F2}` }}>{good ? "✓" : "✗"}</div>
          {lines.map((line, i) => <div key={i} style={{ font: `600 58px/1.12 ${F2}`, marginTop: 24, ...popIn(t, reveal[from + i]) }}>{line}</div>)}
        </div>;
      return <div style={{ display: "flex", flexDirection: "column", gap: 44, alignItems: "center" }}>
        {card(wrong, 0, false)}{card(right, wrong.length, true)}</div>;
    }
    if (shot.board === "week") {
      const on = shot.days ?? [];
      return <>
        <div style={{ display: "flex", gap: 12, width: w, marginTop: 30 }}>
          {days.map((d, i) => {
            const k = on.indexOf(i + 1), lit = k >= 0 && t >= reveal[k], p = lit ? pop((t - reveal[k]) / 0.35) : 0;
            return <div key={i} style={{ flex: 1, height: 300, borderRadius: 30, border: `7px solid ${C2.cocoa}`, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", font: `700 64px/1 ${F2}`, background: lit ? C2.teal : "#FFF3EA", color: lit ? "#fff" : C2.cocoa,
              boxShadow: lit ? `0 10px 0 ${C2.cocoa}` : undefined, transform: `translateY(${-24 * p}px) rotate(${-3 * p}deg)` }}>
              {d}
              {lit && <div style={{ width: 36, height: 36, borderRadius: "50%", background: C2.mint, border: `5px solid ${C2.cocoa}`, marginTop: 18 }} />}
            </div>;
          })}
        </div>
        {shot.note && <div style={{ font: `600 64px/1.15 ${F2}`, marginTop: 80, ...popIn(t, (reveal[reveal.length - 1] ?? at) + 0.35) }}>{shot.note}</div>}
      </>;
    }
    if (shot.board === "fact") return <>
      <div style={{ ...clayChip, borderRadius: 60, padding: "26px 60px", background: C2.teal, color: "#fff", boxShadow: `0 14px 0 ${C2.cocoa}`,
        font: `700 ${[...(shot.value ?? "")].length > 5 ? 150 : 210}px/1 ${F2}`, ...popIn(t, reveal[0], -3) }}>{shot.value}</div>
      {shot.note && <div style={{ font: `600 64px/1.15 ${F2}`, marginTop: 70, ...popIn(t, (reveal[0] ?? at) + 0.4) }}>{shot.note}</div>}
    </>;
    if (shot.board === "points") return <div style={{ display: "flex", flexDirection: "column", gap: 50, width: w, textAlign: "left" }}>
      {(shot.points ?? []).map((line, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, transformOrigin: "left center", ...popIn(t, reveal[i]) }}>
        <div style={{ flex: "none", width: 70, height: 70, borderRadius: "50%", border: `7px solid ${C2.cocoa}`, background: C2.teal, boxShadow: `0 6px 0 ${C2.cocoa}` }} />
        <div style={{ font: `600 66px/1.1 ${F2}` }}>{line}</div>
      </div>)}
    </div>;
    return <div style={{ display: "flex", flexDirection: "column", gap: 52, width: w, textAlign: "left" }}>
      {(shot.steps ?? []).map((line, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, transformOrigin: "left center", ...popIn(t, reveal[i]) }}>
        <div style={{ flex: "none", width: 124, height: 124, borderRadius: "50%", border: `7px solid ${C2.cocoa}`, background: C2.mint, display: "flex",
          alignItems: "center", justifyContent: "center", font: `700 76px/1 ${F2}`, color: C2.teal, boxShadow: `0 8px 0 ${C2.cocoa}` }}>{i + 1}</div>
        <div style={{ font: `600 62px/1.1 ${F2}` }}>{line}</div>
      </div>)}
    </div>;
  })();
  return <div style={{ ...abs, left: area.x0, top: area.y0, width: w, height: area.y1 - area.y0, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", textAlign: "center", color: C2.cocoa }}>
    <div style={{ font: `700 108px/1.05 ${F2}`, marginBottom: 56, ...popIn(t, at + 0.12, -1.5) }}>{lastAccent(heading, { color: C2.teal })}</div>
    {body}
  </div>;
};
const clay: Look = {
  background: "#FFD8C2",
  Board: ClayBoard,
  fonts: () => loadFont("Fredoka", "Fredoka.ttf", "300 700"),
  Title: ({ title, t, top, size }) => {
    const p = pop(t / 0.45);
    return <div style={{ ...abs, left: 70, right: 70, top, textAlign: "center", opacity: clamp01(t / 0.15), transform: `scale(${0.6 + 0.4 * p}) rotate(-2deg)` }}>
      <div style={{ display: "inline-block", ...sticker, borderRadius: 44, padding: "16px 34px", font: `700 ${Math.round(size * 0.66)}px/1.05 ${F2}` }}>
        {lastAccent(title.split(/\s+/), { color: C2.teal })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), p = pop((t - at) / 0.35);
    return <TagBox box={box} align={align} style={{ transform: `scale(${0.6 + 0.4 * p}) rotate(-3deg)`, opacity: clamp01((t - at) / 0.12) }}>
      <div style={{ display: "inline-block", ...sticker, borderRadius: 44, padding: "14px 30px", textAlign: "center", maxWidth: box.x1 - box.x0 - 20 }}>
        {name && <div style={{ font: `600 42px/1.1 ${F2}` }}>{name}</div>}
        {value && <div style={{ font: `700 ${v.long ? 86 : 116}px/1.05 ${F2}`, color: C2.teal, whiteSpace: "nowrap" }}>{v.text}</div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ ...sticker, borderRadius: 40, padding: "12px 30px", textAlign: "center", font: `600 58px/1.15 ${F2}`, maxWidth: 940 }}>
    {activeAccent(words, joiner, { color: C2.teal })}</div>,
  lock: { color: C2.teal, glow: "rgba(30,122,114,.35)", size: (text) => [170 + 28 * [...text].length, 110],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "baseline", gap: 12, ...sticker, borderRadius: 40, padding: "10px 26px", transform: "rotate(-3deg)", whiteSpace: "nowrap" }}>
      <span style={{ font: `600 26px/1 ${F2}` }}>target</span>
      <span style={{ font: `700 48px/1.05 ${F2}`, color: C2.teal }}>{text}</span></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.4) return null;
    const k = settle(since / 0.4);
    return <div style={{ ...abs, left: 540 - 1200 * k, top: 960 - 1200 * k, width: 2400 * k, height: 2400 * k, borderRadius: "50%",
      border: `18px solid ${C2.mint}`, opacity: 1 - k }} />;
  },
  end: {
    backdrop: "blur(34px) brightness(0.95)", tint: "rgba(191,232,214,.6)",
    frame: { border: `8px solid ${C2.cocoa}`, borderRadius: 64, boxShadow: `0 16px 0 ${C2.cocoa}` },
    brand: <div style={{ ...sticker, borderWidth: 5, boxShadow: "none", borderRadius: 999, padding: "8px 22px", font: `700 44px/1 ${F2}` }}>gainscan</div>,
    headline: (words) => <div style={{ font: `700 100px/1.02 ${F2}`, color: C2.cocoa }}>{lastAccent(words, { color: C2.teal })}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C2.teal, color: "#fff", border: `6px solid ${C2.cocoa}`, borderRadius: 40,
      boxShadow: `0 10px 0 ${C2.cocoa}`, padding: "20px 44px", font: `700 50px/1 ${F2}` }}>{text}</div>,
  },
};

// ── Variation 3 · AIKO: anime rooftop sunset, skewed ribbons, Bebas Neue with outlined subtitles ─────────────────────
const C3 = { pink: "#FF5FA2", violet: "#6B3FD4", night: "#1B1036" }, B3 = `'Bebas Neue', Impact, ${CJK}`, N3 = `Nunito, ${CJK}`;
const ribbon = (bg: string, shadow: string): CSSProperties => ({ display: "inline-block", background: bg, color: "#fff", transform: "skewX(-14deg)", boxShadow: `12px 12px 0 ${shadow}` });
const anime: Look = {
  background: C3.night,
  fonts: () => { loadFont("Bebas Neue", "BebasNeue.ttf"); loadFont("Nunito", "Nunito.ttf", "200 1000"); },
  Title: ({ title, t, top, size }) => {
    const k = settle(t / 0.25);
    return <div style={{ ...abs, left: 60, right: 60, top, textAlign: "center", opacity: clamp01(t / 0.1), transform: `scale(${1.3 - 0.3 * k})` }}>
      <div style={{ font: `400 ${Math.round(size * 1.02)}px/0.92 ${B3}`, letterSpacing: "0.02em", color: "#fff", WebkitTextStroke: `16px ${C3.night}`, paintOrder: "stroke fill" }}>
        {lastAccent(title.split(/\s+/), { color: C3.pink })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), k = settle((t - at) / 0.25);
    return <TagBox box={box} align={align} style={{ transform: `translateX(${(align === "left" ? -1 : 1) * (1 - k) * 120}px)`, opacity: k }}>
      {name && <div style={{ ...ribbon(C3.pink, C3.night), padding: "8px 24px", font: `400 56px/1.05 ${B3}`, maxWidth: box.x1 - box.x0 - 30 }}>{name}</div>}
      {value && <div><div style={{ ...ribbon(C3.violet, C3.pink), marginTop: 18, padding: "4px 30px", font: `400 ${v.long ? 110 : 140}px/1 ${B3}`, whiteSpace: "nowrap" }}>
        {v.text}</div></div>}
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ textAlign: "center", font: `900 64px/1.15 ${N3}`, color: "#fff", WebkitTextStroke: `14px ${C3.night}`, paintOrder: "stroke fill", maxWidth: 940 }}>
    {activeAccent(words, joiner, { color: C3.pink })}</div>,
  lock: { color: C3.pink, glow: "rgba(255,95,162,.45)", size: (text) => [160 + 22 * [...text].length, 84],
    label: (text) => <div style={{ ...ribbon(C3.pink, C3.night), padding: "6px 22px", font: `400 54px/1.05 ${B3}`, whiteSpace: "nowrap" }}>
      <span style={{ fontSize: 32, opacity: 0.85, marginRight: 12 }}>TARGET</span>{text}</div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.3) return null;
    const k = since / 0.3;
    return <>{[220, 640, 1010, 1380, 1700].map((y, i) => <div key={i} style={{ ...abs, top: y, left: -400 + k * 2200 - i * 90, width: 520, height: 6,
      background: "#fff", opacity: 0.8 * (1 - k), transform: "rotate(-14deg)" }} />)}</>;
  },
  end: {
    backdrop: "blur(30px) brightness(0.6) saturate(1.3)", tint: "linear-gradient(170deg, rgba(255,95,162,.55), rgba(107,63,212,.55))",
    frame: { border: "6px solid #fff", borderRadius: 24, boxShadow: "0 0 60px rgba(255,95,162,.6), 0 30px 80px rgba(27,16,54,.6)" },
    brand: <div style={{ font: `400 56px/1 ${B3}`, letterSpacing: "0.2em", color: "#fff", WebkitTextStroke: `8px ${C3.night}`, paintOrder: "stroke fill" }}>GAINSCAN ✦</div>,
    headline: (words) => <div style={{ font: `400 150px/0.92 ${B3}`, color: "#fff", WebkitTextStroke: `14px ${C3.night}`, paintOrder: "stroke fill" }}>
      {lastAccent(words, { color: C3.pink })}</div>,
    cta: (text) => <div style={{ ...ribbon("#fff", C3.pink), color: C3.violet, padding: "16px 44px", font: `400 64px/1 ${B3}` }}>{text} ✦</div>,
  },
};

// ── Variation 4 · RICKY: 80s synthwave, chrome type, VHS readouts ───────────────────────────────────────────────────
const C4 = { magenta: "#FF2BD6", cyan: "#23E5FF", purple: "#2B0A4A", yellow: "#FFE45C" }, R4 = `Righteous, ${CJK}`, V4 = `VT323, monospace`;
const chromeText: CSSProperties = { background: `linear-gradient(#FFFFFF 0%, ${C4.cyan} 45%, #1B1B6E 50%, ${C4.magenta} 100%)`,
  WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextStroke: "3px #fff",
  filter: `drop-shadow(0 6px 0 ${C4.purple}) drop-shadow(0 0 18px rgba(255,43,214,.7))` };
const vhs: CSSProperties = { font: `400 66px/1 ${V4}`, color: "#fff", textShadow: `4px 0 ${C4.magenta}, -4px 0 ${C4.cyan}` };
const retro: Look = {
  background: C4.purple,
  fonts: () => { loadFont("Righteous", "Righteous.ttf"); loadFont("Monoton", "Monoton.ttf"); loadFont("VT323", "VT323.ttf"); },
  Title: ({ title, t, top, size }) => {
    const jitter = t < 0.35 ? Math.sin(t * 90) * 18 * (1 - t / 0.35) : 0;
    return <div style={{ ...abs, left: 60, right: 60, top, textAlign: "center", opacity: clamp01(t / 0.12), transform: `translateX(${jitter}px)` }}>
      <div style={{ ...chromeText, font: `400 ${Math.round(size * 0.86)}px/1.02 ${R4}` }}>{title}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), p = pop((t - at) / 0.3);
    return <TagBox box={box} align={align} style={{ opacity: clamp01((t - at) / 0.12) }}>
      {name && <div style={{ display: "inline-block", background: C4.magenta, color: "#fff", borderRadius: 10, padding: "10px 22px", font: `400 50px/1.05 ${R4}`,
        transform: `rotate(-3deg) scale(${0.7 + 0.3 * p})`, maxWidth: box.x1 - box.x0 - 20 }}>{name}</div>}
      {value && <div style={{ ...chromeText, marginTop: 10, font: `400 ${v.long ? 100 : 130}px/1.05 ${R4}`, whiteSpace: "nowrap" }}>{v.text}</div>}
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ background: "rgba(43,10,74,.85)", border: `6px solid ${C4.cyan}`, borderRadius: 14, padding: "12px 26px",
    textAlign: "center", font: `400 56px/1.15 ${R4}`, color: "#fff", maxWidth: 940 }}>{activeAccent(words, joiner, { color: C4.cyan })}</div>,
  lock: { color: C4.cyan, glow: "rgba(255,43,214,.5)", size: (text) => [160 + 30 * [...text].length, 84],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "center", gap: 14, background: C4.magenta, color: "#fff", borderRadius: 10, padding: "8px 20px",
      transform: "rotate(-3deg)", whiteSpace: "nowrap", boxShadow: "0 0 24px rgba(255,43,214,.6)" }}>
      <span style={{ ...vhs, fontSize: 38 }}>TARGET</span><span style={{ font: `400 48px/1.05 ${R4}` }}>{text}</span></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.3) return null;
    const k = since / 0.3;
    return <>{[[300, C4.cyan, 30], [880, C4.magenta, 18], [1500, C4.cyan, 40]].map(([y, c, h], i) =>
      <div key={i} style={{ ...abs, left: 0, right: 0, top: (y as number) + k * 160, height: h as number, background: c as string, opacity: 0.32 * (1 - k) }} />)}</>;
  },
  cutBlend: "screen",
  Decor: ({ t, avoid }) => {
    const play = { x0: 50, y0: 1790, x1: 330, y1: 1870 }, clock = { x0: 690, y0: 1790, x1: 1030, y1: 1870 };
    const s = Math.floor(t), stamp = `SP 0:00:${String(s % 60).padStart(2, "0")}`;
    return <>
      <div style={{ ...abs, inset: 0, background: "repeating-linear-gradient(rgba(0,0,0,0) 0 6px, rgba(0,0,0,.12) 6px 9px)" }} />
      {avoid.every((r) => !overlaps(play, r)) && <div style={{ ...abs, left: play.x0, top: play.y0, ...vhs }}>PLAY ▶</div>}
      {avoid.every((r) => !overlaps(clock, r)) && <div style={{ ...abs, right: 1080 - clock.x1, top: clock.y0, ...vhs }}>{stamp}</div>}
    </>;
  },
  end: {
    backdrop: "blur(30px) brightness(0.5) saturate(1.4)", tint: "linear-gradient(rgba(43,10,74,.4), rgba(255,43,214,.35))",
    frame: { border: `5px solid ${C4.cyan}`, borderRadius: 16, boxShadow: `0 0 50px ${C4.magenta}, 0 30px 80px rgba(0,0,0,.6)` },
    brand: <div style={{ font: `400 50px/1 Monoton, ${R4}`, color: C4.cyan, textShadow: `0 0 18px ${C4.cyan}` }}>GAINSCAN</div>,
    headline: (words) => <div style={{ ...chromeText, font: `400 104px/1.02 ${R4}` }}>{words.join(" ")}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C4.cyan, color: C4.purple, borderRadius: 12, boxShadow: `10px 10px 0 ${C4.magenta}`,
      padding: "20px 40px", font: `400 52px/1 ${R4}` }}>{text} ▶</div>,
  },
};

// ── Variation 5 · BIT: 16-bit arcade, game dialog boxes, Press Start 2P ─────────────────────────────────────────────
const C5 = { green: "#39FF6A", yellow: "#FFD23F", night: "#120821" }, P5 = `'Press Start 2P', monospace, ${CJK}`;
const dialog: CSSProperties = { background: C5.night, border: "8px solid #fff", boxShadow: `0 0 0 8px ${C5.night}`, color: "#fff" };
const pixel: Look = {
  background: "#2A1446",
  fonts: () => loadFont("Press Start 2P", "PressStart2P.ttf"),
  tagHeight: 240,
  Title: ({ title, t, top, size }) => {
    const on = t > 0.5 || Math.floor(t * 8) % 2 === 0;
    return <div style={{ ...abs, left: 60, right: 60, top, textAlign: "center", opacity: on ? 1 : 0 }}>
      <div style={{ font: `400 ${Math.round(size * 0.5)}px/1.35 ${P5}`, color: C5.green, textShadow: `8px 8px 0 ${C5.night}`, textTransform: "uppercase" }}>
        {lastAccent(title.split(/\s+/), { color: C5.yellow })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), xp = clamp01((t - at - 0.4) / 0.3);
    return <TagBox box={box} align={align}>
      <div style={{ display: "inline-block", ...dialog, padding: "18px 22px", textAlign: "left", maxWidth: box.x1 - box.x0 - 16 }}>
        {name && <div style={{ font: `400 24px/1.45 ${P5}`, textTransform: "uppercase" }}>{name}</div>}
        {value && <div style={{ marginTop: 12, display: "flex", alignItems: "baseline", gap: 18 }}>
          <span style={{ font: `400 ${v.long ? 60 : 80}px/1.1 ${P5}`, color: C5.green, textShadow: "6px 6px 0 #000", whiteSpace: "nowrap" }}>{v.text}</span>
          {xp > 0 && <span style={{ font: `400 24px/1 ${P5}`, color: C5.yellow, opacity: xp, transform: `translateY(${(1 - xp) * 20}px)` }}>+10 XP</span>}
        </div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ ...dialog, padding: "16px 24px", textAlign: "left", font: `400 34px/1.6 ${P5}`, maxWidth: 940 }}>
    {activeAccent(words, joiner, { color: C5.yellow })}</div>,
  lock: { color: "#FFFFFF", glow: "rgba(57,255,106,.6)", size: (text) => [70 + Math.max(260, 32 * [...text].length), 130],
    label: (text) => <div style={{ display: "inline-block", ...dialog, padding: "14px 18px", whiteSpace: "nowrap" }}>
      <div style={{ font: `400 20px/1.4 ${P5}`, color: C5.yellow }}>TARGET LOCKED</div>
      <div style={{ font: `400 32px/1.4 ${P5}`, textTransform: "uppercase", color: C5.green }}>{text}</div></div> },
  Cut: ({ since }) => <SweepLine since={since} color={C5.green} glow="rgba(57,255,106,.35)" steps={10} thick={24} />,
  end: {
    backdrop: "blur(24px) brightness(0.45)", tint: "rgba(18,8,33,.5)",
    frame: { border: `10px solid ${C5.green}`, borderRadius: 0, boxShadow: `14px 14px 0 ${C5.yellow}` },
    brand: <div style={{ ...dialog, padding: "10px 14px", font: `400 32px/1 ${P5}`, color: C5.yellow }}>GAINSCAN</div>,
    headline: (words) => <div style={{ font: `400 64px/1.35 ${P5}`, color: C5.green, textShadow: `6px 6px 0 ${C5.night}`, textTransform: "uppercase" }}>
      {lastAccent(words, { color: C5.yellow })}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C5.green, color: C5.night, boxShadow: `10px 10px 0 ${C5.yellow}`,
      padding: "22px 30px", font: `400 34px/1.2 ${P5}`, textTransform: "uppercase" }}>▶ {text}</div>,
  },
};

// ── Variation 6 · MAYA: flat editorial illustration, cream pages, Fraunces serif ────────────────────────────────────
const C6 = { cream: "#FBF1E4", terra: "#C65D3B", olive: "#6B7A3A", ink: "#1E1A16" }, S6 = `Fraunces, Georgia, ${CJK}`, D6 = `'DM Sans', Arial, ${CJK}`;
const page: CSSProperties = { background: "rgba(251,241,228,.94)", borderTop: `3px solid ${C6.ink}`, color: C6.ink };
const editorial: Look = {
  background: C6.cream,
  fonts: () => { loadFont("Fraunces", "Fraunces.ttf", "100 900"); loadFont("Fraunces Italic", "Fraunces-Italic.ttf", "100 900"); loadFont("DM Sans", "DMSans.ttf", "100 1000"); },
  Title: ({ title, t, top, size }) => {
    const p = settle(t / 0.8), words = title.split(/\s+/);
    return <div style={{ ...abs, left: 70, right: 70, top, opacity: p, transform: `translateY(${(1 - p) * 16}px)` }}>
      <div style={{ ...page, padding: "20px 32px", font: `600 ${Math.round(size * 0.64)}px/1.04 ${S6}` }}>
        {lastAccent(words, { color: C6.terra, fontStyle: "italic", fontWeight: 400, fontFamily: `'Fraunces Italic', ${S6}` })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const p = settle((t - at) / 0.6);
    return <TagBox box={box} align={align} style={{ opacity: p }}>
      <div style={{ display: "inline-block", ...page, padding: "18px 28px", textAlign: "left", maxWidth: box.x1 - box.x0 }}>
        {name && <div style={{ font: `600 26px/1.3 ${D6}`, letterSpacing: "0.18em", textTransform: "uppercase", color: C6.olive }}>{name}</div>}
        {value && <div style={{ font: `600 ${[...value].length > 6 ? 84 : 112}px/1.05 ${S6}`, whiteSpace: "nowrap" }}>{value}</div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ background: "rgba(251,241,228,.92)", borderTop: `2px solid ${C6.ink}`, borderBottom: `2px solid ${C6.ink}`,
    padding: "12px 28px", textAlign: "center", font: `400 56px/1.15 'Fraunces Italic', ${S6}`, fontStyle: "italic", color: C6.ink, maxWidth: 940 }}>
    {activeAccent(words, joiner, { color: C6.terra })}</div>,
  lock: { color: C6.terra, glow: "rgba(198,93,59,.22)", size: (text) => [50 + Math.max(110, 25 * [...text].length), 106],
    label: (text) => <div style={{ display: "inline-block", ...page, padding: "12px 24px", whiteSpace: "nowrap" }}>
      <div style={{ font: `600 22px/1.3 ${D6}`, letterSpacing: "0.18em", color: C6.olive }}>TARGET</div>
      <div style={{ font: `600 46px/1.05 ${S6}`, color: C6.terra }}>{text}</div></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.6) return null;
    const k = settle(since / 0.6);
    return <div style={{ ...abs, left: 70, top: 64, width: 940 * k, height: 3, background: C6.terra, opacity: 1 - clamp01((since - 0.4) / 0.2) }} />;
  },
  end: {
    backdrop: "blur(30px) brightness(1.02) saturate(0.8)", tint: "rgba(251,241,228,.75)",
    frame: { border: `3px solid ${C6.ink}`, borderRadius: 6, boxShadow: "0 24px 60px rgba(30,26,22,.18)" },
    brand: <div style={{ background: C6.cream, padding: "6px 16px", font: `400 46px/1 'Fraunces Italic', ${S6}`, fontStyle: "italic", color: C6.ink }}>GainScan</div>,
    headline: (words) => <div style={{ font: `600 100px/1.04 ${S6}`, color: C6.ink }}>
      {lastAccent(words, { color: C6.terra, fontStyle: "italic", fontWeight: 400, fontFamily: `'Fraunces Italic', ${S6}` })}</div>,
    cta: (text) => <div style={{ display: "inline-block", border: `4px solid ${C6.terra}`, color: C6.terra, borderRadius: 999, padding: "20px 46px",
      font: `600 46px/1 ${D6}` }}>{text}</div>,
  },
};

// ── Variation 7 · BRUNO: cartoon gorilla coach, sports-broadcast scoreboard, Archivo Black ─────────────────────────
const C7 = { orange: "#FF7A1A", navy: "#13234A" }, A7 = `'Archivo Black', Impact, ${CJK}`, N7 = `Nunito, ${CJK}`;
const gorilla: Look = {
  background: C7.navy,
  fonts: () => { loadFont("Archivo Black", "ArchivoBlack.ttf"); loadFont("Nunito", "Nunito.ttf", "200 1000"); },
  Title: ({ title, t, top, size }) => {
    const p = pop(t / 0.35);
    return <div style={{ ...abs, left: 60, right: 60, top, textAlign: "center", opacity: clamp01(t / 0.12), transform: `scale(${0.7 + 0.3 * p})` }}>
      <div style={{ font: `400 ${Math.round(size * 0.72)}px/1.02 ${A7}`, textTransform: "uppercase", color: "#fff", textShadow: `10px 10px 0 ${C7.navy}` }}>
        {lastAccent(title.split(/\s+/), { color: C7.orange })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const k = settle((t - at) / 0.25), whistle = clamp01((t - at - 0.3) / 0.15);
    return <TagBox box={box} align={align} style={{ opacity: k, transform: `translateY(${(1 - k) * -40}px)` }}>
      <div style={{ display: "inline-flex", background: "#fff", color: C7.navy, border: `10px solid ${C7.navy}`, boxShadow: `0 14px 0 ${C7.orange}`, textAlign: "left", maxWidth: box.x1 - box.x0 }}>
        {name && <div style={{ padding: "12px 18px", flex: "1 1 auto", minWidth: 0 }}>
          <div style={{ font: `900 22px/1 ${N7}`, letterSpacing: "0.1em" }}>MOVE</div>
          <div style={{ font: `400 34px/1.1 ${A7}`, textTransform: "uppercase", marginTop: 6 }}>{name}</div></div>}
        {value && <div style={{ padding: "12px 18px", background: C7.orange, flex: "none", borderLeft: name ? `8px solid ${C7.navy}` : undefined }}>
          <div style={{ font: `900 22px/1 ${N7}`, letterSpacing: "0.1em" }}>SETS×REPS</div>
          <div style={{ font: `400 ${[...value].length > 6 ? 52 : 72}px/1.1 ${A7}`, marginTop: 6, whiteSpace: "nowrap" }}>{value}</div></div>}
      </div>
      {whistle > 0 && <div><div style={{ display: "inline-block", marginTop: 26, background: C7.orange, color: C7.navy, border: "6px solid #fff",
        padding: "8px 18px", font: `400 40px/1 ${A7}`, transform: `rotate(6deg) scale(${pop(whistle)})` }}>TWEET!</div></div>}
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ background: C7.navy, borderTop: `8px solid ${C7.orange}`, borderBottom: `8px solid ${C7.orange}`, padding: "12px 26px",
    textAlign: "center", font: `400 52px/1.15 ${A7}`, textTransform: "uppercase", color: "#fff", maxWidth: 940 }}>{activeAccent(words, joiner, { color: C7.orange })}</div>,
  lock: { color: C7.orange, glow: "rgba(255,122,26,.45)", size: (text) => [56 + Math.max(90, 30 * [...text].length), 112],
    label: (text) => <div style={{ display: "inline-block", background: "#fff", color: C7.navy, border: `8px solid ${C7.navy}`, boxShadow: `0 12px 0 ${C7.orange}`,
      padding: "8px 18px", whiteSpace: "nowrap" }}>
      <div style={{ font: `900 20px/1 ${N7}`, letterSpacing: "0.1em" }}>TARGET</div>
      <div style={{ font: `400 38px/1.1 ${A7}`, textTransform: "uppercase", marginTop: 4 }}>{text}</div></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.3) return null;
    const k = since / 0.3;
    return <>{[0, 60].map((d) => <div key={d} style={{ ...abs, top: -300, height: 2520, width: 22, left: -200 + k * 1500 + d, background: C7.orange,
      transform: "rotate(18deg)", opacity: 0.85 * (1 - k) }} />)}</>;
  },
  end: {
    backdrop: "blur(30px) brightness(0.55)", tint: "rgba(255,122,26,.55)",
    frame: { border: `10px solid ${C7.navy}`, borderRadius: 30, boxShadow: "0 14px 0 #fff, 0 30px 80px rgba(0,0,0,.4)" },
    brand: <div style={{ background: C7.navy, color: "#fff", borderRadius: 999, padding: "10px 22px", font: `400 40px/1 ${A7}` }}>GAINSCAN</div>,
    headline: (words) => <div style={{ font: `400 96px/1.02 ${A7}`, textTransform: "uppercase", color: C7.navy }}>{lastAccent(words, { color: "#fff" })}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C7.navy, color: "#fff", boxShadow: "10px 10px 0 #fff", padding: "22px 40px",
      font: `400 46px/1 ${A7}`, textTransform: "uppercase" }}>{text}</div>,
  },
};

// ── Variation 8 · DASH: pop-art comic, caption boxes, BOOM! bursts, Bangers ─────────────────────────────────────────
const C8 = { yellow: "#FFD400", red: "#E8202A", cream: "#FFF6B0" }, G8 = `Bangers, Impact, ${CJK}`, K8 = `'Comic Neue', 'Comic Sans MS', ${CJK}`;
const BURST = "polygon(50% 0,61% 30%,95% 12%,74% 42%,100% 58%,68% 64%,80% 100%,50% 74%,20% 100%,32% 64%,0 58%,26% 42%,5% 12%,39% 30%)";
const comic: Look = {
  background: C8.yellow,
  fonts: () => { loadFont("Bangers", "Bangers.ttf"); loadFont("Comic Neue", "ComicNeue-Bold.ttf", "700"); },
  tagHeight: 250,
  Title: ({ title, t, top, size }) => {
    const p = pop(t / 0.3);
    return <div style={{ ...abs, left: 60, right: 60, top, textAlign: "center", opacity: clamp01(t / 0.1), transform: `scale(${0.6 + 0.4 * p}) rotate(-3deg)` }}>
      <div style={{ font: `400 ${Math.round(size * 1.02)}px/0.95 ${G8}`, letterSpacing: "0.04em", color: C8.red, WebkitTextStroke: `12px #111`, paintOrder: "stroke fill" }}>{title}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const p = pop((t - at) / 0.3), boom = clamp01((t - at - 0.2) / 0.2);
    return <TagBox box={box} align={align} style={{ transform: `scale(${0.7 + 0.3 * p})`, opacity: clamp01((t - at) / 0.1) }}>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 16, background: C8.cream, border: "8px solid #111", boxShadow: "12px 12px 0 #111",
        padding: "12px 20px", textAlign: "left", maxWidth: box.x1 - box.x0 - 20 }}>
        <div style={{ minWidth: 0 }}>
          {name && <div style={{ font: `700 32px/1.2 ${K8}`, color: "#111" }}>{name}</div>}
          {value && <div style={{ font: `400 ${[...value].length > 6 ? 90 : 116}px/1 ${G8}`, color: C8.red, WebkitTextStroke: "4px #111", paintOrder: "stroke fill", whiteSpace: "nowrap" }}>{value}</div>}
        </div>
        {boom > 0 && <div style={{ flex: "none", width: 150, height: 120, clipPath: BURST, background: C8.red, display: "flex", alignItems: "center", justifyContent: "center",
          transform: `scale(${pop(boom)})`, font: `400 40px/1 ${G8}`, color: "#fff" }}>BOOM!</div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ background: "#fff", border: "8px solid #111", borderRadius: "50% / 42%", padding: "22px 44px", textAlign: "center",
    font: `700 52px/1.2 ${K8}`, color: "#111", maxWidth: 940 }}>{activeAccent(words, joiner, { color: C8.red })}</div>,
  lock: { color: C8.red, glow: "rgba(255,212,0,.55)", size: (text) => [200 + 25 * [...text].length, 104],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "baseline", gap: 12, background: C8.cream, border: "8px solid #111", boxShadow: "10px 10px 0 #111",
      padding: "8px 18px", transform: "rotate(-2deg)", whiteSpace: "nowrap" }}>
      <span style={{ font: `700 26px/1 ${K8}`, color: "#111" }}>Target:</span>
      <span style={{ font: `400 58px/1 ${G8}`, color: C8.red, WebkitTextStroke: "3px #111", paintOrder: "stroke fill" }}>{text}!</span></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.25) return null;
    return <div style={{ ...abs, inset: 0, border: "34px solid #111", opacity: 1 - since / 0.25 }} />;
  },
  end: {
    backdrop: "blur(26px) brightness(0.7) saturate(1.3)", tint: "rgba(232,32,42,.6)",
    frame: { border: "12px solid #111", borderRadius: 0, boxShadow: "16px 16px 0 #111" },
    brand: <div style={{ font: `400 54px/1 ${G8}`, letterSpacing: "0.06em", color: C8.yellow, WebkitTextStroke: "8px #111", paintOrder: "stroke fill" }}>GAINSCAN!</div>,
    headline: (words) => <div style={{ font: `400 124px/0.95 ${G8}`, letterSpacing: "0.03em", color: C8.yellow, WebkitTextStroke: "12px #111", paintOrder: "stroke fill" }}>
      {words.join(" ")}</div>,
    cta: (text) => <div style={{ display: "inline-block", background: C8.yellow, color: "#111", border: "8px solid #111", boxShadow: "10px 10px 0 #111",
      padding: "14px 36px", font: `400 64px/1 ${G8}`, letterSpacing: "0.04em", transform: "rotate(-3deg)" }}>{text}!</div>,
  },
};

// ── Variation 9 · NOVA: hologram in a dark void, glass panels, glowing rings, Sora ──────────────────────────────────
const C9 = { violet: "#8B5CF6", teal: "#2EE6C8" }, S9 = `Sora, ${CJK}`;
const gradText: CSSProperties = { background: `linear-gradient(90deg, ${C9.teal}, ${C9.violet})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };
const holoGlass: CSSProperties = { background: "rgba(139,92,246,.18)", border: "3px solid rgba(46,230,200,.55)", boxShadow: "0 0 50px rgba(139,92,246,.45)" };
const holo: Look = {
  background: "#07060F",
  fonts: () => loadFont("Sora", "Sora.ttf", "100 800"),
  Title: ({ title, t, top, size }) => {
    const p = settle(t / 0.7);
    return <div style={{ ...abs, left: 70, right: 70, top, textAlign: "center", opacity: p, filter: `blur(${(1 - p) * 10}px)` }}>
      <div style={{ font: `300 ${Math.round(size * 0.66)}px/1.12 ${S9}`, color: "#fff", textShadow: "0 0 30px rgba(139,92,246,.6)" }}>
        {lastAccent(title.split(/\s+/), { ...gradText, fontWeight: 700, textShadow: "none" })}</div>
    </div>;
  },
  Tag: ({ name, value, at, t, box, align }) => {
    if (t < at) return null;
    const p = settle((t - at) / 0.5);
    return <TagBox box={box} align={align} style={{ opacity: p, filter: `blur(${(1 - p) * 8}px)` }}>
      <div style={{ display: "inline-block", ...holoGlass, borderRadius: 44, padding: "18px 32px", textAlign: "left", maxWidth: box.x1 - box.x0 }}>
        {name && <div style={{ font: `600 44px/1.15 ${S9}`, color: "#fff" }}>{name}</div>}
        {value && <div style={{ ...gradText, font: `300 ${[...value].length > 6 ? 90 : 120}px/1.08 ${S9}`, whiteSpace: "nowrap" }}>{value}</div>}
      </div>
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ textAlign: "center", font: `600 60px/1.15 ${S9}`, color: "#fff", textShadow: "0 0 24px rgba(139,92,246,.9), 0 2px 10px rgba(0,0,0,.8)", maxWidth: 940 }}>
    {activeAccent(words, joiner, { color: C9.teal })}</div>,
  lock: { color: C9.teal, glow: "rgba(139,92,246,.55)", size: (text) => [190 + 30 * [...text].length, 82],
    label: (text) => <div style={{ display: "inline-flex", alignItems: "baseline", gap: 14, ...holoGlass, borderRadius: 36, padding: "12px 26px", whiteSpace: "nowrap" }}>
      <span style={{ font: `300 26px/1 ${S9}`, color: "#fff", letterSpacing: "0.12em" }}>TARGET</span>
      <span style={{ ...gradText, font: `700 46px/1.05 ${S9}` }}>{text}</span></div> },
  Cut: ({ since }) => {
    if (since < 0 || since > 0.6) return null;
    const k = settle(since / 0.6);
    return <div style={{ ...abs, top: 0, bottom: 0, left: -400 + k * 1880, width: 300, background: "linear-gradient(90deg, rgba(139,92,246,0), rgba(46,230,200,.22), rgba(139,92,246,0))" }} />;
  },
  end: {
    backdrop: "blur(34px) brightness(0.5)", tint: "radial-gradient(circle at 50% 30%, rgba(42,26,94,.5), rgba(7,6,15,.75))",
    frame: { border: `3px solid ${C9.teal}`, borderRadius: 48, boxShadow: `0 0 60px ${C9.violet}, 0 30px 80px rgba(0,0,0,.6)` },
    brand: <div style={{ font: `300 40px/1 ${S9}`, letterSpacing: "0.4em", color: "#fff", textShadow: `0 0 16px ${C9.violet}` }}>GAINSCAN</div>,
    headline: (words) => <div style={{ font: `300 96px/1.1 ${S9}`, color: "#fff" }}>{lastAccent(words, { ...gradText, fontWeight: 700 })}</div>,
    cta: (text) => <div style={{ display: "inline-block", ...holoGlass, background: "linear-gradient(90deg, rgba(46,230,200,.3), rgba(139,92,246,.45))", borderRadius: 999,
      padding: "22px 48px", font: `600 46px/1 ${S9}`, color: "#fff" }}>{text}</div>,
  },
};

/** Looks by style ID. */
export const LOOKS: Record<string, Look> = {
  gainscan: scan, gainscan1: chrome, gainscan2: clay, gainscan3: anime, gainscan4: retro,
  gainscan5: pixel, gainscan6: editorial, gainscan7: gorilla, gainscan8: comic, gainscan9: holo,
};
export const lookOf = (theme?: string) => LOOKS[theme ?? ""] ?? scan;
