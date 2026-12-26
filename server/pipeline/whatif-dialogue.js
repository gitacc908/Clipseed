import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { run } from "../proc.js";
import { PYTHON, VOICE_UPLOADS } from "../config.js";
import {
  reviewTurns,
  directedSegments,
  isolatedReading,
} from "../whatif-voice.js";
import { ensureTiming, WHISPER_MODEL } from "../voicetiming.js";
import { readTimingWords } from "../voicefile.js";
import { log } from "../job.js";

// A repeated or added word can receive a perfect subsequence score.
// Put these audible errors ahead of small spelling differences.
const urgency = (t) => t.match - (t.overrun ? 0.31 : 0);
export function pickupPlan(turns) {
  const limit = Math.max(5, Math.ceil(turns.length * 0.16));
  const flags = turns
    .flatMap((t, index) => (t.retry ? [index] : []))
    .sort((a, b) => urgency(turns[a]) - urgency(turns[b]))
    .slice(0, limit);
  // Each batch contains all flagged lines once per variant.
  const plan = [];
  for (let variant = 1; variant <= 4; variant++)
    for (const index of flags) {
      const turn = turns[index];
      const difficult =
        turn.overrun ||
        turn.match < 0.83 ||
        turn.text.trim().split(/\s+/).length <= 3;
      if (variant <= 3 || difficult) plan.push({ index, variant });
    }
  return plan;
}
async function audition(job, take, language) {
  const file = path.join(VOICE_UPLOADS, path.basename(take.audio));
  const tag = language === "en" ? ".solo-1-" : `.solo-1-${language}-`;
  const target = file + tag + path.basename(WHISPER_MODEL) + ".json";
  if (!fs.existsSync(target)) {
    const partial = target + "." + randomUUID() + ".tmp";
    try {
      await run(
        job,
        PYTHON,
        [
          "scripts/whatif-audition.py",
          file,
          partial,
          WHISPER_MODEL,
          "--language",
          language,
        ],
        (line) => {
          if (line.startsWith("What If")) log(job, line);
        },
      );
      fs.renameSync(partial, target);
    } finally {
      fs.rmSync(partial, { force: true });
    }
  }
  const heard = JSON.parse(fs.readFileSync(target, "utf8"));
  if (heard.length !== take.turns.length)
    throw Error("Incomplete What If audition");
  return take.turns.map((turn, i) => isolatedReading(turn, heard[i], language));
}

// Short interjections, attributions and punchlines are easy to lose
// when Whisper spans both speakers. Reuse the cached take and check it
// unprompted. The isolated read never supplies global word timestamps.
export function shortReadings(turns) {
  return turns.flatMap((t, index) => {
    const tokens = t.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
    return !t.retry &&
      tokens.length &&
      tokens.length <= 3 &&
      t.end - t.start < 5
      ? [{ index, variant: 0 }]
      : [];
  });
}
export function choosePickups(original, plan, heard, language = "en") {
  const rank = (t) =>
    t.usable === false || t.overrun
      ? -1
      : t.match - (t.retry ? 0.04 : 0) + 0.084 * (t.confidence ?? 0);
  const best = original.map(rank);
  const winners = new Map();
  for (const [i, turn] of heard.entries()) {
    const { index, variant } = plan[i];
    // A spelling change on one vowel can easily beat a correctly
    // pronounced name in a dub. Keep the first reading on marginal
    // differences unless the isolated correction matches every word.
    if (
      language !== "en" &&
      turn.match < 1 &&
      turn.match < original[index].match + 0.065
    )
      continue;
    const points = rank(turn);
    if (points > best[index]) {
      winners.set(index, { index, variant });
      best[index] = points;
    }
  }
  return [...winners.values()];
}

// A second whole-film listen catches a pronoun or verb masked by nearby
// takes, and a new error that appeared when a reply was replaced.
export function finalPickups(turns) {
  const indices = turns
    .flatMap((t, i) =>
      t.retry && t.text.trim().split(/\s+/).length >= 2 ? [i] : [],
    )
    .sort((a, b) => urgency(turns[a]) - urgency(turns[b]))
    .slice(0, Math.max(2, Math.ceil(turns.length * 0.047)));
  return [5, 6, 7].flatMap((variant) =>
    indices.map((index) => ({ index, variant })),
  );
}

// The final edit may expose an extra syllable that only the recognizer's
// new window can hear. Limit this last check to previously untested lines.
export function extraPickups(turns, candidates, language = "en") {
  // Later translated takes can mask the first word of a neighbouring
  // reply. Check it in isolation if the first pass never heard it alone.
  const dub = language !== "en";
  const tested = new Set(
    candidates
      .filter((c) => !dub || c.variant === 0 || c.selected)
      .map((c) => c.turn),
  );
  const excess = turns
    .flatMap((t, index) =>
      (t.overrun || (dub && t.lostStart)) && t.retry && !tested.has(index + 1)
        ? [index]
        : [],
    )
    .slice(0, Math.min(4, Math.ceil(turns.length * (dub ? 0.06 : 0.025))));
  return [0, 1, 2, 4].flatMap((variant) =>
    excess.map((index) => ({ index, variant })),
  );
}

