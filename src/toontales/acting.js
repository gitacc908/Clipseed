// What the Toon Tales cast can do. A clip is a pure function of time that returns part of a pose; the director blends it
// over standing, walking, sitting or lying, so any gesture works in any posture.
import { mix, cl, S, sin, cos, abs, max, min, PI, bell } from "./engine.js";
import { HAND } from "./cast.js";
import { EASE } from "./motion.js";
const pulse = (s, hz) => abs(sin(s * hz * PI)), beat = (s, hz) => sin(s * hz * PI * 2), late = (u, a, b) => S(a, b, u);
/** name: [seconds, fn(u, s, d), stays until the next action?] */
export const CLIPS = {
  nod: [.95, (u) => ({ nod: .26 * abs(sin(u * PI * 2)) })], no: [1.1, (u) => ({ turn: .42 * sin(u * PI * 4) * (1 - u * .4) })],
  shrug: [1.3, (u) => { const q = bell(u, .45, .26); return { R: [mix(.45, .66, q), mix(.1, .5, q), .34], L: [mix(.45, .66, q), mix(.1, .5, q), .34], palmR: [0, 1, .3], palmL: [0, 1, .3], curlR: .1, curlL: .1, tilt: .2 * q, squash: -.4 * q, nod: -.08 * q }; }],
  laugh: [2, (u, s) => ({ lean: .16 * sin(s * 2) + .06, nod: -.2 + .1 * beat(s, 4), squash: .35 * pulse(s, 4), R: "belly", L: "belly", hop: .02 * pulse(s, 4), side: .06 * sin(s * 3) })],
  cry: [2.6, (u, s) => ({ R: [.13, .92, .5], L: [.13, .92, .5], curlR: .2, curlL: .2, nod: .32, lean: .16, squash: .2 * pulse(s, 2.4), side: .03 * beat(s, 2.4) })],
  cheer: [1.9, (u, s) => ({ R: "high", L: "high", hop: .26 * pulse(s, 1.7), squash: .5 * bell(pulse(s, 1.7), 0, .25), curlR: .15, curlL: .15, nod: -.18 })],
  clap: [1.8, (u, s) => { const x = .07 + .2 * pulse(s, 3); return { R: [x, .62, .56], L: [x, .62, .56], palmR: [-1, 0, 0], palmL: [1, 0, 0], curlR: .05, curlL: .05, nod: -.05 }; }],
  think: [2.4, (u, s) => ({ R: "chin", L: "belly", tilt: .13, nod: .02 + .03 * sin(s * 2), curlR: .7 }), 1], facepalm: [1.7, (u) => ({ R: [.05, 1.24, .56], curlR: .1, palmR: [0, 0, -1], nod: .3 * late(u, .1, .3), tilt: .08, lean: .06 })],
  jump: [.85, (u) => { const a = cl((u - .2) / .55); return { crouch: .9 * bell(u, .12, .09) + .6 * bell(u, .84, .07), hop: u > .2 && u < .75 ? .55 * 4 * a * (1 - a) : 0, squash: .6 * bell(u, .13, .08) - .5 * bell(u, .45, .2) + .7 * bell(u, .8, .07), R: "up", L: "up" }; }],
  gasp: [1.15, (u) => { const q = EASE.settle(cl(u * 2.2)); return { lean: -.2 * q, hop: .09 * bell(u, .1, .07), R: [.42, mix(.3, .84, q), .4], L: [.42, mix(.3, .84, q), .4], curlR: 0, curlL: 0, squash: -.45 * bell(u, .12, .1), nod: -.1 * q }; }],
  look_around: [2.2, (u) => ({ turn: .75 * sin(u * PI * 2), twist: .2 * sin(u * PI * 2 - .4), look: [.8 * sin(u * PI * 2 + .4), 0] })], lean_in: [2, () => ({ lean: .32, nod: -.12 }), 1],
  stretch: [2, (u) => { const q = bell(u, .5, .25); return { R: [.5, mix(.3, 1.6, q), .05], L: [.5, mix(.3, 1.62, q), .05], lean: -.16 * q, squash: -.7 * q, nod: -.2 * q }; }], yawn: [1.9, (u) => ({ R: "mouth", nod: -.25 * bell(u, .4, .25), open: bell(u, .42, .22), squash: -.3 * bell(u, .4, .25), curlR: .3 })],
  shiver: [1.9, (u, s) => ({ R: [-.02, .46, .42], L: [-.02, .42, .4], side: .025 * beat(s, 9), crouch: .22, nod: .1, tilt: .02 * beat(s, 8) })], sigh: [1.6, (u) => ({ squash: -.35 * bell(u, .25, .13) + .4 * late(u, .4, .7), nod: -.1 * bell(u, .25, .14) + .24 * late(u, .4, .7), lean: .08 * late(u, .4, .7) })],
  stomp: [1.1, (u) => ({ hop: .1 * bell(u % .5, .2, .09), squash: .5 * bell(u % .5, .36, .06), R: [.45, .05, .2], L: [.45, .05, .2], curlR: 1, curlL: 1, lean: .08 })],
  hands_hips: [2.4, () => ({ R: "hip", L: "hip", curlR: .8, curlL: .8, lean: -.04 }), 1], cross_arms: [2.4, () => ({ R: "cross", L: "cross", curlR: .8, curlL: .8, lean: -.05 }), 1],
  cover_ears: [2, (u, s) => ({ R: [.47, 1.2, .12], L: [.47, 1.2, .12], curlR: .2, curlL: .2, nod: .22, crouch: .25, tilt: .03 * beat(s, 3) })], hide_face: [2, () => ({ R: [.14, 1.08, .56], L: [.14, 1.08, .56], palmR: [0, 0, -1], palmL: [0, 0, -1], curlR: .05, curlL: .05, crouch: .2, nod: .18 })],
  duck: [1.4, (u) => ({ crouch: 1.35 * S(0, .14, u) * (1 - late(u, .75, 1)), R: "head", L: "head", nod: .3, squash: .4 * bell(u, .16, .1) })], stumble: [1.2, (u) => ({ lean: .5 * bell(u, .3, .16) - .14 * bell(u, .62, .12), side: .2 * sin(u * PI * 3) * (1 - u), R: [.8, .7 + .3 * sin(u * 14), .3], L: [.8, .7 - .3 * sin(u * 14), .3], hop: .05 * bell(u, .4, .06) })],
  dance: [3, (u, s) => ({ side: .16 * beat(s, 1), hop: .06 * pulse(s, 2), twist: .3 * beat(s, .5), R: [.6, .75 + .4 * beat(s, 1), .3], L: [.6, .75 - .4 * beat(s, 1), .3], tilt: .1 * beat(s, 1), curlR: .4, curlL: .4 })],
  bow: [1.5, (u) => ({ lean: .8 * bell(u, .45, .24), nod: .1 * bell(u, .45, .24), R: "belly", L: "back" })], wave: [1.7, (u, s) => ({ R: [.62 + .13 * beat(s, 2.2), 1.28, .3], palmR: [0, 0, 1], curlR: 0, tilt: -.07 })],
  offer: [1.8, () => ({ R: "offer", palmR: [0, 1, .2], curlR: .1, lean: .1 }), 1], tap: [2.2, (u, s) => ({ R: "cross", L: "cross", curlR: .8, curlL: .8, tilt: .06, squash: .12 * pulse(s, 2.6), nod: .03 * pulse(s, 2.6) }), 1],
  salute: [1.5, (u) => ({ R: [.4, 1.3 + .03 * sin(u * 9), .34], curlR: 0, palmR: [0, -1, .3], lean: -.06, squash: -.2 })], flex: [1.8, (u, s) => ({ R: [.62, 1.02 + .05 * beat(s, 1.5), .1], L: [.62, 1.02 + .05 * beat(s, 1.5), .1], curlR: 1, curlL: 1, squash: -.2 * pulse(s, 1.5), lean: -.08 })],
  tiptoe: [1.8, (u) => ({ hop: .07 * S(0, .2, u) * (1 - late(u, .85, 1)), R: "high", squash: -.4, nod: -.25, curlR: .15 })], kick: [.8, (u) => ({ lean: -.26 * bell(u, .42, .2), R: [.75, .7, .1], L: [.75, .6, .3], hop: .03 * bell(u, .4, .1), kick: bell(u, .42, .14) })],
  talk: [2.4, (u, s) => ({ R: [.44 + .08 * sin(s * 2.7), .46 + .12 * sin(s * 3.3 + 1), .5], palmR: [-.2, .9, .4], curlR: .2, nod: .05 * sin(s * 4.2), tilt: .05 * sin(s * 1.9) })],
  write: [2.6, (u, s) => ({ R: [.12 + .1 * ((s * .7) % 1), .24, .56 + .015 * beat(s, 5)], L: [.26, .22, .5], curlR: .75, curlL: .2, nod: .28, lean: .16 }), 1], type: [2.6, (u, s) => ({ R: [.16, .26 + .025 * pulse(s, 5), .58], L: [.16, .26 + .025 * pulse(s + .1, 5.6), .58], curlR: .45, curlL: .45, nod: .1, lean: .08 }), 1],
  read: [2.8, (u, s) => ({ R: [.16, .56, .5], L: [.2, .52, .5], curlR: .6, curlL: .6, nod: .22, look: [.4 * sin(s * 2.2), -.5] }), 1], look_at: [2, () => ({ R: [.14, .62, .52], nod: .18, look: [0, -.4] }), 1], show: [1.9, (u) => ({ R: [.3, mix(.5, 1.02, EASE.settle(cl(u * 3))), .62], lean: .05, nod: -.06 }), 1],
  eat: [2.2, (u, s) => ({ R: [.1, .66 + .24 * pulse(s, .9), .54], open: .55 * bell(pulse(s, .9), 1, .2) + .18 * pulse(s, 3), nod: .06 })], drink: [1.9, (u) => { const q = S(.05, .3, u) * (1 - S(.75, 1, u)); return { R: [.12, mix(.5, .92, q), .56], nod: -.24 * q }; }],
  phone: [2.6, (u, s) => ({ R: [.48, 1.14, .24], curlR: .7, tilt: -.1, L: [.42 + .05 * sin(s * 2), .44, .4] }), 1], cook: [2.6, (u, s) => ({ R: [.16 + .1 * cos(s * 6), .34, .6 + .08 * sin(s * 6)], curlR: .85, L: [.34, .2, .5], nod: .16, lean: .1 }), 1],
  sweep: [2.6, (u, s) => ({ R: [.1 + .24 * beat(s, .8), .34, .5], L: [.02 - .2 * beat(s, .8), .62, .4], curlR: .9, curlL: .9, twist: .24 * beat(s, .8), lean: .16, nod: .12 }), 1], hammer: [2.4, (u, s) => { const q = (s * 1.5) % 1, up = q < .62 ? S(0, .55, q) : 1 - EASE.fall(cl((q - .62) / .14)); return { R: [.32, mix(.3, 1.14, up), mix(.62, .3, up)], curlR: .95, lean: .12 - .06 * up, nod: .14, squash: .25 * bell(q, .78, .05) }; }, 1],
  play: [3, (u, s) => ({ R: [.1 + .05 * beat(s, 2.4), .34 + .08 * beat(s, 2.4), .5], L: [.5, .6 + .03 * beat(s, 1.2), .4], curlR: .6, curlL: .7, nod: .07 * beat(s, 1.2), side: .06 * beat(s, .6) }), 1], push: [1.8, (u, s) => ({ R: [.22, .52, .74], L: [.22, .52, .74], palmR: [0, 0, 1], palmL: [0, 0, 1], curlR: 0, curlL: 0, lean: .36 + .04 * beat(s, 2) })], pull: [1.8, (u, s) => ({ R: [.16, .42, .62], L: [.16, .42, .62], curlR: 1, curlL: 1, lean: -.34 + .06 * beat(s, 2), nod: .1 })],
  knock: [1.1, (u, s) => ({ R: [.22, .84, .62 + .12 * pulse(s, 4)], curlR: 1 })], whisper: [2.2, () => ({ L: [.2, .9, .52], curlL: .1, palmL: [-1, 0, 0], lean: .24, tilt: .14 }), 1], show_both: [1.9, () => ({ R: [.3, .9, .5], L: [.3, .9, .5] })],
};
/** Sounds a clip makes, as shares of a second pattern: [sound, volume, times(d)]. */
const every = (a, step) => (d) => Array.from({ length: Math.max(0, Math.floor((d - a) / step) + 1) }, (_, i) => a + i * step);
export const NOISE = { clap: ["cine_tap_hi", .5, every(.17, 1 / 3)], stomp: ["cine_thud_lo", .7, () => [.36, .92]], knock: ["cine_knock_mid", .9, () => [.14, .39, .64]], hammer: ["cine_knock_hi", .8, every(.5, 1 / 1.5)], type: ["cine_click_hi", .3, every(.1, .21)], write: ["pencil", .3, every(.1, 1.3)], sweep: ["cine_air_hi", .35, every(.3, 1.25)], cheer: ["cine_thud_hi", .3, every(.58, .59)], jump: ["cine_thud_mid", .5, () => [.66]], tap: ["cine_tap_lo", .3, every(.2, .385)], drink: ["cine_pour_hi", .3, () => [.6]], eat: ["cine_crackle_lo", .3, every(.45, 1.1)], cook: ["cine_slide_hi", .25, every(.2, 1.05)], gasp: ["cine_air_hi", .4, () => [.02]], stumble: ["cine_slide_mid", .4, () => [.2]], kick: ["cine_whoosh_hi", .5, () => [.22]], duck: ["cine_whoosh_hi", .4, () => [.02]], bow: ["cine_flutter_lo", .2, () => [.3]] };

const arm = (v, d, girth) => (typeof v === "string" ? HAND[v] ?? HAND.down : v);
const handMix = (a, b, w) => { if (w >= .999) return b; if (b?.w) return { ...b, k: (b.k ?? 1) * w, b: a?.w ? a.b : a }; if (a?.w) return { ...a, k: (a.k ?? 1) * (1 - w), b: b }; const A = arm(a), Z = arm(b); return A.map((v, i) => mix(v, Z[i], w)); };
/** The pose `a` with part `b` laid over it at weight w. */
export function over(a, b, w) {
  if (!b || w <= .001) return a; const o = { ...a };
  for (const k in b) { const v = b[k]; if (k === "R" || k === "L") o[k] = handMix(a[k] ?? "down", v, w); else if (k === "mood" || k === "face") { if (w > .5) o[k] = v; } else if (k === "palmR" || k === "palmL" || k === "aimR" || k === "aimL") { if (w > .35) o[k] = v; } else if (Array.isArray(v)) o[k] = v.map((x, i) => mix(a[k]?.[i] ?? 0, x, w)); else o[k] = mix(a[k] ?? (k === "curlR" || k === "curlL" ? .55 : 0), v, w); }
  return o;
}
