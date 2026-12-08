#!/usr/bin/env node
// Reads the run log (renders/.runs): how often each check passed, retried, noted, flagged or failed, per style.
//   node scripts/runlog.mjs            the last 14 days
//   node scripts/runlog.mjs 3          the last 3 days
//   node scripts/runlog.mjs --run ID   every check of one production (a writer task id or a render job id), in order
//   node scripts/runlog.mjs --json     the counts as JSON
import { readChecks, runlogDir, summarize } from "../server/runlog.js";

const args = process.argv.slice(2);
const runAt = args.indexOf("--run");
const run = runAt >= 0 ? args[runAt + 1] : null;
const days = Number(args.find((a, i) => /^\d+$/.test(a) && i !== runAt + 1)) || 14;
const rows = readChecks({ days: run ? 90 : days });

if (run) {
  const mine = rows.filter((r) => r.run === run || r.job === run);
  if (!mine.length) console.log(`No checks recorded for ${run} in ${runlogDir()}.`);
  for (const r of mine)
    console.log([r.at.slice(11, 19), r.stage.padEnd(18), r.outcome.padEnd(5), r.attempt ? "#" + r.attempt : "  ",
      r.passage ? "passage " + r.passage : "", r.cause ? "[" + r.cause + "]" : "", r.reason ?? "",
      r.ms ? "(" + Math.round(r.ms / 1000) + " s)" : ""].filter(Boolean).join("  "));
} else if (args.includes("--json")) {
  console.log(JSON.stringify(summarize(rows), null, 2));
} else {
  if (!rows.length) console.log(`No checks recorded in the last ${days} days (${runlogDir()}).`);
  for (const style of summarize(rows)) {
    console.log(`\n${style.style}: ${style.productions} ${style.productions === 1 ? "production" : "productions"}`);
    console.log("  " + "stage".padEnd(20) + ["runs", "pass", "retry", "note", "flag", "fail"].map((h) => h.padStart(6)).join(""));
    for (const s of style.stages) {
      console.log("  " + s.stage.padEnd(20) + [s.productions, s.pass, s.retry, s.note, s.flag, s.fail].map((n) => String(n).padStart(6)).join(""));
      if (s.causes.length) console.log("      by cause: " + s.causes.map(({ cause, count }) => cause + " " + count).join(" · "));
      for (const { reason, count } of s.reasons) console.log("      " + count + "× " + (reason.length > 150 ? reason.slice(0, 149) + "…" : reason));
    }
  }
}