// Whole-file recognition can skip a perfectly audible sentence when an
// edit shifts the recognizer's chunk boundary. Recover word times only
// from an exact prior read of the SAME samples. No transcript borrowing
// from a different performance or inferred words in a silent interval.
function readTurn(audio, turn) {
  const wav = path.join(VOICE_UPLOADS, path.basename(audio));
  const fd = fs.openSync(wav, "r");
  try {
    const header = Buffer.alloc(44);
    if (
      fs.readSync(fd, header, 0, 44, 0) !== 44 ||
      header.toString("ascii", 0, 4) !== "RIFF" ||
      header.toString("ascii", 8, 16) !== "WAVEfmt " ||
      header.readUInt16LE(20) !== 1 ||
      header.readUInt16LE(22) !== 1 ||
      header.readUInt16LE(34) !== 16 ||
      header.toString("ascii", 36, 40) !== "data"
    )
      return;
    const sr = header.readUInt32LE(24);
    const start = Math.round(turn.start * sr),
      end = Math.round(turn.end * sr);
    if (sr !== 24000 || end <= start || end - start > sr * 120) return;
    const samples = Buffer.alloc((end - start) * 2);
    if (
      fs.readSync(fd, samples, 0, samples.length, 44 + start * 2) ===
      samples.length
    )
      return samples;
  } finally {
    fs.closeSync(fd);
  }
}
export function recoverWordTimes(current, history, read = readTurn) {
  const recovered = [];
  for (const [i, turn] of current.turns.entries()) {
    if (turn.match >= 0.8 || turn.end <= turn.start) continue;
    for (const prev of history) {
      const t = prev.turns[i];
      if (
        !t ||
        t.text !== turn.text ||
        t.role !== turn.role ||
        t.passage !== turn.passage ||
        t.match !== 1 ||
        t.retry ||
        !t.words.length ||
        Math.abs(t.end - t.start - (turn.end - turn.start)) > 0.00001
      )
        continue;
      const before = read(prev.result.audio, t),
        now = read(current.result.audio, turn);
      if (!before?.length || !now || !before.equals(now)) continue;
      const shift = (x) =>
        Math.max(turn.start, Math.min(turn.end, x + turn.start - t.start));
      current.turns[i] = {
        ...turn,
        heard: t.heard,
        match: t.match,
        retry: false,
        overrun: false,
        extra: undefined,
        lostStart: undefined,
        alignment: "identical-take",
        words: t.words.map((w) => ({
          ...w,
          start: shift(w.start),
          end: shift(w.end),
        })),
      };
      recovered.push(i + 1);
      break;
    }
  }
  return recovered;
}

