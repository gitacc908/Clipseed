// Gym Comic: panels the storyboard asks for that Goro's pack does not have yet. They are added to the pack spec
// (prompts/packs/gymcomic-goro.json) and drawn by the character's asset pipeline, scripts/muapi_pack.py, from the
// master image, so Goro stays on-model. A vision review then checks each new panel and finds Goro's face, which
// lettering must not cover. Accepted panels stay registered, so later reels reuse them. The pack spec draws them with nano-banana-2-1-edit (its
// `editModel`): in a test the default edit model could not draw a hip thrust, and this one drew it correctly.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PUBLIC, PYTHON, ROOT } from "../config.js";
import { run } from "../proc.js";
import { throwIfStopped } from "../operation.js";
import { codexJSON } from "../artwork-review.js";
import { COACHES } from "../coach-pack.js";

export const MAX_NEW_PANELS = 4;
export const PANEL_ID = /^[a-z][a-z0-9-]{1,30}$/;
const ASPECTS = ["3:4", "4:3"];
// Where Goro's face usually sits in a panel when the review cannot say.
const FALLBACK_FACE = [0.3, 0, 0.7, 0.35];

export const comicSpecFile = () => path.join(ROOT, "prompts", "packs", "gymcomic-" + COACHES.gymcomic + ".json");

/** The panels a storyboard requests: [{id, description, prompt, aspect}], checked against the registered pack. */
export function readNewPanels(value, registered) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_NEW_PANELS) throw Error(`newPanels must be a list of at most ${MAX_NEW_PANELS} panels.`);
  const ids = new Set();
  return value.map((row, i) => {
    const id = typeof row?.id === "string" ? row.id.trim() : "";
    if (!PANEL_ID.test(id)) throw Error(`New panel ${i + 1}: id must be lowercase kebab-case.`);
    if (registered[id] || ids.has(id)) throw Error(`New panel "${id}" is already registered; use it directly or pick a new id.`);
    ids.add(id);
    // The description is only a catalogue label, so a long one is shortened rather than rejected.
    const description = typeof row.description === "string" ? row.description.trim().replace(/\s+/g, " ").slice(0, 90).trim() : "";
    const prompt = typeof row.prompt === "string" ? row.prompt.trim() : "";
    if (!description) throw Error(`New panel "${id}": add a short description.`);
    if (prompt.length < 20 || prompt.length > 600) throw Error(`New panel "${id}": prompt must describe the drawing in 20–600 characters.`);
    return { id, description, prompt, aspect: ASPECTS.includes(row.aspect) ? row.aspect : "3:4" };
  });
}

function writeSpec(spec, file) {
  const temp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(spec, null, 1) + "\n");
  fs.renameSync(temp, file);
}

async function pack(task, file, args, log) {
  await run(task.job ?? task, PYTHON, ["scripts/muapi_pack.py", file, ...args], (line) => line.trim() && log(line.trim()), 0);
}

async function review(panel, file, task) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gymcomic-panel-"));
  try {
    const png = path.join(dir, panel.id + ".png");
    await run(task.job ?? task, "ffmpeg", ["-y", "-v", "error", "-i", file, png]);
    const answer = await codexJSON(
      "Review one black-and-white manga panel drawn for a fitness reel. Coach Goro is a stocky veteran coach with a buzz cut, headband, scar on the chin and a cut-off sleeveless hoodie. " +
      'Return JSON {"ok":true|false,"problem":"short reason when not ok","face":[x0,y0,x1,y1]}. ' +
      "Judge it as a reader of a manga would. ok is false only when: it shows a different exercise or the equipment is in the wrong place for it " +
      "(for example a hip-thrust barbell at the shoulders instead of across the hips); the gag or body part that was requested is missing; " +
      "it shows a different character; it has readable lettering, numbers or speech bubbles; or the anatomy is visibly broken. " +
      "Do not reject for camera angle, framing, small differences in joint angles or background details. face is the box around Goro's head as fractions 0–1 of width and height, padded slightly; " +
      "if his head is not visible, give the area of the most important detail instead.",
      { requested: panel.prompt },
      task,
      [png],
    );
    const face = Array.isArray(answer?.face) && answer.face.length === 4 && answer.face.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      && answer.face[0] < answer.face[2] && answer.face[1] < answer.face[3] ? answer.face.map((n) => Math.round(n * 100) / 100) : null;
    return { ok: answer?.ok !== false, problem: String(answer?.problem || "the review rejected it"), face };
  } catch (error) {
    if (task?.cancelled) throw error;
    // A missing reviewer must not stop the reel: keep the panel and protect the usual face area.
    return { ok: true, face: null, unreviewed: error.message };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Draws the requested panels with the character's asset pipeline and registers the ones that pass review.
 * Returns the ids that could not be drawn, with a reason the storyboard writer can act on.
 */
// A kit names the pack being extended: its spec file, the noun for the log, the review of a new drawing,
// and what the spec keeps about an accepted one. Gym Motion's food and object pictures use their own kit (motion-props.js).
const comicKit = {
  specFile: comicSpecFile, noun: "panel", review,
  entry: (p) => ({ aspect: p.aspect, focus: [0.5, 0.3], description: p.description, prompt: p.prompt }),
  accept(entry, checked) {
    const face = checked.face ?? FALLBACK_FACE;
    return { ...entry, face, focus: [Math.round((face[0] + face[2]) * 50) / 100, Math.round((face[1] + face[3]) * 50) / 100] };
  },
};

export async function drawNewPanels(panels, task, log = () => {}, kit = comicKit) {
  if (!panels.length) return [];
  const specFile = kit.specFile(), noun = kit.noun;
  const spec = JSON.parse(fs.readFileSync(specFile, "utf8"));
  const out = path.join(PUBLIC, spec.style, spec.character);
  // Pending until the review accepts it, so an interrupted run never leaves unchecked art registered. A pending
  // drawing left by an interrupted run is redrawn, because its prompt may have changed.
  for (const p of panels) {
    if (spec.poses[p.id]?.pending) fs.rmSync(path.join(out, p.id + ".webp"), { force: true });
    spec.poses[p.id] = { ...kit.entry(p), pending: true };
  }
  writeSpec(spec, specFile);
  throwIfStopped(task);
  log(`drawing ${panels.length} new ${noun}${panels.length > 1 ? "s" : ""}: ${panels.map((p) => p.id).join(", ")}`);
  try {
    await pack(task, specFile, ["--only", panels.map((p) => p.id).join(",")], log);
  } catch (error) {
    if (task?.cancelled) throw error;
    log(noun + " drawing failed: " + error.message);
  }
  const failed = [];
  const current = JSON.parse(fs.readFileSync(specFile, "utf8"));
  for (const p of panels) {
    throwIfStopped(task);
    const file = path.join(out, p.id + ".webp");
    const checked = fs.existsSync(file) ? await kit.review(p, file, task) : { ok: false, problem: "the artwork service did not return it" };
    if (!checked.ok) {
      fs.rmSync(file, { force: true });
      delete current.poses[p.id];
      failed.push({ id: p.id, problem: checked.problem });
      log(`${noun} ${p.id} rejected: ${checked.problem}`);
      continue;
    }
    delete current.poses[p.id].pending;
    current.poses[p.id] = kit.accept(current.poses[p.id], checked);
    log(`${noun} ${p.id} added` + (checked.unreviewed ? " (not reviewed: " + checked.unreviewed.slice(0, 80) + ")" : ""));
  }
  writeSpec(current, specFile);
  await pack(task, specFile, ["--manifest-only"], log);
  return failed;
}
