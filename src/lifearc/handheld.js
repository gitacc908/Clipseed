// Shared handling for small props which need a particular grip. Timelines
// come from the whole performance so a reaction cut does not reset them.
import { THREE, G, C, O, T, S, tube, lathe, mat, sin, cos, mix, tau } from "../toontales/engine.js";
import { over } from "../toontales/acting.js";

export function stringKind(id, spec) {
  if (spec.kit !== "rope" || (spec.scale ?? 1) > .75) return;
  return /hair|filament|strand|fibre|fiber/i.test(id) ? "strand" : "cord";
}

export function smallString(parent, id, spec) {
  const kind = stringKind(id, spec);
  if (!kind) return;
  const cord = mat(spec.color ?? "#c3a275", { r: .78, smooth: true });
  const strand = kind === "strand";
  if (!strand) {
    for (let i = 0; i < 3; i++) {
      const loop = T(parent, cord, 0, .017 * (i - 1), 0, .094 - i * .002, .009);
      loop.rotation.set(tau / 4 + .075 * sin(4 * i), .05, .09 * cos(5 * i));
    }
    O(parent, cord, 0, 0, .101, .029, .025, .023);
  }
  const tail = G(parent, 0, strand ? 0 : -.01, strand ? 0 : .103);
  if (strand) {
    tube(tail, cord, [[.018, .035, .012], [0, 0, 0], [-.018, -.149, .012],
      [.024, -.406, .013], [.005, -.518, .015], [-.041, -.539, .02]], .005);
  } else {
    tube(tail, cord, [[0, 0, 0], [-.029, -.09, .008], [-.006, -.246, .025], [.034, -.3, .039]], .008);
    for (let i = 0; i < 5; i++) {
      tube(tail, cord, [[.034, -.3, .039], [.039 + .009 * i, -.331, .03 + .008 * i],
        [.029 + i * .018, -.37 + .016 * sin(8 * i), .045 + .022 * cos(i)]], .0027);
    }
  }
  // The loose end hangs down even when the bracelet turns with the hand.
  const upright = new THREE.Quaternion();
  const sway = new THREE.Euler();
  const animate = (u, t, state, placement) => {
    const held = placement?.type === "hand";
    if (held) {
      tail.quaternion.copy(parent.getWorldQuaternion(upright).invert());
      sway.set(.072 * cos(t * 3.41), 0, .09 * sin(t * 4.68 + .9));
      tail.quaternion.multiply(upright.setFromEuler(sway));
    } else tail.rotation.set(0, 0, 0);
  };
  animate.thread = kind;
  return animate;
}

// Sliding brass draws, a wrapped grip and two polished glass ends. The
// origin stays on the grip regardless of barrel extension.
export function telescope(parent, spec, shots) {
  const brass = mat(spec.color ?? "#c69b4b", { r: .33, m: .52 });
  const gold = mat(0xf4c76d, { r: .24, m: .56 });
  const shading = mat(0x49302a, { r: .74 });
  const enamel = mat(0x172434, { m: .29, r: .28 });
  C(parent, brass, 0, -.024, 0, .045, .235);
  C(parent, shading, 0, 0, 0, .051, .168);
  const ring = (p, m, y, radius, thick) => T(p, m, 0, y, 0, radius, thick).rotateX(tau / 4);
  for (let i = -4; i <= 4; i++) ring(parent, shading, i * .016, .05, .0024);
  for (let i of [-1, 1]) {
    ring(parent, gold, i * .081, .05, .005);
    ring(parent, enamel, i * .091, .044, .003);
  }
  const back = G(parent), front = G(parent);
  C(back, brass, 0, -.17, 0, .034, .128);
  ring(back, gold, -.209, .036, .004);
  C(back, enamel, 0, -.236, 0, .044, .038);
  ring(back, brass, -.254, .04, .004);
  C(front, brass, 0, .159, 0, .038, .153);
  ring(front, gold, .182, .04, .005);
  lathe(front, enamel, [[.039, .188], [.059, .21], [.062, .28], [.055, .28], [.054, .24], [0, .24]]);
  ring(front, gold, .268, .063, .005);
  ring(front, brass, .217, .06, .004);
  const glass = mat(0x16476a, { r: .126, m: .45, smooth: true });
  const glint = mat(0xa1ebff, { glow: .34, smooth: true });
  for (const [end, side, r, y] of [[back, -1, .036, -.256], [front, 1, .054, .275]]) {
    O(end, glass, 0, y, 0, r, .01, r);
    O(end, glint, -.38 * r, y + .0084 * side, .29 * r, r * .16, .0019, r * .25);
    O(end, glint, -.10 * r, y + .01 * side, .49 * r, r * .064, .0018, r * .077);
  }
  const close = shots.find((s) => /\b(?:pushes it shut|slides? (?:it |the \w+ )?closed|collapses the (?:glass|tube))\b/i.test(s.story));
  const shut = close ? close.at.lowers ?? close.start : Infinity;
  const animate = (u, t) => {
    front.position.y = -.082 * S(shut, shut + .37, t);
    back.position.y = .089 * S(shut + .21, shut + .57, t);
  };
  const look = shots.find((s) => /\b(?:spyglass|telescope|eyepiece)\b/i.test(s.story) &&
    /\b(?:at (?:his|her|their) eye|raises it to|looks through|holds it to)\b/i.test(s.story));
  const offer = shots.find((s) => /\beyepiece first\b/i.test(s.story));
  const aim = look?.at.looks ?? look?.at.glass ?? look?.at.hand ?? look?.start;
  const out = offer?.at.hand ?? offer?.at.would ?? offer?.start;
  const wipe = shots.find((s) => s.at.wipes != null)?.at.wipes;
  animate.sight = (t) => aim == null ? 0 : S(aim - .36, aim, t) *
    (1 - S(shut - .29, shut + .18, t)) * (out == null ? 1 : 1 - S(out - .39, out, t)) *
    (wipe == null ? 1 : 1 - .85 * S(wipe - .46, wipe - .05, t) * S(wipe + .58, wipe + .15, t));
  animate.offer = (t) => out == null ? 0 : S(out - .12, out + .5, t);
  return animate;
}

export function sightPose(body, item, t, left) {
  const sight = item.anim.sight(t), offer = item.anim.offer(t);
  if (!sight && !offer) return body;
  const side = left ? "L" : "R";
  const weight = Math.max(sight, offer);
  const key = { [side]: [mix(.217, .29, offer), mix(1.055, .56, offer), mix(.497, .705, offer)],
    ["curl" + side]: .81, lean: mix(.026, .143, offer), nod: mix(.069, .02, offer) };
  return over(body, key, weight);
}

export function sightAngle(rot, item, t) {
  const sight = item.anim.sight(t), offer = item.anim.offer(t);
  rot.z *= 1 - Math.max(sight, offer);
  rot.x = mix(mix(rot.x, 1.62, sight), -1.37, offer);
}