// Keep the natural gaps in the take log as editing space. Never shorten an
// utterance to match its predicted duration, including on translated boards.
export async function selectPerformance(
  job,
  dir,
  lines,
  take,
  record,
  language = "en",
) {
  const english = language === "en";
  const canCompare = english || !WHISPER_MODEL.endsWith(".en");
  const listen = async (plan) =>
    audition(job, await record(plan, true), language);
  async function review(result, script = lines) {
    const timing = await ensureTiming(
      result.audio,
      script.join("\n\n"),
      job,
      (line) => log(job, line),
    );
    const words = readTimingWords(path.join(VOICE_UPLOADS, timing));
    const turns = reviewTurns(result.turns, words, language);
    return { result: { ...result, timing }, turns };
  }
  let chosen = await review(take);
  const previous = [];
  const short = canCompare ? shortReadings(chosen.turns) : [];
  if (short.length) {
    const direct = await listen(short);
    for (const [i, { index }] of short.entries()) {
      const isolated = direct[i];
      if (!isolated.overrun) continue;
      chosen.turns[index] = {
        ...chosen.turns[index],
        overrun: true,
        extra: isolated.heard,
        retry: true,
      };
    }
  }
  const plan = canCompare ? pickupPlan(chosen.turns) : [];
  let winners = [];
  if (plan.length) {
    const flagged = [...new Set(plan.map((v) => v.index + 1))];
    log(job, "What If · checking alternate readings for " + flagged.join(", "));
    const originals = flagged.map((v) => ({ index: v - 1, variant: 0 }));
    const heard = await listen([...plan, ...originals]);
    const base = chosen.turns.slice();
    for (const [i, { index }] of originals.entries())
      base[index] = heard[plan.length + i];
    winners = choosePickups(base, plan, heard.slice(0, plan.length), language);
    const candidates = [...plan, ...originals].map(({ index, variant }, i) => ({
      turn: index + 1,
      variant,
      heard: heard[i].heard,
      match: heard[i].match,
      confidence: heard[i].confidence,
      usable: heard[i].usable,
      overrun: heard[i].overrun,
      retry: heard[i].retry,
      selected:
        (winners.find((w) => w.index === index)?.variant ?? 0) === variant,
    }));
    if (winners.length) {
      previous.push(chosen);
      chosen = await review(await record(winners));
    }
    const next = finalPickups(chosen.turns);
    if (next.length) {
      const flagged = [...new Set(next.map((v) => v.index))];
      log(
        job,
        "What If · checking remaining lines " +
          flagged.map((n) => n + 1).join(", "),
      );
      const variants = await listen(next);
      // Compare like with like. A second-pass recording must beat
      // the isolated reading it replaces, including edge confidence.
      const incumbent = chosen.turns.slice();
      for (const row of candidates)
        if (row.selected)
          incumbent[row.turn - 1] = {
            ...incumbent[row.turn - 1],
            ...row,
            // A line that passes in isolation but loses its subject in
            // context gives a comparably clear alternate a chance.
            retry: row.retry || chosen.turns[row.turn - 1].match < 0.83,
          };
      const improved = choosePickups(
        incumbent,
        next,
        variants,
        language,
      ).filter(({ index, variant }) => {
        const idx = next.findIndex(
          (p) => p.index === index && p.variant === variant,
        );
        return (
          variants[idx].match > incumbent[index].match ||
          variants[idx].match >= 0.99
        );
      });
      for (const [i, { index, variant }] of next.entries()) {
        const { heard, match, confidence, usable, overrun, retry } =
          variants[i];
        candidates.push({
          turn: index + 1,
          variant,
          heard,
          match,
          confidence,
          usable,
          overrun,
          retry,
        });
      }
      if (improved.length) {
        winners = winners
          .filter((p) => !improved.some((v) => v.index === p.index))
          .concat(improved);
        previous.push(chosen);
        chosen = await review(await record(winners));
      }
      for (const row of candidates)
        row.selected =
          (winners.find((p) => p.index === row.turn - 1)?.variant ?? 0) ===
          row.variant;
    }
    const extra = extraPickups(chosen.turns, candidates, language);
    if (extra.length) {
      const flags = extra.filter((p) => !p.variant);
      log(
        job,
        "What If · checking the edges of turns " +
          flags.map((p) => p.index + 1).join(", "),
      );
      const isolated = await listen(extra);
      const incumbent = chosen.turns.slice();
      for (const [i, p] of flags.entries()) incumbent[p.index] = isolated[i];
      // Only change the mix when a clean reading beats an independently
      // confirmed error. Do not trust spill from a neighbouring sentence.
      const picks = choosePickups(incumbent, extra, isolated, language).filter(
        ({ index, variant }) => {
          const at = extra.findIndex(
            (p) => p.index === index && p.variant === variant,
          );
          return variant && incumbent[index].retry && isolated[at].match === 1;
        },
      );
      if (picks.length) {
        previous.push(chosen);
        winners.push(...picks);
        chosen = await review(await record(winners));
        for (const c of candidates)
          if (picks.some((p) => p.index === c.turn - 1)) c.selected = false;
      }
      for (const [i, { index, variant }] of extra.entries()) {
        const { heard, match, confidence, usable, overrun, retry } =
          isolated[i];
        candidates.push({
          turn: index + 1,
          variant,
          heard,
          match,
          confidence,
          usable,
          overrun,
          retry,
          selected:
            (winners.find((w) => w.index === index)?.variant ?? 0) === variant,
        });
      }
    }
    fs.writeFileSync(
      path.join(dir, "whatif-auditions.json"),
      JSON.stringify(candidates, null, 2),
    );
  }
  const recovered = recoverWordTimes(chosen, previous);
  if (recovered.length)
    log(
      job,
      "What If · recovered word timing from byte-identical takes " +
        recovered.join(", "),
    );
  const report = chosen.turns.map(({ words, ...t }, index) => ({
    ...t,
    variant: winners.find((w) => w.index === index)?.variant ?? 0,
  }));
  fs.writeFileSync(
    path.join(dir, "whatif-voice.json"),
    JSON.stringify(report, null, 2),
  );
  const warnings = report.flatMap((t, i) => (t.retry ? [i + 1] : []));
  if (warnings.length) {
    const note =
      "What If · check pronunciation against the recording in turns " +
      warnings.join(", ");
    job.warnings = [...(job.warnings || []), note];
    log(job, note);
  }
  const missing = chosen.turns.find(
    (t) =>
      t.end <= t.start ||
      (!t.words.length && english && t.text.split(/\s+/).length > 4),
  );
  if (missing)
    throw Error(
      "What If · check missing speech in passage " +
        (missing.passage + 1) +
        ": " +
        missing.text,
    );
  return {
    take: chosen.result,
    segments: directedSegments(lines, chosen.turns),
  };
}
