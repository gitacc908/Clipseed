// A narration script marked up for performance: before an expressive voice (ElevenLabs v4) reads a script, Claude adds
// delivery cues to it: [audio tags] the voice acts out without speaking, CAPS on the words to stress, and pauses (…, —).
// The words themselves never change: captions and timings come from the clean script, so a performance that adds,
// drops or reorders a word is rejected. The marked-up script is cached by style and text.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { VOICE_UPLOADS } from "./config.js";
import { askClaude } from "./claude.js";

/** The spoken words of a script, compared case- and punctuation-blind, without [tags]. */
export const spokenWords = (text) => String(text).replace(/\[[^\]\n]{1,40}\]/g, " ").toLowerCase()
  .replace(/[’`]/g, "'").split(/[\s—–]+/).map((w) => w.replace(/[^\p{L}\p{N}']+/gu, "")).filter(Boolean);

/** Check a performance against its script; returns the cleaned performance or throws. */
export function checkPerformance(script, performed) {
  const out = String(performed).replace(/^```\w*\n?|\n?```$/g, "").trim();
  const a = spokenWords(script), b = spokenWords(out);
  const at = a.findIndex((w, i) => w !== b[i]);
  if (a.length !== b.length || at >= 0) {
    const i = at >= 0 ? at : Math.min(a.length, b.length);
    throw new Error(`the words changed near «${a.slice(Math.max(0, i - 3), i + 3).join(" ")}» → «${b.slice(Math.max(0, i - 3), i + 3).join(" ")}»`);
  }
  if (out.split(/\n\s*\n/).length !== String(script).trim().split(/\n\s*\n/).length) throw new Error("the paragraph breaks changed");
  const tags = out.match(/\[[^\]\n]*\]/g) ?? [];
  if (tags.some((t) => t.length > 34)) throw new Error("an audio tag is too long");
  return out;
}

const prompt = (script, direction) => `You are directing a voice actor who reads this narration with ElevenLabs. Mark the script up for a gripping performance. ${direction}

Use only these tools:
- Audio tags in square brackets before the words they shape, e.g. [low, tense], [whispers], [quietly], [sharp], [ominous], [intense], [relieved], [unsettled], [beat]. They are acted, never spoken. One to three words each; about one tag per paragraph, two at most, and none where the plain reading already works.
- CAPS on the one or two words per paragraph that carry the weight (amounts, reveals, deadlines, the turn). Never a whole sentence.
- Pauses: an ellipsis (…) or a dash (—) before a reveal or between beats.

Do not add, remove, reorder or change any word, number or spelling, and keep every paragraph break: the captions are taken from the script word for word. Punctuation may change only for pauses. Reply with the marked-up script only, no comments.

Script:
${script}`;

/** The script marked up for performance (cached); on failure, the plain script. */
export async function performScript(text, direction, log = () => {}, isCancelled = () => false) {
  const script = String(text).replace(/{{pause=[\d.]+}}/g, "").replace(/[ \t]+\n/g, "\n").trim();
  const key = createHash("sha256").update(JSON.stringify(["perform-v1", direction, script])).digest("hex");
  const file = path.join(VOICE_UPLOADS, `perform_${key}.txt`);
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8");
  const task = { get cancelled() { return isCancelled(); } };
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const reply = await askClaude(prompt(script, direction), task, () => {}, { only: ["sonnet"], timeoutMs: 180e3, noWait: true });
      const out = checkPerformance(script, reply.text);
      fs.mkdirSync(VOICE_UPLOADS, { recursive: true });
      fs.writeFileSync(file, out);
      log("🎭 Narration marked up for performance");
      return out;
    } catch (e) {
      if (isCancelled()) throw e;
      last = e;
    }
  }
  log("🎭 Performance markup skipped (" + String(last?.message).slice(0, 160) + "); reading the plain script");
  return script;
}
