import {inspectScreen} from "./whatif-screen.js";
import { hotelPose, passengers } from "../../src/whatif/hotel-pose.ts";
// Check projected contacts and the visible part of every face, including in-between
// frames. Errors identify the frame an artist can jump to in the saved tracks.
import { sample } from "../../shared/whatif.ts";
import { layout } from "../../src/whatif/world.ts";

export function inspectPerformance({ assets, tracks }, count) {
  if(assets.production==="ensemble")return inspectScreen(tracks,count);
  if (assets.production === "clifftop") return inspectHotel(tracks, count);
  let visibleFaces = 0,
    grips = 0,
    drift = 0,
    minClearance = Infinity;
  const issues = [];
  function flag(frame, reason) {
    if (issues.length < 20 && !issues.some((i) => i.reason === reason)) issues.push({ frame, reason });
  }
  for (let frame = 0; frame < count; frame++) {
    const state = sample(tracks, frame);
    if (state.view.angle === "insert") continue;
    const lead = layout(assets, state);
    const cast =
      state.view.place === "hall"
        ? [...(state.view.solo ? [] : [lead]), layout(assets, state, true)]
        : [lead];
    const hands = cast.flatMap((a) => a.hands);
    for (const { amount, wrist, grip } of hands) {
      if (amount !== 1) continue;
      grips++;
      drift = Math.max(drift, Math.hypot(wrist[0] - grip[0], wrist[1] - grip[1]));
      if (drift > 2) flag(frame, "Grip moved off the handle");
    }
    for (const {
      face: [x, y],
      unit,
      sister,
    } of cast) {
      const radius = unit * 0.293;
      if (x + radius < 0 || x - radius > 1280 || y + radius < 0 || y - radius > 720) continue;
      visibleFaces++;
      const check = (px, py, r, name) => {
        if (px + r < 0 || px - r > 1280 || py + r < 0 || py - r > 720) return;
        const gap = Math.hypot(x - px, y - py) - radius - r;
        minClearance = Math.min(gap, minClearance);
        if (gap < 0) flag(frame, (sister ? "Sister" : "Hero") + " near " + name);
      };
      for (const hand of hands) check(...hand.wrist, hand.s * 0.071, "hand");
      if (state.caseVisible) {
        const model = assets.marks.case;
        for (const p of [...model.handle, ...model.contours[0], ...model.contours.at(-1)])
          check(...lead.prop(p), lead.unit * 0.018, "case");
      }
      if (state.view.angle === "track" && x - radius < 500) flag(frame, "Face near the foreground counter");
    }
  }
  return { visibleFaces, grips, drift, minClearance, issues };
}

function inspectHotel(tracks, count) {
  let visibleFaces = 0,
    grips = 0,
    drift = 0,
    minClearance = Infinity;
  const issues = [];
  for (let frame = 0; frame < count; frame++) {
    const s = hotelPose(tracks, frame, count);
    function flag(reason) {
      if (issues.length < 20 && !issues.some((i) => i.reason === reason)) issues.push({ frame, reason });
    }
    function check(gap, reason) {
      minClearance = Math.min(minClearance, gap);
      if (gap < 0) flag(reason);
    }
    if (s.set === "bay") {
      for (const { x, y, size } of passengers(s)) {
        visibleFaces++;
        check(Math.min(142 - Math.abs(x), y - 132, 244 - y) - 127 * size, "Gondola window crosses a face");
      }
      continue;
    }
    for (const a of s.cast) {
      for (const { point, anchor } of a.hands) {
        if (!anchor) continue;
        const [px, py] = point;
        let gap = Math.hypot(px - anchor[0], py - anchor[1]);
        if (s.wheeling) gap = Math.max(gap, Math.abs(Math.hypot(px - s.wheelX, py - s.wheelY) - 174));
        if (s.churning) gap = Math.max(gap, Math.abs(px - s.handle[0]) - 32, Math.abs(py - s.handle[1]) - 12);
        if (s.luggage && !s.lever) gap = Math.max(gap, Math.abs(px - s.bagX) - 51, Math.abs(py - s.bagY) - 8);
        grips++;
        drift = Math.max(drift, gap);
        if (gap > 2 || !Number.isFinite(gap)) flag("Missing contact in " + s.view.event);
      }
      const [x, y] = a.face,
        r = 123 * a.size;
      const tx = x * s.zoom + s.dx,
        ty = y * s.zoom + s.dy;
      if (tx + r * s.zoom < 0 || ty + r * s.zoom < 0 || tx - r * s.zoom > 1280 || ty - r * s.zoom > 720)
        continue;
      visibleFaces++;
      const note = (part) => part + " near " + a.role + " in " + s.view.event;
      for (const b of s.cast) {
        if (a !== b)
          check((Math.hypot(x - b.face[0], y - b.face[1]) - r - b.size * 123) * s.zoom, note("Face"));
        for (const {
          point: [px, py],
        } of b.hands)
          check((Math.hypot(x - px, y - py) - r - b.size * 33) * s.zoom, note("Hand"));
      }
      // Compare the rounded, tilted shell with the face in the shell's local coordinates.
      if (s.luggage) {
        const theta = (s.swing * Math.PI) / 180,
          ux = x - s.bagX,
          uy = y - s.bagY;
        const lx = (ux * Math.cos(theta) + uy * Math.sin(theta)) / s.bagScale;
        const ly = (uy * Math.cos(theta) - ux * Math.sin(theta)) / s.bagScale;
        const edge = Math.hypot(Math.max(0, Math.abs(lx) - 116), Math.max(0, Math.abs(ly - 115) - 55)) - 24;
        check((edge * s.bagScale - r) * s.zoom, note("Suitcase"));
      }
    }
  }
  return { visibleFaces, grips, drift, minClearance, issues };
}
