// The director skill's own engine (prompts/director/lib), run inside Studio: motion.js turns the direction sheet into a
// function of time, stage.js is the lit 3D set. This file adds what a narrated film needs around them.
import * as THREE from "three";
import "../../prompts/director/lib/motion.js";
import "../../prompts/director/lib/stage.js";
import { PLACES, SIZE, type CinemaShot, type TimedScene } from "../../shared/tinycinema";

type Key = { t: number; [k: string]: unknown };
export type Film = {
  spec: Record<string, any>; dur: number; fps: number; size: number[]; N: number; fns: Record<string, (t: number) => any>;
  segs: { name: string; kind: string; a: number; b: number; peak: number; ease: string; pull: number; quiet?: string; why?: string; big: number }[];
  cues: { t: number; s: string; db?: number; pitch?: number; src: string }[]; follows: string[]; camKeys: any[]; focus: any[]; words: any[];
  who: (list: any[], t: number, key: string) => { on: string } | null;
};
export type Stage = {
  seek: (t: number, o?: { blur?: number; words?: boolean }) => { focus: number[]; n: number };
  boxOf: (name: string) => number[] | null; wordBoxes: number[][]; faces: string[]; built: Promise<unknown>;
};
const g = window as unknown as { THREE: typeof THREE; MOTION: any; STAGE: any };
g.THREE = THREE;
export const MOTION = g.MOTION;

/** Turns a scene's code into its film({...}) object. `world` holds the drawings every scene shares. */
export function direct(world: string, code: string, at: Record<string, number>, d: number, L: Record<string, string>): Record<string, any> {
  const spec = new Function("at", "d", "L", `"use strict";\n${world}\n;return (function(at,d,L){\n${code}\n})(at,d,L);`)(at, d, L);
  if (!spec || typeof spec !== "object" || typeof spec.draw !== "function") throw Error("The code must return the film object with moves, camera, setup(D) and draw(t, m, D).");
  return spec;
}

/** A recording can bring two words closer than planned. Keys then keep their order instead of stopping the film. */
export function inOrder(keys: unknown, d: number): Key[] {
  let last = -1;
  return (Array.isArray(keys) ? keys : []).map((k: Key) => {
    if (!Number.isFinite(k?.t)) throw Error("Every key needs a time: {t: seconds, …}. Check the names used in at.<cue>.");
    const t = Math.max(0, k.t, last < 0 ? 0 : last + 0.04);
    last = t;
    return { ...k, t };
  }).filter((k, i) => i === 0 || k.t < d + 6);
}
const each = (tracks: Record<string, unknown> | undefined, d: number) => Object.fromEntries(Object.entries(tracks ?? {}).map(([n, k]) => [n, inOrder(k, d)]));

export function compile(shot: CinemaShot, world: string, timed: Pick<TimedScene, "at"> & { d: number }, fps: number): Film {
  const { at, d } = timed, spec = direct(world, shot.draw, at, d, shot.labels);
  const words = (shot.words ?? []).map((w) => ({ t: Math.max(0, Math.min(at[w.cue] ?? 0, d - 0.9)), text: shot.labels[w.label], y: PLACES[w.place], size: 92 }));
  words.forEach((w, i) => { const next = words[i + 1]; if (next) Object.assign(w, { out: next.t }); });
  return MOTION.compile({
    ...spec, stage: "3d", size: [...SIZE], seconds: d, fps, words,
    // The skill's grain (.028) is lovely and does not compress: a minute came out at 200 MB.
    lens: { ...spec.lens, grain: Math.min(spec.lens?.grain ?? 0.009, 0.009) },
    look: { ...spec.look, font: "Inter,Arial,sans-serif" },
    moves: each(spec.moves, d), light: each(spec.light, d), camera: inOrder(spec.camera, d), focus: inOrder(spec.focus, d),
    sound: { cues: (spec.sound?.cues ?? []).filter((c: Key) => Number.isFinite(c?.t) && c.t < d) },
  });
}

/** Builds a scene's set on its own canvas. close() frees the graphics memory: a film has more sets than a page may keep. */
export function open(film: Film, canvas: HTMLCanvasElement, scale = 1): Stage & { close: () => void } {
  const { spec } = film, faces: string[] = [], setup = spec.setup;
  spec.setup = (D: any) => {
    /** Marks a head's face, so nothing is written over it. */
    D.face = (object: unknown) => { const name = "face " + (faces.length + 1); faces.push(name); return D.mark(name, object); };
    /** A picture painted on a canvas, for labels, screens, maps, wood grain. */
    D.texture = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      paint(c.getContext("2d")!);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    };
    return setup?.(D);
  };
  const D = g.STAGE.open(film, canvas, scale) as Stage;
  spec.setup = setup;
  D.faces = faces;
  const close = () => { (canvas.getContext("webgl2") as WebGL2RenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); };
  return Object.assign(D, { close });
}
