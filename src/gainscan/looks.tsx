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
/** `count` numbers the exercise demos of a beat reel ("2/4"); a look may show it above the name. */
/** `role` says what the name is: the hook's muscle, an exercise or a coach's tip, for a look that heads its tag with it. */
export type TagProps = { name?: string; value?: string; count?: string; role?: "muscle" | "move" | "tip"; at: number; t: number; box: Rect; align: "left" | "right" };
/** A board shot (server/board/gainscan.js): an explainer drawn on the character's board instead of a clip. */
export type BoardShot = { kind: "board"; board: "muscles" | "compare" | "week" | "steps" | "points" | "fact" | "flow"; heading: string; muscles?: string[];
  view?: string; note?: string; wrong?: string[]; right?: string[]; days?: number[]; steps?: string[]; points?: string[]; flow?: string[]; value?: string;
  cues?: string[]; figure?: string };
/**
 * `area` is the board's surface; `at` is when the shot starts and `reveal` when each item appears, in the order
 * muscles, wrong then right lines, training days, steps, points, the flow's links, or the fact's value. `figure` is the muscles board's mannequin, on white.
 */
export type BoardProps = { shot: BoardShot; area: Rect; t: number; at: number; reveal: number[]; figure?: ReactNode; days: string[] };
/** A thick arrow pointing down, outlined, that grows in from its tail at `at`: it joins the links of a flow board. */
const flowArrow = (t: number, at: number, fill: string, edge: string, size = 96) => {
  const k = t < at ? 0 : settle((t - at) / 0.25);
  return <svg width={size} height={size} viewBox="0 0 40 40" style={{ display: "block", margin: "0 auto", opacity: k > 0 ? 1 : 0,
    transform: `scaleY(${k})`, transformOrigin: "center top", overflow: "visible" }}>
    <path d="M14 2 H26 V20 H35 L20 38 L5 20 H14 Z" fill={fill} stroke={edge} strokeWidth="3.5" strokeLinejoin="round" /></svg>;
};
/** `at` is when the phone lands; `exercise` and `dose` are the reel's last dosed exercise, when it has one. */
/** `bare` draws only the screen, with no body around it: it goes on the phone the character holds in the clip. */
/** `muscle` is the muscle the reel trains and `count` the logged exercise's place among the reel's exercises ("3/3"). */
export type PhoneProps = { t: number; at: number; exercise?: string; dose?: string; bare?: boolean; muscle?: string; count?: string };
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
  /**
   * The hook's body scan (index.tsx, Lock): the sweep and bracket colours and the muscle label beside the brackets.
   * `mark` replaces the brackets with the look's own drawing in the same w × h box, `since` seconds after the lock.
   */
  lock?: { color: string; glow: string; label: (text: string) => ReactNode; size: (text: string) => [number, number];
    mark?: (w: number, h: number, since: number) => ReactNode };
  /**
   * The hook's own timing, in seconds from the start of the reel (index.tsx, hookTime): the run-up to the peak (`pre`),
   * how long the picture holds there (`freeze`), the sweep's length, when the lock lands and when the title does
   * (0 = on screen from the first frame, so it is also the cover). `open` is a sound played on the first frame.
   */
  hook?: { pre: number; freeze: number; sweep: number; lock: number; title: number; open?: string };
  end: {
    backdrop: string; // CSS filter for the blurred copy of the clip behind the card
    tint?: string; // a colour or gradient over that copy
    frame: CSSProperties; // the card around the clip
    brand: ReactNode; // the wordmark in a corner of the card, placed clear of the head
    CardFx?: FC<{ t: number; at: number }>; // drawn inside the card with the head cut out
    headline: (words: string[]) => ReactNode;
    cta: (text: string) => ReactNode;
    /** The app on a phone, leaning on a bottom corner of the card (index.tsx picks the corner clear of the head). Drawn in a 330 × 640 box. */
    Phone?: FC<PhoneProps>;
    /** False keeps the app off a phone the character holds in the clip; the look's end pose then has empty hands. */
    heldScreen?: boolean;
    /** How large the phone shows (index.tsx, PHONE.scale by default). */
    phoneScale?: number;
    /** When the phone logs each set, in seconds after it lands, so each lands with a sound. */
    phoneTicks?: (dose?: string) => number[];
    /** A soft close: the call to action is a quiet tag, so it does not pulse. */
    soft?: boolean;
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
  Tag: ({ name, value, count, at, t, box, align }) => {
    if (t < at) return null;
    const v = typed(value ?? "", t, at), p = pop((t - at) / 0.3);
    return <TagBox box={box} align={align}>
      {count && <div style={{ ...lean, display: "inline-block", marginBottom: 12, padding: "4px 14px 2px", border: `3px solid ${LIME}`, color: LIME,
        font: `400 38px/1 ${DISPLAY}`, letterSpacing: "0.08em", background: "rgba(11,13,8,.55)", opacity: clamp01((t - at) / 0.12),
        transform: `skewX(-9deg) translateY(${(1 - settle((t - at) / 0.2)) * -16}px)` }}>{count}</div>}
      {count && <br />}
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
    // The phone shows the GainScan app logging the reel's exercise (ScanPhone, below).
    Phone: (p) => <ScanPhone {...p} />, phoneScale: 1.05, phoneTicks: (dose) => logTicks(dose),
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

// ── Variation 2 · POPPY: claymation pastel home gym, chunky outlined stickers, Fredoka ────────────────────────────────
const C2 = { cocoa: "#5A2E1E", teal: "#1E7A72", mint: "#BFE8D6" }, F2 = `Fredoka, ${CJK}`;
/** The sets × reps of a dose ("3x12", "3x8/side"), its sets alone ("2 sets"), or three unnumbered sets. */
function doseSets(dose?: string) {
  const m = dose?.match(/(\d+)\s*[x×]\s*(\d+)/) ?? dose?.match(/(\d+)\s*sets?\b/i);
  return { sets: m ? Math.min(4, Math.max(1, +m[1])) : 3, reps: m?.[2] };
}
/** A look's colours for its end-card phone (logPhone): the body around the screen, the screen, its rows, and the accents. */
type PhoneSkin = { id: string; body: CSSProperties; notch: string; ink: string; row: string; accent: string; tick: string; chip: string; font: string };
/** An end-card phone in a look's colours: the workout log with the reel's exercise, a rising trend and its sets ticked off one by one. */
const logPhone = (c: PhoneSkin): FC<PhoneProps> => ({ t, at, exercise, dose, bare }) => {
  const { sets, reps } = doseSets(dose), rowH = sets > 3 ? 46 : 56;
  const since = Math.max(0, t - at), clock = 34 + Math.floor(since);
  const draw = clamp01((since - 0.3) / 0.9);
  const tabs = ["M4 13 L14 4 L24 13 V24 H4 Z", "M3 11 H7 V17 H3 Z M21 11 H25 V17 H21 Z M7 13 H21 V15 H7 Z", "M5 24 V15 M14 24 V6 M23 24 V11", "M14 12 A5 5 0 1 0 14 2 A5 5 0 0 0 14 12 M4 25 C4 12 24 12 24 25"];
  return <div style={{ width: "100%", height: "100%", boxSizing: "border-box", ...(bare ? {} : c.body),
    background: c.ink, color: "#fff", padding: "14px 20px 0", display: "flex", flexDirection: "column", textAlign: "left", overflow: "hidden", font: `600 22px/1.1 ${c.font}` }}>
    {!bare && <div style={{ width: 84, height: 18, borderRadius: 99, background: c.notch, margin: "0 auto 14px", flex: "none" }} />}
    <div style={{ display: "flex", justifyContent: "space-between", color: c.accent, flex: "none" }}>
      <span>gainscan</span><span style={{ fontVariantNumeric: "tabular-nums" }}>0:{String(clock % 60).padStart(2, "0")}</span></div>
    <div style={{ marginTop: 12, font: `700 32px/1.08 ${c.font}`, maxHeight: 70, overflow: "hidden", flex: "none" }}>{exercise ?? "gainscan"}</div>
    {dose && <div style={{ alignSelf: "flex-start", marginTop: 8, background: c.chip, color: c.ink, borderRadius: 99, padding: "4px 14px", font: `700 22px/1.1 ${c.font}`, flex: "none" }}>{dose}</div>}
    <svg viewBox="0 0 270 100" preserveAspectRatio="none" style={{ flex: 1, minHeight: 60, width: "100%", margin: "10px 0 12px", overflow: "visible" }}>
      <defs><linearGradient id={c.id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.accent} stopOpacity=".7" /><stop offset="1" stopColor={c.accent} stopOpacity="0" /></linearGradient>
        <clipPath id={c.id + "Clip"}><rect x="0" y="-10" width={270 * draw + 4} height="120" /></clipPath></defs>
      <g clipPath={`url(#${c.id}Clip)`}>
        <path d="M4 92 L90 70 L170 34 L262 12 V100 H4 Z" fill={`url(#${c.id})`} />
        <path d="M4 92 L90 70 L170 34 L262 12" fill="none" stroke={c.accent} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {draw >= 1 && <circle cx="262" cy="12" r={8 * pop((since - 1.2) / 0.25)} fill={c.accent} />}
    </svg>
    {Array.from({ length: sets }, (_, i) => {
      const k = pop((since - 1.1 - i * 0.55) / 0.3), done = k > 0;
      return <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, height: rowH, marginBottom: 10, padding: "0 12px 0 16px", borderRadius: 18, flex: "none",
        background: done ? c.accent : c.row, color: done ? c.ink : "#fff", transform: `scale(${done ? 0.94 + 0.06 * k : 1})`, font: `700 28px/1 ${c.font}` }}>
        <span style={{ opacity: 0.6, fontSize: 22 }}>{i + 1}</span>
        <span style={{ flex: 1 }}>{reps ? `× ${reps}` : ""}</span>
        <span style={{ width: 36, height: 36, borderRadius: 99, display: "grid", placeItems: "center", background: done ? c.tick : "transparent",
          border: done ? "none" : "3px solid rgba(255,255,255,.35)", boxSizing: "border-box", color: "#fff", fontSize: 24 }}>{done ? "✓" : ""}</span>
      </div>;
    })}
    <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center", height: 60, margin: "2px -20px 0", borderTop: `3px solid ${c.row}`, flex: "none" }}>
      {tabs.map((d, i) => <svg key={i} width="30" height="30" viewBox="0 0 28 28"><path d={d} fill="none" stroke={i === 1 ? c.accent : "rgba(255,255,255,.55)"}
        strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
    </div>
  </div>;
};
const ClayPhone = logPhone({ id: "clayTrend", body: { border: `8px solid ${C2.cocoa}`, borderRadius: 56, boxShadow: `0 14px 0 ${C2.cocoa}` },
  notch: "#060B0B", ink: "#152323", row: "#2A3F3D", accent: C2.mint, tick: C2.teal, chip: "#7FD4F0", font: F2 });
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
    if (shot.board === "flow") return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
      {(shot.flow ?? []).map((text, i) => <Fragment key={i}>
        {i > 0 && <div style={{ margin: "14px 0" }}>{flowArrow(t, reveal[i] - 0.2, C2.mint, C2.cocoa, 104)}</div>}
        <div style={{ ...clayChip, background: i === (shot.flow?.length ?? 0) - 1 ? C2.teal : "#fff", color: i === (shot.flow?.length ?? 0) - 1 ? "#fff" : C2.cocoa,
          boxShadow: `0 10px 0 ${C2.cocoa}`, font: `700 66px/1.1 ${F2}`, ...popIn(t, reveal[i], i % 2 ? 2 : -2) }}>{text}</div>
      </Fragment>)}
    </div>;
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
    Phone: ClayPhone, heldScreen: false,
  },
};

