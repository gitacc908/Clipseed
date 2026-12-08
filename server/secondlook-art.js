import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PYTHON } from "./config.js";
import { askCodex } from "./codex.js";
import { codexJSON } from "./artwork-review.js";
import { throwIfStopped } from "./operation.js";
import { recordCheck } from "./runlog.js";

const exec = promisify(execFile);
const library = () => path.join(ROOT, "assets", "secondlook", "library");
export const storyArtId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
const ink =
  "An original editorial mystery illustration, drawn with irregular dark ink and dry-brush hatching, deep Prussian blue shadows and amber practical light on warm paper. Dramatic naturalistic perspective, understated expressive faces and a recognizable silhouette. Full-bleed 9:16 portrait. No panels, frames, comic bubbles, captions, branding or decorative type.";

export function registeredArt(id) {
  if (!storyArtId(id)) throw Error("Invalid Second Look artwork ID.");
  const dir = path.join(library(), id);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "art.json"), "utf8"));
  if (!validBox(manifest.box) || !fs.existsSync(path.join(dir, "scene.webp")))
    throw Error("Incomplete Second Look artwork: " + id);
  return manifest;
}
// Give the writer relevant registered openings. A detail image belongs to its opening.
export function storyArtChoices(text) {
  if (!fs.existsSync(library())) return [];
  const terms = new Set(
    String(text)
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu) || [],
  );
  const matches = [];
  for (const id of fs.readdirSync(library()).filter(storyArtId)) {
    let art;
    try {
      art = registeredArt(id);
    } catch (error) {
      if (error.code === "ENOENT" || error instanceof SyntaxError) continue;
      throw error;
    }
    if (art.parent) continue;
    const words = new Set((art.scene + " " + art.target).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
    const score = [...terms].filter((term) => words.has(term)).length;
    if (score)
      matches.push({ id, score, kind: art.kind, scene: art.scene, target: art.target, detail: art.detail });
  }
  return matches.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, 8);
}

function validBox(box) {
  return (
    Array.isArray(box) &&
    box.length === 4 &&
    box.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    box[2] - box[0] > 0.015 &&
    box[3] - box[1] > 0.009
  );
}

