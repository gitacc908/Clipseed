// The Toon Tales players: a copy of El abuelo's (productions/abuelo/cast.js) with real hands, hands that hold a place in
// the world while the body moves, and loose parts (caps, cords) that can trail behind.
import { THREE, G, M, O, B, C, T, P, lathe, tube, line, span, blob, card, words, mat, paint, V, S, cl, mix, lin, sin, cos, abs, sqrt, max, min, hypot, PI, tau, drawFace, rnd } from "./engine.js";
import { inflection } from "../lifearc/reaction.js";
const FACE = new THREE.SphereGeometry(1, 40, 40, PI / 2 - 1.15, 2.3, PI / 2 - 1.0, 2.0);
const SKIN = 0xfbeae0, BLK = 0x1d1a20, CREAM = 0xf3e6d0;
// Hand places in the body's own space (x is mirrored for the left hand; y 0 is the hip, .62 the shoulder, 1.2 the head).
export const HAND = { down: [.45, .0, .1], hip: [.37, .16, .14], up: [.66, 1.22, .2], high: [.6, 1.62, .15], chin: [.2, .67, .5], point: [.62, .66, .72], out: [.74, .42, .4], chest: [.12, .4, .42], mouth: [.5, .84, .5], head: [.66, 1.3, .1], guard: [.3, .66, .52], ear: [.66, 1.12, .12], table: [.26, .2, .56], offer: [.3, .5, .8], lap: [.15, .1, .5], cross: [-.12, .4, .38], back: [.25, .1, -.35], pocket: [.34, .06, .22], belly: [.12, .2, .42], wide: [.95, .75, .25], low: [.3, -.3, .6] };
const YUP = V(0, 1, 0);
const solve = (a, b, l1, l2, pole) => { const d = b.clone().sub(a), L = max(.001, d.length()), s = max(1, L / (l1 + l2) * 1.002), p = l1 * s, q = l2 * s, x = (p * p - q * q + L * L) / (2 * L), h = sqrt(max(0, p * p - x * x)); d.normalize(); const k = pole.clone().addScaledVector(d, -pole.dot(d)); k.lengthSq() < 1e-6 ? k.set(0, 0, 1) : k.normalize(); return a.clone().addScaledVector(d, x).addScaledVector(k, h); };
let uid = 0;

