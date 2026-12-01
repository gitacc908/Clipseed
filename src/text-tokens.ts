import type { Segment, Word } from "./types";

export const hasUnspacedWords = (text: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
const norm = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
type WordSegmenter = { segment(text: string): Iterable<{ segment: string; isWordLike?: boolean }> };
const Segmenter = (Intl as typeof Intl & { Segmenter?: new(locale: string, options: { granularity: "word" }) => WordSegmenter }).Segmenter;
const segmenters = new Map<string, WordSegmenter>();

/** Space-separated languages keep their existing tokens; CJK uses language-aware word boundaries. */
export function textTokens(text: string): string[] {
  if (!hasUnspacedWords(text)) return text.split(/\s+/).filter(Boolean);
  const locale = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? "ja" : "zh";
  if (!Segmenter) return Array.from(text).filter((c) => !/\s/.test(c));
  if (!segmenters.has(locale)) segmenters.set(locale, new Segmenter(locale, { granularity: "word" }));
  const tokens: string[] = [];
  for (const item of segmenters.get(locale)!.segment(text)) {
    if (!item.segment.trim()) continue;
    if (!item.isWordLike && tokens.length) tokens[tokens.length - 1] += item.segment;
    else tokens.push(item.segment);
  }
  return tokens;
}

// TTS can split a Japanese word differently from Intl.Segmenter. Match by character span,
// so a translated phrase spanning several speech events still uses the right timestamp.
function timedSpans(seg: Segment) {
  const full = norm(seg.text), spans: { a: number; b: number; word: Word }[] = [];
  let cursor = 0;
  for (const word of seg.words || []) {
    const value = norm(word.w);
    if (!value) continue;
    const at = full.indexOf(value, cursor);
    if (at < 0) continue;
    spans.push({ a: at, b: at + value.length, word });
    cursor = at + value.length;
  }
  return spans;
}

export function alignCjkWords(seg: Segment): Word[] {
  const spans = timedSpans(seg), tokens = textTokens(seg.text);
  let cursor = 0;
  return tokens.map((w) => {
    const a = cursor, b = cursor + norm(w).length;
    cursor = b;
    const hits = spans.filter((s) => s.b > a && s.a < b);
    const fallback = seg.start + (seg.end - seg.start) * a / Math.max(1, norm(seg.text).length);
    return { w, start: hits[0]?.word.start ?? fallback, end: hits.at(-1)?.word.end ?? fallback };
  });
}

export function cjkCueTime(seg: Segment, phrase: string, nth: number): number | null {
  const full = norm(seg.text), query = norm(phrase);
  if (!query) return null;
  let at = -1, from = 0;
  for (let i = 0; i <= nth; i++) {
    at = full.indexOf(query, from);
    if (at < 0) return null;
    from = at + query.length;
  }
  const match = timedSpans(seg).find((s) => at >= s.a && at < s.b);
  return match?.word.start ?? seg.start + (seg.end - seg.start) * at / Math.max(1, full.length);
}
