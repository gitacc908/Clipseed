// Chronicle artwork: a long video is built from few images. Each video has a handful of diorama sets (empty 16:9
// stages) and a cast of cut-out puppets, each drawn in the poses the storyboard uses. The renderer
// (src/chronicle) supplies all motion: camera, walking, blinking, particles, labels and code-drawn inserts.
// Images are registered in assets/chronicle/library/{sets,cast}/<id>/, keyed by their description, and reused
// across videos: a returning character or place costs nothing.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PYTHON } from "./config.js";
import { muapiImage, muapiUpload } from "./muapi.js";
import { askCodex } from "./codex.js";
import { throwIfStopped } from "./operation.js";
import { recordCheck } from "./runlog.js";
import { codexJSON } from "./artwork-review.js";
import { chatterboxPython } from "./chatterbox.js";

const exec = promisify(execFile);
const VERSION = 1;
export const CHRONICLE_POSES = {
  stand: "Standing relaxed facing the viewer, arms at his or her sides, calm neutral expression, mouth closed.",
  talk: "Standing facing the viewer, explaining with one open palm raised to the side, mouth open mid-word.",
  point: "Standing three-quarter view, one arm raised high with the index finger pointing up, eyebrows lifted, eager excited expression, mouth open.",
  think: "Standing three-quarter view, one hand on the chin, eyes looking up to the side, thoughtful frown.",
  shocked: "Standing facing the viewer, both hands raised beside the face, eyes very wide with tiny pupils, mouth a small round 'o'.",
  happy: "Standing facing the viewer, both arms raised in joy, big open smile.",
  sad: "Standing facing the viewer, shoulders slumped, head tilted down, hands clasped, sad frown.",
  angry: "Standing facing the viewer, fists clenched, furrowed brows, gritted teeth, leaning forward.",
  proud: "Standing facing the viewer, arms crossed, chin up, confident smirk.",
  walk: "Side view facing right, walking briskly mid-stride, arms swinging.",
};
// Animals (a war elephant, a horse, a wolf) are drawn as toy animals in the same look, side-on.
export const ANIMAL_POSES = {
  stand: "Standing calmly in side view facing right, all feet on the ground.",
  walk: "Walking in side view facing right, mid-stride.",
  happy: "Side view facing right, head raised joyfully, playful and lively.",
  sad: "Side view facing right, head and ears drooping, tired and sad.",
  angry: "Side view facing right, charging forward with head lowered, fierce.",
};
const ANIMAL = "A chunky storybook toy animal rendered like a soft matte clay-and-paper miniature figure, rounded simplified shapes, big friendly round eyes. Soft studio lighting from the upper left, gentle ambient occlusion, matte surfaces, no outlines, cosy handcrafted diorama toy quality.";
const PUPPET = "A chunky storybook puppet rendered like a soft matte clay-and-paper miniature figure: big rounded head about 40% of total height, very large round white eyes with small dark pupils, simple eyebrows, small mouth, rounded mitten-like hands, short stubby legs. Soft studio lighting from the upper left, gentle ambient occlusion, matte surfaces, no outlines, cosy handcrafted diorama toy quality.";
const CUTOUT = "Full body visible, centered, character fills 85% of the image height. Plain flat solid pale blue-grey background, no floor, no cast shadow, no props unless described, no text.";
const SET = "Wide cinematic 16:9 empty set for a storybook history animation, rendered as a handcrafted miniature diorama of soft matte clay, card and painted paper, simplified low-poly shapes with gently rounded edges, gentle global illumination, soft ambient occlusion, warm practical light sources, subtle tilt-shift depth of field, rich harmonious storybook colours. Camera at a standing person's eye level on the ground, looking straight ahead like at a theatre stage, never a bird's-eye, aerial or top-down view; the ground runs from the bottom edge to a horizon about halfway up. Open clear ground in the lower middle third of the frame where characters will stand. No people, no characters and no animals in the foreground. Absolutely no text, letters, numbers, signs or logos. Fill the whole frame: no black bars or borders.";

