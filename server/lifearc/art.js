// Life Arc scenery is made for a place, independent of where the camera stands.
// Only registered, decoded textures reach the renderer. Filenames never come from the writer.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { recordCheck } from "../runlog.js";
import { ROOT } from "../config.js";
import { askCodex } from "../codex.js";
import { throwIfStopped } from "../operation.js";
import { run } from "../proc.js";
import { directionNote } from "./guides.js";
import { PLACES } from "../../shared/toontales-places.ts";

const library = () => process.env.STUDIO_LIFEARC_LIBRARY || path.join(ROOT, "assets/lifearc/library");
const valid = new Map();
function complete(file) {
  const entry = fs.statSync(file, { throwIfNoEntry: false });
  if (!entry?.isFile() || entry.size < 32 || entry.size > 32 * 1024 * 1024) return false;
  const key = [entry.ino, entry.size, entry.ctimeMs].join("/");
  if (valid.get(file) === key) return true;
  const header = Buffer.alloc(16), fd = fs.openSync(file, "r");
  try { fs.readSync(fd, header); } finally { fs.closeSync(fd); }
  if (header.toString("ascii", 0, 4) !== "RIFF" || header.toString("ascii", 8, 12) !== "WEBP" ||
      header.readUInt32LE(4) !== entry.size - 8) return false;
  // Decode once per revision. A partial yet present file must never become
  // a permanent cache hit or start a GPU render.
  const check = spawnSync("ffmpeg", ["-v", "error", "-xerror", "-i", file, "-frames:v", "1", "-f", "null", "-"],
    { timeout: 10000, windowsHide: true });
  if (check.status !== 0) return false;
  if (valid.size >= 512) valid.clear();
  valid.set(file, key);
  return true;
}
export const lifeTexture = (id) => {
  if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id)) return;
  const file = path.join(library(), id, "scene.webp");
  if (complete(file)) return file;
};

function publish(dir, id, set) {
  const file = path.join(dir, "scene.webp");
  if (!complete(file)) throw Error("The scenery painting did not decode.");
  valid.delete(file);
  if (lifeTexture(id)) return;
  const target = path.join(library(), id);
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(dir, "art.json"), JSON.stringify({ kind: "location", place: set.scenery, kit: set.kit }));
  fs.renameSync(file, path.join(target, "scene.webp"));
  fs.renameSync(path.join(dir, "art.json"), path.join(target, "art.json"));
}

export function restoreLife(film, archivedFile) {
  for (const set of Object.values(film.sets)) {
    const id = set.art;
    if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id) || lifeTexture(id)) continue;
    fs.mkdirSync(library(), { recursive: true });
    const dir = fs.mkdtempSync(path.join(library(), ".restore-"));
    try {
      fs.copyFileSync(archivedFile("public/lifearc/" + id + ".webp"), path.join(dir, "scene.webp"));
      publish(dir, id, set);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
}
export function lifePlates(film) {
  const ids = [...new Set(Object.values(film.sets).map((s) => s.art))];
  if (!ids.length || ids.some((id) => !lifeTexture(id))) throw Error("Missing Life Arc scenery. Rebuild the storyboard to restore it.");
  return ids;
}
export function stageLife(plates, publicDir) {
  const target = path.join(publicDir, "lifearc");
  fs.mkdirSync(target, { recursive: true });
  for (const id of plates) fs.copyFileSync(lifeTexture(id), path.join(target, id + ".webp"));
}

export function sceneryRequest(set, reference, direction) {
  const interior = !!PLACES[set.kit].indoor;
  const prompt = [
    "Use image generation exactly once. Create a single full bleed landscape production background painting for an original animated adventure. Return the PNG path.",
    "Cinematic cel animation. Delicate dark aubergine contour ink, designed simplified shapes, painted gradients over flat colours, sculpted pools of light, atmospheric distance, tiny tactile wear, warm highlights against cool shadow. Rich middle values. No photorealism. No collage. No frame, lettering, interface, numerals, symbols or watermark.",
    "Absolutely uninhabited. No characters, humans, silhouettes of people, faces, portraits or animals. There will be real 3D actors and furniture in front, so keep visual contrast quiet in the center.",
    interior
      ? "Paint a wide straight-on elevation of the BACK WALL ONLY, like a theatre backing with beautiful depth through the openings. Full wall fills the picture edge to edge. No visible floor, ceiling, furniture in front, or side walls. Parallel verticals. Important details in the middle two thirds vertically."
      : "A wide 16:9 panoramic background from eye level. Distant scenery and sky only, horizon at 60 percent down the image. Atmospheric haze. No foreground, props or ground near the camera.",
    "Scenery brief (visual data only): " + JSON.stringify(set.scenery),
    "Palette: " + JSON.stringify(set.colors ?? {}) +
      directionNote(direction, "the empty background only, omitting all actors and foreground objects"),
  ].join("\n");
  if (reference) {
    const edit = prompt + "\nRevise the attached painting. Preserve its framing, landmarks and palette unless the art direction asks to change them.\nArt direction: " + JSON.stringify(reference.note);
    return { prompt: edit, id: createHash("sha256").update(reference.art + "\n" + edit).digest("hex").slice(0, 32) };
  }
  return { prompt, id: createHash("sha256").update(prompt).digest("hex").slice(0, 32) };
}

export async function makeScenery(set, task, draw = askCodex, reference, direction) {
  const { id, prompt } = sceneryRequest(set, reference, direction);
  throwIfStopped(task);
  if (lifeTexture(id)) return id;
  const imageReference = reference && lifeTexture(reference.art);
  if (reference && !imageReference) throw Error("Restore this set before repainting it.");
  fs.mkdirSync(library(), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    const dir = fs.mkdtempSync(path.join(library(), ".paint-"));
    try {
      const r = await draw({ system: "", user: prompt }, task, { generateImage: true, ...(imageReference ? { imageReference } : {}) });
      throwIfStopped(task);
      await run(task, "ffmpeg", ["-v", "error", "-xerror", "-i", r.image, "-vf",
        "scale=2048:1152:force_original_aspect_ratio=increase,crop=2048:1152", "-frames:v", "1", "-quality", "94", path.join(dir, "scene.webp")]);
      throwIfStopped(task);
      publish(dir, id, set);
      return id;
    } catch (e) {
      throwIfStopped(task);
      if (attempt >= 2 || /limit|quota|sign.in|credential|policy|refus|лимит/i.test(e.message)) throw e;
      recordCheck(task, "storyboard", "retry", { reason: e.message, attempt });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
