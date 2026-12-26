import { cueOffset } from "../shared/whatif.ts";
import { playLength } from "../shared/whatif-ensemble.ts";

// TTS-only pronunciation hints. Never edit text, cues or subtitles. Past-tense
// "read" is a common source of an audible error that transcription misses.
export function readingFor(
  text,
  lang,
  role,
  alternate = false,
  takingABow = false,
  clarify = false,
) {
  const clean = text
    .trim()
    .replace(/^[\s“”«»"「」『』]+|[\s“”«»"「」『』]+$/gu, "")
    .trim();
  // Preserve the initial take. A pickup gives clipped consonants room
  // before the first syllable. Never pass English substitutions to a dub.
  if (lang !== "en") return alternate ? ", " + clean : clean;
  const past =
    /\b(?:yesterday|last (?:week|night|year|month)|ago|went|was|were|heard|bought|opened|found|saw|knew|got|left|told|wrote|came|began)\b/i;
  // An actual performer bowing rhymes with "how". A violin bow
  // and a ribbon keep the unmodified pronunciation.
  const performance = takingABow
    ? clean.replace(/\bbow(s?)\b(?![- ]tie)/gi, "bough$1")
    : clean;
  const words = performance.replace(/\bread\b/gi, (word, index) => {
    const prefix = performance.slice(0, index);
    if (
      /(?:will|can|could|would|should|to|did(?:n't)?|often|always|usually)\s+$/i.test(
        prefix,
      )
    )
      return word;
    if (
      /(?:\b(?:had|have|has)|['’](?:ve|d|s))\s+(?:(?:already|just|recently)\s+)?$/i.test(
        prefix,
      ) &&
      !/(?:have|had|has) to\s+$/i.test(prefix)
    )
      return "red";
    if (
      /\b(?:I|we|you|she|he|they)\s+$/i.test(prefix) &&
      past.test(clean) &&
      !/(?:every|each|usually|normally)\b/i.test(clean)
    )
      return "red";
    return word;
  });
  // Start direct speech after a phrase break. On some voices an utterance
  // beginning at sample zero loses its first unvoiced consonant.
  const enunciated = clarify
    ? words.replace(/^(\p{L}{2,}(?:ked|ped|ched|shed))\s+(?=\p{L})/iu, "$1, ")
    : words;
  if (enunciated !== words) return enunciated;
  return (
    ((role !== "narrator" && words.split(/\s+/).length >= 3) || alternate
      ? ", "
      : "") + words
  );
}

// Resolve speaker changes in the language being recorded. Never splice the
// waveform at an estimated word boundary or change the user's source text.
function characterIndex(line, offset) {
  let n = 0;
  for (let i = 0; i < line.length; ) {
    const char = String.fromCodePoint(line.codePointAt(i));
    if (/[\p{L}\p{M}\p{N}]/u.test(char)) {
      if (n >= offset) return i;
      n += char.normalize("NFKC").toLowerCase().length;
    }
    i += char.length;
  }
  return line.length;
}
// Leave a pause *before* describing the next physical action when the
// previous one needs more screen time than its sentence. Short gestures
// and uninterrupted dialogue keep the same performance and inflection.
function actionBreak(line, current, role, e) {
  if (
    !current ||
    current.role !== role ||
    role !== "narrator" ||
    current.seconds < 1.7 ||
    playLength(e) < 1.35
  )
    return false;
  const at = characterIndex(line, cueOffset(line, e.cue));
  const prior = line.slice(current.start, at).trim();
  if (
    !/[.?!…。！？][”»"」』)]*$/u.test(prior) ||
    /(?:Mr|Dr|Ms|Mrs|St)\.$/iu.test(prior)
  )
    return false;
  const words = prior.split(/\s+/u).length;
  const symbols = [...prior.replace(/[^\p{L}\p{N}]/gu, "")].length;
  const speech = Math.max(0.26 * words, symbols / 17);
  return current.seconds * 0.94 - speech > 0.61;
}
export function dialogue(board, lines) {
  const friendVoice = board.find((row) => row.design?.friendVoice)?.design
    ?.friendVoice;
  const result = [];
  for (const [index, s] of board.entries()) {
    const line = lines[index];
    let current;
    for (const e of s.events) {
      const role =
        e.speaker === "partner" ? s.partner : (e.speaker ?? "narrator");
      if (current?.role !== role || actionBreak(line, current, role, e)) {
        const start = current
          ? characterIndex(line, cueOffset(line, e.cue))
          : 0;
        if (current) current.text = line.slice(current.start, start).trim();
        const quiet = [
          "sad",
          "ashamed",
          "tender",
          "relieved",
          "uncertain",
          "tired",
        ].includes(e.mood);
        const urgent =
          e.distance === "far" ||
          ["afraid", "angry"].includes(e.mood) ||
          e.action === "alarm";
        const mood = urgent
          ? "urgent"
          : quiet
            ? "soft"
            : e.action === "laugh" || e.mood === "delighted"
              ? "bright"
              : "plain";
        current = {
          index,
          start,
          text: line.slice(start).trim(),
          role,
          mood,
          ...(s.design ? { directed: true } : {}),
          ...(role === "friend" && friendVoice ? { friendVoice } : {}),
          ...(e.delivery ? { delivery: e.delivery } : {}),
          seconds: 0,
          distant: e.distance === "far",
          radio:
            s.kit === "winch" &&
            role !== "narrator" &&
            s.partner === "bram" &&
            e.aim === "away",
        };
        result.push(current);
      }
      if (e.linger) current.linger = true;
      if (e.action === "bow") current.takingABow = true;
      current.seconds += playLength(e);
      if (
        [
          "hesitate",
          "reassure",
          "hug",
          "part",
          "blackout",
          "sit",
          "waitFive",
          "offerHand",
          "sideFall",
          "flinch",
        ].includes(e.action)
      )
        current.hold = true;
    }
  }
  return result.map((v, i) => {
    const next = result[i + 1];
    const reply = next?.role !== v.role;
    const pause =
      (v.mood === "soft"
        ? reply
          ? 0.54
          : 0.43
        : reply
          ? v.mood === "urgent"
            ? 0.18
            : 0.28
          : v.mood === "urgent"
            ? 0.13
            : 0.18) + (v.hold ? 0.29 : 0);
    const minimum = v.seconds * 0.94 + (v.mood === "soft" ? 0.48 : 0);
    const breath = v.linger
      ? 0.42
      : v.delivery === "dry"
        ? 0.16
        : v.delivery === "warm" || v.delivery === "hushed"
          ? 0.12
          : v.delivery === "rush"
            ? -0.05
            : 0;
    return { ...v, pause: pause + breath, minimum };
  });
}

const verbalCount = (n) => {
  const units =
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
      " ",
    );
  if (n < 20) return units[n];
  return (
    "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ")[
      Math.floor(n / 10)
    ] + (n % 10 ? units[n % 10] : "")
  );
};
const spanishNumber = (n) => {
  const units =
    "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte".split(
      " ",
    );
  if (n <= 20) return units[n];
  if (n < 30) return "veinti" + units[n % 10];
  const tens =
    "treinta cuarenta cincuenta sesenta setenta ochenta noventa".split(" ");
  return tens[Math.floor(n / 10) - 3] + (n % 10 ? "y" + units[n % 10] : "");
};
// Compare the *spoken* form of small numbers in the take's language.
// Keep digits intact in languages without a normalization rule.
const normalizedText = (text, language) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/(?<=\p{Script=Latin})\p{M}+/gu, "")
    .normalize("NFC")
    .replace(/\bfavourite\b/g, "favorite")
    .replace(/\bpractised\b/g, "practiced")
    .replace(/\b(?:[0-9]|[1-9][0-9])\b/g, (n) =>
      language === "es"
        ? spanishNumber(Number(n))
        : language === "en"
          ? verbalCount(Number(n))
          : n,
    )
    .replace(/[’']/g, "")
    .replace(/\bwouldve\b/g, "would have")
    .replace(/\b(you|i|she|he|they|we)d\b/g, "$1 would")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
function similarity(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    row = next;
  }
  return 1 - row[b.length] / Math.max(1, a.length, b.length);
}

// With the recording isolated, an extra syllable counts even if a
// subsequence of the words matches. Reward confidence at both edges.
export function isolatedReading(turn, words, language = "en") {
  const normalize = (text) => normalizedText(text, language);
  const heard = words.map((w) => w.word).join(" ");
  const expected = normalize(turn.text);
  const actual = normalize(heard);
  const match = similarity(expected, actual);
  const overrun =
    !!expected && actual !== expected && actual.includes(expected);
  const probabilities = words.map((w) => w.confidence);
  const average =
    probabilities.reduce((sum, p) => sum + p, 0) /
    Math.max(1, probabilities.length);
  const edges = ((probabilities[0] ?? 0) + (probabilities.at(-1) ?? 0)) * 0.5;
  const confidence = 0.55 * average + 0.45 * edges;
  return {
    ...turn,
    heard,
    match,
    overrun,
    confidence,
    retry: match < 0.99 || overrun,
  };
}

// Whisper sometimes assigns the start of a reply to the silent tail of
// the previous turn. Search only near each known recording boundary.
export function reviewTurns(turns, words, language = "en") {
  const normalize = (text) => normalizedText(text, language);
  let cursor = 0;
  return turns.map((turn, i) => {
    const expected = normalize(turn.text);
    let best = { match: 0, from: cursor, to: cursor };
    const next = turns[i + 1];
    while (words[cursor]?.end < turn.start - 0.35) cursor++;
    for (
      let a = cursor;
      a < cursor + 4 && words[a] && words[a].start <= turn.end;
      a++
    ) {
      let line = "";
      for (
        let b = a;
        b < words.length && words[b].start <= turn.end + 0.25;
        b++
      ) {
        line += " " + words[b].w;
        const match = similarity(expected, normalize(line));
        if (match > best.match) best = { match, from: a, to: b + 1 };
        if (match === 1 || line.length > turn.text.length * 2 + 30) break;
      }
    }
    // ASR can start the first phoneme in the silence before a take.
    // Keep a word straddling the boundary if the prior speaker had
    // already finished. Count it even when the remaining text is exact.
    const leading = words
      .slice(cursor, best.from)
      .filter(
        (w) =>
          w.start >=
            Math.max(turn.start - 0.3, (turns[i - 1]?.end ?? 0) - 0.04) &&
          w.end >= turn.start + 0.035 &&
          w.end <= turn.end,
      );
    cursor = Math.max(cursor, best.to);
    const selected = words.slice(best.from, best.to);
    const extras = words
      .slice(best.to, best.to + 6)
      .filter((w) => w.end <= turn.end - 0.04);
    const repeat = extras.length === 1 && normalize(extras[0].w) === expected;
    const spare = normalize(extras.map((w) => w.w).join(" "));
    const overrun =
      leading.length > 0 ||
      ((repeat || extras.length > 1 || spare.length >= 3) &&
        (!next || !normalize(next.text).startsWith(spare)));
    const heard = selected.map((w) => w.w).join(" ");
    const missing =
      expected.length > 11 && normalize(heard).length < expected.length * 0.79;
    const lostStart =
      expected.length >= 9 &&
      !normalize(heard).startsWith(expected.slice(0, 3));
    const retry = best.match < 0.95 || missing || overrun || lostStart;
    return {
      ...turn,
      heard,
      match: best.match,
      ...(lostStart ? { lostStart: true } : {}),
      retry,
      overrun,
      ...(overrun
        ? { extra: [...leading, ...extras].map((w) => w.w).join(" ") }
        : {}),
      words: selected.map((w) => ({
        w: w.w,
        start: Math.max(turn.start, Math.min(turn.end, w.start)),
        end: Math.max(turn.start, Math.min(turn.end, w.end)),
      })),
    };
  });
}

export function directedSegments(lines, review) {
  return lines.map((text, i) => {
    const turns = review.filter((t) => t.passage === i);
    if (!turns.length) throw Error("Missing voice for passage " + (i + 1));
    // Keep the real speaker boundary even if transcription merges the two
    // sides of an exchange. Offsets use the same normalization as cueOffset.
    let offset = 0;
    const voices = turns.map((t) => {
      const n = t.text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "").length;
      const from = offset;
      offset += n;
      return { from, to: offset, start: t.start, end: t.end };
    });
    return {
      match: turns.reduce((sum, t) => sum + t.match, 0) / turns.length,
      start: turns[0].start,
      end: turns.at(-1).until,
      words: turns.flatMap((t) =>
        t.words.length ? t.words : [{ w: t.text, start: t.start, end: t.end }],
      ),
      voices,
      skipped: false,
    };
  });
}
