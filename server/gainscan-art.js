// GainScan Reel artwork: every shot is a short looping clip of the style's recurring character, SCAN, in one gym.
// 1. Codex draws the shot's first frame from SCAN's reference sheet and the gym set (always Codex image generation).
// 2. Codex locates SCAN's head on frames through the finished clip, so labels never cover it as he moves.
// 3. The video provider (server/video-provider.js: Wan 2.2 through MuAPI now, local ComfyUI later) animates the still
//    into a clip that ends where it started, so it loops for as long as the narration needs.
// Stills and clips are registered in assets/gainscan/library/{stills,clips}/<id>/, keyed by their design, and reused.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PUBLIC } from "./config.js";
import { askCodex } from "./codex.js";
import { codexJSON } from "./artwork-review.js";
import { throwIfStopped } from "./operation.js";
import { animateStill, videoModel } from "./video-provider.js";

const exec = promisify(execFile);
const VERSION = 2;
export const GAINSCAN_CHARACTER = "scan";
export const GAINSCAN_VIEWS = ["side", "front", "three-quarter"];
const library = (...p) => path.join(ROOT, "assets", "gainscan", "library", ...p);
export const gainscanArtId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);

/** The style's recurring character: name, design note, gym set, reference sheet and set reference. */
export function gainscanCharacter(id = GAINSCAN_CHARACTER) {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "prompts", "packs", `gainscan-${id}.json`), "utf8"));
  const sheet = path.join(PUBLIC, "gainscan", id, spec.master + ".png");
  const hero = path.join(PUBLIC, "gainscan", id, spec.hero + ".png");
  if (!fs.existsSync(sheet)) throw Error(`The GainScan character "${id}" has no reference sheet (public/gainscan/${id}/${spec.master}.png).`);
  return { id, name: spec.name, note: spec.styleNote, set: spec.set, sheet, hero: fs.existsSync(hero) ? hero : null };
}

const VIEW = {
  side: "Strict side view of the body, camera at hip height.",
  front: "Front view facing the camera, camera at chest height.",
  "three-quarter": "Three-quarter view, camera at chest height.",
};
const LAYOUT = "Vertical portrait image. The left and right 8% of the width will be cropped away, so keep SCAN and all equipment he uses inside the central 84% of the width. Show the whole body and the equipment, with SCAN between 24% and 90% of the frame height. Keep the top 20% of the frame a calm dark wall with no important detail, for a title. Static camera, sharp focus on SCAN. No text anywhere: no letters, numbers, logos other than the small chest chevron, signs, screens with writing or watermarks.";

/** The design that decides a still. Changing any of it draws a new still. */
const stillDesign = (character, shot) => ({ v: VERSION, character: character.id, note: character.note, set: character.set,
  kind: shot.kind, exercise: shot.exercise ?? "", view: shot.view, pose: shot.pose });
const clipDesign = (stillId, shot) => ({ v: VERSION, still: stillId, motion: shot.motion, ...videoModel() });

function stillPrompt(character, shot) {
  return [
    `Image 1 is the character reference sheet of ${character.name}. Draw exactly this character, same proportions, materials and outfit. ${character.note}`,
    character.hero ? `Image 2 shows the gym where every shot takes place. Keep the same room, equipment style, palette and light. ${character.set}` : `Setting: ${character.set}`,
    "Photoreal 3D render, a single frame from a premium fitness reel.",
    shot.kind === "exercise" ? `Exercise: ${shot.exercise}. Show the START position of the movement, ready to begin the first rep.` : "",
    VIEW[shot.view],
    "Pose: " + shot.pose,
    LAYOUT,
    "Use the image generation tool exactly once and return the generated PNG path.",
  ].filter(Boolean).join("\n");
}

const motionPrompt = (character, shot) =>
  `A faceless grey athletic figure with a plain smooth head, black tank and shorts, black wristbands. ${shot.motion} ` +
  "Smooth, controlled, realistic body mechanics; the figure keeps the same body, outfit and smooth faceless head throughout. " +
  "Static locked-off camera, no camera movement, no cuts, no zoom. The gym, equipment and neon-lime lights stay still. " +
  "The movement ends back in the starting position.";

/** A tiny limiter so a reel never runs more than `n` jobs of one kind at once. */
function limiter(n) {
  let active = 0;
  const queue = [];
  const next = () => { if (active < n && queue.length) { active++; queue.shift()(); } };
  return (fn) => new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject).finally(() => { active--; next(); }));
    next();
  });
}

const commit = (tmp, dest) => {
  try { fs.renameSync(tmp, dest); }
  catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (!["EEXIST", "ENOTEMPTY"].includes(e.code)) throw e; }
};