export function actor(k, p, o = {}) {
  const { size = 1, leg = .86, girth = 1, headK = 1, skin = SKIN, limbs = BLK, armC = limbs, armR = .055, legR = .06, handC = BLK, shoe = 0x2458c8, sole = 0xf4efe6, who, outfit, hands = "mitt", face = {}, seed = ++uid } = o;
  const root = G(p, 0, 0, 0), sc = G(root, 0, 0, 0, size), torso = G(sc), body = G(torso), neck = G(torso, 0, o.neckHeight ?? .78, 0), head = G(neck, 0, .4 * headK, 0, headK), sh = blob(root, 1.5 * size * girth, 1.1 * size, .62);
  const skull = O(head, mat(skin, { r: .62, sheen: .5 }), 0, 0, 0, .5, .485, .48);
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const g = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const fm = new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, roughness: .75, envMapIntensity: .25, specularIntensity: .4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); fm.userData.own = true;
  if (face.life) {
    fm.emissive.set(0xfff3ec);
    fm.emissiveMap = tex;
    fm.emissiveIntensity = .162;
  }
  const patch = M(head, FACE, fm); patch.scale.set(.503, .488, .483); patch.castShadow = false; patch.renderOrder = 2;
  k.faces?.push({ o: head, r: .46 * headK * size });
  const limbsG = G(sc), bones = [];
  const mk = (c, r) => [C(limbsG, c, 0, 0, 0, r, 1), C(limbsG, c, 0, 0, 0, r, 1), O(limbsG, c, 0, 0, 0, r * 1.02), O(limbsG, c, 0, 0, 0, r * 1.02)];
  const arms = [-1, 1].map((d) => { const b = mk(armC, armR), h = G(sc), hold = G(sc); makeHand(h, hands, d, handC, o); return { d, b, h, hold }; });
  const legs = [-1, 1].map((d) => { const b = mk(o.legC ?? limbs, legR), f = G(sc); shoeOf(f, shoe, sole); return { d, b, f }; });
  const A = { root, sc, torso, body, neck, head, skull, R: arms[1].hold, L: arms[0].hold, handR: arms[1].h, handL: arms[0].h, arms, legs, size, leg, patch, faceO: face };
  outfit?.(A, o);
  let last = "";
  A.pose = (q = {}) => {
    const t = k.t + seed * 1.37, { x = 0, y = 0, z = 0, yaw = 0, mood = "happy", look = [0, 0], turn = 0, nod = 0, tilt = 0, lean = 0, side = 0, twist = 0, crouch = 0, sit, walk, hop = 0, R = "down", L = "down", still = 0, talk, open, squash = 0, sitZ = .5, stance = 0, feet, blink, alive = 1 } = q;
    const lv = (1 - still) * alive, w = walk ?? 0, moving = walk !== undefined;
    root.position.set(x, y + hop, z); root.rotation.set(0, yaw, 0); sh.position.y = .012 - hop; sh.material.opacity = .62 / (1 + hop * 2); sh.visible = !q.noShadow;
    let hip = leg * (1 - .5 * crouch) + .05 + (moving ? .035 * abs(sin(w * PI)) : 0); if (sit !== undefined) hip = sit / size;
    const voice = open ?? (talk === false || !who ? 0 : k.voice(who));
    const acting = face.life && inflection(k.t, seed, q, voice);
    const br = (sin(t * 2.1) * .006 + (acting ? acting.breath * .012 : 0)) * lv;
    torso.position.set(side * -.05, hip + br, 0); torso.rotation.set(lean + crouch * .35 + (moving ? .05 : 0), twist, side + sin(t * 1.3) * .008 * lv);
    torso.scale.set(1 + squash * .1, 1 - squash * .12, 1 + squash * .1);
    neck.rotation.set(-lean * .55 - crouch * .25 + nod + sin(t * 1.7) * .016 * lv, turn + sin(t * .9) * .03 * lv, tilt + sin(t * 1.1) * .018 * lv);
    // face
    const cyc = 2.7 + (seed % 5) * .43, bp = ((k.frame ?? k.t) + seed * 1.37) % cyc, bl = blink ?? (bp < .13 ? sin((bp / .13) * PI) : 0);
    if (acting) {
      torso.rotation.z += .027 * acting.shift * lv;
      torso.rotation.x -= .026 * acting.breath * lv;
      torso.position.x += .044 * acting.shift * lv;
      neck.rotation.x += acting.nod * lv;
      neck.rotation.z += acting.tilt * lv;
      if (A.collar) {
        // Compress the scarf and shirt points down towards the chest
        // as the chin tucks. Leave the back of the collar at the nape.
        const tuck = S(.19, .64, neck.rotation.x);
        A.collar.scale.y = 1 - .27 * tuck;
        A.collar.position.y = .704 * .27 * tuck - .022 * tuck;
        A.collar.rotation.x = .226 * tuck;
        A.collar.position.z = -.704 * A.collar.scale.y * sin(A.collar.rotation.x);
      }
    } else if (voice > .1) neck.rotation.x -= voice * .05 * lv;
    const f = { ...face, mood, open: Math.round(voice * 14) / 14, shut: mood === "shock" ? 0 : Math.round((acting ? acting.blink : bl) * 5) / 5,
      look: [Math.round((acting ? acting.x : look[0]) * 16) / 16, Math.round((acting ? acting.y : look[1]) * 16) / 16],
      ...(acting ? { emphasis: acting.brow } : {}), ...(q.face ?? {}) }, key = JSON.stringify(f);
    if (key !== last && !k.quick) { last = key; drawFace(g, f); tex.needsUpdate = true; }
    const hs = q.headSq ?? 0; head.scale.set(headK * (1 + hs * .5), headK * (1 - hs), headK * (1 + hs * .5));
    // limbs
    torso.updateMatrix();
    arms.forEach(({ d, b, h, hold }) => {
      let want = d > 0 ? R : L; const wd = want?.w ? (face.life && !want.limit ? { ...want, limit: .775 } : want) : null; if (wd) want = wd.b ?? "down"; const raw = typeof want === "string" ? HAND[want] ?? HAND.down : want, tg = typeof want === "string" ? V(raw[0] * d * (want === "down" ? girth : 1), raw[1], raw[2] * (raw[2] > 0 ? mix(1, girth, .6) : 1)) : V(...raw);
      // Both hands use distances out from their own side. Mirror once
      // after blending, for stock gestures and directed poses alike.
      if (face.life && d < 0 && typeof want !== "string") tg.x *= -1;
      if (typeof want === "string") { tg.y += sin(t * 2.1 + d) * .012 * lv; if (moving && want === "down") { tg.z += -d * .26 * sin(w * PI); tg.y += .05; } }
      const a = V(d * (.27 * girth + (o.shoulder ?? 0)), .6, 0).applyMatrix4(torso.matrix), e = tg.applyMatrix4(torso.matrix); if (wd) e.lerp(V(wd.w[0] - x, wd.w[1] - y - hop, wd.w[2] - z).applyAxisAngle(YUP, -yaw).divideScalar(size), wd.k ?? 1);
      const pole = (wd?.limit ? V(d * .61, -1, -.17) : V(d * .9, -.35, -.55)).applyQuaternion(torso.quaternion);
      if (wd?.limit) {
        // The target sits inside the fingers. Moving the wrist changes the
        // elbow solution, and with it the orientation of the palm. Iterate
        // on the short palm offset in the forearm's current coordinates.
        const grip = e.clone(), palm = V(0, .1, .052).multiplyScalar((wd.k ?? 1) * (o.handK ?? 1));
        for (let n = 0; n < 5; n++) {
          const elbow = solve(a, e, .37, .37, pole);
          const orient = new THREE.Quaternion().setFromUnitVectors(YUP, e.clone().sub(elbow).normalize());
          e.copy(grip).sub(palm.clone().applyQuaternion(orient));
          if (a.distanceTo(e) > wd.limit) e.sub(a).setLength(wd.limit).add(a);
        }
      }
      if (face.life && !wd && a.distanceTo(e) > .775) e.sub(a).setLength(.775).add(a);
      const m = solve(a, e, .37, .37, pole);
      span(b[0], a, m); span(b[1], m, e); b[2].position.copy(m); b[3].position.copy(a); h.position.copy(e); const fw = e.clone().sub(m).normalize(), pn = wd?.limit ? null : d > 0 ? q.palmR : q.palmL; h.quaternion.setFromUnitVectors(YUP, fw); if (pn) { const aim = d > 0 ? q.aimR : q.aimL; if (aim) fw.lerp(V(...aim).applyAxisAngle(YUP, -yaw), .75).normalize(); const n = V(...pn).applyAxisAngle(YUP, -yaw); n.addScaledVector(fw, -n.dot(fw)).normalize(); h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fw.clone().cross(n), fw, n)); } h.userData.curl?.((d > 0 ? q.curlR : q.curlL) ?? .55); hold.position.copy(e); hold.rotation.set(0, 0, 0);
    });
    legs.forEach(({ d, b, f }, i) => {
      const a = V(d * .15 * girth, 0, 0).applyMatrix4(torso.matrix); let e;
      if (sit !== undefined) e = V(d * .19 * girth, q.dangle ? hip - leg * .8 + .03 * sin(t * 2 + d) : .1, sitZ + (q.dangle ? .06 * sin(t * 2.4 + d * 2) : 0));
      else if (moving) { const ph = (((w + (i ? 1 : 0)) % 2) + 2) % 2, st = .3 * min(1, leg); e = ph < 1 ? V(d * .13 * girth, .1, mix(st, -st, ph)) : V(d * .13 * girth, .1 + .2 * sin((ph - 1) * PI), mix(-st, st, S(0, 1, ph - 1))); }
      else e = V(d * (.17 * girth + stance * .12), .1, stance * d * -.28);
      if (feet?.[i]) e = V(...feet[i]);
      const m = solve(a, e, leg * .5 + .012, leg * .5 + .012, V(d * .12, 0, 1));
      span(b[0], a, m); span(b[1], m, e); b[2].position.copy(m); b[3].position.copy(e); f.position.set(e.x, e.y - .1, e.z); f.rotation.set(moving && e.y > .11 ? (e.y - .1) * 1.6 : 0, d * .16, 0); if (q.footRot?.[i]) f.rotation.set(...q.footRot[i]);
    });
    return A;
  };
  A.palmR = arms[1].h.userData.palm; A.palmL = arms[0].h.userData.palm;
  A.show = (v) => { root.visible = !!v; return A; };
  A.pose(); return A;
}
function shoeOf(f, c, sole) { if (c === null) return; O(f, c, 0, .1, .1, .155, .115, .22); O(f, c, 0, .14, -.02, .12, .13, .13); B(f, mat(sole, { r: .8 }), 0, .035, .08, .32, .07, .48, .034); }
function makeHand(h, kind, d, c, o) {
  if (kind === "hand") { // a palm, three fingers and a thumb. curl 0 is flat open, 1 a fist; the palm faces +z
    const g = G(h, 0, 0, 0, o.handK ?? 1), m = mat(c, { r: .6 }), cap = (p, r, l) => { const q = M(p, new THREE.CapsuleGeometry(r, l, 6, 14), m, 0, l / 2, 0); return q; };
    O(g, m, 0, .065, 0, .088, .1, .05); const fs = [-1, 0, 1].map((i) => { const a = G(g, i * .054, .135, 0), b = G(a, 0, .06, 0); cap(a, .031, .06); cap(b, .029, .05); a.rotation.z = -i * .12; return [a, b, i]; }), t = G(g, -d * .07, .04, .015), t2 = G(t, 0, .055, 0); cap(t, .031, .055); cap(t2, .028, .04);
    h.userData.palm = G(g, 0, .1, .052); h.userData.curl = (k) => { fs.forEach(([a, b, i]) => { a.rotation.x = k * 1.35 + .06; b.rotation.x = k * 1.75 + .1; a.rotation.z = -i * .16 * (1 - k); }); t.rotation.set(.3 + k * .7, 0, d * (1.0 - k * .55)); t2.rotation.x = k * 1.0; }; h.userData.curl(.4); return; }
  if (kind === "glove") { const m = mat(o.gloveC ?? 0xd0202a, { r: .38, sheen: .1, smooth: true }); O(h, m, 0, .1, .02, .19, .21, .2); O(h, m, -d * .13, .04, .1, .08, .12, .08); C(h, m, 0, -.07, 0, .12, .13, .14); C(h, BLK, 0, -.13, 0, .115, .07); B(h, 0xf5f0e8, 0, -.13, .1, .1, .05, .05, .01); }
  else if (kind === "wool") { const m = mat(0xc9222a, { wool: true, r: .95 }); O(h, m, 0, .1, 0, .15, .2, .12); O(h, m, -d * .13, .04, .04, .06, .11, .06).rotation.z = d * .5; C(h, m, 0, -.06, 0, .125, .13); }
  else { O(h, c, 0, .05, 0, .095, .115, .08); O(h, c, -d * .075, .03, .035, .035, .065, .035).rotation.z = d * .5; }
}

