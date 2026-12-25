// Studio draws new panels, props and poses from the pack master. The local pack utility
// converts PNGs to the same WebP format as uploads and rebuilds the list of reviewed images.
import { recordCheck } from "../runlog.js";
import { askCodex } from "../codex.js";
import { coachArtProvider } from "../coach-art-provider.js";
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
export const comicKit = {
  specFile: comicSpecFile, noun: "panel", review,
  entry: (p) => ({ aspect: p.aspect, focus: [0.5, 0.3], description: p.description, prompt: p.prompt }),
  accept(entry, checked) {
    const face = checked.face ?? FALLBACK_FACE;
    return { ...entry, face, focus: [Math.round((face[0] + face[2]) * 50) / 100, Math.round((face[1] + face[3]) * 50) / 100] };
  },
};

const drawing = new Set();
const manifests = new Map();

// Two reels can finish their reviews together. Rebuild from disk in order so the last
// manifest always sees both sets of accepted pictures.
async function refreshManifest(task, file, log) {
  const next = (manifests.get(file) ?? Promise.resolve()).catch(() => {})
    .then(() => pack(task, file, ["--manifest-only"], log));
  manifests.set(file, next);
  try { await next; } finally { if (manifests.get(file) === next) manifests.delete(file); }
}

export function coachImagePrompt(spec, panel) {
  const orientation = { "1:1": "square", "3:4": "portrait", "4:3": "landscape" }[panel.aspect];
  return [
    "Use the image generation tool exactly once. Make one " + orientation + " image, aspect ratio " + panel.aspect + ".",
    "Use the attached pack master as the visual reference. " + spec.styleNote,
    panel.prompt,
    "Return the generated PNG path.",
  ].join("\n");
}

export async function drawNewPanels(panels, task, log = () => {}, kit = comicKit) {
  if (!panels.length) return [];
  throwIfStopped(task);
  const specFile = kit.specFile(), noun = kit.noun;
  const spec = JSON.parse(fs.readFileSync(specFile, "utf8"));
  const out = path.join(PUBLIC, spec.style, spec.character);
  const provider = coachArtProvider();
  const failed = [], fresh = [];
  for (const p of panels) {
    const key = path.join(out, p.id + ".webp");
    if (drawing.has(key)) {
      failed.push({ id: p.id, problem: "another reel is drawing this " + noun });
    } else if (!spec.poses[p.id] || spec.poses[p.id].pending || !fs.existsSync(key)) {
      fresh.push(p);
    }
  }
  if (!fresh.length) {
    if (panels.length > failed.length) await refreshManifest(task, specFile, log);
    return failed;
  }
  for (const p of fresh) {
    if (spec.poses[p.id]?.pending) fs.rmSync(path.join(out, p.id + ".webp"), { force: true });
    spec.poses[p.id] = { ...kit.entry(p), pending: true };
  }
  writeSpec(spec, specFile);
  const files = fresh.map(p => path.join(out, p.id + ".webp"));
  files.forEach(file => drawing.add(file));
  try {
    log(`drawing ${fresh.length} new ${noun}${fresh.length > 1 ? "s" : ""} with ${provider}: ${fresh.map(p => p.id).join(", ")}`);
    if (provider === "muapi") {
      try {
        await pack(task, specFile, ["--only", fresh.map(p => p.id).join(",")], log);
      } catch (error) {
        throwIfStopped(task);
        log(noun + " drawing failed: " + error.message);
      }
    }
    for (const [i, p] of fresh.entries()) {
      throwIfStopped(task);
      const file = files[i];
      let problem;
      if (provider === "codex") {
        log(p.id + ": Codex image generation from the master");
        try {
          const result = await askCodex({ system: "", user: coachImagePrompt(spec, p) }, task, {
            generateImage: true, imageReference: path.join(out, spec.master + ".webp"),
          });
          await pack(task, specFile, ["--import-image", p.id, result.image], log);
        } catch (error) {
          throwIfStopped(task);
          problem = String(error.tail?.at(-1) || error.message).slice(0, 240);
          log(p.id + " failed: " + problem);
        }
      }
      const checked = !problem && fs.existsSync(file) ? await kit.review(p, file, task)
        : { ok: false, problem: problem || "the artwork service did not return it" };
      throwIfStopped(task);
      // Never write a snapshot taken before an asynchronous drawing or review.
      const current = JSON.parse(fs.readFileSync(specFile, "utf8"));
      if (!checked.ok) {
        fs.rmSync(file, { force: true });
        delete current.poses[p.id];
        failed.push({ id: p.id, problem: checked.problem });
        log(`${noun} ${p.id} rejected: ${checked.problem}`);
      } else {
        current.poses[p.id] = kit.accept(kit.entry(p), checked);
        recordCheck(task, "drawing", checked.unreviewed ? "note" : "pass", { model: provider, reason: p.id });
        log(`${noun} ${p.id} added` + (checked.unreviewed ? " (not reviewed: " + checked.unreviewed.slice(0, 80) + ")" : ""));
      }
      writeSpec(current, specFile);
      if (checked.ok || i === fresh.length - 1) await refreshManifest(task, specFile, log);
    }
    return failed;
  } finally {
    files.forEach(file => drawing.delete(file));
  }
}