async function drawStill(character, shot, task, note) {
  const design = stillDesign(character, shot), id = hash(design), dest = library("stills", id);
  if (fs.existsSync(path.join(dest, "still.json"))) return { id, reused: true };
  fs.mkdirSync(library("stills"), { recursive: true });
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    throwIfStopped(task);
    const tmp = fs.mkdtempSync(library("stills", ".build-"));
    try {
      const out = await askCodex({ system: "", user: stillPrompt(character, shot) }, task,
        { generateImage: true, imageReference: character.sheet, reviewImages: character.hero ? [character.hero] : [] });
      // Codex draws 2:3 portraits; the reel is 9:16, so trim the sides evenly.
      await exec("ffmpeg", ["-v", "error", "-y", "-i", out.image, "-vf", "crop='min(iw,ih*9/16)':ih,scale=864:1536:flags=lanczos", path.join(tmp, "still.png")]);
      fs.writeFileSync(path.join(tmp, "still.json"), JSON.stringify({ design, provider: "codex" }, null, 2));
      commit(tmp, dest);
      return { id, reused: false };
    } catch (e) {
      fs.rmSync(tmp, { recursive: true, force: true });
      failure = e;
      throwIfStopped(task);
      note(`GainScan · redrawing a still after: ${String(e.message).slice(0, 160)}`);
    }
  }
  throw Error(`GainScan still failed (${shot.exercise || shot.kind}): ${failure.message}`);
}

async function makeClip(character, shot, stillId, task, note) {
  const design = clipDesign(stillId, shot), id = hash(design), dest = library("clips", id);
  if (fs.existsSync(path.join(dest, "clip.json"))) return { id, cost: 0, reused: true };
  fs.mkdirSync(library("clips"), { recursive: true });
  throwIfStopped(task);
  // A submitted video job is billable, so a failed clip is not retried automatically.
  const out = await animateStill({ image: library("stills", stillId, "still.png"), prompt: motionPrompt(character, shot), seconds: 5, loop: true }, task);
  const tmp = fs.mkdtempSync(library("clips", ".build-"));
  try {
    fs.writeFileSync(path.join(tmp, "raw.mp4"), out.bytes);
    await exec("ffmpeg", ["-v", "error", "-y", "-i", path.join(tmp, "raw.mp4"), "-an",
      "-vf", "scale=720:1280:force_original_aspect_ratio=increase:flags=lanczos,crop=720:1280,fps=30,setsar=1",
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", path.join(tmp, "clip.mp4")]);
    fs.rmSync(path.join(tmp, "raw.mp4"));
    const { stdout } = await exec("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", path.join(tmp, "clip.mp4")]);
    const frames = parseInt(stdout, 10);
    if (!(frames > 30)) throw Error("The animated clip is too short.");
    fs.writeFileSync(path.join(tmp, "clip.json"), JSON.stringify({ design, still: stillId, frames, fps: 30, provider: out.provider, model: out.model, cost: out.cost }, null, 2));
    commit(tmp, dest);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  note(`GainScan · animated ${shot.exercise || shot.kind} with ${videoModel().label}${Number.isFinite(out.cost) ? ` ($${out.cost.toFixed(2)})` : ""}`);
  return { id, cost: out.cost ?? 0, reused: false };
}

/**
 * Draw and animate every shot of a board. Returns { ids, cost, reused }, where ids[i] is shot i's clip id.
 * Stills run two at a time (Codex), clips three at a time (the provider).
 */
export async function drawGainScanShots(shots, task, onStage = () => {}, note = () => {}) {
  const character = gainscanCharacter();
  const stills = limiter(2), clips = limiter(3);
  let drawn = 0, animated = 0, cost = 0, reused = 0;
  const ids = await Promise.all(shots.map(async (shot) => {
    const still = await stills(() => drawStill(character, shot, task, note));
    onStage(`GainScan · drawing stills ${++drawn}/${shots.length}`);
    task.artworkPreview ??= { url: `/motion-lab/public/gainscan-library/stills/${still.id}/still.png` };
    const clip = await clips(() => makeClip(character, shot, still.id, task, note));
    onStage(`GainScan · animating clips ${++animated}/${shots.length}`);
    cost += clip.cost;
    if (clip.reused) reused++;
    return clip.id;
  }));
  await locateHeads(ids, task, onStage);
  return { ids, cost, reused };
}

export function registeredClip(id) {
  if (!gainscanArtId(id)) throw Error("Invalid GainScan clip ID.");
  const dir = library("clips", id);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "clip.json"), "utf8"));
  if (!fs.existsSync(path.join(dir, "clip.mp4"))) throw Error("Incomplete GainScan clip: " + id);
  return manifest;
}