// ───────── clothes and heads
const eggP = [[0, -.03], [.2, -.02], [.32, .04], [.365, .16], [.355, .32], [.3, .52], [.22, .68], [.13, .78], [0, .8]];
const collar = (b, c = CREAM, z = .16, y = .74) => { for (const d of [-1, 1]) { const q = B(b, c, d * .09, y, z, .17, .1, .03, .012); q.rotation.set(-.5, 0, d * .5); } };
const cap = (head, c = 0x2350b8) => { const g = G(head, 0, .3, -.03); g.rotation.x = -.06; const m = mat(c, { r: .8 }); C(g, m, 0, .13, 0, .47, .22, .57); O(g, m, 0, .235, 0, .57, .06, .57); C(g, 0xf0a818, 0, .045, 0, .478, .035, .482); C(g, BLK, 0, .0, 0, .474, .07); const v = O(g, mat(0x141216, { r: .3, smooth: true }), 0, -.01, .33, .4, .035, .3); v.rotation.x = .16; O(g, mat(0xf0a818, { r: .4, smooth: true }), 0, .15, .53, .085, .085, .04); return g; };
const hood = (A, c = 0x18151a, k = 1.03) => { O(A.head, c, 0, .03, -.11, .5 * k * 1.02, .49 * k * 1.02, .48 * k); };
const button = (b, c, y, z, x = 0) => O(b, mat(c, { r: .4, smooth: true }), x, y, z, .028, .028, .016);

