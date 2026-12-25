// GainScan beat reels (a look with `beat` in server/gainscan-looks.js): the shots are cut to the soundtrack instead of
// the narration. Nobody speaks over the exercise demos; each one lasts a whole number of beats and every cut lands on
// one. Only the closing GainScan line is spoken, on the end card, while the music ducks under it.
import path from "path";
import { MUSIC } from "../config.js";
import { beatGrid, cutUnit } from "../beats.js";

/** About how long each kind of shot lasts, in seconds; rounded to an even number of cut units (four at least). */
// A demo of about 4 s shows the 5-second clip, sped up, about once through (2.4 s left reels of 20-odd seconds).
const TARGET = { hook: 4, exercise: 4, coach: 4, board: 4.5 };
/**
 * The voice starts this many cut units after the end card lands, and the card holds this long after it, and for at
 * least END cut units in all (about 6 s), so the end clip plays once through and then holds still.
 */
const VOICE_IN = 1, TAIL = 1.5, END = 14;
/** The soundtrack's level under the closing line, as a share of its level elsewhere. */
export const DUCK = 0.28;

/** Cut units a shot of this kind lasts. */
export const beatSpan = (kind, u) => Math.max(4, 2 * Math.round((TARGET[kind] ?? TARGET.exercise) / u / 2));

/** The paragraphs a beat reel speaks: the closing line on the end card, none when the voice is off or there is no end card. */
export function spokenParagraphs(chunks, P) {
  const kinds = P.gainScan?.beat?.kinds ?? [];
  if (P.muteVoice || kinds.length !== chunks.length || kinds[kinds.length - 1] !== "end") return [];
  return [chunks[chunks.length - 1]];
}

/** The closing line's word timings from the voice stage, in seconds from the start of the voice file. */
function voiceWords(words, fileSegs) {
  const seg = fileSegs?.[0];
  if (seg) return seg.words.map((w) => ({ w: w.w, start: w.start, end: w.end }));
  return (Array.isArray(words?.[0]) ? words[0] : []).map((w) => ({ w: w.w, start: w.s, end: w.e }));
}

/**
 * Shots on the soundtrack's beat grid, the voice on the end card: { segments, duration, voiceAt, musicStart, grid, unit }.
 * Cut times are counted in beats from the downbeat the music starts on and rounded to frames, so they never drift.
 */
export async function beatTiming({ P, chunks, voiceDur, words, fileSegs, maxSeconds }) {
  const grid = await beatGrid(P.music ? path.join(MUSIC, P.music) : "");
  const u = cutUnit(grid.bpm), fps = P.fps;
  const at = (units) => Math.round(units * u * fps) / fps;
  const kinds = P.gainScan.beat.kinds;
  const ends = kinds[kinds.length - 1] === "end";
  let units = 0, voiceAt = null;
  const starts = kinds.map((kind, i) => {
    const start = units;
    if (kind === "end") return start;
    // A reel without an end card holds its last shot a little longer, so it does not stop on a cut.
    units += beatSpan(kind, u) + (!ends && i === kinds.length - 1 ? 4 : 0);
    return start;
  });
  if (ends) {
    const spoken = voiceDur > 0 ? VOICE_IN + (voiceDur + TAIL) / u : 0;
    if (voiceDur > 0) voiceAt = at(units + VOICE_IN);
    units += Math.max(END, 2 * Math.ceil(spoken / 2));
  }
  const duration = Math.min(at(units), maxSeconds);
  const lineWords = voiceAt === null ? [] : voiceWords(words, fileSegs);
  const segments = chunks.map((text, i) => {
    const start = Math.min(at(starts[i]), duration), end = i < chunks.length - 1 ? Math.min(at(starts[i + 1]), duration) : duration;
    const seg = { text, start: +start.toFixed(3), end: +end.toFixed(3) };
    if (i === chunks.length - 1 && lineWords.length)
      seg.words = lineWords.map((w) => ({ w: w.w, start: +(voiceAt + w.start).toFixed(3), end: +(voiceAt + w.end).toFixed(3) }));
    return seg;
  });
  return { segments, duration, voiceAt, musicStart: grid.offset, grid, unit: u };
}