// ── Heads ──────────────────────────────────────────────────────────────────
// Nothing on screen may cover a character's face. SCAN is faceless, but his head is his face. He moves through each
// clip (standing up out of a squat lifts his head well above where the still has it), so Codex locates the head on
// frames spread through the clip and the clip records the box that covers all of them.
const validBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) && b[2] > b[0] && b[3] > b[1];
const HEAD_PROMPT = 'Each attached image is one frame of a fitness reel, in order. Locate the head of the grey faceless figure (the smooth, plain featureless head), including a head that is partly cut off. Return {"images":[{"head":[left,top,right,bottom]}]} with one entry per image in the same order; coordinates are fractions of that full image from 0 to 1, bounding the whole head. Use null when no head is visible.';
const SAMPLES = [0.02, 0.3, 0.55, 0.8];

/** The union of boxes, or null when none is visible. */
export function unionBox(boxes) {
  const seen = boxes.filter(Boolean);
  if (!seen.length) return null;
  return [Math.min(...seen.map((b) => b[0])), Math.min(...seen.map((b) => b[1])), Math.max(...seen.map((b) => b[2])), Math.max(...seen.map((b) => b[3]))]
    .map((v) => +v.toFixed(4));
}

async function clipFrames(id, dir) {
  const { frames, fps } = registeredClip(id);
  const files = [];
  for (const [k, at] of SAMPLES.entries()) {
    const file = path.join(dir, `${id}-${k}.jpg`);
    await exec("ffmpeg", ["-v", "error", "-y", "-ss", ((frames / fps) * at).toFixed(3), "-i", library("clips", id, "clip.mp4"), "-frames:v", "1", "-vf", "scale=432:-2", "-q:v", "4", file]);
    files.push(file);
  }
  return files;
}

export async function locateHeads(clipIds, task, onStage = () => {}) {
  const todo = [...new Set(clipIds)].filter((id) => !Object.hasOwn(registeredClip(id), "head"));
  const per = SAMPLES.length, clipsPerAsk = Math.max(1, Math.floor(8 / per));
  for (let i = 0; i < todo.length; i += clipsPerAsk) {
    throwIfStopped(task);
    const batch = todo.slice(i, i + clipsPerAsk);
    onStage(`GainScan · locating SCAN ${Math.min(i + clipsPerAsk, todo.length)}/${todo.length}`);
    const tmp = fs.mkdtempSync(library("clips", ".heads-"));
    try {
      const images = (await Promise.all(batch.map((id) => clipFrames(id, tmp)))).flat();
      let answer;
      for (let attempt = 0; attempt < 2 && !answer; attempt++) {
        const check = await codexJSON(HEAD_PROMPT, { images: images.length }, task, images).catch((e) => ({ error: e.message }));
        if (Array.isArray(check.images) && check.images.length === images.length && check.images.every((im) => im?.head === null || validBox(im?.head))) answer = check.images;
      }
      if (!answer) throw Error("GainScan: could not locate SCAN's head in the clips.");
      batch.forEach((id, k) => {
        const file = library("clips", id, "clip.json");
        const manifest = registeredClip(id);
        manifest.head = unionBox(answer.slice(k * per, (k + 1) * per).map((im) => im.head));
        fs.writeFileSync(file + ".tmp", JSON.stringify(manifest, null, 2));
        fs.renameSync(file + ".tmp", file);
      });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
}

/** Render props: each clip's file, length and SCAN's head box. */
export function gainscanAssets(shots) {
  const ids = [...new Set(shots.map((s) => s.clip))];
  return Object.fromEntries(ids.map((id) => {
    const clip = registeredClip(id);
    return [id, { file: `gainscan/${id}/clip.mp4`, still: `gainscan/${id}/still.png`, frames: clip.frames, fps: clip.fps, head: clip.head ?? null }];
  }));
}

export function stageGainScanAssets(assets, publicDir) {
  for (const id of Object.keys(assets)) {
    const dir = path.join(publicDir, "gainscan", id);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(library("clips", id, "clip.mp4"), path.join(dir, "clip.mp4"), fs.constants.COPYFILE_FICLONE);
    fs.copyFileSync(library("stills", registeredClip(id).still, "still.png"), path.join(dir, "still.png"), fs.constants.COPYFILE_FICLONE);
  }
}

/** A library file for Motion Lab and the progress preview: stills/<id>/still.png or clips/<id>/clip.mp4. */
export function gainscanLibraryFile(kind, id, name) {
  if (!["stills", "clips"].includes(kind) || !gainscanArtId(id) || !["still.png", "clip.mp4"].includes(name)) return null;
  const file = library(kind, id, name);
  return fs.existsSync(file) ? file : null;
}
