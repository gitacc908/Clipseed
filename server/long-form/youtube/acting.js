import {
  actingSeconds,
  isWord,
  reactions,
  shapes,
  tokens,
  wordName,
} from '../../../ui/long-form/commentary.js';
import { assert } from '../store.js';

// Only this list can introduce a provider instruction. The driver, writer
// and review form supply clean dialogue and choose named actions separately.
const tags = {
  laugh: '[bursts out laughing]',
  chuckle: '[chuckles loudly]',
  gasp: '[gasps]',
  sigh: '[sighs]',
  inhale: '[inhales]',
  exhale: '[exhales]',
};

export function checkedActing(line, input, index) {
  if (input == null) return;
  const fail = 'Check vocal acting on line ' + (index + 1) + '.';
  const list = tokens(line);
  const spoken = (i) => Number.isInteger(i) && i >= 0 && i < list.length && isWord(list[i]);
  const valid = (pool, key) => typeof key === 'string' && Object.hasOwn(pool, key);
  assert(typeof input === 'object' && !Array.isArray(input), fail);
  assert(
    Object.keys(input).every((k) => ['reaction', 'words'].includes(k)),
    fail,
  );
  const out = {};
  if (input.reaction != null) {
    const { at, kind } = input.reaction;
    assert(list.some(isWord) && (spoken(at) || at === list.length) && valid(tags, kind), fail);
    out.reaction = { kind, at };
  }
  if (input.words !== undefined) {
    assert(Array.isArray(input.words) && input.words.length <= list.length, fail);
    const seen = new Set();
    const words = input.words.map((cue) => {
      const { at, shape, strength = 2 } = cue ?? {};
      assert(spoken(at) && !seen.has(at) && valid(shapes, shape) && [1, 2, 3].includes(strength), fail);
      seen.add(at);
      return { at, shape, strength };
    });
    if (words.length) out.words = words.sort((a, b) => a.at - b.at);
  }
  return out.reaction || out.words ? out : undefined;
}

export function actedText(line, acting) {
  if (!acting?.reaction) return line;
  const { kind, at } = acting.reaction;
  const parts = tokens(line);
  parts.splice(at, 0, tags[kind]);
  return parts.join(' ');
}

// Only process a breath with a matching provider time range and reliable
// neighbouring words. The gain must never reach the next syllable.
export function breathWindow(acting, source, speech) {
  const cue = acting?.reaction;
  if (!cue || !speech.length || !['inhale', 'exhale', 'sigh', 'gasp'].includes(cue.kind)) return;
  const matches = source.filter((w) => w.w === tags[cue.kind]);
  if (matches.length !== 1) return;
  const { start, end } = matches[0];
  const left = speech[cue.at - 1],
    right = speech[cue.at];
  const from = Math.max(start, left ? left.end + 0.04 : 0);
  const to = right ? Math.min(end, right.start - 0.06) : end;
  if (to - from >= 0.12 && to - from <= 2.5) return { from, to };
}

export const actingBrief = `Direct the SAME driver, with real space for the crash. Use a reaction only if the picture earns it,
usually fewer than one in eight lines. A small chuckle is for a reversal. A real laugh needs time.
A gasp is a sudden shock, a sigh is a lost bet, an inhale prepares a risky move, an exhale releases tension.
Optional "acting" on a beat is an object. Set "reaction" to laugh, chuckle, gasp, sigh, inhale or exhale.
Choose "before" as the exact word after that reaction, or omit it to start the line.
To turn one word, set "word" to its exact spelling and "shape" to accent, rise, fall, higher, lower or soften.
Example: {"reaction":"chuckle","before":"Apparently","word":"brakes","shape":"fall"}.
Do not type tags, laugh syllables or instructions into the dialogue. Most words need no adjustment.`;

const cleanWord = (x) => wordName(x).toLowerCase();
function locate(words, name) {
  if (typeof name !== 'string' || !isWord(name)) return -1;
  const token = cleanWord(name);
  const i = words.indexOf(token);
  return i === words.lastIndexOf(token) ? i : -1;
}