// ── Variation 3 · AIKO: anime rooftop sunset, skewed ribbons, Bebas Neue with outlined subtitles ─────────────────────
// Like POPPY she explains on a board (a whiteboard on her rooftop) and her end card shows the app on a phone.
const C3 = { pink: "#FF5FA2", violet: "#6B3FD4", night: "#1B1036" }, B3 = `'Bebas Neue', Impact, ${CJK}`, N3 = `Nunito, ${CJK}`;
const ribbon = (bg: string, shadow: string): CSSProperties => ({ display: "inline-block", background: bg, color: "#fff", transform: "skewX(-14deg)", boxShadow: `12px 12px 0 ${shadow}` });
const AnimePhone = logPhone({ id: "animeTrend", body: { border: "8px solid #fff", borderRadius: 50, boxShadow: `12px 12px 0 ${C3.pink}` },
  notch: "#0D0720", ink: C3.night, row: "#33235F", accent: C3.pink, tick: C3.violet, chip: "#CDBBFF", font: N3 });
/** A board item sliding in from one side at `at`, like the look's ribbons. */
const slideIn = (t: number, at: number, from: 1 | -1 = -1): CSSProperties =>
  ({ opacity: t < at ? 0 : clamp01((t - at) / 0.1), transform: `translateX(${from * (1 - settle((t - at) / 0.25)) * 140}px)` });
