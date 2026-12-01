// One identity per video. The render workspace snapshots the selected pack with the other public assets.
import fs from "node:fs";
import path from "node:path";
import { PUBLIC } from "./config.js";

import { animeMoves } from "./anime-moves.js";

const root = path.join(PUBLIC, "anime");
const cels = ["point", "squat", "high", "low", "lunge", "press", "host", "speak"];
export function animePack(id = "ren", code = "") {
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id)) throw new Error("Invalid anime character ID.");
  const dir = path.join(root, id);
  let rig;
  try { rig = JSON.parse(fs.readFileSync(path.join(dir, "rig.json"), "utf8")); }
  catch { throw new Error(`Missing character pack: ${id}/rig.json`); }
  for (const cel of cels) {
    const data = rig?.cels?.[cel];
    if (!Array.isArray(data?.size) || data.size.length !== 2 || !data.size.every(v => Number.isFinite(v) && v > 0) ||
        !fs.existsSync(path.join(dir, cel + ".webp"))) throw new Error(`Incomplete anime character: ${id}/${cel}`);
    for (const point of Object.values(data.anchors || {})) {
      if (!Array.isArray(point) || point.length!==2 || !point.every(n=>Number.isFinite(n) && n>=0 && n<=1))
        throw Error(`Invalid visual anchor: ${id}/${cel}`);
    }
    for (const area of Object.values(data.areas || {})) {
      if (!Array.isArray(area) || area.length !== 5 || !area.every(Number.isFinite))
        throw new Error(`Invalid muscle highlight: ${id}/${cel}`);
    }
  }
  let moves = animeMoves(id);
  // Studio-authored boards contain literal JSON. Handwritten TSX may choose assets dynamically.
  const literal = code.match(/const shots:\s*AnimeShot\[\]\s*=\s*(\[[\s\S]*?\]);\s*export const Scene/);
  if (literal) {
    let shots;
    try { shots = JSON.parse(literal[1]); } catch { /* Dynamic TSX keeps access to the complete pack. */ }
    if (Array.isArray(shots)) {
      const selected = {};
      for (const shot of shots) if (shot?.pose === "movement") {
        if (!Object.hasOwn(moves, shot.asset)) throw new Error("Missing anime illustration for " + id + ": " + shot.asset);
        selected[shot.asset] = moves[shot.asset];
      }
      moves = selected;
    }
  }
  return { id, name: String(rig.name || id), cels: rig.cels, moves };
}

export function listAnimePacks() {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    try { const { id, name } = animePack(e.name); return [{ id, name }]; }
    catch { return []; }
  }).sort((a, b) => a.id === "ren" ? -1 : b.id === "ren" ? 1 : a.name.localeCompare(b.name));
}