const library = (...p) => path.join(ROOT, "assets", "chronicle", "library", ...p);
export const chronicleArtId = (id) => typeof id === "string" && /^[0-9a-f]{24}$/.test(id);
const hash = (...v) => createHash("sha256").update(JSON.stringify([VERSION, ...v])).digest("hex").slice(0, 24);
export const setId = (look) => hash("set", look);
export const castId = (look) => hash("cast", look);

function limiter(n) {
  let active = 0;
  const queue = [];
  const next = () => { if (active < n && queue.length) { active++; queue.shift()(); } };
  return (fn) => new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject).finally(() => { active--; next(); }));
    next();
  });
}
const writeJSON = (file, data) => { fs.writeFileSync(file + ".tmp", JSON.stringify(data, null, 2)); fs.renameSync(file + ".tmp", file); };
const readJSON = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

// Who draws: Codex image generation through the ChatGPT login (default, no per-image charge) or MuAPI nano-banana
// (CHRONICLE_ART_PROVIDER=muapi, billed per image).
export const chronicleArtProvider = () => (process.env.CHRONICLE_ART_PROVIDER === "muapi" ? "muapi" : "codex");
const SHAPE = { "16:9": "Landscape format, as wide as possible.", "4:3": "Landscape format.", "3:4": "Portrait format, taller than wide." };

/** Draw one image with up to two attempts. reference: a local image the new one must match (a cast master).
 *  Returns { bytes, cost }. */
async function draw({ prompt, aspect, reference }, task, note, what) {
  const muapi = chronicleArtProvider() === "muapi";
  const upload = muapi && reference ? await muapiUpload(reference) : null;
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    throwIfStopped(task);
    try {
      if (muapi) return await muapiImage(reference ? "nano-banana-edit" : "nano-banana",
        { prompt, aspect_ratio: aspect, ...(upload ? { images_list: [upload] } : {}) }, task);
      const out = await askCodex({ system: "", user: `${prompt}\n${SHAPE[aspect] ?? ""}${reference ? "\nThe attached image is the reference." : ""}\nUse the image generation tool exactly once and return the generated PNG path.` },
        task, { generateImage: true, imageReference: reference });
      return { bytes: fs.readFileSync(out.image), cost: 0 };
    } catch (e) {
      failure = e; throwIfStopped(task); note(`Chronicle · redrawing ${what} after: ${String(e.message).slice(0, 160)}`);
      recordCheck(task, "drawing", attempt ? "fail" : "retry", { attempt: attempt + 1, cause: what, reason: e.message });
    }
  }
  throw Error(`Chronicle artwork failed (${what}): ${failure.message}`);
}