const vestA = (A, o) => { const b = A.body, m = lathe(b, mat(0xf0a80c, { r: .8 }), eggP); m.scale.z = .86; collar(b, CREAM, .19, .73); for (const [y, z] of [[.56, .235], [.4, .285], [.24, .308]]) button(b, 0xffc83a, y, z, .02); line(b, 0xc47f06, [-.045, .05, .3], [-.03, .68, .17], .006); B(b, 0xd0302a, .17, .5, .235, .1, .035, .02, .008).rotation.y = .5; hood(A); if (o.capOn !== false) A.cap = cap(A.head); if (o.apron) { const ap = lathe(b, mat(0xfaf3e6, { both: true }), eggP.slice(1, 6).map(([x, y]) => [x + .012, y])); ap.scale.z = .88; ap.geometry = new THREE.LatheGeometry(eggP.slice(1, 6).map(([x, y]) => new THREE.Vector2(x + .014, y)), 30, -1.0, 2.0); } if (o.pack) { B(b, 0xc8262c, 0, .38, -.4, .52, .62, .26, .1); B(b, 0xa81c22, 0, .26, -.55, .38, .28, .1, .05); for (const d of [-1, 1]) tube(b, 0xa81c22, [[d * .2, .7, -.25], [d * .24, .72, .08], [d * .27, .45, .26], [d * .3, .15, -.2]], .03); } };
/** Álex at 3, 6, 9, 12, 14, 17 or 18. */
export const alex = (k, p, age = 18, o = {}) => { const [size, leg, headK] = { 3: [.62, .42, 1.12], 6: [.76, .56, 1.08], 9: [.84, .64, 1.05], 12: [.92, .76, 1.02], 14: [.96, .82, 1], 17: [1, .88, 1], 18: [1.02, .9, 1] }[age]; return actor(k, p, { who: "A", size, leg, headK, shoe: 0x2458c8, outfit: vestA, seed: 3, ...o }); };

const tuft = (head, c, d, k = 1) => { for (const [y, z, r] of [[-.02, -.08, .15], [.12, -.12, .15], [-.14, -.1, .12], [.02, -.24, .16]]) O(head, c, d * .47, y, z, r * .75 * k, r * k, r * k); };
const flatCap = (head) => { const m = mat(0x5b3a2a, { wool: true, r: 1 }), g = G(head, 0, .33, .02); const a = O(g, m, 0, .06, -.03, .56, .17, .55); a.rotation.x = .1; const v = O(g, m, 0, -.03, .33, .4, .045, .26); v.rotation.x = .22; O(g, m, 0, .22, -.02, .035); return g; };
const pacoFit = (A, o) => {
  const b = A.body, hairC = o.young ? 0x3a2a22 : 0xf4f0ea, teal = mat(0x14524f, { r: .85 }), m = lathe(b, CREAM, eggP.map(([x, y]) => [x * .97, y])); m.scale.z = .86;
  const v = M(b, new THREE.LatheGeometry(eggP.slice(0, 7).map(([x, y]) => new THREE.Vector2(x * 1.04, y)), 40, .32, tau - .64), teal); v.scale.z = .9; const v2 = M(b, new THREE.LatheGeometry(eggP.slice(0, 5).map(([x, y]) => new THREE.Vector2(x * 1.04, y)), 20, -.34, .68), teal); v2.scale.z = .9;
  for (const [y, z] of [[.3, .335], [.17, .345]]) button(b, 0xf0b23a, y, z, .02); collar(b, CREAM, .2, .72); B(b, 0x0f4340, .19, .22, .3, .17, .13, .03, .015).rotation.y = .5; for (const x of [.16, .21]) { const q = C(b, 0xd8a24a, x, .33, .315, .013, .12); q.rotation.y = .5; }
  for (const d of [-1, 1]) if (!o.young || 1) tuft(A.head, hairC, d, o.young ? .9 : 1); flatCap(A.head);
  A.shades = G(A.head); for (const d of [-1, 1]) { const q = O(A.shades, mat(0x0b0b10, { r: .12, smooth: true }), d * .175, .02, .455, .135, .12, .03); q.rotation.y = d * .3; } A.shades.visible = false;
  A.glasses = G(A.head); for (const d of [-1, 1]) { const q = T(A.glasses, mat(0x141216, { r: .3, smooth: true }), d * .17, .015, .478, .118, .014); q.rotation.y = d * .3; line(A.glasses, BLK, [d * .285, .03, .43], [d * .49, .06, .1], .011); } line(A.glasses, BLK, [-.055, .04, .5], [.055, .04, .5], .012);
  for (const d of [-1, 1]) for (const [x, y, r, s] of [[.075, -.115, .085, .062], [.16, -.145, .075, .052], [.235, -.15, .05, .036]]) { const q = O(A.head, mat(hairC, { r: .9 }), d * x, y, .49 - x * .28, r, s, .05); q.rotation.z = d * -.35; }
  if (!o.young) for (const d of [-1, 1]) { const q = O(A.head, mat(hairC), d * .19, .2, .43, .1, .035, .035); q.rotation.z = d * -.25; }
};
export const paco = (k, p, o = {}) => actor(k, p, { who: "P", size: .93, leg: .62, girth: 1.04, armC: CREAM, armR: .085, legC: 0x2a2024, legR: .075, shoe: 0x5a3626, sole: 0x3c241a, outfit: pacoFit, seed: 5, face: { my: 7, ...(o.young ? {} : { browW: .01 }) }, ...o });

