// Gym Motion: flat motion graphics on warm bone paper. The coach is a registered cutout pose; every
// headline, number and chart is drawn here and timed to the narrator's words.
import type { CSSProperties, FC } from "react";
import { Img, staticFile } from "remotion";
import { useActive, useClock } from "../kit/core/hooks";
import { cue as cueTime } from "../kit/core/captions";
import { sfx, shotMark } from "../kit/sfx";
import type { BaseProps, Segment } from "../types";
import { abs, beatPulse, beatTimes, CJK, clamp01, headlineWords, pop, revealAt, settle, spread, Stage, loadFont, WordCaptions } from "../coach/common";

export type MotionShot = {
  kind: "title" | "pose" | "stat" | "compare" | "steps" | "tempo" | "split" | "myth" | "show";
  headline?: string;
  accent?: string;
  pose?: string;
  tags?: string[];
  value?: string;
  unit?: string;
  bars?: { label: string; value: number }[];
  items?: string[];
  seconds?: number;
  myth?: string;
  fact?: string;
  cue?: string;
  /** Pictures of foods and objects from public/gymmotion/props. */
  props?: string[];
};

loadFont("Anton", "Anton.ttf");
loadFont("DM Sans", "DMSans.ttf", "100 1000");

const BONE = "#F8F0E0", INK = "#141414", ORANGE = "#FF6A2B", COBALT = "#1F4FD8", MUTED = "#5A5247", CHIP = "#141414";
const DISPLAY = `Anton, Impact, ${CJK}`;
const BODY = `'DM Sans', Arial, ${CJK}`;
const BOTTOM = 1440; // content stays above the subtitles
type Coach = NonNullable<BaseProps["coach"]>;

const Figure: FC<{ coach?: Coach; pose?: string; cx: number; bottom: number; maxW: number; maxH: number; t: number; start: number; beat?: number }> =
  ({ coach, pose, cx, bottom, maxW, maxH, t, start, beat = 0 }) => {
    const art = pose && coach?.poses[pose];
    if (!coach || !art) return null;
    const [w, h] = art.size;
    const k = Math.min(maxW / w, maxH / h);
    const enter = pop((t - start - 0.05) / 0.45);
    const bob = Math.sin((t - start) * 2.4) * 6;
    return (
      <div data-motion-layer="coach" style={{ ...abs, left: cx - (w * k) / 2, top: bottom - h * k, width: w * k, height: h * k,
        transformOrigin: "50% 100%", opacity: clamp01((t - start) / 0.12),
        transform: `translateY(${(1 - enter) * 80 + bob - beat * 46}px) scale(${0.92 + 0.08 * enter}, ${0.92 + 0.08 * enter + beat * 0.03})` }}>
        <Img src={staticFile(`gymmotion/${coach.id}/${pose}.webp`)} style={{ width: "100%", height: "100%", display: "block" }} />
      </div>
    );
  };

/** A food or object picture that pops into a square box and then sways a little. It never overlaps the coach. */
const Prop: FC<{ id: string; left: number; top: number; size: number; at: number; t: number; tilt?: number }> = ({ id, left, top, size, at, t, tilt = 0 }) => {
  const p = pop((t - at) / 0.4);
  return (
    <div data-motion-layer="prop" style={{ ...abs, left, top, width: size, height: size, opacity: clamp01((t - at) / 0.08),
      transform: `scale(${t < at ? 0 : 0.5 + 0.5 * p}) rotate(${tilt + Math.sin((t - at) * 1.7) * 2.5}deg)` }}>
      <Img src={staticFile(`gymmotion/props/${id}.webp`)} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
    </div>
  );
};

/** When the narrator says a label's first spoken word in this passage; undefined when none of its words is spoken. */
const spokenAt = (seg: Segment, label: string) => {
  const said = seg.text.toLocaleLowerCase();
  for (const word of label.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 3 || !said.includes(word)) continue;
    const at = cueTime(seg, word);
    if (at > seg.start && at < seg.end) return at;
  }
  return undefined;
};

