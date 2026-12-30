import { directionNote } from "./guides.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { readBoardJSON } from "../board/artwork-repair.js";
import { quotes } from "../../shared/toontales.ts";

// One cast and one set of commissions across the whole life. Detailed
// blocking has its own reply budget so the ending gets the same attention
// as the cold open. Chapter outlines are optional for pasted narrations.
export function reelsOf(lines, chapters = []) {
  const marks = new Set(chapters.map((c) => c.at));
  const batches = [];
  for (let a = 0; a < lines.length;) {
    let b = Math.min(lines.length, a + 16);
    if (b < lines.length) {
      for (let j = b; j >= a + 7; j--) if (marks.has(j)) { b = j; break; }
    }
    batches.push([a, b]);
    a = b;
  }
  return batches;
}

async function planned(prompt, kind, read, say, task) {
  const cache = artworkCheckpoint("lifearc-" + kind, [prompt]);
  let raw = cache.read()?.answer, fix = "";
  for (let attempt = 1; ; attempt++) {
    throwIfStopped(task);
    raw ??= await say(prompt + fix);
    try {
      const answer = typeof raw === "string" ? readBoardJSON(raw) : raw;
      const value = read(answer);
      cache.save({ answer });
      return value;
    } catch (e) {
      recordCheck(task, "storyboard", attempt >= 4 ? "fail" : "retry", { reason: e.message, attempt });
      if (attempt >= 4) throw e;
      fix = "\nCorrect this answer and return complete JSON. " + e.message + "\n" + JSON.stringify(raw).slice(0, 42000);
      raw = undefined;
    }
  }
}

export async function planLife({ lines, chapters, prompt, direction, readFilm, say, task, stage }) {
  const design = await planned(prompt + [
    "\nFIRST PASS. Return only title, motif, cast, sets and props for the full script above.",
    "Omit paragraphs in this pass. Separate directors will stage sections using these exact designs.",
    "Provide a model for each plot-critical mechanism or transformation. Specify its operation and any permanent changes.",
    "Use at most 12 locations. Give identities through the years distinct ids. Include all speaking parts.",
  ].join("\n"), "design", (d) => {
    const first = Object.keys(d.sets ?? {})[0];
    if (!first || Object.keys(d.sets).length > 12) throw Error("Design one to twelve locations.");
    readFilm({ ...d, paragraphs: [{ set: first, beat: "Design check" }] }, ["Design"], true);
    const { title, motif, cast, sets, props } = d;
    return { title, motif, cast, sets, props };
  }, say, task);

  const batches = reelsOf(lines, chapters), paragraphs = [];
  for (const [i, [a, b]] of batches.entries()) {
    stage("Planning continuity · " + (i + 1) + "/" + batches.length);
    const request = [
      "Plan a section of the same original animated film. The following are locked film designs and narration.",
      JSON.stringify(design) + directionNote(direction, "continuity, locations, objects and camera"),
      lines.map((l, j) => (j + 1) + ". " + l).join("\n"),
      "The previous section ends like this " + JSON.stringify(paragraphs.slice(-3)),
      "Chapter suggestions " + JSON.stringify(chapters?.map(({ at, title }) => ({ paragraph: at + 1, title })) ?? []),
      "Give only paragraphs " + (a + 1) + " through " + b + " inclusive, in order. Exactly " + (b - a) + " entries.",
      prompt.slice(prompt.indexOf("## Continuity"), prompt.indexOf("## Practical effects")),
      "Keep ids exactly as in the designs. Use reset true for an age change or time jump in the same place.",
      "Show how the decisive physical action happens and preserve the exact state of each model. Installed machines remain in their set. Keep a performance together for two to four paragraphs before the next scene.",
      "Match says to these quoted lines in order " + JSON.stringify(lines.slice(a, b).map((l, i) => ({ paragraph: a + i + 1, quotes: quotes(l) }))),
      'JSON only {"paragraphs":[{"set":"one_set_id","time":"day","says":[],"score":"mystery","beat":"action and handoff"}]}. No cast, set or prop definitions.',
    ].join("\n");
    const part = await planned(request, "continuity", (d) => {
      readFilm({ ...design, paragraphs: d.paragraphs }, lines.slice(a, b), true);
      return d.paragraphs;
    }, say, task);
    paragraphs.push(...part);
  }
  return readFilm({ ...design, paragraphs }, lines, true);
}

// The staging writer needs the full plot and local blocking. Include
// detailed directions for adjacent scenes, and the spoken words elsewhere.
export function synopsis(sheet, lines, scene) {
  return sheet.map((s, i) => {
    const nearby = i >= scene[0] - 3 && i <= scene.at(-1) + 3;
    const detail = sheet.length > 32 && !nearby ? lines[i] : s.beat;
    return (i + 1) + ". [" + s.set + "]" + (s.chapter ? " Chapter: " + s.chapter : "") + " " + detail;
  }).join(" ");
}