async function drawSet(look, task, note) {
  const id = setId(look);
  const dest = library("sets", id);
  if (fs.existsSync(path.join(dest, "art.json"))) return { id, cost: 0, reused: true };
  fs.mkdirSync(library("sets"), { recursive: true });
  const out = await draw({ prompt: `${SET}\nThe set: ${look}`, aspect: "16:9" }, task, note, "a set");
  const tmp = fs.mkdtempSync(library("sets", ".build-"));
  try {
    fs.writeFileSync(path.join(tmp, "raw"), out.bytes);
    const { stdout } = await exec(PYTHON, [path.join(ROOT, "scripts", "chronicle-art.py"), "set", path.join(tmp, "raw"), tmp]);
    fs.rmSync(path.join(tmp, "raw"));
    writeJSON(path.join(tmp, "art.json"), { look, ...JSON.parse(stdout) });
    try { fs.renameSync(tmp, dest); }
    catch (e) { if (!["EEXIST", "ENOTEMPTY"].includes(e.code) || !fs.existsSync(path.join(dest, "art.json"))) throw e; }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { id, cost: out.cost ?? 0 };
}

// Sets come back about 1344 px wide; close-ups zoom in nearly 2x, so each set is upscaled 2x with Real-ESRGAN on
// the GPU, in the Chatterbox environment (it already has PyTorch with CUDA). Without it, sets stay as drawn.
const UPSCALER = {
  file: path.join(ROOT, ".cache", "models", "RealESRGAN_x2plus.pth"),
  url: "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.1/RealESRGAN_x2plus.pth",
  sha256: "49fafd45f8fd7aa8d31ab2a22d14d91b536c34494a5cfe31eb5d89c2fa266abb",
};
async function upscalerWeights() {
  if (fs.existsSync(UPSCALER.file)) return UPSCALER.file;
  const res = await fetch(UPSCALER.url);
  if (!res.ok) throw Error(`could not download the upscaler (${res.status})`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== UPSCALER.sha256) throw Error("the downloaded upscaler failed its checksum");
  fs.mkdirSync(path.dirname(UPSCALER.file), { recursive: true });
  fs.writeFileSync(UPSCALER.file + ".tmp", bytes);
  fs.renameSync(UPSCALER.file + ".tmp", UPSCALER.file);
  return UPSCALER.file;
}
/** Upscale the sets not yet upscaled, in one GPU run. */
export async function upscaleChronicleSets(ids, onStage = () => {}) {
  const todo = [...new Set(ids)].filter((id) => !registeredSet(id).upscaled);
  if (!todo.length) return 0;
  onStage(`Chronicle · sharpening ${todo.length} sets`);
  const weights = await upscalerWeights();
  const args = todo.flatMap((id) => [library("sets", id, "set.webp"), library("sets", id, ".set.big.webp")]);
  await exec(chatterboxPython, ["-I", path.join(ROOT, "scripts", "upscale.py"), weights, ...args], { timeout: 20 * 60 * 1000 });
  for (const id of todo) {
    fs.renameSync(library("sets", id, ".set.big.webp"), library("sets", id, "set.webp"));
    const data = registeredSet(id);
    writeJSON(library("sets", id, "art.json"), { ...data, w: data.w * 2, h: data.h * 2, upscaled: true });
  }
  return todo.length;
}

/** Make sure a cast member exists with these poses. The standing master is drawn first; every other pose
 *  is drawn from it as a reference, so the character stays the same person. */
async function drawCast(member, poses, task, note, run) {
  const id = castId(member.look);
  const dir = library("cast", id);
  fs.mkdirSync(dir, { recursive: true });
  const manifest = path.join(dir, "cast.json");
  const read = () => (fs.existsSync(manifest) ? readJSON(manifest) : { name: member.name, look: member.look, poses: {} });
  let cost = 0, reused = 0;
  const animal = member.kind === "animal";
  const poses_ = animal ? ANIMAL_POSES : CHRONICLE_POSES, body = animal ? ANIMAL : PUPPET;
  const register = async (pose, bytes) => {
    const raw = path.join(dir, `.${pose}.raw`);
    fs.writeFileSync(raw, bytes);
    try {
      const { stdout } = await exec(PYTHON, [path.join(ROOT, "scripts", "chronicle-art.py"), "pose", raw, path.join(dir, pose + ".webp")]);
      const data = read();
      data.poses[pose] = JSON.parse(stdout);
      writeJSON(manifest, data);
    } finally { fs.rmSync(raw, { force: true }); }
  };
  const master = path.join(dir, "master.png");
  if (!fs.existsSync(master) || !read().poses.stand) {
    const out = await run(() => draw({ prompt: `Original character design for a storybook history animation. ${body} The character: ${member.look}. ${poses_.stand} ${CUTOUT}`, aspect: animal ? "4:3" : "3:4" }, task, note, member.name));
    cost += out.cost ?? 0;
    fs.writeFileSync(master + ".tmp", out.bytes);
    fs.renameSync(master + ".tmp", master);
    await register("stand", out.bytes);
  } else reused++;
  const missing = [...new Set(poses)].filter((p) => p !== "stand" && poses_[p] && !read().poses[p]);
  reused += [...new Set(poses)].filter((p) => p !== "stand" && read().poses[p]).length;
  if (missing.length) {
    await Promise.all(missing.map(async (pose) => {
      const out = await run(() => draw({
        prompt: `Same character, identical design, proportions, colours, outfit and render style as the reference image. ${body} ${poses_[pose]} ${CUTOUT}`,
        reference: master, aspect: animal ? "4:3" : "3:4" }, task, note, `${member.name} (${pose})`));
      cost += out.cost ?? 0;
      await register(pose, out.bytes);
    }));
  }
  const data = read();
  if (data.name !== member.name) { data.name = member.name; writeJSON(manifest, data); }
  return { id, cost, reused };
}

const validBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) && b[2] > b[0] && b[3] > b[1];
const EYE_PROMPT = 'Each attached image is one cut-out clay puppet (a person or an animal) on a grey background, in order. Mark every OPEN eye you can see: the white eyeball together with its dark pupil. A face seen from the side shows one eye. Leave out eyes that are closed, hidden under a helmet or hair, or too small to see. Return {"images":[{"eyes":[[left,top,right,bottom]]}]} with one entry per image in the same order; coordinates are fractions of that whole image from 0 to 1, each box drawn tightly around one eyeball. Use an empty list when no eye is open.';

