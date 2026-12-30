// The safe way for the writer to build something the kits do not have: a function body that adds shapes to a group and may
// return act(u, t) to move them. It gets the builder shapes and nothing of the browser (server checks the code first).
import { sculpt } from "../lifearc/models.js";
import * as X from "./engine.js";
import { ITEMS, PIECES } from "./things.js";
import { HIDDEN } from "../../shared/kutzergast.ts";
const { THREE, G, M, O, B, C, T, P, lathe, tube, line, extrude, card, words, mat, glow, rnd, S, cl, mix } = X;
const TOOLS = { THREE: { ConeGeometry: THREE.ConeGeometry, SphereGeometry: THREE.SphereGeometry, CylinderGeometry: THREE.CylinderGeometry, OctahedronGeometry: THREE.OctahedronGeometry, IcosahedronGeometry: THREE.IcosahedronGeometry, DoubleSide: THREE.DoubleSide }, group: G, mesh: M, ball: O, box: B, rod: C, ring: T, plane: P, lathe, tube, line, extrude, card, words, mat, glow, rnd, S, sat: cl, mix, item: (p, kind, o = {}) => (ITEMS[kind] ?? ITEMS.box)[0](p, o), piece: (p, kind, o = {}) => PIECES[kind]?.(p, o), sin: Math.sin, cos: Math.cos, abs: Math.abs, min: Math.min, max: Math.max, floor: Math.floor, sqrt: Math.sqrt, pi: Math.PI, tau: Math.PI * 2 };
export const TOOL_NAMES = Object.keys(TOOLS);
export function compileCustom(film) {
  const out = {};
  if (film.life) {
    for (const [id, spec] of Object.entries(film.props)) if (spec.parts) out[id] = (parent) => sculpt(parent, spec);
    return out;
  }
  for (const [id, p] of Object.entries({ ...(film.pieces ?? {}), ...film.props })) if (p.code) { const make = new Function(...HIDDEN, "g", "o", ...TOOL_NAMES, `"use strict";\n${p.code}`); out[id] = (g, o) => { const r = make(...HIDDEN.map(() => undefined), g, o, ...Object.values(TOOLS)); return film.pieces?.[id] ? { box: p.box ?? [.5, .5, 1], ...(typeof r === "function" ? { use: r, keep: g } : r && typeof r === "object" ? r : {}) } : r; }; }
  return out;
}
