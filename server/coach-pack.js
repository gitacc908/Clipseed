// Registered coach artwork for Gym Motion and Gym Comic: public/<style>/<coach>/pack.json,
// written by scripts/muapi_pack.py. Kept free of writer imports so params.js can use it.
import fs from "node:fs";
import path from "node:path";
import { PUBLIC } from "./config.js";

export const COACHES = { gymmotion: "dex", gymcomic: "goro" };
export const isCoachStyle = (theme) => Object.hasOwn(COACHES, theme);

export function coachPack(style, id = COACHES[style]) {
  const file = path.join(PUBLIC, style, id, "pack.json");
  if (!fs.existsSync(file)) throw Error(`The ${style} coach pack "${id}" is not installed. Run scripts/muapi_pack.py.`);
  const pack = JSON.parse(fs.readFileSync(file, "utf8"));
  const poses = Object.fromEntries(Object.entries(pack.poses).filter(([pose]) => fs.existsSync(path.join(PUBLIC, style, id, pose + ".webp"))));
  if (!Object.keys(poses).length) throw Error(`The ${style} coach pack "${id}" has no artwork.`);
  return { id, name: pack.name, style, kind: pack.kind, poses };
}
