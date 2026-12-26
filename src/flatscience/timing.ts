import type { Segment } from "../types";
import type { ScienceShot } from "../../shared/flatscience";
import { cueTime } from "../../shared/whatif.ts";

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
// Prefer punctuation to even groups. Never cut a long sentence into eight words and a single orphan.
function phrases(text: string) {
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
  const tokens = cjk ? Array.from(text) : text.trim().split(/\s+/),
    max = cjk ? 17 : 8;
  const groups: string[] = [];
  const costs = new Array(tokens.length + 1).fill(Infinity),
    take: number[] = [];
  costs[tokens.length] = 0;
  for (let i = tokens.length - 1; i >= 0; i--) {
    let sentenceBreaks = 0;
    for (let n = 1; n <= max && i + n <= tokens.length; n++) {
      const last = tokens[i + n - 1];
      const sentence = /[.!?。！？][”’"]?$/.test(last);
      const end = i + n === tokens.length;
      const weak =
        /^(a|the|and|but|their|into|its|an|your|about|is|that|by|above|at|with|of|to|than|against|per|for|as|one|just|from|over|you’d|you'd)$/i.test(
          last,
        );
      const penalty =
        sentenceBreaks * 4 +
        (n < 3 ? (4 - n) * 8 : n === 3 ? 3 : n === 4 ? 1.7 : 0) +
        (end || sentence ? 0 : /[,，:、]$/.test(last) ? 1 : weak ? 8 : 3) +
        1.5 +
        ((n - max * 0.8) / max) ** 2;
      if (costs[i + n] + penalty < costs[i]) {
        costs[i] = costs[i + n] + penalty;
        take[i] = n;
      }
      if (sentence) sentenceBreaks++;
    }
  }
  for (let i = 0; i < tokens.length; i += take[i]) groups.push(tokens.slice(i, i + take[i]).join(cjk ? "" : " "));
  return groups;
}

export function timeScience(shots: ScienceShot[], segments: Segment[]) {
  let phase = 0;
  return shots.map((shot, i) => {
    const seg = segments[i],
      cue = cueTime(seg, { phrase: shot.cue, occurrence: 1 });
    const change = !i || shot.badge !== shots[i - 1].badge;
    if (change) phase++;
    const words = seg.words ?? [],
      total = words.reduce((a, b) => a + plain(b.w).length, 0);
    const size = Math.max(1, plain(shot.caption).length);
    let pos = 0;
    const captions = phrases(shot.caption).map((line, k) => {
      let offset = Math.round((total * pos) / size);
      let at = seg.start + ((seg.end - seg.start) * pos) / size;
      for (const word of words) {
        const length = plain(word.w).length;
        if (offset < length) {
          at = word.start + ((word.end - word.start) * offset) / length;
          break;
        }
        offset -= length;
      }
      pos += plain(line).length;
      const parts = line.split(/(\s+)/);
      const cues = shot.cue.split(/\s+/).map(plain);
      // Give content words priority over prepositions inside a multi-word cue.
      const rank = (part: string) => {
        const word = plain(part);
        if (
          !word ||
          /^(a|an|the|of|over|into|from|at|you|it|really|just|that|this|and|but|with|to|expect|would|youd)$/.test(word)
        )
          return -1;
        return word.length + (cues.includes(word) ? 40 : 0);
      };
      const highlight = parts.reduce((best, p, index) => (rank(p) > rank(parts[best]) ? index : best), 0);
      return { at: k ? Math.max(seg.start, at - 0.055) : seg.start, parts, highlight };
    });
    return { shot, start: seg.start, end: seg.end, speechEnd: words.at(-1)?.end ?? seg.end, cue, change, phase, captions };
  });
}
export type TimedScience = ReturnType<typeof timeScience>[number];
