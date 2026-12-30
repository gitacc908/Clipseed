// Stick Story artwork: every frame of a reel is a new painted scene with the style's recurring stick figure.
// Frames are drawn with MuAPI from the character's reference sheet (public/stickstory/<id>/sheet.webp).
// The first frame drawn in a location becomes a second reference for later frames there, so a room stays the same room.
// Finished frames are registered in assets/stickstory/library/<id>/, keyed by their design, and reused across reels.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PUBLIC, PYTHON } from "./config.js";
import { muapiImage, muapiUpload } from "./muapi.js";
import { throwIfStopped } from "./operation.js";
import { recordCheck } from "./runlog.js";
import { codexJSON } from "./artwork-review.js";

const exec = promisify(execFile);
const VERSION = 1;
export const STICK_CHARACTER = "tally";
export const FRAMINGS = ["wide", "medium", "close", "pov", "overhead", "detail"];
const library = () => path.join(ROOT, "assets", "stickstory", "library");
export const stickArtId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);

const FRAMING = {
  wide: "Wide establishing shot. The character is small to medium in the frame and the place tells the story.",
  medium: "Medium shot of the character from the knees up, in the middle third of the frame.",
  close: "Close-up on the character's round head and scarf; the expression is the subject. Soft background.",
  pov: "First-person point of view through the character's eyes. Only his thin black ink stick arms with white mitten hands may appear, entering from the bottom edge.",
  overhead: "Top-down shot looking straight down at the scene.",
  detail: "Extreme close-up on the key object. The character may be absent or only partly visible.",
};
const LAYOUT = "Vertical 9:16 full-bleed illustration. Keep the main subject between 15% and 68% of the frame height. Keep the top 12% and the bottom 26% visually calm and slightly darker, with no important detail there. Any other person is drawn as the same kind of ink stick figure with a plain light-grey round head and no scarf. No text anywhere: no letters, numbers, signs, screens with writing, captions, logos or speech bubbles.";

/** The style's recurring character: name, design note and reference sheet. */
export function stickCharacter(id = STICK_CHARACTER) {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "prompts", "packs", `stickstory-${id}.json`), "utf8"));
  const sheet = path.join(PUBLIC, "stickstory", id, spec.master + ".webp");
  if (!fs.existsSync(sheet)) throw Error(`The Stick Story character "${id}" has no reference sheet. Run scripts/muapi_pack.py prompts/packs/stickstory-${id}.json.`);
  return { id, name: spec.name, note: spec.styleNote, sheet };
}

export function registeredFrame(id) {
  if (!stickArtId(id)) throw Error("Invalid Stick Story artwork ID.");
  const dir = path.join(library(), id);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "art.json"), "utf8"));
  if (!fs.existsSync(path.join(dir, "scene.webp"))) throw Error("Incomplete Stick Story artwork: " + id);
  return manifest;
}

const frameId = (character, design) => createHash("sha256")
  .update(JSON.stringify([VERSION, character.id, character.note, design])).digest("hex").slice(0, 32);

/** A tiny limiter so a reel never has more than `n` MuAPI jobs running at once. */
function limiter(n) {
  let active = 0;
  const queue = [];
  const next = () => { if (active < n && queue.length) { active++; queue.shift()(); } };
  return (fn) => new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject).finally(() => { active--; next(); }));
    next();
  });
}

