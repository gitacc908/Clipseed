import { part, clean, timecode, unique, countWords } from './io.js';
import { round } from '../../../ui/long-form/model.js';

// Chapter times shown in the description are whole seconds. Check the final length
// after rounding and merge short sections. The media edit itself is untouched.
export function chaptersFor(s, analysis) {
  const duration = Math.floor(s.duration);
  let marks = [];
  for (const c of s.chapters) {
    if (c.duration <= 0) continue;
    const at = marks.length ? Math.floor(c.start) : 0;
    if (marks.length && (at - marks.at(-1).at < 10 || duration - at < 10)) continue;
    marks.push({ at, name: clean(c.name, 100) || c.obstacle });
  }
  if (marks.length >= 3 && duration - marks.at(-1).at >= 10) return { source: 'edit', marks };
  marks = [];
  // A one-clip import still has usable sections if there is timed dialogue.
  if (analysis.sections?.valid) {
    for (const section of analysis.sections.chapters) {
      const at = Math.floor(section.start);
      if ((marks.length && at - marks.at(-1).at < 10) || duration - at < 10) continue;
      const near = analysis.cues.find(([a, , t]) => a >= at && a < at + 10 && !/^\[/.test(t));
      const words = near?.[2].replace(/[.,!?…]+$/, '').split(/\s+/) || [];
      const name =
        at === 0 ? 'The challenge' : words.length > 1 ? words.slice(0, 6).join(' ') : section.draft_title;
      marks.push({ at, name: clean(name, 90) });
    }
  }
  if (marks.length >= 3 && marks[0].at === 0) return { source: 'speech', marks };
  return { source: 'none', marks: [] };
}
export const chapterText = (marks) => marks.map((c) => timecode(c.at) + ' ' + c.name).join('\n');

const introLine = (text) =>
  /^(and|but|so|it|this|that|he|she|they|there|oh|yes|no|then|again|those|remember|same car|same truck|did it|did that|do you think that|we're back|the other)\b/i.test(
    text,
  );
const action =
  /\b(jump|brake|stop|catch|touch|contact|bounce|turn|roll|fly|roof|hit|crash|stuck|van|car|truck|bus|wheel|pigeon|wall|land|bumper|finish|save|win)\w*\b/gi;
const result =
  /\b(through|cleared|made|wins|lead|wins|stuck|beats?|stopped|landed|parked|lost|cost|did it|meters|comes down|failed|score|rolls?|second|first|out)\b/i;
const twist =
  /\b(but|oh|instead|except|because|turns out|wait|actually|what|look|wrong|again|problem|unfortunately|still|yet)\b/i;
function overlap(a, b) {
  return (
    Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start)) /
    Math.min(a.end - a.start, b.end - b.start)
  );
}
// When spoken dialogue is cut to a real bowling clock, keep that clock
// intact. Never trim a short on the reaction just before the points settle.
function bowlingHighlights(s, cues) {
  const rows = [];
  for (const c of s.chapters) {
    const throws = c.events.filter((e) => !e.replay && e.facts?.bowling);
    for (const [i, first] of throws.entries())
      for (const count of [2, 3]) {
        const group = throws.slice(i, i + count);
        if (group.length !== count) continue;
        const last = group.at(-1);
        const start = first.start,
          end = last.end;
        if (end - start < 20 || end - start > 55) continue;
        const lines = cues.filter(([a, b, t]) => b > start && a < end && !/^\[/.test(t));
        if (!lines.length || lines[0][0] < start || lines[0][0] > start + 1.3 || lines.at(-1)[1] > end)
          continue;
        // Subtitle wrapping can split a setup. Use the whole opening thought.
        const setup = lines
          .filter(([a]) => a < first.at)
          .map(([, , t]) => t)
          .join(' ');
        const close = lines
          .filter(([a]) => a >= last.show)
          .map(([, , t]) => t)
          .join(' ');
        if (!setup || !close || !/[.!?…]["’”]?$/.test(close)) continue;
        const target = first.facts.bowling;
        const subject =
          /\b(pianos?|chairs?|fridges?|refrigerators?|barrels?|drums?|toilets?|pins?|bowling)\b/i.test(setup);
        const startsHere = first === throws[0] && first.start - c.start < 0.25;
        const stake = /\b(pick|bet|wins?|need|can|if|strike|chance)\b/i.test(setup);
        const change = Math.abs(last.facts.bowling.points - target.points);
        const overlay = {
          pianos: 'TEN PIANOS',
          chairs: 'TEN ARMCHAIRS',
          drums: 'TEN BARRELS',
          fridges: 'TEN FRIDGES',
          oil: 'TEN OIL DRUMS',
          toilets: 'TEN TOILETS',
        }[target.pins];
        rows.push({
          start,
          end,
          chapter: c.name,
          first: setup,
          last: close,
          source: 'transcript',
          overlay,
          reason: 'Complete throws on the same rack, from the setup through the last score.',
          weight:
            36 +
            Number(subject) * 8 +
            Number(stake) * 3 +
            Number(startsHere) * 5 +
            Number(target.pins === 'pianos') * 6 +
            Number(last.facts.bowling.points === 10) * 4 +
            Number(target.points < 10 && last.facts.bowling.points === 10 && /strike/i.test(setup)) * 7 +
            Math.min(4, change) -
            Number(introLine(setup)) * 5 -
            Number(count === 3),
        });
      }
  }
  return rows;
}

export function highlights(s, cues) {
  const rows = s.bowling && cues.length ? bowlingHighlights(s, cues) : [];
  if (!cues.length) {
    for (const c of s.chapters) {
      if (c.duration < 20) continue;
      const passes = c.events.filter((e) => e.facts && !e.replay);
      if (passes.length) {
        // Keep complete passes together. A miss followed by a clean pass is a
        // stronger self-contained clip than a fixed window through a replay.
        let havePair = false;
        for (const [i, run] of passes.entries()) {
          const next = passes[i + 1];
          if (!next) continue;
          const start = run.start,
            end = passes[i + 2]?.start ?? c.end;
          if (end - start > 55 || end - start < 20) continue;
          const a = run.facts,
            b = next.facts;
          if (a.bowling || b.bowling) {
            if (!a.bowling || !b.bowling) continue;
            const rack = a.bowling.name.toLowerCase();
            const gap = Math.abs(a.bowling.points - b.bowling.points);
            rows.push({
              start,
              end,
              first: a.car + ' or ' + b.car + '? Ten ' + rack + ' on the line.',
              last: b.car + ' · ' + b.result,
              chapter: c.name,
              source: 'telemetry',
              attempts: [run, next].map((e) => ({
                start: e.start,
                end: e.end,
                show: e.show,
                vehicle: e.facts.car,
                entry: e.facts.entry,
                result: e.facts.result,
              })),
              overlay: 'TEN PINS',
              reason: 'Same targets, two different vehicles.',
              weight: 4 + gap + Number(b.bowling.points === 10) * 4,
            });
            havePair = true;
            continue;
          }
          const passed = (x) => /^(CLEARED |THROUGH THE WALL)/.test(x.result);
          const reversal = passed(a) !== passed(b);
          const cars = a.car === b.car ? a.car : a.car + ' and ' + b.car;
          const bus = b.buses ? b.buses + (b.buses === 1 ? ' bus' : ' buses') : 'the block wall';
          const first =
            cars +
            ' against ' +
            bus +
            '. Two approaches, ' +
            a.entry +
            ' and ' +
            b.entry +
            ' kilometers per hour.';
          const overlay = b.buses ? (b.buses === 1 ? 'ONE BUS' : b.buses + ' BUSES') : 'THROUGH CONCRETE?';
          rows.push({
            start,
            end,
            first,
            last: b.car + ' · ' + b.result,
            chapter: c.name,
            source: 'telemetry',
            // Preserve the real cut boundaries for the portrait scoreboard.
            // A replay between attempts is part of the preceding attempt.
            attempts: [run, next].map((e) => ({
              start: e.start,
              end: e.end,
              show: e.show,
              vehicle: e.facts.car,
              entry: e.facts.entry,
              result: e.facts.result,
            })),
            overlay,
            reason: reversal
              ? 'Two full attempts with different results.'
              : 'Two full attempts with measured approach speeds.',
            weight: 3 + (reversal ? 6 : 0) + Number(passed(b)) * 2 + b.buses + (a.car === b.car ? 1 : 0),
          });
          havePair = true;
        }
        if (havePair) continue;
      }
      const length = Math.min(40, c.duration);
      const moment = c.events.find((e) => e.event)?.at ?? c.start + c.duration * 0.5;
      const start = part(moment - length * 0.44, c.start, c.end - length);
      rows.push({
        start: round(start),
        end: round(start + length),
        first: c.name,
        last: 'Check the landing in the preview.',
        chapter: c.name,
        reason: 'Chapter action window. Check the start and ending by ear.',
        weight: 1,
        source: 'timeline',
      });
    }
  }
  const useDialogue = !rows.length;
  for (let i = 0; useDialogue && i < cues.length; i++) {
    const [a, , first] = cues[i];
    if (/^\[|^[a-z]/.test(first) || introLine(first) || countWords(first) < 3) continue;
    if (i && !/[.!?…\]]["’”]?$/.test(cues[i - 1][2]) && a - cues[i - 1][1] < 0.55) continue;
    const section = s.chapters.find((c) => c.start <= a && c.end > a);
    const anchored =
      /\b(car|truck|van|supercar|hatchback|wheel|pigeon|ramp|bus|driver|lead|round|cars|challenge|pick|final)\b/i.test(
        first,
      );
    let text = '';
    for (let j = i; j < Math.min(cues.length, i + 55); j++) {
      const [, end, line] = cues[j],
        span = end - a;
      if (span > 54.9 || (section && end > section.end)) break;
      if (
        j > i &&
        span > 15 &&
        /^(time for|here comes|let's start|now the|one car left|the supercar gets|we start|here's the|moving on|next up|new round)/i.test(
          line,
        )
      )
        break;
      text += ' ' + line;
      if (span < 19.8 || !/[.!?]["’”]?$/.test(line) || /^\[/.test(line) || countWords(line) < 2) continue;
      const before = i ? cues[i - 1][1] : 0;
      const start = round(Math.max(before, a - 0.16, section?.start || 0));
      const to = round(Math.min(end + 0.23, section?.end ?? s.duration, cues[j + 1]?.[0] ?? s.duration));
      if (to - start < 20 || to - start > 55) continue;
      const turn = twist.test(text.slice(first.length + 1));
      const payoff = result.test(text.slice(Math.floor(text.length * 0.5)));
      const subject = (first.match(action) || []).length > 0;
      if (!turn && !payoff) continue;
      const chapter = s.chapters.find((c) => c.start <= a && c.end > a)?.name;
      const endsAtTurn =
        /^(time for|here comes|now the|one car left|the supercar gets|what do we try|here's the|next up|moving on)/i.test(
          cues[j + 1]?.[2],
        );
      // A conditional opening often sets the stakes for an otherwise contextless payoff.
      const stakes =
        /\b(if|has to|must|last (?:attempt|run|chance)|one \w+ left|to win|needs? to|winner)\b/i.test(first);
      const weight =
        Number(stakes) * 7 +
        Number(anchored) * 6 +
        Number(endsAtTurn) * 4 +
        Number(turn) * 3 +
        Number(payoff) * 4 +
        Number(subject) * 3 +
        Math.min(4, (text.match(action) || []).length * 0.45) +
        Number(result.test(line)) * 2 +
        Number(first.includes('?')) -
        Math.abs(span - 33) / 13 -
        Number(/[?]$/.test(line));
      const opener = /[.!?…]$/.test(first) ? first : [first, cues[i + 1]?.[2]].join(' ').trim();
      rows.push({
        start,
        end: to,
        chapter,
        first: opener,
        last: line,
        source: 'transcript',
        weight,
        reason: payoff ? 'Setup and a result in the same cut.' : 'A setup and a reversal in the dialogue.',
      });
    }
  }
  rows.sort((a, b) => b.weight - a.weight || a.start - b.start);
  const picked = [];
  for (const row of rows) {
    if (picked.some((p) => overlap(p, row) > 0.12)) continue;
    const { weight, ...clip } = row;
    picked.push({
      ...clip,
      framing: 'Keep the full track in view. Place the opening line and captions in separate vertical bands.',
    });
    if (picked.length === 5) break;
  }
  return picked;
}

export function feedback(retention, s) {
  if (!retention) return;
  const cliffs = retention.cliffs.map((c) => {
    const section = s.chapters.find((b) => b.start <= c.at_seconds && b.end > c.at_seconds);
    return { at: c.at_seconds, lost: c.lost, text: c.words, chapter: section?.name || '' };
  });
  const loss = retention.after30 == null ? null : round(retention.start - retention.after30);
  const biggest = [...cliffs].sort((a, b) => b.lost - a.lost)[0];
  let change = 'Test two different promises in the title and thumbnail. This curve has no single large drop.';
  if (loss != null && loss >= 25)
    change =
      'Lead with the jump or impact and move the rule explanation after it. Compare the first 30 seconds on the next release.';
  else if (biggest)
    change =
      'Review the sequence around ' +
      timecode(biggest.at) +
      ' in ' +
      biggest.chapter +
      '. Test showing the action earlier in the next cut.';
  return { ...retention, cliffs, loss, change };
}

export function descriptionText(creative, chapters) {
  const [lead, ...rest] = creative.description.trim().split(/\n\s*\n/);
  const parts = [lead, chapterText(chapters.marks), rest.join('\n\n'), '#BeamNGdrive #BeamNG'];
  const words = (s) => unique(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  const visible = words(creative.variants[0].title + ' ' + lead.split('\n').slice(0, 2).join(' '));
  const searches = creative.queries.map((query) => ({
    query,
    missing: words(query).filter((t) => !visible.includes(t)),
  }));
  return { text: parts.filter(Boolean).join('\n\n'), searches };
}