/** Find each pose's eyes for blinking: a vision model marks them roughly and the art script traces each eye white.
 *  Done once per pose and saved in the cast manifest (eyesChecked). */
export async function locateChronicleEyes(castIds, task, onStage = () => {}) {
  const todo = [...new Set(castIds)].flatMap((id) => {
    const data = registeredCast(id);
    return Object.entries(data.poses).filter(([, v]) => !v.eyesChecked).map(([pose]) => ({ id, pose }));
  });
  const script = path.join(ROOT, "scripts", "chronicle-art.py");
  for (let i = 0; i < todo.length; i += 6) {
    throwIfStopped(task);
    const batch = todo.slice(i, i + 6);
    onStage(`Chronicle · finding eyes ${Math.min(i + 6, todo.length)}/${todo.length}`);
    const images = [];
    for (const { id, pose } of batch) {
      const review = library("cast", id, `.${pose}.review.jpg`);
      if (!fs.existsSync(review)) await exec(PYTHON, [script, "review", library("cast", id, pose + ".webp"), review]);
      images.push(review);
    }
    let answer;
    for (let attempt = 0; attempt < 2 && !answer; attempt++) {
      const check = await codexJSON(EYE_PROMPT, { images: batch.length }, task, images).catch((e) => ({ error: e.message }));
      if (Array.isArray(check.images) && check.images.length === batch.length &&
        check.images.every((im) => Array.isArray(im?.eyes) && im.eyes.length <= 2 && im.eyes.every(validBox))) answer = check.images;
      else recordCheck(task, "face locate", attempt ? "fail" : "retry", { attempt: attempt + 1, reason: check.error || "The reply did not list the eyes of each image." });
    }
    if (!answer) throw Error("Chronicle: could not find the puppets' eyes.");
    for (const [k, { id, pose }] of batch.entries()) {
      const { stdout } = await exec(PYTHON, [script, "eyes", library("cast", id, pose + ".webp"), JSON.stringify(answer[k].eyes)]);
      const found = JSON.parse(stdout);
      const manifest = library("cast", id, "cast.json");
      const data = readJSON(manifest);
      data.poses[pose] = { ...data.poses[pose], eyes: found.eyes, skin: found.skin, eyesChecked: true };
      writeJSON(manifest, data);
    }
  }
  return todo.length;
}

/**
 * Draw or reuse the sets and cast of a board.
 * sets: [{key, look}], cast: [{key, name, look, poses: [pose]}] → { sets: {key: id}, cast: {key: id}, cost, reused }.
 */