const rafaFit = (A, o) => {
  const b = A.body, c = o.young ? SKIN : 0x47204c, m = mat(c, { r: .85 }), hair = o.young ? 0x3b2c26 : 0x5f5a5c; const l = lathe(b, m, eggP.map(([x, y]) => [x * 1.42, y * 1.02])); l.scale.z = .82;
  if (o.young) { const s = M(b, new THREE.LatheGeometry(eggP.slice(0, 6).map(([x, y]) => new THREE.Vector2(x * 1.45, y * 1.02)), 40), 0x2a2226); s.scale.z = .84; if (o.belt) { const w = C(b, 0x8a1f24, 0, .1, 0, .53, .15); w.scale.z = .44; O(b, mat(0xf0b428, { m: .8, r: .3 }), 0, .12, .43, .17, .13, .04); } else for (const d of [-1, 1]) tube(b, 0xf4eee2, [[d * .2, .25, .42], [d * .24, .55, .36], [d * .2, .8, .1], [d * .1, .82, -.15]], .06); }
  else { tube(b, 0xefe2cc, [[0, .05, .4], [0, .18, .43], [0, .32, .42], [0, .5, .36], [0, .64, .28]], .014); B(b, mat(0xc8c8cc, { m: .7, r: .3, smooth: true }), 0, .56, .32, .05, .1, .02, .008); A.cords = [-1, 1].map((d) => { const q = G(b, d * .1, .68, .3); tube(q, 0xefe2cc, [[0, 0, 0], [d * .01, -.1, .05], [d * .012, -.2, .07]], .013); O(q, mat(0xc8c8cc, { m: .7, r: .3, smooth: true }), d * .012, -.215, .07, .018, .035, .018); return q; }); const col = T(b, m, 0, .74, .03, .2, .07); col.rotation.x = PI / 2 - .15; C(b, 0x38183c, 0, .0, 0, .43, .09).scale.z = .36; for (const d of [-1, 1]) tube(b, 0xefe2cc, [[d * .13, .77, .16], [d * .33, .66, .13], [d * .47, .5, .1]], .014); }
  for (const d of [-1, 1]) { for (const [y, z, r] of [[.1, -.1, .17], [-.06, -.14, .16], [.24, -.18, .16], [.05, -.3, .18]]) O(A.head, hair, d * .43, y, z, r * .75, r, r); O(A.head, mat(o.skin ?? SKIN), d * .51, -.02, .02, .035, .055, .035); }
  O(A.head, hair, 0, .1, -.22, .46, .42, .33); if (o.young) O(A.head, hair, 0, .33, -.06, .4, .2, .36);
  if (!o.young) { const n = O(A.head, mat(SKIN, { r: .55 }), .03, -.035, .49, .05, .062, .06); n.rotation.z = .5; O(A.head, mat(SKIN, { r: .55 }), -.005, .015, .485, .03, .04, .035); } else O(A.head, mat(SKIN), 0, -.03, .49, .042, .055, .05);
};
export const rafa = (k, p, o = {}) => actor(k, p, { who: "R", size: 1.2, leg: .72, girth: 1.42, armC: o.young ? SKIN : 0x47204c, armR: .125, legC: o.young ? SKIN : 0x47204c, legR: .15, shoulder: .06, shoe: o.young ? 0x2b2529 : 0x4c2550, handC: o.wraps ? 0xf4eee2 : BLK, outfit: rafaFit, seed: 7, ...o });