function suggestReaction(b, final) {
  if (b.tone === 'relief') return 'exhale';
  if (b.post && b.facts?.bowling?.inverted && /landed|flip|wheels down/i.test(b.line))
    return b.end - b.start >= actingSeconds(b.line, b.tone, 'laugh') ? 'laugh' : 'gasp';
  if (b.post && b.facts?.bowling?.points === 10 && /first strike|back to back/i.test(b.line)) return 'gasp';
  if (b.post && b.facts?.bowling && /^another \d+\b/i.test(b.line)) return 'chuckle';
  if (b.post && b.tone === 'natural' && /^one pin short\b/i.test(b.line)) return 'sigh';
  if (b.tone === 'focus' && /\b(?:last|final|one more|here goes|here we go|ready)\b/i.test(b.line))
    return 'inhale';
  if (b.tone === 'surprise' && /^(?:oh|wait|whoa|what|no way|how|did)\b/i.test(b.line)) return 'gasp';
  if (b.tone !== 'dry') return;
  if (final || /\b(?:my fault|walking home|sorry|lost|unfortunately|of course)\b/i.test(b.line))
    return 'sigh';
  return /\b(?:kidding|actually|did say|decorative|doorbell|supposed|ridiculous)\b/i.test(b.line)
    ? 'laugh'
    : 'chuckle';
}

function suggestWord(b, words) {
  const last = words.findLastIndex((t) => t.length >= 3);
  if (last < 0) return;
  if (b.tone === 'urgent') return { at: last, shape: 'accent' };
  if (b.tone === 'dry') return { at: last, shape: 'fall' };
  if (b.tone === 'relief') return { at: last, shape: 'soften' };
  if (b.line.endsWith('?')) return { at: last, shape: 'rise' };
  if (b.tone === 'surprise') {
    const at = words.findIndex((t) => /^(?:all|ten|zero|still|actually|never|again|only)$/.test(t));
    return { at: at >= 0 ? at : last, shape: 'accent' };
  }
}

// Run once when writing a new script. Saving, previewing or approving never
// adds back an action that the editor removed. A writer hint has to name a
// word that really survived the fact checks, shortening and hook selection.
export function directActing(script, suggestions = []) {
  let lastReaction = -Infinity,
    lastWord = -Infinity;
  const lastSound = new Map();
  return script.map((b, i) => {
    if (!b.line) return b;
    const words = tokens(b.line).map(cleanWord);
    if (!words.some(Boolean)) return b;
    const hint = suggestions[i] || {};
    const acting = {};
    const specified = typeof hint.reaction === 'string' && Object.hasOwn(reactions, hint.reaction);
    const kind = specified ? hint.reaction : suggestReaction(b, i === script.length - 1);
    const before = specified && hint.before != null ? locate(words, hint.before) : words.findIndex(Boolean);
    // Keep a laugh and a chuckle in the same family. A gasp between two
    // punchlines should not reset the clock on the previous laugh.
    const sound = kind === 'chuckle' ? 'laugh' : kind;
    if (
      kind &&
      b.role !== 'hook' &&
      before >= 0 &&
      b.end - b.start >= actingSeconds(b.line, b.tone, kind, before) &&
      b.start - lastReaction >= 26 &&
      b.start - (lastSound.get(sound) ?? -Infinity) >= 70
    ) {
      acting.reaction = { at: before, kind };
      lastReaction = b.start;
      lastSound.set(sound, b.start);
    }
    const at = locate(words, hint.word);
    const focus =
      at >= 0 && typeof hint.shape === 'string' && Object.hasOwn(shapes, hint.shape)
        ? { at, shape: hint.shape }
        : suggestWord(b, words);
    if (focus && b.start - lastWord >= 6) {
      acting.words = [{ ...focus, strength: 2 }];
      lastWord = b.start;
    }
    const selection = checkedActing(b.line, acting, i);
    return selection ? { ...b, acting: selection } : b;
  });
}

// Lumean v4 times a cue as one or more bracketed "words". Keep its time
// in the recording, but never let its tokens shift a word index or caption.
// Repeated words must match in order. An uncertain match is never guessed.
export function dialogueTimings(line, source, duration) {
  const speech = [];
  let tag = false;
  for (const item of source) {
    if (item.w.startsWith('[')) tag = true;
    if (tag) {
      if (item.w.includes(']')) tag = false;
      continue;
    }
    if (!isWord(item.w)) continue;
    if (
      !(item.start >= 0 && item.end > item.start && item.end <= duration + 0.25) ||
      (speech.length && item.start < speech.at(-1).end - 0.002)
    )
      return [];
    speech.push(item);
  }
  if (tag || !speech.length) return [];
  const normalized = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const result = [];
  let next = 0;
  for (const w of tokens(line)) {
    const expected = normalized(w);
    if (!expected) {
      const t = result.at(-1)?.end ?? speech[0].start;
      result.push({ w, start: t, end: t });
      continue;
    }
    const first = speech[next];
    let text = '';
    while (text.length < expected.length && next < speech.length) text += normalized(speech[next++].w);
    if (text !== expected) return [];
    result.push({ w, start: first.start, end: Math.min(duration, speech[next - 1].end) });
  }
  return next === speech.length ? result : [];
}
