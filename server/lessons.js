// Lessons from the final frame check. Each rejection that cost a render becomes a short general rule for its style,
// kept in prompts/lessons/<style>.json. The narration writer, the storyboard writer and the table read see these rules,
// so the next reel is planned around a known mistake instead of rediscovering it at the end.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./config.js";

const MAX_LESSONS = 12;
const folder = () => process.env.STUDIO_LESSONS_DIR || path.join(ROOT, "prompts", "lessons");
const fileOf = (style) => path.join(folder(), String(style).replace(/[^\w-]/g, "") + ".json");
// The review is loaded lazily: the narration writer reads lessons, and artwork-review imports half of the server.
const codexReview = async (...args) => (await import("./artwork-review.js")).codexJSON(...args);

export function readLessons(style) {
  try {
    const rows = JSON.parse(fs.readFileSync(fileOf(style), "utf8")).lessons;
    return Array.isArray(rows) ? rows.filter((r) => typeof r?.rule === "string" && r.rule.trim()) : [];
  } catch {
    return [];
  }
}

// Most often seen first, then most recent.
const rank = (a, b) => (b.count ?? 1) - (a.count ?? 1) || String(b.last ?? "").localeCompare(String(a.last ?? ""));

/** Rules for a style. stage "narration" keeps the rules about words no scene of the style can show. */
export function lessonsFor(style, stage) {
  return readLessons(style)
    .filter((r) => !stage || r.stage === stage)
    .sort(rank)
    .map((r) => r.rule);
}

const learnPrompt = [
  "The final frame check of finished reels in this style rejected the passages below. Each rejection gives the spoken passage,",
  "the scene the storyboard gave it and what the check saw. The renderer brief says what the scenes of this style can and cannot",
  "show. Write the general rules that would have prevented these rejections in future reels of this style on other topics: one",
  "instruction of at most 30 words per distinct cause, naming the scene type and what must or must not be on screen or in the words.",
  "Group rejections that share a cause under one rule, prefer a few broad rules to many narrow ones, and leave out topic-specific",
  "numbers, loads, exercises and story details. stage is \"narration\" when no scene in the brief could show the spoken words: write",
  "that rule for the script writer, saying what not to script. Otherwise stage is \"storyboard\": write the rule for the storyboard",
  "writer and ask only for what the brief says a scene can do. When a known rule already covers a group, give its number as same",
  "and no new rule. Each rule must still make sense for a reel about a different exercise or topic in this style; a rejection that",
  "only teaches something about one topic gets rule null. Never ask for more drawn artwork or illustration than the brief allows:",
  "prefer the style's built-in scenes, or a narration rule that keeps the script from promising what no scene shows. Something",
  "no scene can do (a limit of the renderer, such as showing speed) is a narration rule, not null. Give rule null only when the",
  "cause was a fault in one drawing or render that a writer could not foresee (for example a figure facing the wrong way).",
  'Reply {"lessons":[{"covers":[0],"same":null,"stage":"storyboard","rule":"..."}]}; covers lists rejection indices.'
].join(" ");

let queue = Promise.resolve();

/**
 * Distil final-check rejections ({passage, scene, reason}) into this style's rules. brief is the storyboard writer's
 * description of what the style's scenes can show. Calls run one at a time so two reels never overwrite each other's
 * lessons; a failed call leaves the file unchanged. Resolves with the rules touched.
 */
export function learnLessons(style, rejections, { task = {}, review = codexReview, brief = "" } = {}) {
  if (process.env.STUDIO_LESSONS === "off" || !style || !rejections?.length) return Promise.resolve([]);
  const step = queue.then(async () => {
    const known = readLessons(style);
    const data = {
      style,
      rendererBrief: brief,
      known: known.map((r, i) => ({ number: i + 1, stage: r.stage, rule: r.rule })),
      rejections: rejections.map((r, index) => ({ index, ...r }))
    };
    const answer = await review(learnPrompt, data, task);
    const now = new Date().toISOString(), touched = [], fresh = new Set();
    for (const row of Array.isArray(answer?.lessons) ? answer.lessons : []) {
      const covers = Array.isArray(row?.covers) ? row.covers.filter((i) => Number.isInteger(i) && rejections[i]) : [];
      const count = Math.max(1, new Set(covers).size);
      const same = Number.isInteger(row?.same) ? known[row.same - 1] : undefined;
      if (same) {
        same.count = (same.count ?? 1) + count;
        same.last = now;
        touched.push(same.rule);
      } else if (typeof row?.rule === "string" && row.rule.trim() && row.rule.length <= 300) {
        const lesson = { rule: row.rule.trim(), stage: row.stage === "narration" ? "narration" : "storyboard", count, first: now, last: now };
        known.push(lesson);
        fresh.add(lesson);
        touched.push(lesson.rule);
      }
    }
    if (!touched.length) return touched;
    // Over the limit, the rarest and oldest rule goes first; a rule learned just now always stays.
    const kept = [...known];
    while (kept.length > MAX_LESSONS) {
      const old = kept.filter((r) => !fresh.has(r)).sort(rank).pop();
      if (!old) break;
      kept.splice(kept.indexOf(old), 1);
    }
    fs.mkdirSync(folder(), { recursive: true });
    const file = fileOf(style), temp = file + "." + process.pid + ".tmp";
    fs.writeFileSync(temp, JSON.stringify({
      style,
      about: "Rules learned from reels the final frame check rejected. Studio adds and counts them; edit or delete freely.",
      lessons: kept.sort(rank)
    }, null, 2) + "\n");
    fs.renameSync(temp, file);
    return touched;
  });
  queue = step.catch(() => {});
  return step;
}