const Headline: FC<{ text: string; accent?: string; size: number; top: number; t: number; start: number; width?: number; color?: string; beats?: number[] }> =
  ({ text, accent, size, top, t, start, width = 936, color = INK, beats = [] }) => {
    const words = headlineWords(text, accent);
    return (
      <h2 style={{ ...abs, left: 72, top, width, margin: 0, font: `400 ${size}px/0.92 ${DISPLAY}`, color, textTransform: "uppercase",
        letterSpacing: "0.005em", display: "flex", flexWrap: "wrap", columnGap: size * 0.22 }}>
        {words.map((w, i) => {
          const p = settle((t - start - 0.1 - i * 0.07) / 0.3), hop = beatPulse(t - i * 0.06, beats);
          return <span key={i} style={{ display: "inline-block", color: w.accent ? ORANGE : undefined, opacity: clamp01(p * 1.6),
            transform: `translateY(${(1 - p) * -size * 0.35 - hop * size * 0.22}px) rotate(${hop * (i % 2 ? 3 : -3)}deg)` }}>{w.text}</span>;
        })}
      </h2>
    );
  };

/** Roughly how many lines a headline wraps to (Anton capitals average about 0.42 em). */
const headLines = (text = "", size: number, width = 936) => {
  let lines = 1, used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const w = [...word].length * size * 0.42;
    if (used && used + size * 0.22 + w > width) { lines++; used = w; } else used += (used ? size * 0.22 : 0) + w;
  }
  return lines;
};
const headSize = (text = "", max: number) => {
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => [...w].length));
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
  return Math.round(Math.max(96, Math.min(max, cjk ? 900 / Math.max(4, [...text].length * 0.55) : 936 / (longest * 0.47))));
};

const Chip: FC<{ text: string; at: number; t: number; style: CSSProperties; fill?: string; color?: string }> = ({ text, at, t, style, fill = CHIP, color = BONE }) => {
  const p = pop((t - at) / 0.32);
  return <span style={{ ...abs, ...style, background: fill, color, font: `800 40px/1.15 ${BODY}`, letterSpacing: "0.04em",
    padding: "22px 28px", borderRadius: 26, opacity: clamp01((t - at) / 0.08), transform: `scale(${0.6 + 0.4 * p})`, transformOrigin: "0 50%" }}>{text}</span>;
};

// A single number (with an optional unit such as 90s or 40%) counts up; ranges, ratios and
// sets×reps stay exactly as written so they never show a wrong intermediate value.
const Rolling: FC<{ value: string; at: number; t: number }> = ({ value, at, t }) => {
  const m = value.match(/^(\d+(?:[.,]\d+)?)(\s?[%\p{L}]*)$/u);
  if (!m) return <>{value}</>;
  const target = Number(m[1].replace(",", ".")), p = settle((t - at) / 0.9);
  const decimals = (m[1].split(/[.,]/)[1] ?? "").length;
  const shown = t < at ? 0 : target * p;
  return <>{shown.toFixed(decimals).replace(".", m[1].includes(",") ? "," : ".")}{m[2]}</>;
};

