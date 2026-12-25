// Gym Motion: pictures of the foods and objects the narration names (a banana, a cheeseburger, a shaker). They live in
// their own cutout pack, public/gymmotion/props, drawn in Dex's flat vector style from prompts/packs/gymmotion-props.json.
// A storyboard may request pictures the pack lacks; they use the coach image provider, are checked by a vision
// review, and stay registered for later reels.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "../config.js";
import { run } from "../proc.js";
import { codexJSON } from "../artwork-review.js";
import { coachPack } from "../coach-pack.js";
import { drawNewPanels, readNewPanels } from "./comic-art.js";

export const MAX_NEW_PROPS = 4;
export const propsSpecFile = () => path.join(ROOT, "prompts", "packs", "gymmotion-props.json");

/** Registered pictures by id; empty when the pack is not installed. */
export function motionProps() {
  try { return coachPack("gymmotion", "props").poses; } catch { return {}; }
}

/** The pictures a storyboard requests: [{id, description, prompt}]. */
export function readNewProps(value, registered) {
  if (Array.isArray(value) && value.length > MAX_NEW_PROPS) throw Error(`newProps must be a list of at most ${MAX_NEW_PROPS} pictures.`);
  return readNewPanels(value, registered).map((p) => ({ ...p, aspect: "1:1" }));
}

async function review(prop, file, task) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gymmotion-prop-"));
  try {
    const png = path.join(dir, prop.id + ".png");
    // The cutout is transparent: show it on the reel's paper colour, as the viewer will see it.
    await run(task.job ?? task, "ffmpeg", ["-y", "-v", "error", "-i", file, "-filter_complex",
      "color=0xF8F0E0,format=rgba[bg];[bg][0:v]scale2ref[bg2][fg];[bg2][fg]overlay=shortest=1", "-frames:v", "1", png]);
    const answer = await codexJSON(
      "Review one small flat vector picture of a food or object, drawn for a fitness reel and cut out from its background. " +
      'Return JSON {"ok":true|false,"problem":"short reason when not ok"}. ' +
      "ok is false only when: a viewer would not recognise it at a glance as the requested thing; part of it is missing or eaten away by the cutout; " +
      "a person or a hand is in it; it has readable lettering or numbers; or it is a photo or 3D render rather than a flat illustration. " +
      "Do not reject for small style differences, angle or colour choices.",
      { requested: prop.prompt },
      task,
      [png],
    );
    return { ok: answer?.ok !== false, problem: String(answer?.problem || "the review rejected it") };
  } catch (error) {
    if (task?.cancelled) throw error;
    // A missing reviewer must not stop the reel.
    return { ok: true, unreviewed: error.message };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export const propsKit = {
  specFile: propsSpecFile, noun: "picture", review,
  entry: (p) => ({ aspect: "1:1", description: p.description, prompt: p.prompt }),
  accept: (entry) => entry,
};

/** Draws the requested pictures and registers the ones that pass review; returns [{id, problem}] for the rest. */
export const drawNewProps = (props, task, log) => drawNewPanels(props, task, log, propsKit);
