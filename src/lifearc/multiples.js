import { G, cos, sin } from "../toontales/engine.js";
import { soupBowl } from "./liquid.js";
import { repeatable } from "../../shared/toontales.ts";

// Keep one addressable object. An actor can pick it up and leave the rest
// on the table. Explicit placements override counts inferred from prose.
export function countOnSurface(placement, shot, spec) {
  if (!repeatable(spec)) return 1;
  if (placement.copies !== undefined) return Number.isInteger(placement.copies) && placement.copies >= 1 && placement.copies <= 6 ? placement.copies : 1;
  if (spec.kit !== "soup" || !shot?.story) return 1;
  const beat = shot.story.toLowerCase();
  if (!/\b(?:sets?|lays?|places?|serves?|laid|places set for)\b/.test(beat)) return 1;
  if (!/\b(?:soup|broth)\b/.test(beat) || /\b(?:empty bowls|only one|used to|imagines?)\b.{0,12}bowls?\b/.test(beat)) return 1;
  const named = beat.match(/\b(two|three|four|five|six) (?:matching |steaming |soup )?bowls\b/);
  if (named) return ["two", "three", "four", "five", "six"].indexOf(named[1]) + 2;
  if (/\ba bowl of soup for\b[^.]{1,55}\bone for\b[^.]{1,56}\b(?:a |the )?third\b/.test(beat)) return 3;
  return 1;
}

// Pack a row or two staggered rows inside the actual top. A third place
// across from a pair is legible from either side of the room.
export function layoutGroup(top, extent, count) {
  const w = extent.x, d = extent.z;
  const width = top.w - w - .036, depth = top.d - d - .036;
  if (width < 0 || depth < 0) return;
  const c = cos(top.yaw), s = sin(top.yaw);
  const world = (x, z) => ({ x: top.x + c * x + s * z, y: top.y, z: top.z - s * x + c * z });
  const columns = 1 + Math.floor(width / (w + .025));
  const rows = 1 + Math.floor(depth / (d + .025));
  if (rows * columns < count) return;
  const n = count === 3 && rows > 1 && columns > 1 ? 2 : Math.min(columns, count);
  const m = Math.ceil(count / n);
  const run = Math.min(width, (n - 1) * (w + .145) * (count === 3 ? 2 : 1));
  const cross = Math.min(depth, (m - 1) * (d + .123));
  const positions = [];
  for (let row = 0; row < m; row++) {
    const each = Math.min(n, count - positions.length);
    const z = m === 1 ? 0 : cross * (.5 - row / (m - 1));
    for (let i = 0; i < each; i++) positions.push(world(each === 1 ? 0 : run * (i / (each - 1) - .5), z));
  }
  return positions.reverse();
}

export function placeGroup(stage, it, spec, placement, shot, top, shots, start) {
  const count = countOnSurface(placement, shot, spec);
  if (count <= 1) return;
  const spots = layoutGroup(top, it.extent, count);
  if (!spots) return;
  const [primary, ...rest] = spots;
  const width = Math.max(...spots.map((p) => Math.hypot(p.x - top.x, p.z - top.z))) * 2 + it.extent.x;
  const group = { center: [top.x, top.y + it.extent.y * .45, top.z], width, start, end: Infinity, rest };
  (it.groups ??= []).push(group);
  const copies = rest.map((spot) => {
    const root = G(stage, spot.x, spot.y + it.low, spot.z);
    root.rotation.y = top.yaw;
    const inner = G(root);
    if (it.bowl) inner.scale.copy(it.inner.scale);
    const animate = it.bowl ? soupBowl(inner, spec, shots) : undefined;
    if (!it.bowl) inner.add(it.inner.clone());
    return { root, animate };
  });
  group.pose = (t, control) => {
    for (const { root, animate } of copies) {
      root.visible = t >= start && t < group.end;
      if (root.visible) animate?.(0, t, control(it.id, t));
    }
  };
  return primary;
}

export function groupAt(item, t) {
  return item?.groups?.find((g) => t >= g.start && t < g.end);
}