const boxFit = (c, trim, band, bc) => (A, o) => {
  const b = A.body, m = mat(c, { r: .8 }), up = lathe(b, mat(o.bare ? SKIN : c), eggP.map(([x, y]) => [x * .86, y])); up.scale.z = .84; if (!o.bare) for (const d of [-1, 1]) O(b, mat(SKIN), d * .235, .57, 0, .085, .12, .13);
  C(b, 0xf6efe0, 0, .13, 0, .33, .07).scale.z = .29; const s = C(b, m, 0, .02, 0, .385, .22, .325); s.scale.z = .86;
  for (const l of A.legs) { const q = G(A.torso, l.d * .17, -.1, .02); C(q, m, 0, 0, 0, .185, .22, .19); C(q, trim, 0, -.1, 0, .189, .03); B(q, trim, l.d * .18, .02, 0, .02, .22, .05, .005); }
  if (band) { const g = G(A.head, 0, .2, 0); const d = M(A.head, new THREE.SphereGeometry(1, 40, 24, 0, tau, 0, 1.2), mat(c, { r: .85, both: true }), 0, .02, -.01); d.scale.set(.528, .53, .515); g.position.y = .175; g.rotation.x = -.08; const bn = M(g, new THREE.CylinderGeometry(.505, .53, .125, 40, 1, true), mat(bc, { r: .85, both: true })); bn.scale.z = .97; const rm = T(g, bc, 0, -.062, 0, .525, .016); rm.rotation.x = PI / 2; O(A.head, BLK, 0, -.02, -.13, .485, .46, .44); }
};
export const dani = (k, p, age = 18, o = {}) => { const [size, leg, headK] = { 12: [.84, .68, 1.04], 14: [.92, .76, 1.02], 18: [1, .84, 1] }[age]; return actor(k, p, { who: "D", size, leg, headK, skin: SKIN, limbs: SKIN, armR: .065, legR: .07, shoe: 0xc8242c, hands: o.gloves ? "glove" : "mitt", outfit: boxFit(0xb9222a, 0xf4ead6, true, 0xf0a818), seed: 11, ...o }); };
export const rival = (k, p, o = {}) => actor(k, p, { size: 1.03, leg: .92, limbs: SKIN, armR: .07, legR: .075, legC: BLK, shoe: 0x2450b4, hands: "glove", gloveC: 0x2450b4, outfit: boxFit(0x2450b4, 0xf4ead6, true, 0x1c3f96), bare: true, seed: 13, face: {}, ...o });

// Everyone else is one small tailor's shop.
const plain = (A, o) => {
  const b = A.body, gk = o.girth ?? 1, l = lathe(b, mat(o.top ?? 0x7a8aa0), eggP.map(([x, y]) => [x * gk, y])); l.scale.z = .86;
  if (o.skirt) { const s = C(b, o.skirt, 0, -.16, 0, .42 * gk, .42, .33 * gk); s.scale.z = .9; }
  if (o.collar !== null) collar(b, o.collar ?? CREAM, .19, .73);
  if (o.apron) { const a = M(b, new THREE.LatheGeometry(eggP.slice(1, 6).map(([x, y]) => new THREE.Vector2(x * gk + .014, y)), 30, -1, 2), mat(o.apron, { both: true })); a.scale.z = .88; }
  if (o.bow) for (const d of [-1, 1]) O(b, o.bow, d * .06, .7, .24, .06, .04, .03); if (o.whistle) { tube(b, 0x222222, [[-.15, .72, .15], [-.05, .5, .3], [.0, .42, .32]], .01); tube(b, 0x222222, [[.15, .72, .15], [.05, .5, .3], [.0, .42, .32]], .01); O(b, mat(0xe8b020, { r: .3 }), 0, .4, .33, .04); }
  const h = A.head, hc = o.hair;
  if (hc !== undefined && hc !== null) { const m = mat(hc, { r: .9 }); O(h, m, 0, .06, -.07, .53, .5, .49); if (o.do !== "bald") { O(h, m, -.12, .36, .14, .34, .17, .28); O(h, m, .16, .37, .1, .32, .16, .28); }
    if (o.do === "bun") O(h, m, 0, .56, -.1, .2); if (o.do === "low") O(h, m, 0, .1, -.55, .2); if (o.do === "long") for (const d of [-1, 1]) O(h, m, d * .44, -.22, -.06, .14, .4, .22); if (o.do === "curly") { const r = rnd(4); for (let i = 0; i < 26; i++) { const a = r() * tau, q = r(); O(h, m, cos(a) * .46 * (1 - q * .4), .16 + q * .38, sin(a) * .34 - .12, .14 + r() * .05); } } if (o.do === "tail") { O(h, m, 0, .3, -.5, .14); O(h, m, 0, .05, -.62, .12, .28, .12); } }
  if (o.hat === "chef") { C(h, 0xfaf6ee, 0, .42, 0, .4, .2, .42); for (let i = 0; i < 6; i++) O(h, 0xfaf6ee, cos(i) * .24, .6, sin(i) * .24, .24); O(h, 0xfaf6ee, 0, .66, 0, .3, .2, .3); }
  if (o.hat === "ball") { O(h, o.hatC, 0, .2, -.02, .52, .34, .51); O(h, o.hatC, 0, .24, .45, .3, .03, .24).rotation.x = .12; }
  if (o.hat === "beanie") { O(h, o.hatC, 0, .2, -.02, .52, .36, .5); } if (o.specs) for (const d of [-1, 1]) T(h, mat(o.specs, { r: .3 }), d * .17, .015, .48, .11, .013).rotation.y = d * .3;
  if (o.ear) for (const d of [-1, 1]) O(h, mat(o.ear, { r: .3 }), d * .5, -.16, .02, .035); if (o.stache) for (const d of [-1, 1]) O(h, o.stache, d * .08, -.12, .48, .1, .035, .04).rotation.z = d * -.25;
  if (o.scarf) { const s = T(b, mat(o.scarf, { wool: true }), 0, .76, 0, .2, .075); s.rotation.x = PI / 2; }
};
export const npc = (k, p, o = {}) => actor(k, p, { outfit: plain, shoe: 0x3a3036, legC: 0x2c2a36, armC: o.top ?? 0x7a8aa0, armR: .07, legR: .075, girth: 1, handC: SKIN, ...o });
export const mama = (k, p, o) => npc(k, p, { who: "M", size: 1.02, top: 0xc2566a, hair: 0x4a2c20, do: "tail", legC: 0x35507a, shoe: 0xf0e6d8, face: { lash: 1 }, ear: 0xf0b428, seed: 17, ...o });
export const abuela = (k, p, o) => npc(k, p, { who: "Y", size: .9, leg: .6, girth: 1.12, top: 0x8c6bb1, skirt: 0x5f4a86, hair: 0xe9e4e4, do: "bun", specs: 0xb8862c, legC: SKIN, shoe: 0x7a4a52, face: { lash: 1, brow: "#a8a0a0" }, seed: 19, ...o });
export const baker = (k, p, o) => npc(k, p, { who: "B", size: 1, girth: 1.3, top: 0xf2ece0, apron: 0xd8b98a, hat: "chef", hair: 0x6b4a30, do: "bald", stache: 0x6b4a30, seed: 23, face: { my: 3 }, ...o });
export const coach = (k, p, o) => npc(k, p, { who: "T", size: 1.08, girth: 1.12, top: 0x2d3a48, collar: null, whistle: 1, hat: "ball", hatC: 0xb9222a, hair: 0x2b2320, do: "bald", stache: 0x2b2320, legC: 0x2d3a48, shoe: 0xf0f0f0, seed: 29, face: { my: 2 }, ...o });
export const referee = (k, p, o) => npc(k, p, { who: "J", size: 1.04, top: 0xf6f4ee, bow: 0x18161a, hair: 0x2b2320, seed: 31, ...o });
export const tall = (k, p, o) => npc(k, p, { who: "C", size: 1.42, girth: 1.25, top: 0x7a6248, hair: 0x7d4a26, do: "curly", seed: 37, ...o });
export const danimom = (k, p, o) => npc(k, p, { size: 1, top: 0x2f7d78, hair: 0x2c1c18, do: "long", ear: 0xe84a5a, face: { lash: 1 }, scarf: 0xc8323a, seed: 41, ...o });
export const carmen = (k, p, o) => npc(k, p, { size: .9, leg: .62, girth: 1.15, top: 0x3f8a5a, skirt: 0x2c5e40, hair: 0xb8b0b0, do: "bun", face: { lash: 1 }, seed: 43, ...o });
export const manolo = (k, p, o) => npc(k, p, { size: 1.02, top: 0x4a7ab8, hair: 0x8a8078, do: "bald", stache: 0x8a8078, seed: 47, ...o });