export async function drawChronicleArt({ sets, cast }, task, onStage = () => {}, note = () => {}) {
  const run = limiter(4);
  const total = sets.length + cast.reduce((n, c) => n + new Set(c.poses).size, 0);
  let done = 0, cost = 0, reused = 0;
  const progress = () => onStage(`Chronicle · drawing sets and cast ${Math.min(done, total)}/${total}`);
  progress();
  const setIds = {}, castIds = {};
  await Promise.all([
    ...sets.map(async (s) => {
      const r = await run(() => drawSet(s.look, task, note));
      setIds[s.key] = r.id; cost += r.cost; if (r.reused) reused++;
      done++; progress();
      if (!task.artworkPreview) task.artworkPreview = { url: `/motion-lab/public/chronicle/sets/${r.id}/set.webp` };
    }),
    ...cast.map(async (c) => {
      const r = await drawCast(c, ["stand", ...c.poses], task, note, run);
      castIds[c.key] = r.id; cost += r.cost; reused += r.reused;
      done += new Set(c.poses).size; progress();
    }),
  ]);
  await upscaleChronicleSets(Object.values(setIds), onStage).catch((e) => note(`Chronicle · sets not sharpened: ${e.message}`));
  // Blinking needs the eyes; a puppet without them still works, it just does not blink.
  await locateChronicleEyes(Object.values(castIds), task, onStage).catch((e) => note(`Chronicle · eyes not found: ${e.message}`));
  return { sets: setIds, cast: castIds, cost, reused };
}

export function registeredSet(id) {
  if (!chronicleArtId(id)) throw Error("Invalid Chronicle set ID.");
  const dir = library("sets", id);
  if (!fs.existsSync(path.join(dir, "set.webp"))) throw Error("Missing Chronicle set: " + id);
  return readJSON(path.join(dir, "art.json"));
}
export function registeredCast(id) {
  if (!chronicleArtId(id)) throw Error("Invalid Chronicle cast ID.");
  return readJSON(library("cast", id, "cast.json"));
}

/** The images a storyboard uses, as props for the renderer: file paths under the job's public folder. */
export function chronicleAssets(shots) {
  const beats = shots.flatMap((s) => s.beats ?? []);
  const sets = {}, cast = {};
  for (const b of beats) {
    if (b.set && !sets[b.set]) { registeredSet(b.set); sets[b.set] = { file: `chronicle/sets/${b.set}/set.webp` }; }
    for (const a of b.cast ?? []) {
      const m = cast[a.art] ?? (cast[a.art] = { name: registeredCast(a.art).name, poses: {} });
      const pose = registeredCast(a.art).poses[a.pose] ? a.pose : "stand";
      const walk = a.do === "enter" || a.do === "run" || a.do === "exit" ? ["walk"] : [];
      for (const p of [pose, ...walk]) {
        const info = registeredCast(a.art).poses[p];
        if (info && !m.poses[p]) m.poses[p] = { file: `chronicle/cast/${a.art}/${p}.webp`, w: info.w, h: info.h, eyes: info.eyes ?? [], skin: info.skin ?? undefined };
      }
    }
  }
  return { sets, cast };
}

export function stageChronicleAssets(assets, publicDir) {
  const copy = (from, to) => {
    const dest = path.join(publicDir, to);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(from, dest, fs.constants.COPYFILE_FICLONE);
  };
  for (const [id, { file }] of Object.entries(assets.sets)) copy(library("sets", id, "set.webp"), file);
  for (const [id, m] of Object.entries(assets.cast))
    for (const [pose, { file }] of Object.entries(m.poses)) copy(library("cast", id, pose + ".webp"), file);
}

/** A library file for Motion Lab: sets/<id>/set.webp or cast/<id>/<pose>.webp, or null. */
export function chronicleLibraryFile(kind, id, file) {
  if (!chronicleArtId(id) || !["sets", "cast"].includes(kind) || !/^[a-z]+\.webp$/.test(file)) return null;
  const full = library(kind, id, file);
  return fs.existsSync(full) ? full : null;
}