/** AIKO's explainer on her rooftop whiteboard: ink-dark Bebas Neue with pink and violet ribbons. */
const AnimeBoard: FC<BoardProps> = ({ shot, area, t, at, reveal, figure, days }) => {
  const w = area.x1 - area.x0, last = reveal[reveal.length - 1] ?? at;
  const line: CSSProperties = { font: `400 80px/1 ${B3}`, letterSpacing: "0.01em" };
  const note = (text: string, size: number, gap: number, after: number) =>
    <div style={{ font: `800 ${size}px/1.15 ${N3}`, marginTop: gap, ...slideIn(t, after + 0.35, 1) }}>{text}</div>;
  /** A skewed block with a drawn tick, cross or number in it. */
  const block = (bg: string, shadow: string, side: number, inner: ReactNode) =>
    <div style={{ ...ribbon(bg, shadow), flex: "none", width: side, height: side, display: "grid", placeItems: "center", font: `400 ${Math.round(side * 0.72)}px/1 ${B3}` }}>{inner}</div>;
  const body = (() => {
    if (shot.board === "muscles") return <>
      <div style={{ flex: "0 1 540px", minHeight: 0, width: 540, mixBlendMode: "multiply", opacity: clamp01((t - at - 0.3) / 0.2) }}>{figure}</div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "26px 34px", marginTop: 16 }}>
        {(shot.muscles ?? []).map((m, i) => <div key={i} style={slideIn(t, reveal[i], i % 2 ? 1 : -1)}>
          <div style={{ ...ribbon(C3.pink, C3.night), padding: "8px 30px", font: `400 84px/1.05 ${B3}`, whiteSpace: "nowrap" }}>{m}</div></div>)}
      </div>
      {shot.note && note(shot.note, 50, 44, last)}
    </>;
    if (shot.board === "compare") {
      const wrong = shot.wrong ?? [], right = shot.right ?? [];
      const card = (lines: string[], from: number, good: boolean) =>
        <div style={{ width: w - 34, ...slideIn(t, reveal[from] - 0.25, good ? 1 : -1) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 34, border: `6px solid ${C3.night}`, background: good ? "#F1EBFF" : "#FFEAF3",
            boxShadow: `12px 12px 0 ${good ? C3.violet : C3.pink}`, padding: "30px 30px 34px 36px", textAlign: "left" }}>
            {block(good ? C3.violet : C3.pink, C3.night, 112, <svg width="70" height="70" viewBox="0 0 32 32"><path d={good ? "M5 17 L13 25 L27 8" : "M8 8 L24 24 M24 8 L8 24"}
              fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
            <div>{lines.map((text, i) => <div key={i} style={{ ...line, fontSize: 76, marginTop: i ? 18 : 0, ...slideIn(t, reveal[from + i], 1) }}>{text}</div>)}</div>
          </div>
        </div>;
      return <div style={{ display: "flex", flexDirection: "column", gap: 50, alignItems: "center" }}>{card(wrong, 0, false)}{card(right, wrong.length, true)}</div>;
    }
    if (shot.board === "week") {
      const on = shot.days ?? [];
      return <>
        <div style={{ display: "flex", gap: 16, width: w - 40, marginTop: 24 }}>
          {days.map((d, i) => {
            const k = on.indexOf(i + 1), lit = k >= 0 && t >= reveal[k], p = lit ? settle((t - reveal[k]) / 0.25) : 0;
            return <div key={i} style={{ flex: 1, height: 280, display: "flex", alignItems: "center", justifyContent: "center", font: `400 92px/1 ${B3}`,
              border: `6px solid ${C3.night}`, background: lit ? C3.pink : "#fff", color: lit ? "#fff" : C3.night,
              boxShadow: lit ? `10px 10px 0 ${C3.night}` : undefined, transform: `skewX(-8deg) translateY(${-26 * p}px)` }}>{d}</div>;
          })}
        </div>
        {shot.note && note(shot.note, 60, 76, last)}
      </>;
    }
    if (shot.board === "fact") return <>
      <div style={slideIn(t, reveal[0])}><div style={{ ...ribbon(C3.violet, C3.pink), boxShadow: `18px 18px 0 ${C3.pink}`, padding: "10px 56px",
        font: `400 ${[...(shot.value ?? "")].length > 5 ? 220 : 300}px/1 ${B3}`, whiteSpace: "nowrap" }}>{shot.value}</div></div>
      {shot.note && note(shot.note, 60, 80, reveal[0] ?? at)}
    </>;
    if (shot.board === "flow") return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w - 20 }}>
      {(shot.flow ?? []).map((text, i) => <Fragment key={i}>
        {i > 0 && <div style={{ margin: "16px 0" }}>{flowArrow(t, reveal[i] - 0.2, C3.pink, C3.night, 100)}</div>}
        <div style={slideIn(t, reveal[i], i % 2 ? 1 : -1)}><div style={{ ...ribbon(i === (shot.flow?.length ?? 0) - 1 ? C3.pink : C3.violet, C3.night),
          padding: "8px 36px", font: `400 88px/1.05 ${B3}`, whiteSpace: "nowrap" }}>{text}</div></div>
      </Fragment>)}
    </div>;
    if (shot.board === "points") return <div style={{ display: "flex", flexDirection: "column", gap: 58, width: w - 20, textAlign: "left" }}>
      {(shot.points ?? []).map((text, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 40, ...slideIn(t, reveal[i]) }}>
        <div style={{ flex: "none", width: 54, height: 54, marginLeft: 14, background: C3.pink, boxShadow: `8px 8px 0 ${C3.night}`, transform: "rotate(45deg)" }} />
        <div style={line}>{text}</div>
      </div>)}
    </div>;
    return <div style={{ display: "flex", flexDirection: "column", gap: 54, width: w - 20, textAlign: "left" }}>
      {(shot.steps ?? []).map((text, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 40, ...slideIn(t, reveal[i]) }}>
        {block(C3.violet, C3.pink, 120, i + 1)}
        <div style={line}>{text}</div>
      </div>)}
    </div>;
  })();
  return <div style={{ ...abs, left: area.x0, top: area.y0, width: w, height: area.y1 - area.y0, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", textAlign: "center", color: C3.night }}>
    <div style={{ font: `400 124px/1.16 ${B3}`, letterSpacing: "0.02em", marginBottom: 54, ...slideIn(t, at + 0.12) }}>
      {lastAccent(shot.heading.split(/\s+/), { ...ribbon(C3.pink, C3.night), boxShadow: `10px 10px 0 ${C3.night}`, padding: "0 22px", lineHeight: 1.04 })}</div>
    {body}
  </div>;
};
const anime: Look = {
  background: C3.night,
  Board: AnimeBoard,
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
    cta: (text) => <div style={{ ...ribbon("#fff", C3.pink), color: C3.violet, padding: "16px 44px", font: `400 64px/1 ${B3}` }}>{text} ✦</div>,    Phone: AnimePhone,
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

// The GainScan app's own workout log, as it looks on a phone: near-black, lime set rows, a cyan muscle chip.
const APP = { ink: "#0B0C0A", row: "#1B1D19", line: "#2A2D27", grey: "#8C9087", chip: "#63D2F7" }, F_APP = `'DM Sans', Arial, ${CJK}`;
/** When each set of the logged exercise is ticked off, in seconds after the phone lands. */
const logTicks = (dose?: string) => Array.from({ length: doseSets(dose).sets }, (_, i) => 1 + i * 0.62);
/** The amount in a dose as the app's set row shows it: reps ("12 REPS") or seconds ("30 SEC"). */
function doseAmount(dose?: string): [string, string] | null {
  const reps = doseSets(dose).reps, secs = dose?.match(/(\d+)\s*s/i)?.[1];
  return reps ? [reps, "REPS"] : secs ? [secs, "SEC"] : null;
}
/**
 * The workout-log screen of the GainScan app, with the reel's exercise: its sets are logged one by one (the row turns
 * lime, DID IT), the rest timer starts and the trend line climbs. Reels give no weights, so a row shows its set number
 * where the app shows the load.
 */
const AppPhone: FC<PhoneProps> = ({ t, at, exercise, dose, bare, muscle, count }) => {
  const since = Math.max(0, t - at), ticks = logTicks(dose), sets = ticks.length, amount = doseAmount(dose);
  const done = ticks.filter((x) => since >= x).length, last = done ? since - ticks[done - 1] : 0;
  const rowH = sets > 3 ? 42 : 50, clock = 5 * 60 + 20 + Math.floor(since), rest = Math.max(0, 90 - Math.floor(last));
  const draw = clamp01((since - 0.25) / 0.9);
  const stat = (label: string, value: string) => <div style={{ textAlign: "center" }}>
    <div style={{ font: `500 10px/1 ${F_APP}`, color: APP.grey }}>{label}</div>
    <div style={{ font: `700 14px/1 ${F_APP}`, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</div></div>;
  const dot = <div style={{ width: 3, height: 3, borderRadius: 9, background: APP.grey, marginTop: 14 }} />;
  const tabs: [string, string][] = [["Today", "M4 13 L14 4 L24 13 V24 H4 Z"], ["Workout", "M3 10 H7 V18 H3 Z M21 10 H25 V18 H21 Z M7 13 H21 V15 H7 Z"], ["Progress", "M4 22 L11 14 L16 18 L24 7 M19 7 H24 V12"]];
  return <div style={{ width: "100%", height: "100%", boxSizing: "border-box", position: "relative",
    ...(bare ? {} : { border: `9px solid ${C7.navy}`, borderRadius: 54, boxShadow: "0 12px 0 #fff, 0 30px 50px rgba(0,0,0,.35)" }),
    background: APP.ink, color: "#fff", padding: "12px 16px 0", display: "flex", flexDirection: "column", textAlign: "left", overflow: "hidden" }}>
    {!bare && <div style={{ width: 80, height: 17, borderRadius: 99, background: "#000", border: `1px solid ${APP.line}`, margin: "0 auto 10px", flex: "none" }} />}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", font: `600 11px/1 ${F_APP}`, flex: "none" }}>
      <span>Exit</span><span style={{ font: `800 11px/1 ${F_APP}`, letterSpacing: "0.06em" }}>EXERCISE {count ?? "1/1"}</span><span>Exercises</span></div>
    <div style={{ display: "flex", justifyContent: "center", gap: 16, margin: "12px 0 10px", padding: "0 0 10px", borderBottom: `1px solid ${APP.line}`, flex: "none" }}>
      {stat("Time", `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`)}{dot}{stat("Sets", `${done}/${sets}`)}{dot}
      {stat(amount?.[1] === "SEC" ? "Seconds" : "Reps", amount ? String(done * +amount[0]) : String(done))}</div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, flex: "none" }}>
      <div style={{ flex: "none", width: 44, height: 44, borderRadius: 10, background: "#E9EAE6", display: "grid", placeItems: "center" }}>
        <svg width="26" height="26" viewBox="0 0 28 28"><path d="M3 9 H7 V19 H3 Z M21 9 H25 V19 H21 Z M8 11 H11 V17 H8 Z M17 11 H20 V17 H17 Z M11 13 H17 V15 H11 Z" fill={APP.ink} /></svg></div>
      <div style={{ minWidth: 0 }}>
        <div style={{ font: `700 17px/1.12 ${F_APP}`, maxHeight: 39, overflow: "hidden" }}>{exercise ?? "Workout"}</div>
        {muscle && <div style={{ display: "inline-block", marginTop: 4, background: APP.chip, color: APP.ink, borderRadius: 5, padding: "2px 7px 1px",
          font: `800 9px/1.2 ${F_APP}`, letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap" }}>{muscle}</div>}
      </div>
    </div>
    <div style={{ position: "relative", display: "flex", alignItems: "stretch", gap: 10, flex: 1, minHeight: 54, margin: "14px 0 10px" }}>
      <div style={{ flex: "none", alignSelf: "flex-end", font: `700 12px/1.1 ${F_APP}`, paddingBottom: 4 }}>Weight<br />Trend</div>
      <svg viewBox="0 0 200 80" preserveAspectRatio="none" style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: "visible" }}>
        <defs><linearGradient id="appTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={LIME} stopOpacity=".75" /><stop offset="1" stopColor={LIME} stopOpacity="0" /></linearGradient>
          <clipPath id="appTrendClip"><rect x="0" y="-10" width={200 * draw + 3} height="100" /></clipPath></defs>
        <g clipPath="url(#appTrendClip)">
          <path d="M2 72 L30 62 L52 66 L80 46 L104 50 L132 30 L158 34 L196 10 V80 H2 Z" fill="url(#appTrend)" />
          <path d="M2 72 L30 62 L52 66 L80 46 L104 50 L132 30 L158 34 L196 10" fill="none" stroke={LIME} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      {draw >= 1 && <div style={{ position: "absolute", right: -3, top: "12.5%", width: 9, height: 9, marginTop: -4, borderRadius: 9, background: LIME, transform: `scale(${pop((since - 1.15) / 0.25)})` }} />}
      {done > 0 && done < sets && <div style={{ position: "absolute", right: 22, top: "50%", width: 74, height: 74, marginTop: -37, borderRadius: 99, boxSizing: "border-box",
        border: `3px solid ${LIME}`, background: "rgba(11,12,10,.9)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        transform: `scale(${pop(last / 0.3)})`, color: LIME }}>
        <div style={{ font: `700 9px/1 ${F_APP}` }}>Rest 1:30</div>
        <div style={{ font: `500 22px/1 ${F_APP}`, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")}</div></div>}
    </div>
    {ticks.map((at, i) => {
      const logged = since >= at, current = logged && i === done - 1, k = logged ? pop((since - at) / 0.3) : 0;
      const cell: CSSProperties = { display: "flex", alignItems: "baseline", justifyContent: "center", gap: 4 };
      return <div key={i} style={{ display: "flex", alignItems: "center", height: rowH, marginBottom: 7, borderRadius: 12, flex: "none",
        background: logged ? LIME : APP.row, color: logged ? APP.ink : APP.grey, border: logged ? "none" : `1px solid ${APP.line}`, boxSizing: "border-box",
        transform: `scale(${logged ? 0.9 + 0.1 * k + (current ? 0.03 : 0) : 1})`, font: `800 ${current ? 21 : 18}px/1 ${F_APP}`, fontVariantNumeric: "tabular-nums" }}>
        <div style={{ ...cell, flex: 1 }}><span style={{ fontSize: 9 }}>SET</span>{i + 1}</div>
        <div style={{ width: 1, height: "56%", background: logged ? "rgba(11,12,10,.35)" : APP.line }} />
        <div style={{ ...cell, flex: 1.25 }}>{amount ? <>{amount[0]}<span style={{ fontSize: 9 }}>{amount[1]}</span></> : null}</div>
        <div style={{ width: 1, height: "56%", background: logged ? "rgba(11,12,10,.35)" : "transparent" }} />
        <div style={{ width: 62, textAlign: "center", font: `800 ${logged ? 8 : 14}px/1.05 ${F_APP}`, letterSpacing: logged ? "0.04em" : 0 }}>
          {logged ? <><svg width="18" height="14" viewBox="0 0 18 14" style={{ display: "block", margin: "0 auto 2px" }}><path d="M2 7 L7 12 L16 2" fill="none" stroke={APP.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {current ? "DID IT" : "Redo"}</> : "▶"}</div>
      </div>;
    })}
    <div style={{ textAlign: "center", font: `600 12px/1 ${F_APP}`, color: APP.grey, margin: "5px 0 10px", flex: "none" }}>Log All Sets</div>
    <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center", height: 52, margin: "0 -16px", borderTop: `1px solid ${APP.line}`, background: "#121310", flex: "none" }}>
      {tabs.map(([name, d], i) => <div key={i} style={{ textAlign: "center", font: `600 9px/1 ${F_APP}`, color: i === 1 ? LIME : APP.grey }}>
        <svg width="20" height="20" viewBox="0 0 28 28" style={{ display: "block", margin: "0 auto 3px" }}><path d={d} fill="none" stroke={i === 1 ? LIME : APP.grey}
          strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>{name}</div>)}
    </div>
  </div>;
};

/** SCAN's end-card phone: the app's workout log (AppPhone) in a black phone with a lime rim and glow. */
const ScanPhone: FC<PhoneProps> = (p) => p.bare ? <AppPhone {...p} /> :
  <div style={{ width: "100%", height: "100%", boxSizing: "border-box", border: "9px solid #050505", borderRadius: 54, overflow: "hidden",
    background: APP.ink, display: "flex", flexDirection: "column", boxShadow: `0 0 0 3px ${LIME}, 0 0 60px rgba(200,255,0,.4), 0 30px 60px rgba(0,0,0,.7)` }}>
    <div style={{ width: 80, height: 17, borderRadius: 99, background: "#000", margin: "10px auto 0", flex: "none" }} />
    <div style={{ flex: 1, minHeight: 0 }}><AppPhone {...p} bare /></div>
  </div>;

/**
 * The coach's telestrator: a ring drawn by hand around the muscle on the frozen frame, as on a sports replay. It is
 * drawn inside the w × h box it is given, so it stays as clear of the head as the brackets it replaces.
 */
const telestrator = (w: number, h: number, since: number): ReactNode => {
  const pad = 16, rx = (w / 2 - pad) * 0.95, ry = (h / 2 - pad) * 0.95, k = settle(since / 0.42);
  if (since < 0 || rx <= 0 || ry <= 0) return null;
  // One turn and a short overlap from the upper left, tilted a little, like a quick marker circle.
  const steps = 56, tilt = -0.14, points = Array.from({ length: steps + 1 }, (_, i) => {
    const a = -2.4 + (i / steps) * 1.06 * 2 * Math.PI, x = rx * Math.cos(a), y = ry * Math.sin(a);
    return `${(w / 2 + x * Math.cos(tilt) - y * Math.sin(tilt)).toFixed(1)} ${(h / 2 + x * Math.sin(tilt) + y * Math.cos(tilt)).toFixed(1)}`;
  });
  const d = "M" + points.join(" L"), dash = { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - k, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ ...abs, left: 0, top: 0, overflow: "visible" }}>
    <path d={d} {...dash} stroke={C7.navy} strokeWidth={26} />
    <path d={d} {...dash} stroke={C7.orange} strokeWidth={14} />
  </svg>;
};

/** How wide a line of Archivo Black capitals sets, in ems (CJK glyphs are a full em). */
const capsWidth = (line: string) => [...line].reduce((n, ch) => n + (/[\u2E80-\uFFEF]/.test(ch) ? 1.02 : ch === " " ? 0.32 : 0.72), 0);
/**
 * A title on one or two lines, broken between words where the longer line is shortest, with the largest type that
 * keeps both lines inside `width` and `height` (the evenest break among equals): a short hook reads big, a long one
 * never runs to a third line.
 */
function headlineFit(title: string, width: number, height: number, max: number) {
  const words = title.split(/\s+/).filter(Boolean);
  const splits = [[words], ...words.slice(1).map((_, i) => [words.slice(0, i + 1), words.slice(i + 1)])];
  return splits.map((lines) => {
    const longest = Math.max(...lines.map((l) => capsWidth(l.join(" "))));
    return { lines, longest, size: Math.min(max, height / (1.04 * lines.length), width / longest) };
  }).sort((a, b) => b.size - a.size || a.lines.length - b.lines.length || a.longest - b.longest)[0];
}

/** The largest size, up to `max`, at which a line of Archivo Black fits `width` (capsWidth overestimates lower case, so it is safe). */
const fitLine = (line: string, width: number, max: number) => Math.floor(Math.min(max, width / Math.max(1, capsWidth(line) * 0.9)));
/** A board item dropping in at `at`, like the look's scoreboard tags. */
const dropIn = (t: number, at: number): CSSProperties => {
  const k = t < at ? 0 : settle((t - at) / 0.25);
  return { opacity: t < at ? 0 : clamp01((t - at) / 0.1), transform: `translateY(${(1 - k) * -40}px)` };
};
/** The small Nunito label that heads a scoreboard panel (TARGET, MISTAKE, FIX). */
const panelLabel = (text: string, color: string = C7.navy) => <div style={{ font: `900 30px/1 ${N7}`, letterSpacing: "0.12em", color }}>{text}</div>;
/**
 * BRUNO's explainer on the coach's whiteboard in his gym: navy Archivo Black with orange accents, white scoreboard
 * panels with a navy rim and an orange drop, and a navy LED-style panel for a big number.
 */
const GorillaBoard: FC<BoardProps> = ({ shot, area, t, at, reveal, figure, days }) => {
  const w = area.x1 - area.x0, last = reveal[reveal.length - 1] ?? at, n = (k: number) => reveal[k] ?? at;
  const panel: CSSProperties = { background: "#fff", border: `8px solid ${C7.navy}`, boxShadow: `0 12px 0 ${C7.orange}` };
  const text = (line: string, width: number, max = 64): CSSProperties => ({ font: `400 ${fitLine(line, width, max)}px/1.12 ${A7}`, color: C7.navy });
  const note = (line: string, gap: number, after: number) =>
    <div style={{ font: `900 50px/1.15 ${N7}`, color: C7.navy, marginTop: gap, ...dropIn(t, after + 0.35) }}>{line}</div>;
  const square = (bg: string, side: number, inner: ReactNode, color = "#fff") => <div style={{ flex: "none", width: side, height: side, background: bg,
    border: `6px solid ${C7.navy}`, display: "grid", placeItems: "center", color, font: `400 ${Math.round(side * 0.6)}px/1 ${A7}` }}>{inner}</div>;
  const body = (() => {
    if (shot.board === "muscles") return <>
      <div style={{ flex: "0 1 520px", minHeight: 0, width: 520, mixBlendMode: "multiply", opacity: clamp01((t - at - 0.3) / 0.2) }}>{figure}</div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "24px 28px", marginTop: 14 }}>
        {(shot.muscles ?? []).map((m, i) => <div key={i} style={{ background: C7.navy, color: "#fff", boxShadow: `0 10px 0 ${C7.orange}`, padding: "12px 28px 14px",
          textAlign: "left", ...dropIn(t, n(i)) }}>
          {panelLabel("TARGET", C7.orange)}<div style={{ font: `400 ${fitLine(m.toUpperCase(), w - 120, 64)}px/1.1 ${A7}`, textTransform: "uppercase", marginTop: 6, whiteSpace: "nowrap" }}>{m}</div></div>)}
      </div>
      {shot.note && note(shot.note, 40, last)}
    </>;
    if (shot.board === "compare") {
      const wrong = shot.wrong ?? [], right = shot.right ?? [];
      const card = (lines: string[], from: number, good: boolean) =>
        <div style={{ ...panel, width: w - 30, display: "flex", textAlign: "left", ...(good ? {} : { boxShadow: `0 12px 0 ${C7.navy}` }), ...dropIn(t, n(from) - 0.25) }}>
          <div style={{ flex: "none", width: 130, background: good ? C7.orange : C7.navy, display: "grid", placeItems: "center", borderRight: `8px solid ${C7.navy}` }}>
            <svg width="76" height="76" viewBox="0 0 32 32"><path d={good ? "M5 17 L13 25 L27 8" : "M8 8 L24 24 M24 8 L8 24"} fill="none"
              stroke={good ? C7.navy : C7.orange} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
          <div style={{ padding: "22px 26px 26px", minWidth: 0 }}>
            {panelLabel(good ? "FIX" : "MISTAKE", good ? C7.orange : C7.navy)}
            {lines.map((line, i) => <div key={i} style={{ ...text(line, w - 230, 62), marginTop: 12, ...dropIn(t, n(from + i)) }}>{line}</div>)}
          </div>
        </div>;
      return <div style={{ display: "flex", flexDirection: "column", gap: 54, alignItems: "center" }}>{card(wrong, 0, false)}{card(right, wrong.length, true)}</div>;
    }
    if (shot.board === "week") {
      const on = shot.days ?? [];
      return <>
        <div style={{ display: "flex", gap: 10, width: w - 20, marginTop: 20 }}>
          {days.map((d, i) => {
            const k = on.indexOf(i + 1), lit = k >= 0 && t >= reveal[k], p = lit ? pop((t - reveal[k]) / 0.3) : 0;
            return <div key={i} style={{ flex: 1, height: 260, display: "flex", alignItems: "center", justifyContent: "center", font: `400 72px/1 ${A7}`,
              border: `7px solid ${C7.navy}`, background: lit ? C7.orange : "#fff", color: C7.navy,
              boxShadow: lit ? `0 10px 0 ${C7.navy}` : undefined, transform: `translateY(${-22 * p}px)` }}>{d}</div>;
          })}
        </div>
        {shot.note && note(shot.note, 70, last)}
      </>;
    }
    if (shot.board === "fact") {
      const value = shot.value ?? "";
      return <>
        <div style={{ background: C7.navy, border: "8px solid #fff", boxShadow: `0 0 0 8px ${C7.navy}, 0 18px 0 8px ${C7.orange}`, padding: "18px 50px 26px", ...dropIn(t, n(0)) }}>
          <div style={{ font: `400 ${fitLine(value, w - 160, 250)}px/1 ${A7}`, color: C7.orange, whiteSpace: "nowrap", textShadow: "0 0 26px rgba(255,122,26,.55)" }}>{value}</div></div>
        {shot.note && note(shot.note, 80, n(0))}
      </>;
    }
    if (shot.board === "flow") return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
      {(shot.flow ?? []).map((line, i, all) => <Fragment key={i}>
        {i > 0 && <div style={{ margin: "18px 0 22px" }}>{flowArrow(t, n(i) - 0.2, C7.orange, C7.navy, 100)}</div>}
        <div style={{ ...panel, ...(i === all.length - 1 ? { background: C7.orange, boxShadow: `0 12px 0 ${C7.navy}` } : {}), padding: "16px 34px 20px", ...dropIn(t, n(i)) }}>
          <div style={{ ...text(line.toUpperCase(), w - 110, 64), textTransform: "uppercase", whiteSpace: "nowrap" }}>{line}</div></div>
      </Fragment>)}
    </div>;
    const items = shot.board === "points" ? shot.points ?? [] : shot.steps ?? [];
    return <div style={{ display: "flex", flexDirection: "column", gap: 46, width: w - 10, textAlign: "left" }}>
      {items.map((line, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, ...dropIn(t, n(i)) }}>
        {shot.board === "points" ? <div style={{ flex: "none", width: 46, height: 46, marginLeft: 20, background: C7.orange, border: `6px solid ${C7.navy}` }} />
          : square(C7.navy, 110, i + 1, C7.orange)}
        <div style={text(line, w - (shot.board === "points" ? 120 : 160), 64)}>{line}</div>
      </div>)}
    </div>;
  })();
  const head = headlineFit(shot.heading, w - 20, 230, 110), lastLine = head.lines.length - 1;
  return <div style={{ ...abs, left: area.x0, top: area.y0, width: w, height: area.y1 - area.y0, display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", textAlign: "center", color: C7.navy }}>
    <div style={{ marginBottom: 50, ...dropIn(t, at + 0.12) }}>
      <div style={{ font: `400 ${Math.floor(head.size)}px/1.04 ${A7}`, textTransform: "uppercase", whiteSpace: "nowrap" }}>
        {head.lines.map((line, i) => <div key={i}>{i === lastLine ? lastAccent(line, { color: C7.orange }) : line.join(" ")}</div>)}</div>
      <div style={{ height: 12, width: "62%", margin: "18px auto 0", background: C7.orange, boxShadow: `0 6px 0 ${C7.navy}` }} />
    </div>
    {body}
  </div>;
};

const gorilla: Look = {
  background: C7.navy,
  Board: GorillaBoard,
  fonts: () => { loadFont("Archivo Black", "ArchivoBlack.ttf"); loadFont("Nunito", "Nunito.ttf", "200 1000"); loadFont("DM Sans", "DMSans.ttf", "100 1000"); },
  Title: ({ title, t, top, size }) => {
    const p = pop(t / 0.35);
    // The title band is two lines of `size` tall (index.tsx, titlePlace); the outline and its drop need a margin inside it.
    const fit = headlineFit(title, 920, size * 2 - 14, size * 1.05), last = fit.lines.length - 1;
    return <div style={{ ...abs, left: 60, right: 60, top: top + 6, textAlign: "center", opacity: clamp01(t / 0.12), transform: `scale(${0.7 + 0.3 * p})` }}>
      <div style={{ font: `400 ${Math.floor(fit.size)}px/1.04 ${A7}`, textTransform: "uppercase", color: "#fff", WebkitTextStroke: `14px ${C7.navy}`, paintOrder: "stroke fill",
        textShadow: `0 8px 0 ${C7.navy}`, whiteSpace: "nowrap" }}>
        {fit.lines.map((line, i) => <div key={i}>{i === last ? lastAccent(line, { color: C7.orange }) : line.join(" ")}</div>)}</div>
    </div>;
  },
  Tag: ({ name, value, role, at, t, box, align }) => {
    if (t < at) return null;
    const k = settle((t - at) / 0.25), whistle = clamp01((t - at - 0.3) / 0.15);
    return <TagBox box={box} align={align} style={{ opacity: k, transform: `translateY(${(1 - k) * -40}px)` }}>
      <div style={{ display: "inline-flex", background: "#fff", color: C7.navy, border: `10px solid ${C7.navy}`, boxShadow: `0 14px 0 ${C7.orange}`, textAlign: "left", maxWidth: box.x1 - box.x0 }}>
        {name && <div style={{ padding: "12px 18px", flex: "1 1 auto", minWidth: 0 }}>
          <div style={{ font: `900 22px/1 ${N7}`, letterSpacing: "0.1em" }}>{role === "muscle" ? "TARGET" : role === "tip" ? "COACH'S TIP" : "MOVE"}</div>
          <div style={{ font: `400 34px/1.1 ${A7}`, textTransform: "uppercase", marginTop: 6 }}>{name}</div></div>}
        {value && <div style={{ padding: "12px 18px", background: C7.orange, flex: "none", borderLeft: name ? `8px solid ${C7.navy}` : undefined }}>
          <div style={{ font: `900 22px/1 ${N7}`, letterSpacing: "0.1em" }}>SETS×REPS</div>
          <div style={{ font: `400 ${[...value].length > 6 ? 52 : 72}px/1.1 ${A7}`, marginTop: 6, whiteSpace: "nowrap" }}>{value}</div></div>}
      </div>
      {value && whistle > 0 && <div><div style={{ display: "inline-block", marginTop: 26, background: C7.orange, color: C7.navy, border: "6px solid #fff",
        padding: "8px 18px", font: `400 40px/1 ${A7}`, transform: `rotate(6deg) scale(${pop(whistle)})` }}>TWEET!</div></div>}
    </TagBox>;
  },
  caption: (words, joiner) => <div style={{ background: C7.navy, borderTop: `8px solid ${C7.orange}`, borderBottom: `8px solid ${C7.orange}`, padding: "12px 26px",
    textAlign: "center", font: `400 52px/1.15 ${A7}`, textTransform: "uppercase", color: "#fff", maxWidth: 940 }}>{activeAccent(words, joiner, { color: C7.orange })}</div>,
  // The hook fills its 3–4 second line: the title is up from the first frame with a whistle, the rep freezes at its
  // peak at half a second, the coach's telestrator circles the muscle, and the reps play on just before two seconds.
  hook: { pre: 0.5, freeze: 1.4, sweep: 0.4, lock: 0.82, title: 0, open: "whistle" },
  lock: { color: C7.orange, glow: "rgba(255,122,26,.45)", size: (text) => [56 + Math.max(90, 30 * [...text].length), 112], mark: telestrator,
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
    // A soft close: the tag names the app the way a caption credits a tool, with the app's icon, and no button.
    cta: (text) => <div style={{ display: "inline-flex", alignItems: "center", gap: 18, background: "#fff", color: C7.navy, borderRadius: 999,
      padding: "12px 34px 12px 14px", font: `800 46px/1 ${N7}`, boxShadow: "0 8px 0 rgba(19,35,74,.25)" }}>
      <span style={{ display: "grid", placeItems: "center", width: 64, height: 64, borderRadius: 18, background: APP.ink }}><Mark size={38} /></span>{text}</div>,
    Phone: AppPhone, phoneScale: 1.1, phoneTicks: logTicks, soft: true,
  },
};

/** Looks by style ID. */
export const LOOKS: Record<string, Look> = {
  gainscan: scan, gainscan2: clay, gainscan3: anime, gainscan6: editorial, gainscan7: gorilla,
};
export const lookOf = (theme?: string) => LOOKS[theme ?? ""] ?? scan;
