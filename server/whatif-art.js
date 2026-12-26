import {ensembleFiles} from "../shared/whatif-ensemble.ts";
// Reusable empty locations and illustrated inserts share a shape, but never a cache key.
import { hotelPlate } from "../shared/whatif-hotel.ts";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { angles, hallAngles } from "../shared/whatif.ts";
import { PUBLIC, ROOT } from "./config.js";
import { askCodex } from "./codex.js";
import { throwIfStopped } from "./operation.js";

const exec = promisify(execFile);
const library = path.join(ROOT, "assets", "whatif", "library");
const frame = (id) => path.join(library, id, "scene.webp");
const direction =
  "Original 16:9 animated family comedy. A detailed dimensional everyday environment with rounded edges, soft contact shadows, directional sunlight and saturated accents. Match the supplied visual reference. No text, logos, captions, panels or borders.";
function artworkRequest(kind, scene) {
  const suitcase = kind === "insert" && /\b(suitcases?|luggage|carry[ -]?on)\b/i.test(scene);
  const prompt = [
    direction,
    kind === "set"
      ? "An EMPTY location without characters. Show an unobstructed foreground floor across the bottom third for the animated lead, horizon at 47 percent, straight verticals, wide cinematic camera just below waist height."
      : "One full-screen action or detail shot. Match the round-faced lead with dark ink contours, dark tuft, teal hoodie, yellow cuffs and navy pants exactly when present. Show only the subjects requested. Leave faces clear and the important action in the central 80 percent.",
    ...(suitcase
      ? [
          "Match the reference's wide orange suitcase, proportions, handle, mountain sticker, wheels, dark ink outlines and cel shading.",
        ]
      : []),
    "Shot description: " + scene,
    "Use image generation exactly once. Return the PNG path.",
  ].join("\n");
  const ref = path.join(
    PUBLIC,
    "whatif",
    kind === "set" ? "kitchen.webp" : suitcase ? "suitcase.webp" : "lead.webp",
  );
  const id = createHash("sha256").update(prompt).update(fs.readFileSync(ref)).digest("hex").slice(0, 32);
  return { id, prompt, ref };
}
export function artworkEstimate(board) {
  const ids = new Set(
    board.filter((s) => s.illustration).map((s) => artworkRequest("insert", s.illustration).id),
  );
  const missing = [...ids].filter((id) => !fs.existsSync(frame(id))).length;
  return { newDrawings: missing, reused: ids.size - missing };
}
export function registeredInsert(id) {
  if (!/^[a-f0-9]{32}$/.test(id) || !fs.existsSync(frame(id))) return;
  return frame(id);
}
export async function whatIfArt(kind, scene, task, onStage, draw = askCodex) {
  const { id, prompt, ref } = artworkRequest(kind, scene);
  if (fs.existsSync(frame(id))) return id;
  fs.mkdirSync(library, { recursive: true });
  const temp = fs.mkdtempSync(path.join(library, ".draw-"));
  try {
    throwIfStopped(task);
    onStage(kind === "set" ? "Drawing location" : "Drawing action insert");
    const result = await draw({ system: "", user: prompt }, task, {
      imageReference: ref,
      generateImage: true,
    });
    throwIfStopped(task);
    await exec("ffmpeg", [
      "-loglevel",
      "error",
      "-i",
      result.image,
      "-vf",
      "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080",
      "-frames:v",
      "1",
      "-quality",
      "94",
      path.join(temp, "scene.webp"),
    ]);
    fs.writeFileSync(path.join(temp, "art.json"), JSON.stringify({ kind, scene }));
    try {
      fs.renameSync(temp, path.join(library, id));
    } catch (error) {
      if (!fs.existsSync(frame(id))) throw error;
    }
    return id;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

export function whatIfAssets(shots, rehearsalPlates) {
  if (shots[0]?.version === 2) return hybridAssets(shots, rehearsalPlates);
  const ids = new Set();
  for (const shot of shots) {
    if (shot.place !== "kitchen") ids.add(shot.place);
    for (const beat of shot.beats) if (beat.art) ids.add(beat.art);
  }
  for (const id of ids)
    if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id) || !fs.existsSync(frame(id)))
      throw Error("Missing What If artwork. Regenerate the storyboard.");
  return [...ids];
}

