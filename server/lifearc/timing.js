import fs from "node:fs";
import { alignParagraphs, spreadWords } from "../voicefile.js";

const clean = (s) => s.replace(/\s+/g, " ").trim();

// Recognition sometimes returns "sixty", "-eight" or splits a contraction.
// Only combine pieces when they name a word in this exact performance.
function joinParts(line, local) {
  const joined = [];
  for (const token of local) {
    const prev = joined.at(-1);
    if (prev && /^[-‐‑'’]\p{L}/u.test(token.w) && token.start - prev.end < .15 &&
        line.toLowerCase().includes((prev.w + token.w).toLowerCase().replace(/[.?!,]+$/, ""))) {
      prev.w += token.w;
      prev.end = token.end;
    } else joined.push({ ...token });
  }
  return joined;
}

/** A short line containing a number or a shout is easy for recognition to
 * miss. The synthesizer knows which samples it made for each paragraph.
 * Never push a missed cue into the following recorded performance. */
export function alignTakes(lines, words, takes, log = () => {}) {
  if (takes?.length !== lines.length || takes.some((p, i) =>
    !p || typeof p.text !== "string" || clean(lines[i]) !== clean(p.text) ||
    !Number.isFinite(p.start) || !Number.isFinite(p.end) ||
    p.start < (takes[i - 1]?.end ?? 0) || p.end <= p.start)) return;
  let cursor = 0;
  return takes.map(({ start, end }, i) => {
    const local = [];
    while (cursor < words.length) {
      const w = words[cursor];
      if ((w.start + w.end) / 2 >= end + .08) break;
      cursor++;
      if (w.end > start && w.start < end) local.push({ ...w, start: Math.max(w.start, start), end: Math.min(w.end, end) });
    }
    let found;
    try { found = alignParagraphs([lines[i]], joinParts(lines[i], local))[0]; }
    catch { /* Recognition can omit a whole line. Use its actual take below. */ }
    if (found && !found.skipped && (found.end - found.start >= (end - start) * .7 ||
        (found.match === 1 && end - start <= .9))) {
      // The general aligner can extrapolate a misheard first name back into
      // the preceding silence. Clip that one word, preserving all good anchors.
      const anchored = found.words.map((w) => ({ ...w, start: Math.max(w.start, start), end: Math.min(w.end, end) }));
      if (anchored.every((w, j, a) => w.end > w.start && w.start >= (a[j - 1]?.start ?? start)))
        return { ...found, start, end, words: anchored };
    }
    log(`Paragraph ${i + 1} uses the recorded take. Word positions inside it are estimated.`);
    return { start, end, words: spreadWords(lines[i], start, end), match: found?.match ?? 0, estimated: true };
  });
}

export function lifeRecording(file, lines, words, log) {
  const timing = file + ".takes.json";
  if (!fs.existsSync(timing)) return;
  return alignTakes(lines, words, JSON.parse(fs.readFileSync(timing, "utf8")), log);
}