async function draw(character, design, task, note) {
  const id = frameId(character, design);
  const dest = path.join(library(), id);
  if (fs.existsSync(path.join(dest, "art.json"))) return { id, cost: 0, reused: true };
  fs.mkdirSync(library(), { recursive: true });
  const refs = [await muapiUpload(character.sheet)];
  if (design.ref) refs.push(await muapiUpload(path.join(library(), design.ref, "scene.webp")));
  const prompt = [
    `The first reference image is the character sheet of ${character.name}. ${character.note}`,
    design.ref ? "The second reference image shows this same location earlier in the story: keep its layout, furniture, palette and light." : "",
    FRAMING[design.framing],
    "Scene: " + design.scene,
    LAYOUT,
  ].filter(Boolean).join("\n");
  let cost = 0, failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    throwIfStopped(task);
    const tmp = fs.mkdtempSync(path.join(library(), ".build-"));
    try {
      const out = await muapiImage("nano-banana-edit", { prompt, images_list: refs, aspect_ratio: "9:16" }, task);
      cost += out.cost ?? 0;
      fs.writeFileSync(path.join(tmp, "raw"), out.bytes);
      await exec(PYTHON, [path.join(ROOT, "scripts", "stickstory-art.py"), path.join(tmp, "raw"), tmp]);
      fs.rmSync(path.join(tmp, "raw"));
      fs.writeFileSync(path.join(tmp, "art.json"), JSON.stringify({ ...design, character: character.id }, null, 2));
      throwIfStopped(task);
      try { fs.renameSync(tmp, dest); }
      catch (e) { if (!["EEXIST", "ENOTEMPTY"].includes(e.code) || !fs.existsSync(path.join(dest, "art.json"))) throw e; }
      recordCheck(task, "drawing", "pass", { attempt: attempt + 1 });
      return { id, cost };
    } catch (e) {
      failure = e;
      throwIfStopped(task);
      recordCheck(task, "drawing", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, cause: "frame", reason: e.message });
      note(`Stick Story · frame redraw after: ${String(e.message).slice(0, 160)}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  throw Error("Stick Story artwork failed: " + failure.message);
}

/**
 * Draw (or reuse) every frame of a board. `frames` are {scene, framing, place} in reel order.
 * Returns the artwork IDs in the same order and the total MuAPI cost.
 */
export async function drawStickFrames(frames, task, onStage = () => {}, note = () => {}) {
  const character = stickCharacter();
  const run = limiter(4);
  const ids = new Array(frames.length);
  let done = 0, cost = 0, reused = 0;
  const progress = () => onStage(`Stick Story · painting frames ${done}/${frames.length}`);
  progress();
  const one = async (i, ref) => {
    const { framing, scene, place } = frames[i];
    const result = await run(() => draw(character, { framing, scene, place, ref }, task, note));
    ids[i] = result.id;
    cost += result.cost;
    if (result.reused) reused++;
    done++;
    progress();
    if (done === 1 || result.reused) task.artworkPreview = { url: "/api/style-assets/stickstory/file/scenes/" + result.id + "/image" };
    return result.id;
  };
  const places = new Map();
  frames.forEach((f, i) => { const k = f.place; places.set(k, [...(places.get(k) ?? []), i]); });
  // A place is anchored on its first wide or medium frame: a close-up or detail would teach the
  // illustrator a tabletop instead of the room.
  await Promise.all([...places.values()].map(async (indexes) => {
    const first = indexes.find((i) => ["wide", "medium"].includes(frames[i].framing)) ?? indexes[0];
    const anchor = await one(first, undefined);
    await Promise.all(indexes.filter((i) => i !== first).map((i) => one(i, anchor)));
  }));
  await locateFaces(ids, task, onStage);
  return { ids, cost, reused };
}

// ── Faces ──────────────────────────────────────────────────────────────────
// Nothing on screen may cover a character's face, so every frame records where the heads are.
// Codex inspects the painted frames (six per request) and the boxes are kept in art.json.
const validBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) && b[2] > b[0] && b[3] > b[1];
const FACE_PROMPT = 'Each attached image is one painted story frame, in order. Locate the head of EVERY character: the round head of each stick figure (white or grey, with or without a face drawn), including heads that are partly cut off by the frame edge. Ignore hands, clocks, lamps and other round objects. Return {"images":[{"faces":[[left,top,right,bottom]]}]} with one entry per image in the same order; coordinates are fractions of that full image from 0 to 1, bounding the whole head. Use an empty list when no head is visible.';

export async function locateFaces(ids, task, onStage = () => {}) {
  const todo = [...new Set(ids)].filter((id) => !Array.isArray(registeredFrame(id).faces));
  for (let i = 0; i < todo.length; i += 6) {
    throwIfStopped(task);
    const batch = todo.slice(i, i + 6);
    onStage(`Stick Story · locating faces ${Math.min(i + 6, todo.length)}/${todo.length}`);
    const images = [];
    for (const id of batch) {
      const dir = path.join(library(), id);
      if (!fs.existsSync(path.join(dir, "review.jpg"))) await exec(PYTHON, [path.join(ROOT, "scripts", "stickstory-art.py"), "--review", dir]);
      images.push(path.join(dir, "review.jpg"));
    }
    let answer;
    for (let attempt = 0; attempt < 2 && !answer; attempt++) {
      const check = await codexJSON(FACE_PROMPT, { images: batch.length }, task, images).catch((e) => ({ error: e.message }));
      if (Array.isArray(check.images) && check.images.length === batch.length &&
        check.images.every((im) => Array.isArray(im?.faces) && im.faces.every(validBox))) answer = check.images;
      else recordCheck(task, "face locate", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, reason: check.error || "The face boxes were incomplete." });
    }
    if (!answer) throw Error("Stick Story: could not locate the faces in the painted frames.");
    batch.forEach((id, k) => {
      const file = path.join(library(), id, "art.json");
      const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
      manifest.faces = answer[k].faces.map((b) => b.map((v) => +v.toFixed(4)));
      fs.writeFileSync(file + ".tmp", JSON.stringify(manifest, null, 2));
      fs.renameSync(file + ".tmp", file);
    });
  }
}

export function stickAssets(shots) {
  const ids = [...new Set(shots.flatMap((s) => (s.frames ?? []).map((f) => f.art)))];
  return Object.fromEntries(ids.map((id) => {
    const { framing, scene, place, faces } = registeredFrame(id);
    return [id, { file: "stickstory/" + id + "/scene.webp", framing, scene, place, faces: faces ?? [] }];
  }));
}

export function stageStickAssets(assets, publicDir) {
  for (const [id, { file }] of Object.entries(assets)) {
    const dest = path.join(publicDir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(library(), id, "scene.webp"), dest, fs.constants.COPYFILE_FICLONE);
  }
}
export const stickFramePath = (id) => path.join(library(), id, "scene.webp");
