import path from 'node:path';
import { assert, read } from '../store.js';
import { complete, folder } from './io.js';

// Record the decision YouTube actually reported. A missing decision or a tie
// must never turn into a recommendation merely because a score is higher.
export function saveTest(w, id, body) {
  const { job, report } = complete(w, id);
  assert(
    report.source && report.mode !== 'short' && report.creative?.variants?.length === 3,
    'Select a finished long-form kit for this test.',
  );
  const { revision, outcome, kind } = body;
  assert(
    revision === (job.experiment?.revision || 0),
    'The test changed in another window. Reopen the kit.',
    409,
  );
  assert(['pair', 'title', 'thumbnail'].includes(kind), 'Select what was tested.');
  assert(
    ['A', 'B', 'C', 'same', 'inconclusive', ''].includes(outcome),
    'Choose the result from YouTube Studio.',
  );
  job.experiment = { kind, outcome, revision: revision + 1, updated: Date.now() };
  w.save();
  return job.experiment;
}

export function previousTests(w) {
  const rows = w.state.jobs
    .filter((j) => j.kind === 'youtube' && j.status === 'done' && j.experiment?.outcome)
    .sort((a, b) => b.experiment.updated - a.experiment.updated);
  const seen = new Set(),
    samples = [];
  for (const j of rows) {
    const report = read(path.join(folder(w, j.id), 'report.json'));
    if (!report?.source || seen.has(report.source)) continue;
    seen.add(report.source);
    const { kind, outcome } = j.experiment;
    const winner = report.creative?.variants['ABC'.indexOf(outcome)];
    if (winner) {
      samples.push({
        kind,
        outcome: 'winner',
        ...(kind !== 'thumbnail' ? { title: winner.title } : {}),
        ...(kind !== 'title' ? { coverWords: winner.thumb } : {}),
      });
    } else samples.push({ kind, outcome });
    if (samples.length === 5) break;
  }
  return samples;
}