async function register(board, parent, task, onStage, correctionNote = "") {
  const design = {
    scene: board.scene,
    detail: board.detail,
    target: board.target,
    kind: board.kind,
    parent,
    ...(correctionNote ? { correction: correctionNote } : {}),
  };
  const id = createHash("sha256")
    .update(JSON.stringify([ink, 1, design]))
    .digest("hex")
    .slice(0, 32);
  const dest = path.join(library(), id);
  if (fs.existsSync(path.join(dest, "art.json"))) return { id, ...registeredArt(id) };
  fs.mkdirSync(library(), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(library(), ".build-"));
  try {
    const target =
      board.kind === "clock"
        ? "Draw the target as a clean, round, front-facing, perfectly HANDLESS clock face. Hour marks or numerals are fine. Studio adds ALL moving hands."
        : board.kind === "inscription"
          ? "The target writing surface must be light-colored, front-facing, unobstructed and EMPTY. Studio will typeset the inscription there."
          : "The specified physical evidence must be visible and legible on closer inspection.";
    const framing = parent
      ? "Draw a matched close-up from the attached opening scene, with the exact same objects, materials and person. Center the clue around 42% of frame height."
      : "Draw the complete opening scene. Compose the clue near the middle of the image, taking at least one third of the image width so we can crop it. Keep the lower quarter available for subtitles.";
    const prompt = [
      ink,
      framing,
      target,
      JSON.stringify(design),
      "Use the image generation tool exactly once and return the generated PNG path.",
    ].join("\n");
    let correction = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      throwIfStopped(task);
      onStage("Second Look · illustrating the " + (parent ? "clue" : "opening"));
      const reference = parent ? path.join(library(), parent, "scene.webp") : undefined;
      const image = await askCodex({ system: "", user: prompt + correction }, task, {
        generateImage: true,
        imageReference: reference,
      });
      throwIfStopped(task);
      await exec(PYTHON, [path.join(ROOT, "scripts", "secondlook-art.py"), image.image, tmp]);
      onStage("Second Look · locating the clue in the artwork");
      const check = await codexJSON(
        'Locate the physical clue target in this actual portrait. Return {"usable":true,"reason":"short description","box":[left,top,right,bottom],"cropReadable":true}. Coordinates are fractions of the entire frame, from zero to one. Bound just the clock face (exclude its case), blank writing area, or specific scenic clue. For a clock or inscription check that the face is front-facing and free of existing hands or lettering respectively. For scenery check the requested evidence. A wide shot can be usable with cropReadable false if a matched close-up would be needed. A close-up must clearly show the requested target. Assess the attached image, not the design alone.',
        design,
        task,
        [path.join(tmp, "review.png")],
      );
      if (check.usable === true && validBox(check.box) && (!parent || check.cropReadable === true)) {
        const manifest = {
          ...design,
          box: check.box,
          cropReadable: check.cropReadable === true,
          observation: String(check.reason || ""),
        };
        fs.rmSync(path.join(tmp, "review.png"));
        fs.writeFileSync(path.join(tmp, "art.json"), JSON.stringify(manifest, null, 2));
        throwIfStopped(task);
        try {
          fs.renameSync(tmp, dest);
        } catch (e) {
          if (!["EEXIST", "ENOTEMPTY"].includes(e.code) || !fs.existsSync(path.join(dest, "art.json"))) throw e;
        }
        recordCheck(task, "drawing", "pass", { attempt: attempt + 1 });
        return { id, ...registeredArt(id) };
      }
      recordCheck(task, "drawing", attempt === 1 ? "fail" : "retry", { attempt: attempt + 1, cause: parent ? "clue" : "opening",
        reason: String(check.reason || "The target is missing or too hard to read.") });
      correction =
        "\nRedraw to fix this visual review: " +
        String(check.reason || "The target is missing or too hard to read.");
    }
    throw Error("Second Look artwork failed inspection." + correction);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export async function storyArtwork(board, task, onStage) {
  const wide = board.reuseOpening
    ? { id: board.reuseOpening, ...registeredArt(board.reuseOpening) }
    : await register(board, "", task, onStage);
  task.artworkPreview = { url: "/motion-lab/public/secondlook/" + wide.id + "/scene.webp" };
  if (board.reuseOpening) onStage("Second Look · reusing the registered opening");
  const detail =
    wide.cropReadable && wide.box[2] - wide.box[0] >= 0.18 ? wide : await register(wide, wide.id, task, onStage);
  task.artworkPreview = { url: "/motion-lab/public/secondlook/" + detail.id + "/scene.webp" };
  return { wide: wide.id, detail: detail.id };
}
export async function repairStoryArt(shots, issue, task, onStage) {
  const [opening, clue, ending] = shots;
  const board = registeredArt(opening.art);
  if (issue.view === "clue") {
    const fresh = await register(board, opening.art, task, onStage, issue.reason);
    return [opening, { ...clue, art: fresh.id }, ending];
  }
  const fresh = await register(board, "", task, onStage, issue.reason);
  const detail =
    fresh.cropReadable && fresh.box[2] - fresh.box[0] >= 0.18
      ? fresh
      : await register(board, fresh.id, task, onStage);
  return [
    { ...opening, art: fresh.id },
    { ...clue, art: detail.id },
    { ...ending, art: fresh.id },
  ];
}
export function storyAssets(shots) {
  return Object.fromEntries(
    [...new Set(shots.map((s) => s.art))].map((id) => {
      const { box, observation, scene, detail, target } = registeredArt(id);
      return [id, { file: "secondlook/" + id + "/scene.webp", box, observation, scene, detail, target }];
    }),
  );
}
export function stageStoryAssets(assets, publicDir) {
  for (const [id, { file }] of Object.entries(assets)) {
    const dest = path.join(publicDir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(library(), id, "scene.webp"), dest, fs.constants.COPYFILE_FICLONE);
  }
}