// ───────── animals
export function dog(k, p, c = 0x9a5a2c, tan = 0xd99a58) {
  const root = G(p), b = G(root, 0, .3, 0), m = mat(c, { r: .7 }), t = mat(tan); blob(root, 1.5, .6, .5);
  const bd = O(b, m, 0, 0, 0, .52, .17, .17); O(b, t, .1, -.05, 0, .42, .13, .15); const h = G(b, .56, .2, 0); O(h, m, 0, 0, 0, .19, .18, .17); O(h, t, .2, -.05, 0, .17, .085, .09); O(h, 0x18141a, .36, -.02, 0, .045); T(b, 0xc8262c, .43, .07, 0, .14, .025).rotation.set(0, PI / 2, 0);
  const ears = [-1, 1].map((d) => { const e = G(h, -.05, .1, d * .14); O(e, m, 0, -.14, d * .03, .1, .17, .035); return e; }), eyes = [-1, 1].map((d) => { O(h, 0xffffff, .12, .07, d * .1, .055, .065, .05); return O(h, 0x18141a, .16, .07, d * .115, .03, .042, .03); });
  const jaw = O(h, 0x6a1f22, .17, -.13, 0, .1, .04, .06), legs = [[.34, 1], [.34, -1], [-.36, 1], [-.36, -1]].map(([x, d]) => { const l = G(b, x, -.1, d * .1); O(l, m, 0, -.09, 0, .06, .11, .06); O(l, t, .02, -.18, 0, .07, .04, .055); return l; }), tail = G(b, -.5, .06, 0); tube(tail, m, [[0, 0, 0], [-.14, .1, 0], [-.2, .28, 0]], .035);
  k.faces?.push({ o: h, r: .2 });
  return { root, head: h, pose: ({ x = 0, y = 0, z = 0, yaw = 0, hop = 0, run = 0, drink = 0, tilt = 0, size = 1, shock = 0 } = {}) => { const t = k.t; root.position.set(x, y, z); root.rotation.y = yaw; root.scale.setScalar(size); b.position.y = .3 + hop; b.rotation.z = tilt; h.rotation.z = -.7 * drink + sin(t * 3) * .05; h.position.y = .2 - .16 * drink; ears.forEach((e, i) => (e.rotation.x = (i ? 1 : -1) * -(hop * 2.2 + run * .3 * abs(sin(t * 9))))); tail.rotation.x = sin(t * 14) * .5; jaw.visible = shock > 0 || drink > 0; legs.forEach((l, i) => (l.rotation.z = hop ? (i < 2 ? .9 : -.9) * min(1, hop * 2) : run * .7 * sin(t * 16 + i * 1.7))); } };
}
export function cat(k, p) {
  const root = G(p), m = mat(0xe8812a, { r: .85 }), w = mat(0xfaf0e2, { r: .85 }), s = mat(0xb85a14, { r: .85 }); const b = O(root, m, 0, .46, -.05, .52, .48, .5); O(root, w, 0, .38, .2, .36, .36, .32); const h = G(root, 0, 1.0, .12); O(h, m, 0, 0, 0, .42, .34, .34); O(h, w, 0, -.12, .22, .2, .13, .15);
  for (const d of [-1, 1]) { const e = M(h, new THREE.ConeGeometry(.13, .2, 20), m, d * .24, .32, 0); e.rotation.z = -d * .25; O(h, w, d * .08, -.1, .33, .1, .07, .07); O(root, w, d * .2, .07, .42, .13, .08, .17); for (const y of [-.06, -.11]) line(h, 0xffffff, [d * .16, y, .32], [d * .55, y - .02 + (y + .08) * 2, .28], .006); for (const y of [.1, 0]) O(h, s, d * .4, y, .06, .04, .025, .14); }
  O(h, 0xe06a7a, 0, -.05, .4, .035, .025, .02); for (const y of [.7, .5, .3]) for (const d of [-1, 1]) O(root, s, d * .46, y, -.1, .06, .035, .24); for (const x of [-.08, 0, .08]) O(h, s, x, .3, .12, .02, .05, .1);
  const eyes = [-1, 1].map((d) => { const g = G(h, d * .16, .04, .32); return { open: O(g, 0x18141a, 0, 0, 0, .04, .06, .02), shut: (() => { const q = T(g, 0x18141a, 0, -.02, .01, .05, .012, PI); return q; })() }; }), tail = G(root, .3, .25, -.4); tube(tail, m, [[0, 0, 0], [.28, .15, -.05], [.35, .5, 0], [.22, .75, .05]], .09);
  k.faces?.push({ o: h, r: .36 });
  return { root, head: h, pose: ({ x = 0, y = 0, z = 0, yaw = 0, size = 1, smug = 1, flat = 0, tilt = 0 } = {}) => { root.position.set(x, y, z); root.rotation.set(0, yaw, tilt); root.scale.set(size * (1 + flat * .1), size * (1 - flat * .12), size); h.rotation.z = sin(k.t * 1.4) * .07; tail.rotation.z = sin(k.t * 2.2) * .22; eyes.forEach((e) => { e.open.visible = !smug; e.shut.visible = !!smug; }); } };
}
/** Seats of ball-headed spectators: rows = [[x,y,z,yaw],…]. */
export function crowd(k, p, seats, seed = 3) {
  const n = seats.length, r = rnd(seed), im = (g, m) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; }, white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 });
  const lo = new THREE.SphereGeometry(1, 16, 12), hd = im(lo, new THREE.MeshStandardMaterial({ color: SKIN, roughness: .7 })), bd = im(lo, white), hr = im(lo, white.clone()), el = im(lo, mat(BLK)), er = im(lo, mat(BLK)), mo = im(lo, mat(0x5a1a20)), al = im(lo, mat(BLK)), ar = im(lo, mat(BLK));
  const tops = [0xb8433e, 0x3f6fae, 0xd9a441, 0x4d8a68, 0x7a5a9a, 0xc87848, 0x58606e, 0x9c4a62], hairs = [0x231c1c, 0x4a3020, 0x7a5230, 0x9a9490, 0x2b2b38, 0xc03a34, 0x2c58a8], c = new THREE.Color(), pr = seats.map((_, i) => { bd.setColorAt(i, c.set(tops[floor8(r() * tops.length)])); hr.setColorAt(i, c.set(hairs[floor8(r() * hairs.length)])); return { ph: r() * 9, sz: .9 + r() * .2, d: r() }; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), base = new THREE.Matrix4(), one = V(1, 1, 1), loc = new THREE.Matrix4(), q0 = new THREE.Quaternion();
  const put = (im, i, x, y, z, a, b, c) => { loc.compose(V(x, y, z), q0, V(a, b, c)); m4.multiplyMatrices(base, loc); im.setMatrixAt(i, m4); };
  return { pose: ({ up = 0, cheer = 0, wow = 0, t = k.t } = {}) => { seats.forEach(([x, y, z, yaw = 0], i) => { const f = pr[i], u = S(f.d * .5, f.d * .5 + .5, up * 1.0), jump = cheer * abs(sin(t * 5.5 + f.ph)) * .16; e.set(0, yaw + sin(t * .7 + f.ph) * .12, sin(t * 1.1 + f.ph) * .03); base.compose(V(x, y + u * .4 + jump, z), q.setFromEuler(e), V(f.sz, f.sz, f.sz));
      put(bd, i, 0, .4, 0, .3, .42, .25); put(hd, i, 0, 1.08, 0, .36, .35, .35); put(hr, i, 0, 1.19, -.1, .375, .33, .35); put(el, i, -.12, 1.08, .33, .035, .06, .02); put(er, i, .12, 1.08, .33, .035, .06, .02); const o = max(wow, cheer * .8); put(mo, i, 0, .93, .315, .05 + o * .04, .012 + o * .07, .02); const a = max(cheer, wow * .5) * (f.d > .3 ? 1 : .3); put(al, i, -.36, .5 + a * .75 + jump, .1 + .1 * a, .07, .07, .07); put(ar, i, .36, .5 + a * .75 + jump, .1 + .1 * a, .07, .07, .07); }); for (const o of [hd, bd, hr, el, er, mo, al, ar]) o.instanceMatrix.needsUpdate = true; } };
}
const floor8 = Math.floor;
