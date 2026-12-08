// Run log: one line per check a production goes through (the stage, the verdict and the reason), appended to
// renders/.runs/<day>.jsonl. A writer's rejections and retries otherwise live only in its task's in-memory log, so
// nothing could say which checks cause the rework. `node scripts/runlog.mjs` counts them per style and stage.
import fs from "node:fs";
import path from "node:path";
import * as config from "./config.js";

/** Outcomes: pass; note (kept, nothing blocked); retry (rejected, trying again); flag (published with this objection); fail (gave up). */
export const OUTCOMES = ["pass", "note", "retry", "flag", "fail"];

// `node --test` marks its test processes: a test records only into a folder it names, never into the user's log.
const folder = () => process.env.STUDIO_RUNLOG || (process.env.NODE_TEST_CONTEXT ? "" : path.join(config.RENDERS, ".runs"));
export const runlogDir = folder;
const clip = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
};
const day = (time) => new Date(time).toISOString().slice(0, 10);
let warned = false;

/**
 * Record one check. owner is the writer task or the render job it belongs to; a render started by a production is
 * filed under that production. details: reason, cause (a short tag such as "rules" or "drawing"), attempt (from 1),
 * passage (from 1), ms, model.
 * An owner without an id (a bare task in a unit test) is skipped, and a write error never stops a production.
 */
export function recordCheck(owner, stage, outcome, details = {}) {
  const dir = folder();
  if (!dir || dir === "off" || !owner?.id || !OUTCOMES.includes(outcome)) return;
  const isJob = owner.finished instanceof Promise; // server/job.js
  const now = Date.now();
  const row = {
    at: new Date(now).toISOString(),
    run: String(isJob ? owner.owner || owner.id : owner.id),
    job: isJob ? String(owner.id) : undefined,
    style: owner.params?.theme ?? owner.previewContext?.theme ?? owner.request?.theme,
    stage: clip(stage, 60),
    outcome,
    attempt: Number.isInteger(details.attempt) ? details.attempt : undefined,
    passage: Number.isInteger(details.passage) ? details.passage : undefined,
    cause: details.cause ? clip(details.cause, 40) : undefined,
    reason: details.reason ? clip(details.reason, 500) : undefined,
    ms: Number.isFinite(details.ms) ? Math.round(details.ms) : undefined,
    model: details.model ? clip(details.model, 60) : undefined
  };
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, day(now) + ".jsonl"), JSON.stringify(row) + "\n");
  } catch (e) {
    if (!warned) console.warn("⚠ Run log not written: " + (e.code || e.message));
    warned = true;
  }
}

/** The checks of the last `days` days, oldest first. An unreadable line is skipped. */
export function readChecks({ days = 14, dir = folder(), now = Date.now() } = {}) {
  const rows = [];
  if (!dir || dir === "off") return rows;
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).sort(); }
  catch (e) { if (e.code === "ENOENT") return rows; throw e; }
  const since = day(now - (Math.max(1, days) - 1) * 864e5);
  for (const file of files) {
    if (file.slice(0, 10) < since) continue;
    for (const line of fs.readFileSync(path.join(dir, file), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { rows.push(JSON.parse(line)); } catch { /* A line cut short by a crash. */ }
    }
  }
  return rows;
}

/**
 * Counts per style and stage: how many productions reached the stage and how often it passed, retried, noted,
 * flagged or failed, with its most frequent reasons. productions counts the distinct runs of the style.
 */
export function summarize(rows) {
  const styles = new Map();
  for (const row of rows) {
    const style = row.style || "unknown";
    if (!styles.has(style)) styles.set(style, { style, runs: new Set(), stages: new Map() });
    const entry = styles.get(style);
    entry.runs.add(row.run);
    if (!entry.stages.has(row.stage))
      entry.stages.set(row.stage, { stage: row.stage, runs: new Set(), pass: 0, note: 0, retry: 0, flag: 0, fail: 0, reasons: new Map(), causes: new Map() });
    const stage = entry.stages.get(row.stage);
    stage.runs.add(row.run);
    stage[row.outcome]++;
    if (row.reason && row.outcome !== "pass") stage.reasons.set(row.reason, (stage.reasons.get(row.reason) ?? 0) + 1);
    // Which check sent it back: reasons are worded differently every time, the cause is one of a few.
    if (row.cause && row.outcome !== "pass") stage.causes.set(row.cause, (stage.causes.get(row.cause) ?? 0) + 1);
  }
  return [...styles.values()].map(({ style, runs, stages }) => ({
    style,
    productions: runs.size,
    stages: [...stages.values()].map(({ runs: reached, reasons, causes, ...counts }) => ({
      ...counts,
      productions: reached.size,
      causes: [...causes].sort((a, b) => b[1] - a[1]).map(([cause, count]) => ({ cause, count })),
      reasons: [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([reason, count]) => ({ reason, count }))
    }))
  })).sort((a, b) => b.productions - a.productions || a.style.localeCompare(b.style));
}
