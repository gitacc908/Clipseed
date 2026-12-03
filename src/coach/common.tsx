// Shared pieces of the Gym Motion and Gym Comic styles: fonts, the 1080×1920 stage, timing and word captions.
import type { CSSProperties, FC, ReactNode } from "react";
import { continueRender, delayRender, staticFile, useVideoConfig } from "remotion";
import { alignWords, cue } from "../kit/core/captions";
import { hasUnspacedWords, textTokens } from "../text-tokens";
import type { Segment } from "../types";

const loaded = new Set<string>();
/** Load a bundled font once per page and hold the render until it is ready. */
export function loadFont(family: string, file: string, weight = "400") {
  const key = family + "|" + weight;
  if (typeof document === "undefined" || typeof FontFace === "undefined" || loaded.has(key)) return;
  loaded.add(key);
  const handle = delayRender(family + " font");
  new FontFace(family, `url('${staticFile("fonts/" + file)}')`, { weight })
    .load()
    .then((face) => { document.fonts.add(face); continueRender(handle); })
    .catch(() => continueRender(handle));
}

export const CJK = "'Noto Sans CJK JP', 'Noto Sans CJK SC', 'Noto Sans CJK KR', sans-serif";
export const abs: CSSProperties = { position: "absolute" };
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const settle = (n: number) => 1 - (1 - clamp01(n)) ** 3;
/** Ease out with a small overshoot, for pops and stamps. */
export const pop = (n: number) => {
  const x = clamp01(n), c = 1.9;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

/** The styles are laid out on a 1080×1920 stage that scales to the output size. */
export const Stage: FC<{ background: string; children: ReactNode }> = ({ background, children }) => {
  const { width, height } = useVideoConfig();
  const k = Math.min(width / 1080, height / 1920);
  return (
    <div style={{ ...abs, inset: 0, background, overflow: "hidden" }}>
      <div style={{ ...abs, left: (width - 1080 * k) / 2, top: (height - 1920 * k) / 2, width: 1080, height: 1920,
        transform: `scale(${k})`, transformOrigin: "0 0", overflow: "hidden" }}>{children}</div>
    </div>
  );
};

/** When a shot reveals its point: the cue word, otherwise a third of the way into the passage. */
export function revealAt(seg: Segment, word?: string) {
  const fallback = seg.start + Math.min(1.2, (seg.end - seg.start) * 0.3);
  if (!word) return fallback;
  const at = cue(seg, word);
  // A cue in the last moment of a passage would leave the reveal no time on screen.
  return at >= seg.start && at < seg.end - 0.8 ? at : fallback;
}

/** Times spread across a passage for list items, after an optional first time. */
export function spread(seg: Segment, count: number, from = seg.start + 0.35) {
  const end = Math.max(from + 0.2, seg.end - 0.6);
  return Array.from({ length: count }, (_, i) => from + (end - from) * (count > 1 ? i / (count - 1) : 0) * 0.85);
}

/** Up to four words of the current passage at a time, with the spoken word marked. */
export const WordCaptions: FC<{ seg: Segment; t: number; render: (words: { text: string; active: boolean }[], joiner: string) => ReactNode }> =
  ({ seg, t, render }) => {
    const words = textTokens(seg.text);
    if (!words.length) return null;
    const timed = alignWords(seg);
    let active = 0;
    if (timed) timed.forEach((w, i) => { if (t >= w.start - 0.05) active = i; });
    else active = Math.min(words.length - 1, Math.floor(clamp01((t - seg.start) / Math.max(0.1, seg.end - seg.start - 0.2)) * words.length));
    const cjk = hasUnspacedWords(seg.text), size = cjk ? 7 : 4;
    const pages: [number, number][] = [];
    for (let a = 0; a < words.length;) {
      let b = a;
      while (b < words.length && b - a < size) { b++; if (/[.!?;:,—。！？、，]$/.test(words[b - 1]) && b - a >= 2) break; }
      if (words.length - b === 1 && b - a < size) b++;
      pages.push([a, b]);
      a = b;
    }
    const [a, b] = pages.find(([x, y]) => active >= x && active < y) ?? pages[pages.length - 1];
    return <>{render(words.slice(a, b).map((text, i) => ({ text, active: a + i === active })), cjk ? "" : " ")}</>;
  };

/** Split a headline into words and mark the accent word. */
export function headlineWords(headline: string, accent?: string) {
  const fold = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const target = accent ? fold(accent) : "";
  return textTokens(headline).map((text) => ({ text, accent: !!target && (fold(text) === target || (fold(text).includes(target) && target.length > 2)) }));
}

/**
 * Accent beats for a long passage: spoken words at least `gap` seconds apart after the main reveal,
 * so the frame keeps moving while the narrator explains.
 */
export function beatTimes(seg: Segment, after: number, gap = 2.1) {
  const words = alignWords(seg) ?? [];
  const beats: number[] = [];
  let last = after;
  for (const w of words) {
    if (w.start - last >= gap && w.start < seg.end - 0.3 && w.w.replace(/[^\p{L}\p{N}]/gu, "").length >= 3) {
      beats.push(w.start);
      last = w.start;
    }
  }
  // Without word timings, fall back to an even pulse.
  if (!words.length) for (let at = after + gap; at < seg.end - 0.3; at += gap) beats.push(at);
  return beats;
}
/** 0 → 1 → 0 over a short window after the latest beat. */
export function beatPulse(t: number, beats: number[], length = 0.38) {
  let latest = -Infinity;
  for (const b of beats) if (b <= t) latest = b;
  const k = (t - latest) / length;
  return k >= 0 && k <= 1 ? Math.sin(k * Math.PI) : 0;
}
