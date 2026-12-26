import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ROOT } from "../config.js";
import { whatIfArt } from "../whatif-art.js";
import { throwIfStopped } from "../operation.js";

const store = path.join(ROOT, "assets", "whatif", "library", "drawings");
const id = (drawing) =>
  createHash("sha256")
    .update(JSON.stringify(drawing))
    .digest("hex")
    .slice(0, 32);
const keys = (value, allowed) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).every((k) => allowed.includes(k));
const arity = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, Z: 0 };
function validPath(d) {
  if (typeof d !== "string" || d.length > 480 || !/^M[-\d\s,MLHVQCZ]+$/.test(d))
    return false;
  const tokens = d.match(/[MLHVQCZ]|-?\d+/g);
  if (!tokens || d.replace(/[\s,]/g, "") !== tokens.join("")) return false;
  let need = 0,
    count = 0;
  for (const v of tokens) {
    if (Object.hasOwn(arity, v)) {
      if (need && (!count || count % need)) return false;
      need = arity[v];
      count = 0;
    } else {
      if (!need || Math.abs(Number(v)) > 52) return false;
      count++;
    }
  }
  return !need || (count > 0 && count % need === 0);
}
export function checkDrawing(d) {
  return (
    keys(d, ["name", "parts"]) &&
    typeof d.name === "string" &&
    /^[\p{L}\p{N}][\p{L}\p{N} -]{0,47}$/u.test(d.name) &&
    Array.isArray(d.parts) &&
    d.parts.length >= 3 &&
    d.parts.length <= 16 &&
    d.parts.every(
      (p) =>
        Array.isArray(p) &&
        [2, 3].includes(p.length) &&
        typeof p[0] === "string" &&
        /^#[0-9a-f]{6}$/i.test(p[0]) &&
        validPath(p[1]) &&
        (p.length === 2 || ["tick", "swing", "float", "pulse"].includes(p[2])),
    )
  );
}
export function designs(board) {
  return board
    .flatMap((s) => [s.design?.object, s.design?.dressing])
    .filter(checkDrawing);
}
// Only interpolate colors and integer paths that passed checkDrawing.
function preview(d) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420" viewBox="-68 -68 136 136" stroke="#2c183b" stroke-width="3" stroke-linejoin="round">' +
    d.parts
      .map(([fill, path]) => '<path fill="' + fill + '" d="' + path + '"/>')
      .join("") +
    "</svg>"
  );
}
export function savedDrawings(dir = store) {
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^[a-f0-9]{32}\.json$/.test(f));
  const entries = [];
  for (const file of files) {
    try {
      const spec = path.join(dir, file),
        d = JSON.parse(fs.readFileSync(spec, "utf8"));
      if (!checkDrawing(d) || file !== id(d) + ".json") continue;
      const image = path.join(dir, id(d) + ".svg");
      entries.push({
        id: id(d),
        d,
        spec,
        image,
        time: fs.statSync(spec).mtimeMs,
      });
    } catch {
      /* A damaged local entry should not prevent a new film. */
    }
  }
  return entries.sort((a, b) => b.time - a.time);
}
export function drawingItems(dir = store) {
  return savedDrawings(dir).flatMap(({ id, d, spec, image }) => {
    if (!fs.existsSync(image) || fs.readFileSync(image, "utf8") !== preview(d))
      return [];
    return [
      {
        id,
        title: d.name,
        text: "",
        tags: [...new Set(d.parts.map((p) => p[2]).filter(Boolean))],
        image,
        paths: [spec, image],
      },
    ];
  });
}
export function library(dir = store) {
  const entries = new Map();
  for (const { d } of savedDrawings(dir)) {
    if (!entries.has(d.name)) entries.set(d.name, d);
    if (entries.size === 48) break;
  }
  return entries;
}
export function register(board, dir = store) {
  let added = 0;
  const items = new Map(designs(board).map((d) => [id(d), d]));
  if (items.size) fs.mkdirSync(dir, { recursive: true });
  for (const [key, d] of items) {
    try {
      fs.writeFileSync(path.join(dir, key + ".json"), JSON.stringify(d), {
        flag: "wx",
      });
      added++;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const image = path.join(dir, key + ".svg");
    if (!fs.existsSync(image)) fs.writeFileSync(image, preview(d));
  }
  return { added, reused: items.size - added };
}
export function designFor(row, catalog) {
  const { air, edge, location, holder, friendVoice } = row;
  const drawing = (d) => {
    if (typeof d !== "string") return d;
    const seen = catalog?.get(d);
    if (!seen)
      throw Error("Draw the missing object " + d + " with bounded paths.");
    return seen;
  };
  const dressing = ["bottle", "ball", "plant"].includes(row.dressing)
    ? row.dressing
    : drawing(row.dressing);
  return {
    air,
    edge,
    location,
    holder,
    friendVoice,
    dressing,
    object: drawing(row.object),
  };
}
export function validateDesigns(board) {
  const rooms = new Map(),
    props = new Map();
  for (const [i, s] of board.entries()) {
    const fail = (reason) => {
      throw Error("Passage " + (i + 1) + ": " + reason);
    };
    if (s?.design === undefined) continue;
    const d = s.design;
    if (
      !keys(d, [
        "object",
        "air",
        "edge",
        "location",
        "backdrop",
        "dressing",
        "holder",
        "friendVoice",
      ])
    )
      fail("Unknown art direction.");
    if (
      d.holder !== undefined &&
      (s.kit !== "parcel" ||
        !["hero", "partner"].includes(d.holder) ||
        (d.holder === "partner" && s.partner === "solo"))
    )
      fail("Use a present initial holder for parcel.");
    if (
      d.friendVoice !== undefined &&
      (s.partner !== "friend" || !["default", "mira"].includes(d.friendVoice))
    )
      fail("Select default or mira for the friend.");
    if (
      d.air !== undefined &&
      !["leaves", "breeze", "dust", "still"].includes(d.air)
    )
      fail("Choose leaves, breeze, dust or still.");
    if (d.edge !== undefined && !["left", "right"].includes(d.edge))
      fail("Choose the left or right wall.");
    if (
      d.object !== undefined &&
      (s.kit !== "parcel" || !checkDrawing(d.object))
    )
      fail("Draw a small parcel-kit object with 3–16 valid bounded paths.");
    if (
      d.dressing !== undefined &&
      !["bottle", "ball", "plant"].includes(d.dressing) &&
      !checkDrawing(d.dressing)
    )
      fail("Invalid dressing. Choose a prop or 3–16 bounded paths.");
    if (
      d.location !== undefined &&
      (s.place !== "hall" ||
        typeof d.location !== "string" ||
        !d.location.trim() ||
        d.location.length > 420)
    )
      fail("Use hall for one new empty location.");
    if (
      d.backdrop !== undefined &&
      (!d.location ||
        typeof d.backdrop !== "string" ||
        !/^[0-9a-f]{32}$/.test(d.backdrop))
    )
      fail("Use a registered backdrop.");
    for (const k of [
      "object",
      "location",
      "dressing",
      "edge",
      "holder",
      "friendVoice",
    ]) {
      if (d[k] === undefined) continue;
      const key = ["object", "holder", "friendVoice"].includes(k)
        ? k
        : s.place + k;
      const value = JSON.stringify(d[k]);
      if (props.has(key) && props.get(key) !== value)
        fail("Reuse the original " + k + " throughout.");
      props.set(key, value);
    }
    if (d.location) rooms.set(s.place, d.location);
  }
  for (const s of board)
    if (
      rooms.has(s?.place) &&
      (!["open", "parcel"].includes(s.kit) ||
        s.views?.some(
          (v) =>
            (v &&
              ![
                "wide",
                "two",
                "face",
                "hands",
                "listener",
                "feet",
                "prop",
              ].includes(v.angle)) ||
            v?.move === "slide",
        ))
    )
      throw Error(
        "An illustrated room uses open or parcel with a fixed camera. Use wide, two or a detail.",
      );
}
export function validateAccent(e, s, reject) {
  if (
    e.delivery !== undefined &&
    !["curious", "dry", "rush", "hushed", "warm"].includes(e.delivery)
  )
    reject("Unknown delivery.");
  if (e.linger !== undefined && typeof e.linger !== "boolean")
    reject("Use a boolean linger.");
  const g = e.gesture;
  if (
    g !== undefined &&
    (s.kit !== "open" ||
      !["speak", "look", "hesitate"].includes(e.action) ||
      !Array.isArray(g) ||
      g.length < 2 ||
      g.length > 6 ||
      g.some(
        (k, i) =>
          !Array.isArray(k) ||
          k.length !== 4 ||
          !k.every(Number.isFinite) ||
          k[0] < 0.06 ||
          k[0] > 0.94 ||
          (i && k[0] - g[i - 1][0] < 0.04) ||
          k[1] < 10 ||
          k[1] > 145 ||
          k[2] < 0 ||
          k[2] > 150 ||
          Math.hypot(k[1], k[2]) > 155 ||
          k[3] < 0 ||
          k[3] > 1,
      ))
  )
    reject("Use a playable, empty-handed gesture with 2–6 increasing keys.");
}
export async function prepareSets(shots, task, onStage, draw = whatIfArt) {
  const rooms = new Map();
  for (const { design: d } of shots) {
    if (!d?.location) continue;
    throwIfStopped(task);
    if (!rooms.has(d.location))
      rooms.set(d.location, await draw("set", d.location, task, onStage));
    d.backdrop = rooms.get(d.location);
  }
  return rooms.size;
}