const Shot: FC<{ shot: MotionShot; seg: Segment; t: number; coach?: Coach; clock: { frame: number; fps: number }; opening?: boolean }> = ({ shot, seg, t, coach, clock, opening }) => {
  // The opening shot is already built at frame 0, so the reel's first frame works as its thumbnail.
  const start = opening ? seg.start - 1.4 : seg.start, reveal = revealAt(seg, shot.cue);
  // After the main reveal, Dex hops and the headline bounces on spoken words about every two seconds.
  const beats = beatTimes(seg, Math.max(reveal, start + 1.6));
  const beat = beatPulse(t, beats);
  const figure = (cx: number, maxW: number, maxH: number, bottom = BOTTOM) =>
    <Figure coach={coach} pose={shot.pose} cx={cx} bottom={bottom} maxW={maxW} maxH={maxH} t={t} start={start} beat={beat} />;
  for (const at of beats) sfx(clock, "blip", at, 0.25);
  sfx(clock, "pop", start + 0.08, 0.5);

  if (shot.kind === "title") {
    const disc = pop((t - reveal) / 0.45);
    // Dex stands below the headline: a three-line hook leaves him less room.
    const size = headSize(shot.headline, 228), below = 250 + headLines(shot.headline, size) * size * 0.92 + 40;
    const room = Math.max(420, Math.min(760, BOTTOM - below)), disc_ = Math.min(630, room * 0.83);
    sfx(clock, "stamp", reveal, 0.8);
    return <>
      <div style={{ ...abs, left: 715 - disc_ / 2, top: BOTTOM - 10 - disc_, width: disc_, height: disc_, borderRadius: "50%", background: ORANGE,
        transform: `scale(${t < reveal ? 0 : disc})` }} />
      {figure(700, 660, room)}
      {/* Pictures stand in the free column left of Dex and the disc. */}
      {(shot.props ?? []).slice(0, 2).map((id, i, all) => {
        const box = Math.min(300, Math.floor(room / all.length) - 24), at = reveal + i * 0.25;
        sfx(clock, "pop2", at, 0.6);
        return <Prop key={id + i} id={id} left={64} top={BOTTOM - (all.length - i) * (box + 24)} size={box} at={at} t={t} tilt={i % 2 ? 5 : -5} />;
      })}
      <Headline text={shot.headline!} accent={shot.accent} size={size} top={250} t={t} start={start} beats={beats} />
    </>;
  }
  if (shot.kind === "pose") {
    const tags = shot.tags ?? [];
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 132)} top={250} t={t} start={start} beats={beats} />
      {figure(tags.length ? 640 : 540, tags.length ? 700 : 900, 860)}
      {tags.map((tag, i) => {
        const at = reveal + i * 0.35;
        sfx(clock, "pop2", at, 0.6);
        return <Chip key={i} text={tag} at={at} t={t} fill={i % 2 ? CHIP : COBALT} color="#FFFFFF" style={{ left: 64, top: 720 + i * 150 }} />;
      })}
    </>;
  }
  if (shot.kind === "stat") {
    const size = Math.min(420, Math.round(1600 / Math.max(3, [...shot.value!].length)));
    const shown = start + 0.15, punch = t >= reveal ? Math.sin(clamp01((t - reveal) / 0.35) * Math.PI) : 0;
    sfx(clock, "tick", shown, 0.5);
    sfx(clock, "stamp", reveal, 0.7);
    return <>
      <div style={{ ...abs, left: 60, top: 200, font: `400 ${size}px/1 ${DISPLAY}`, color: punch > 0.05 ? ORANGE : INK, whiteSpace: "nowrap",
        opacity: clamp01((t - shown) / 0.1), transform: `scale(${0.85 + 0.15 * pop((t - shown) / 0.4) + 0.08 * punch})`, transformOrigin: "0 50%" }}>
        <Rolling value={shot.value!} at={shown} t={t} />
      </div>
      {shot.unit && <div style={{ ...abs, left: 72, top: 220 + size, font: `800 46px/1 ${BODY}`, letterSpacing: "0.12em", color: ORANGE, textTransform: "uppercase" }}>{shot.unit}</div>}
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 110)} top={300 + size} t={t} start={start + 0.3} width={900} beats={beats} />
      {figure(330, 520, 520)}
      {/* Dex keeps the left half; pictures take the right one, inside the platform buttons' column. */}
      {(shot.props ?? []).slice(0, 2).map((id, i, all) => {
        const box = all.length > 1 ? 210 : 320, at = reveal + i * 0.25;
        sfx(clock, "pop2", at, 0.6);
        return <Prop key={id + i} id={id} left={620} top={BOTTOM - (all.length - i) * (box + 20)} size={box} at={at} t={t} tilt={i % 2 ? -5 : 5} />;
      })}
    </>;
  }
  if (shot.kind === "compare") {
    const bars = shot.bars ?? [], top = Math.max(1, ...bars.map((b) => b.value));
    const colors = [MUTED, ORANGE, COBALT];
    const left = shot.pose ? 400 : 110, width = (shot.pose ? 520 : 820) / bars.length;
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 132)} top={250} t={t} start={start} beats={beats} />
      {shot.pose && figure(210, 340, 520)}
      {bars.map((bar, i) => {
        // The first bar rises right away; the last lands on the cue unless the cue comes too late to read it.
        const last = reveal < seg.end - 0.8 ? reveal : start + 1.2;
        const at = bars.length > 1 ? start + 0.4 + (Math.max(start + 0.5, last) - start - 0.4) * (i / (bars.length - 1)) : start + 0.4;
        const grow = settle((t - at) / 0.7), h = 620 * (bar.value / top) * grow;
        const label = Number.isInteger(bar.value) ? Math.round(bar.value * grow) : Math.round(bar.value * grow * 10) / 10;
        sfx(clock, "swish", at, 0.5);
        return <div key={i} style={{ ...abs, left: left + i * width + 18, width: width - 36, top: 600, height: 840 }}>
          <div style={{ ...abs, left: 0, right: 0, bottom: 110, height: h, background: colors[(i + (bars.length === 2 ? 1 : 0)) % 3], borderRadius: "22px 22px 0 0" }} />
          <div style={{ ...abs, left: 0, right: 0, bottom: 120 + h, textAlign: "center", font: `400 88px/1 ${DISPLAY}`, color: INK, opacity: grow }}>{label}</div>
          <div style={{ ...abs, left: -10, right: -10, bottom: 0, height: 96, textAlign: "center", font: `800 36px/1.1 ${BODY}`, color: INK }}>{bar.label}</div>
        </div>;
      })}
    </>;
  }
  if (shot.kind === "steps") {
    const items = shot.items ?? [], times = spread(seg, items.length, Math.min(reveal, seg.start + 0.6));
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 120)} top={250} t={t} start={start} beats={beats} />
      {items.map((item, i) => {
        const p = settle((t - times[i]) / 0.35);
        sfx(clock, "check", times[i], 0.5);
        return <div key={i} style={{ ...abs, left: 64, top: 560 + i * 170, width: 600, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 26,
          background: CHIP, color: BONE, borderRadius: 34, padding: "26px 30px", font: `800 40px/1.12 ${BODY}`,
          opacity: clamp01(p * 2), transform: `translateX(${(1 - p) * -120}px)` }}>
          <span style={{ flex: "none", width: 72, height: 72, borderRadius: "50%", background: i === items.length - 1 ? ORANGE : COBALT,
            color: "#FFFFFF", display: "grid", placeItems: "center", font: `400 44px/1 ${DISPLAY}` }}>{i + 1}</span>{item}
        </div>;
      })}
      {/* The list keeps the left column; Dex stands in the right one. */}
      {figure(800, 240, 760)}
    </>;
  }
  if (shot.kind === "show") {
    // One to three pictures down the left column, each with its label, popping in when the narrator names it.
    const ids = shot.props ?? [], labels = shot.items ?? [], n = Math.max(1, ids.length);
    const box = n === 1 ? 540 : n === 2 ? 340 : 220, pitch = n === 1 ? 0 : n === 2 ? 430 : 292, top = n === 1 ? 600 : 560;
    const even = spread(seg, n, Math.min(reveal, seg.start + 0.6));
    let last = seg.start;
    const times = ids.map((_, i) => (last = Math.max(last + 0.25, spokenAt(seg, labels[i] ?? "") ?? even[i])));
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 120)} top={250} t={t} start={start} beats={beats} />
      {ids.map((id, i) => {
        sfx(clock, "pop2", times[i], 0.6);
        return <div key={id + i}>
          <Prop id={id} left={64 + (n === 1 ? 20 : 0)} top={top + i * pitch} size={box} at={times[i]} t={t} tilt={i % 2 ? 4 : -4} />
          {labels[i] && <Chip text={labels[i]} at={times[i] + 0.15} t={t} fill={i % 2 ? CHIP : COBALT} color="#FFFFFF"
            style={{ left: 64, top: top + i * pitch + box - (n === 3 ? 14 : 4), padding: n === 3 ? "14px 24px" : "22px 28px" }} />}
        </div>;
      })}
      {figure(810, 250, 760)}
    </>;
  }
  if (shot.kind === "tempo") {
    const n = shot.seconds ?? 3, size = Math.min(170, Math.floor(860 / n) - 20);
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 132)} top={250} t={t} start={start} beats={beats} />
      <div style={{ ...abs, left: 72, top: 560, display: "flex", gap: 20 }}>
        {Array.from({ length: n }, (_, i) => {
          const at = reveal + i, on = t >= at, p = pop((t - at) / 0.3);
          sfx(clock, "tick", at, 0.7);
          return <span key={i} style={{ width: size, height: size, borderRadius: 30, boxSizing: "border-box", display: "grid", placeItems: "center",
            border: `10px solid ${COBALT}`, background: on ? COBALT : "transparent", color: on ? "#FFFFFF" : COBALT,
            font: `400 ${size * 0.55}px/1 ${DISPLAY}`, transform: `scale(${on ? 0.85 + 0.15 * p : 0.85})` }}>{i + 1}</span>;
        })}
      </div>
      {figure(540, 760, 1440 - 560 - size - 60)}
    </>;
  }
  if (shot.kind === "split") {
    const items = shot.items ?? [], times = spread(seg, items.length, Math.min(reveal, seg.start + 0.5));
    const rest = (s: string) => /^(rest|off|recover|отдых|descanso|休|휴)/i.test(s);
    return <>
      <Headline text={shot.headline!} accent={shot.accent} size={headSize(shot.headline, 120)} top={250} t={t} start={start} beats={beats} />
      {items.map((item, i) => {
        const p = settle((t - times[i]) / 0.3);
        sfx(clock, "pop2", times[i], 0.4);
        return <div key={i} style={{ ...abs, left: 64, top: 540 + i * 126, width: 580, height: 104, display: "flex", alignItems: "center", gap: 28,
          borderRadius: 24, background: rest(item) ? "transparent" : i % 2 ? COBALT : CHIP, border: rest(item) ? `5px dashed ${MUTED}` : "none",
          boxSizing: "border-box", padding: "0 32px", color: rest(item) ? MUTED : "#FFFFFF", font: `800 44px/1 ${BODY}`,
          opacity: clamp01(p * 2), transform: `translateX(${(1 - p) * 140}px)` }}>
          <span style={{ font: `400 48px/1 ${DISPLAY}`, color: rest(item) ? MUTED : ORANGE, width: 70 }}>D{i + 1}</span>{item}
        </div>;
      })}
      {figure(800, 240, 760)}
    </>;
  }
  // myth → fact
  const flip = settle((t - reveal) / 0.45);
  sfx(clock, "cross1", reveal, 0.7);
  sfx(clock, "ding", reveal + 0.5, 0.6);
  return <>
    <span style={{ ...abs, left: 72, top: 250, background: INK, color: BONE, font: `800 36px/1 ${BODY}`, letterSpacing: "0.16em", padding: "14px 22px", borderRadius: 999 }}>MYTH</span>
    <div style={{ ...abs, left: 72, top: 330, width: 900, font: `400 ${headSize(shot.myth, 120)}px/0.95 ${DISPLAY}`, textTransform: "uppercase", color: t < reveal ? INK : MUTED }}>
      {shot.myth}
      <div style={{ ...abs, left: -10, top: "48%", height: 18, background: ORANGE, width: `${flip * 104}%`, borderRadius: 9 }} />
    </div>
    <div style={{ ...abs, left: 64, top: 720, width: 560, padding: "34px 38px", background: COBALT, color: "#FFFFFF", borderRadius: 36,
      font: `800 52px/1.12 ${BODY}`, opacity: flip, transform: `rotateX(${(1 - flip) * 80}deg)`, transformOrigin: "50% 0" }}>
      <div style={{ font: `800 30px/1 ${BODY}`, letterSpacing: "0.16em", marginBottom: 16, color: "#CFE0FF" }}>FACT</div>{shot.fact}
    </div>
    {figure(820, 400, 640)}
  </>;
};

