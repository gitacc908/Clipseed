import crypto from "node:crypto";
import { canContinue } from "../../shared/anime-directions.ts";

// The writer can replace only the indexed rows rejected by the visual reviewer.
// Keep shared asset requests until their last use is removed.
export function mergeShotRepairs(board, patch, issues, style) {
  const wanted = new Set(issues.map(issue => issue.index));
  const scenes = [...board.scenes];
  if (!Array.isArray(patch?.replacements)) throw Error("Return numbered shot replacements.");
  for (const { index, scene } of patch.replacements) {
    if (!wanted.delete(index) || !scene || typeof scene !== "object" || Array.isArray(scene))
      throw Error("Replace each rejected shot exactly once, using its zero-based index.");
    scenes[index] = scene;
  }
  if (wanted.size) throw Error("Return a replacement for every rejected shot. Missing zero-based indices: " + [...wanted].join(", ") + ".");
  if (style === "anime") {
    // A replacement can break the camera link on either side of the cut.
    for (const { index } of patch.replacements) {
      for (const at of [index, index + 1]) {
        if (scenes[at]?.continueShot && !canContinue(scenes[at - 1], scenes[at])) {
          scenes[at] = { ...scenes[at] };
          delete scenes[at].continueShot;
        }
      }
    }
  }
  const field = style === "chalkgym" ? "exercise" : "asset";
  const used = new Set(scenes.map(s => s[field]));
  const assets = new Map((board.assets ?? []).filter(a => used.has(a.id)).map(a => [a.id, a]));
  const replaced = new Set(patch.replacements.map(r => r.index));
  // Two bookkeeping slips are corrected here instead of being refused, which used to spend a whole repair attempt
  // each time (seen 2026-12-07): a request no shot uses is dropped, and a revised design that kept an ID already
  // requested gets its own ID in the replaced shots, while other shots keep the original.
  for (const request of patch.assets ?? []) {
    if (!request?.id || !used.has(request.id)) continue;
    let a = request;
    const earlier = assets.get(a.id);
    if (earlier && (earlier.description !== a.description || (earlier.kind ?? "movement") !== (a.kind ?? "movement"))) {
      const id = a.id.replace(/-[0-9a-f]{10}$/, "").slice(0, 43) + "-" +
        crypto.createHash("sha256").update(String(a.description) + "\n" + (a.kind ?? "movement")).digest("hex").slice(0, 10);
      for (const index of replaced) if (scenes[index]?.[field] === a.id) scenes[index] = { ...scenes[index], [field]: id };
      if (!scenes.some(s => s[field] === request.id)) assets.delete(request.id);
      a = { ...a, id };
    }
    assets.set(a.id, a);
  }
  return { scenes, assets: [...assets.values()] };
}

export function readBoardJSON(answer) {
  const raw = answer.trim();
  const text = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw;
  try { return JSON.parse(text); }
  catch (e) {
    // A reply with a sentence or a fenced block around the JSON still carries a usable board.
    const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw e;
    return JSON.parse(raw.slice(start, end + 1));
  }
}
