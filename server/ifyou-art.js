// Background plates for If You Were: only a place the drawn sets cannot stand in for is painted, once, and kept for later films.
// The puppets, props, weather and screens are always drawn by src/ifyou, so a plate is an empty location.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { PUBLIC, ROOT } from "./config.js";
import { askCodex } from "./codex.js";
import { throwIfStopped } from "./operation.js";

const exec = promisify(execFile);
const library = () => process.env.STUDIO_IFYOU_LIBRARY || path.join(ROOT, "assets", "ifyou", "library");
const frame = (id) => path.join(library(), id, "scene.webp");
export const ifYouArtId = (id) => typeof id === "string" && /^[a-f0-9]{32}$/.test(id) && fs.existsSync(frame(id));

function request(scene) {
  const prompt = [
    "Draw one EMPTY background location for an original 2D animated series, in exactly the drawing style of the reference: flat clean vector shapes, thin even dark ink outlines (#1C1826), soft solid colours with at most one shade per object, no texture, no gradient lighting effects, no photo or 3D look.",
    "16:9, straight-on camera at eye level like a stage set. The floor or ground begins at 59 percent of the height and fills everything below it, plain and unobstructed, because animated characters stand there. Keep furniture and scenery against the back, above that line. Everything looks lit by ordinary daylight unless the description says otherwise.",
    "No vignette and no darkened corners. No people, no characters, no animals, no words, letters, logos or watermarks, no border.",
    "Location: " + scene,
    "Use image generation exactly once. Return the PNG path.",
  ].join("\n");
  const ref = path.join(PUBLIC, "ifyou", "style.webp");
  return { prompt, ref, id: createHash("sha256").update(prompt).update(fs.readFileSync(ref)).digest("hex").slice(0, 32) };
}
/** Plates already painted, so a new film can choose one instead of paying for another. */
export function ifYouLibrary(limit = 40) {
  let ids = [];
  try { ids = fs.readdirSync(library()).filter(ifYouArtId); } catch { /* nothing painted yet */ }
  return ids.flatMap((id) => {
    try { return [{ id, scene: JSON.parse(fs.readFileSync(path.join(library(), id, "art.json"), "utf8")).scene, at: fs.statSync(frame(id)).mtimeMs }]; } catch { return []; }
  }).sort((a, b) => b.at - a.at).slice(0, limit).map(({ id, scene }) => ({ id, scene }));
}
export async function ifYouArt(scene, task, onStage = () => {}, draw = askCodex) {
  const { id, prompt, ref } = request(scene);
  if (ifYouArtId(id)) return id;
  fs.mkdirSync(library(), { recursive: true });
  const temp = fs.mkdtempSync(path.join(library(), ".draw-"));
  try {
    throwIfStopped(task);
    onStage("Drawing a new location");
    const result = await draw({ system: "", user: prompt }, task, { imageReference: ref, generateImage: true });
    throwIfStopped(task);
    await exec("ffmpeg", ["-loglevel", "error", "-i", result.image, "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080",
      "-frames:v", "1", "-quality", "92", path.join(temp, "scene.webp")]);
    fs.writeFileSync(path.join(temp, "art.json"), JSON.stringify({ kind: "set", scene }));
    try { fs.renameSync(temp, path.join(library(), id)); } catch (e) { if (!ifYouArtId(id)) throw e; }
    return id;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
/** The plates a storyboard needs. A missing one stops the render before it starts. */
export function ifYouAssets(shots) {
  const ids = [...new Set(Object.values(shots[0]?.places ?? {}).map((p) => p.art).filter(Boolean))];
  for (const id of ids) if (!ifYouArtId(id)) throw Error("Missing If You Were background. Regenerate the storyboard.");
  return { plates: ids };
}
export function stageIfYou({ plates }, dir) {
  const root = path.join(dir, "ifyou");
  fs.mkdirSync(root, { recursive: true });
  for (const id of plates) fs.copyFileSync(frame(id), path.join(root, id + ".webp"));
}
