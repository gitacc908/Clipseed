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
  for (const a of patch.assets ?? []) {
    if (!used.has(a.id)) throw Error("Remove unused replacement asset requests.");
    if (assets.has(a.id) && (assets.get(a.id).description !== a.description || (assets.get(a.id).kind ?? "movement") !== (a.kind ?? "movement")))
      throw Error("Give the revised drawing a fresh asset ID. Other shots can still use the original.");
    assets.set(a.id, a);
  }
  return { scenes, assets: [...assets.values()] };
}

export function readBoardJSON(answer) {
  const raw = answer.trim();
  return JSON.parse(raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? raw);
}
