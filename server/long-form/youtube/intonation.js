import fs from 'node:fs';
import path from 'node:path';
import { throwIfStopped } from '../../operation.js';
import { python, writeJSON } from './io.js';
import { rate } from './takes.js';

// Fail before ordering a single voice if the local pitch engine is missing.
export async function checkEngine(ctx) {
  try {
    await python(ctx.task, 'intonation.py', ctx.dir, ['--check']);
  } catch (error) {
    throwIfStopped(ctx.task);
    throw Error(
      'Word intonation needs the updated Clipseed Python packages (praat-parselmouth). No speech was ordered.',
      { cause: error },
    );
  }
}

export async function shapeWords(ctx, plan, notes) {
  if (!plan.length) return;
  ctx.checkpoint('Shaping the selected words');
  const file = path.join(ctx.dir, 'word-cues.json');
  try {
    writeJSON(file, { rate, lines: plan });
    const result = await python(ctx.task, 'intonation.py', ctx.dir);
    for (const { line, words } of result.skipped) {
      const where = words.map((i) => i + 1).join(', ');
      notes.push(
        'Line ' + line + ' kept its original pitch at word ' + where + '. No stable vowel was found.',
      );
    }
  } finally {
    fs.rmSync(file, { force: true });
  }
}

export function wordWindow(beat, words, offset, size, notes) {
  const choices = [];
  for (const cue of beat.acting?.words || []) {
    const word = words[cue.at];
    const from = word && Math.max(0, Math.round(word.start * rate));
    const to = word && Math.min(size, Math.round(word.end * rate));
    if (!word || to - from < 0.03 * rate) {
      notes.push(
        'Line ' +
          beat.number +
          ' kept its original pitch at word ' +
          (cue.at + 1) +
          '. Check the word timing.',
      );
      continue;
    }
    choices.push({ ...cue, from, to });
  }
  if (choices.length) return { number: beat.number, offset, size, choices };
}