export function stageWhatIf(ids, dir) {
  const root = path.join(dir, "whatif");
  fs.mkdirSync(root, { recursive: true });
  if (!Array.isArray(ids)) {
    for (const file of ids.files) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.copyFileSync(
        file.startsWith("v2/") ? path.join(PUBLIC, "whatif", file) : frame(file.slice(0, -5)),
        path.join(root, file),
      );
    }
    return;
  }
  fs.copyFileSync(path.join(PUBLIC, "whatif", "kitchen.webp"), path.join(root, "kitchen.webp"));
  for (const id of ids) fs.copyFileSync(frame(id), path.join(root, id + ".webp"));
}

// A job carries its own camera calibration and only the plates its director selected.
function hybridAssets(board, rehearsalPlates) {
  const root = path.join(PUBLIC, "whatif", "v2");
  const files = new Set();
  function register(file) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) throw Error("Missing What If v2 asset: " + file);
    files.add("v2/" + file);
    return full;
  }
  if(board[0].production==="ensemble"){
    // Use only names derived from the registered board, including for
    // previews. A miss should fail here, not half way through a render.
    for (const {design:d} of board) if(d?.location) {
      if (!registeredInsert(d.backdrop)) throw Error("Missing illustrated What If room. Regenerate the storyboard.");
      const file=d.backdrop+".webp";
      if(!rehearsalPlates || rehearsalPlates.has(file)) files.add(file);
    }
    for (const file of ensembleFiles(board))
      if (!rehearsalPlates || rehearsalPlates.has("v2/" + file)) register(file);
    if (rehearsalPlates) {
      for (const file of rehearsalPlates)
        if (!files.has(file)) throw Error("Unregistered view in What If rehearsal: " + file);
    }
    const cast=[...new Set(["hero",...board.flatMap(s=>[s.partner,s.passenger]).filter(v=>v&&v!=="solo")])];
    return {board,assets:{version:2,production:"ensemble",cast},files:[...files]};
  }
  if (board[0].production === "clifftop") {
    const cast = new Set();
    for (const view of board.flatMap((s) => s.views)) {
      const file = hotelPlate(view);
      if (file) register(file.slice(3));
      for (const role of [view.hotel.actor, view.hotel.partner]) if (role !== "solo") cast.add(role);
    }
    return { board, assets: { version: 2, production: "clifftop", cast: [...cast] }, files: [...files] };
  }
  const load = (name) => JSON.parse(fs.readFileSync(register(name + ".json"), "utf8"));
  const cameras = {};
  for (const shot of board)
    if (shot.place === "insert") {
      if (!/^[a-f0-9]{32}$/.test(shot.art) || !fs.existsSync(frame(shot.art)))
        throw Error("Missing What If artwork.");
      files.add(shot.art + ".webp");
    }
  for (const name of new Set(board.flatMap((s) => s.views.map((v) => v.angle)))) {
    if (name === "insert") continue;
    if (![...angles, ...hallAngles].includes(name)) throw Error("Unregistered camera");
    cameras[name] = load(name);
    if (hallAngles.includes(name)) {
      register(name + "-0.webp");
      continue;
    }
    if (name === "track") {
      for (let i = 0; i < cameras[name].frames.length; i++) {
        register("track-" + i + ".webp");
        register("counter-" + i + ".webp");
      }
      continue;
    }
    for (const i of name === "door" ? Array.from({ length: 21 }, (_, i) => i) : [0, 20])
      register(name + "-" + i + ".webp");
  }
  if (cameras.exchange && board.some((s) => s.events.some((e) => e.action === "hover"))) {
    cameras.landing = load("landing");
    register("landing-0.webp");
  }
  const marks = load("marks");
  return {
    board,
    assets: {
      version: 2,
      cast: board.some((s) => s.place === "hall") ? ["hero-v2", "sister-v2"] : ["hero-v2"],
      cameras,
      marks,
    },
    files: [...files],
  };
}
export const whatIfFiles = (plan) =>
  Array.isArray(plan) ? ["kitchen", ...plan].map((id) => id + ".webp") : plan.files;