export const GymMotion: FC<BaseProps & { shots: MotionShot[] }> = (props) => {
  const clock = useClock(), { t } = clock;
  const { index, seg } = useActive(props.segments);
  const shot = props.shots[Math.min(index, props.shots.length - 1)];
  if (!seg || !shot) return <Stage background={BONE}>{null}</Stage>;
  shotMark(clock, seg.start);
  if (index > 0) sfx(clock, "whoosh_soft", seg.start, 0.5);
  // A tangerine wipe crosses the frame at every cut after the first.
  const wipe = index > 0 ? clamp01((t - seg.start + 0.02) / 0.28) : 1;
  const enter = index === 0 ? 1 : settle((t - seg.start) / 0.3);
  return (
    <Stage background={BONE}>
      <div key={index} style={{ ...abs, inset: 0, opacity: clamp01(enter * 1.5), transform: `translateX(${(1 - enter) * 60}px)` }}>
        <Shot shot={shot} seg={seg} t={t} coach={props.coach} clock={clock} opening={index === 0} />
      </div>
      {wipe < 1 && <div style={{ ...abs, top: 0, bottom: 0, width: 420, left: -700 + wipe * 2200, background: ORANGE, transform: "skewX(-14deg)" }} />}
      <div style={{ ...abs, left: 40, right: 40, top: 1500, display: "flex", justifyContent: "center" }}>
        <WordCaptions seg={seg} t={t} render={(words, joiner) => (
          <div style={{ textAlign: "center", font: `800 74px/1.18 ${BODY}`, color: INK, maxWidth: 960 }}>
            {words.map((w, i) => <span key={i}>{i ? joiner : ""}<span style={w.active ? { background: COBALT, color: "#FFFFFF", borderRadius: 18, padding: "0 14px" } : undefined}>{w.text}</span></span>)}
          </div>
        )} />
      </div>
      <div style={{ ...abs, left: 0, top: 0, height: 12, width: `${clamp01(t / Math.max(1, props.durationInSeconds)) * 100}%`, background: ORANGE }} />
    </Stage>
  );
};
