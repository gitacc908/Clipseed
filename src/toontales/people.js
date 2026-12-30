// The Toon Tales actor kit: one rig (cast.js), dressed from a description, so every film gets its own cast.
import { THREE, G, M, O, B, C, T, tube, line, lathe, mat, V, cl, mix, sin, cos, abs, min, max, PI, tau, rnd, outline } from "./engine.js";
import { human } from "../lifearc/portrait.js";
import { creature, finishOutfit } from "../lifearc/costume.js";
import { actor, dog, cat } from "./cast.js";
const CREAM = 0xf3e6d0, BLK = 0x1d1a20;
const EGG = [[0, -.03], [.2, -.02], [.32, .04], [.365, .16], [.355, .32], [.3, .52], [.22, .68], [.13, .78], [0, .8]];
export const hex = (c, d) => { if (typeof c === "number") return c; const m = /^#?([0-9a-f]{6})$/i.exec(String(c ?? "").trim()); return m ? parseInt(m[1], 16) : d; };
const shade = (c, k) => new THREE.Color(c).lerp(new THREE.Color(k < 0 ? 0x160c12 : 0xffffff), abs(k)).getHex();
const smooth = (c, r = .4) => mat(c, { r, smooth: true });

function hairOn(h, s, c) {
  if (!s || s === "none") return; const m = mat(c, { r: .9 }), r = rnd(7), back = () => O(h, m, 0, .06, -.075, .535, .505, .49), top = () => { O(h, m, -.14, .36, .1, .33, .17, .29); O(h, m, .16, .37, .08, .31, .16, .28); };
  if (s === "sides") { for (const d of [-1, 1]) for (const [y, z, q] of [[-.02, -.08, .15], [.12, -.12, .15], [-.14, -.1, .12], [.02, -.24, .16]]) O(h, m, d * .47, y, z, q * .75, q, q); return; }
  if (s === "mohawk") { for (let i = 0; i < 9; i++) { const a = -.5 + i * .3; O(h, m, 0, cos(a) * .5, sin(a) * -.44 + .08, .06, .17, .13); } return; }
  back();
  if (s === "spiky") { for (let i = 0; i < 22; i++) { const a = r() * tau, q = r() * .8; const o = M(h, new THREE.ConeGeometry(.1, .27, 10), m, cos(a) * .4 * q, .42 + (1 - q) * .1, sin(a) * .32 * q - .04); o.rotation.set(sin(a) * q * .9, 0, -cos(a) * q * .9); } return; }
  if (s === "curly") { for (let i = 0; i < 34; i++) { const a = r() * tau, q = r(); O(h, m, cos(a) * .48 * (1 - q * .45), .15 + q * .4, sin(a) * .36 - .12, .13 + r() * .06); } return; }
  top();
  if (s === "fringe" || s === "bob") for (let i = -3; i <= 3; i++) O(h, m, i * .105, .3 - abs(i) * .018, .41 - abs(i) * .035, .085, .1, .06);
  if (s === "bob") for (const d of [-1, 1]) O(h, m, d * .44, -.08, -.04, .13, .32, .24);
  if (s === "long") for (const d of [-1, 1]) O(h, m, d * .44, -.22, -.08, .14, .42, .23);
  if (s === "bun") { O(h, m, 0, .58, -.12, .19); T(h, shade(c, -.4), 0, .47, -.1, .1, .03).rotation.x = PI / 2; }
}
function hatOn(A, s, c) {
  const h = A.head, m = mat(c, { r: .85 }), k = shade(c, -.35);
  if (!s || s === "none") return null; const g = G(h, 0, .3, -.03);
  if (s === "cap") { O(g, m, 0, -.03, 0, .535, .34, .53); O(g, m, 0, -.02, .47, .32, .035, .26).rotation.x = .14; O(g, k, 0, .3, 0, .04); }
  if (s === "badge_cap") {
    O(g, m, 0, -.03, 0, .55, .36, .54);
    O(g, m, 0, -.02, .47, .36, .035, .27).rotation.x = .14;
    const gold = smooth(0xffbc21);
    O(g, gold, 0, .32, 0, .04);
    const badge = G(g, 0, .112, .506);
    badge.rotation.x = -.53;
    O(badge, k, 0, 0, 0, .128, .128, .03);
    T(badge, gold, 0, 0, .013, .115, .013);
    B(badge, gold, 0, 0, .033, .103, .103, .024, .012).rotation.z = PI / 4;
  }
  if (s === "headband") {
    const band = C(g, m, 0, -.05, -.008, .521, .126, .486);
    band.rotation.x = -.08;
    O(g, m, -.24, -.04, -.458, .09, .08, .073);
    for (const d of [-1, 1]) B(g, m, -.24 + d * .076, -.158, -.47, .082, .28, .042, .018).rotation.z = d * .55;
  }
  if (s === "beanie") { const w = mat(c, { wool: true, r: 1 }); O(g, w, 0, -.02, 0, .54, .38, .53); const q = T(g, w, 0, -.03, .01, .5, .065); q.rotation.x = PI / 2 - .06; O(g, w, 0, .38, 0, .1); }
  if (s === "flatcap") { O(g, mat(c, { wool: true, r: 1 }), 0, .06, 0, .56, .17, .55).rotation.x = .1; O(g, m, 0, -.03, .36, .4, .045, .26).rotation.x = .22; }
  if (s === "chef") { C(g, 0xfaf6ee, 0, .1, .02, .43, .22, .45); for (let i = 0; i < 6; i++) O(g, 0xfaf6ee, cos(i) * .24, .32, sin(i) * .24, .24); }
  if (s === "straw") { const w = mat(0xe2bd6c, { r: 1 }); C(g, w, 0, .12, .03, .43, .28, .36); O(g, w, 0, .0, .03, .82, .035, .8); C(g, c, 0, .05, .03, .44, .08, .425); }
  if (s === "tophat") { C(g, m, 0, .34, 0, .38, .62, .42); O(g, m, 0, .03, 0, .66, .04, .62); C(g, 0xb9222a, 0, .1, 0, .4, .1); }
  if (s === "hardhat") { O(g, smooth(c), 0, -.02, 0, .55, .38, .55); O(g, smooth(c), 0, -.03, .1, .6, .04, .64); B(g, smooth(c), 0, .3, 0, .12, .1, .8, .04); }
  if (s === "crown") { const w = mat(0xf0b428, { m: .7, r: .35, smooth: true }); C(g, w, 0, .16, 0, .34, .14, .36); for (let i = 0; i < 8; i++) { const a = i / 8 * tau; M(g, new THREE.ConeGeometry(.075, .2, 8), w, cos(a) * .33, .32, sin(a) * .33); O(g, smooth(i % 2 ? 0xc8262c : 0x2f62d8), cos(a) * .33, .43, sin(a) * .33, .035); } }
  if (s === "hood" || s === "headscarf") { O(h, m, 0, .03, -.11, .54, .53, .5); if (s === "headscarf") { O(h, m, 0, .36, .1, .42, .14, .34); O(h, m, 0, -.42, .16, .24, .1, .16); } }
  if (s === "helmet") { O(h, smooth(c, .25), 0, .08, -.06, .58, .56, .56); B(h, 0xf6f2ea, 0, .58, -.06, .1, .05, .7, .02); }
  if (s === "uniform") { C(g, m, 0, .13, 0, .47, .22, .57); O(g, m, 0, .235, 0, .57, .06, .57); C(g, 0xf0a818, 0, .045, 0, .478, .035, .482); C(g, BLK, 0, 0, 0, .474, .07); O(g, smooth(0x141216, .3), 0, -.01, .33, .4, .035, .3).rotation.x = .16; O(g, smooth(0xf0a818), 0, .15, .53, .085, .085, .04); }
  if (s === "party" || s === "wizard") { const H = s === "party" ? .62 : .95; const q = M(g, new THREE.ConeGeometry(s === "party" ? .3 : .42, H, 24), m, 0, .1 + H / 2, 0); if (s === "party") O(g, 0xf6d24a, 0, .1 + H, 0, .08); else { O(g, m, 0, .1, .02, .74, .04, .72); q.rotation.z = -.08; for (let i = 0; i < 6; i++) O(g, smooth(0xf6d24a), cos(i * 2.1) * (.34 - i * .045), .2 + i * .12, sin(i * 2.1) * (.34 - i * .045), .035); } }
  return g;
}
const fur = { fox: [0xe07a2e, 0xfdf3e6], rabbit: [0xe9e2da, 0xffffff], bear: [0x8a5a36, 0xd9b48a], mouse: [0x9a98a4, 0xe8dfe0], pig: [0xf2a8ae, 0xf7c4c6], frog: [0x6fb24a, 0xdceaa8], cat: [0xe8902e, 0xfdf3e6], dog: [0xa86a3a, 0xf0d9b8], bird: [0x4a9ad8, 0xfdf3e6], robot: [0xb8c2cc, 0x5a6a7a], alien: [0x8ed06a, 0xc8f0a0], ghost: [0xf6f8ff, 0xe6ecff] };
function beast(A, sp, c, c2) {
  const h = A.head, m = mat(c), w = mat(c2), k = smooth(0x231a20, .3), ear = (d) => { const g = G(h, d * .3, .38, -.02); g.rotation.z = -d * .25; return g; };
  A.ears = [];
  for (const d of [-1, 1]) { const g = ear(d); A.ears.push(g);
    if (sp === "fox" || sp === "cat") { M(g, new THREE.ConeGeometry(.17, .34, 18), m, 0, .13, 0); M(g, new THREE.ConeGeometry(.1, .24, 14), w, 0, .11, .06); }
    if (sp === "rabbit") { O(g, m, 0, .32, 0, .11, .4, .07); O(g, 0xf0a8b0, 0, .32, .04, .06, .3, .04); }
    if (sp === "bear") { O(g, m, d * .06, .05, 0, .16, .16, .09); O(g, w, d * .06, .05, .05, .09, .09, .05); }
    if (sp === "mouse") { O(g, m, d * .12, .1, 0, .25, .25, .06); O(g, 0xf0b0b4, d * .12, .1, .035, .17, .17, .04); }
    if (sp === "pig") { const e = M(g, new THREE.ConeGeometry(.14, .22, 14), m, 0, .06, .08); e.rotation.x = .7; }
    if (sp === "dog") { g.position.set(d * .44, .2, -.02); g.rotation.z = 0; O(g, shade(c, -.3), d * .04, -.2, .02, .09, .27, .15); }
    if (sp === "frog") { g.position.set(d * .24, .43, .16); O(g, m, 0, 0, 0, .15); O(g, 0xffffff, 0, .02, .09, .1, .1, .07); O(g, k, 0, .02, .15, .045, .06, .03); }
    if (sp === "robot") { C(h, smooth(c2), d * .52, 0, 0, .11, .1).rotation.z = PI / 2; }
    if (sp === "alien") { line(g, m, [0, 0, 0], [d * .12, .3, 0], .025); O(g, smooth(0xf6d24a), d * .12, .33, 0, .07); } }
  if (["fox", "bear", "dog", "mouse", "rabbit", "cat"].includes(sp)) { O(h, k, 0, -.035, .5, sp === "bear" ? .075 : .055, .042, .04); for (const d of [-1, 1]) O(h, w, d * .31, -.17, .3, .115, .1, .105); }
  if (sp === "pig") { const n = C(h, mat(shade(c, -.12)), 0, -.05, .5, .13, .09); n.rotation.x = PI / 2; n.scale.x = .16; for (const d of [-1, 1]) O(h, 0x8a3a44, d * .06, -.05, .55, .025, .04, .02); }
  if (sp === "bird") { const n = M(h, new THREE.ConeGeometry(.1, .2, 16), smooth(0xf0a020), 0, -.04, .54); n.rotation.x = PI / 2; for (let i = -1; i <= 1; i++) O(h, m, i * .07, .52, -.02, .05, .16, .05).rotation.z = -i * .4; }
  if (sp === "robot") { line(h, c2, [0, .45, 0], [0, .72, 0], .025); O(h, mat(0xe8402a, { glow: 1.5 }), 0, .75, 0, .07); }
  if (["fox", "cat", "dog", "mouse", "pig"].includes(sp)) { A.tail = G(A.body, 0, .08, -.3); if (sp === "fox") { O(A.tail, m, 0, .12, -.28, .15, .17, .32).rotation.x = -.5; O(A.tail, w, 0, .27, -.5, .1, .1, .15); } else tube(A.tail, sp === "mouse" ? 0xf0b0b4 : m, [[0, 0, 0], [0, .05, -.25], [0, .3, -.4], [0, .5, -.34]], sp === "mouse" ? .025 : .055); }
  if (sp === "rabbit" || sp === "bear") O(A.body, w, 0, .08, -.36, .1);
}
/** Clothes on the shared egg-shaped body. */
const dress = (S) => (A, o) => {
  const b = A.body, g = o.girth ?? 1, top = hex(S.top?.color, 0x4a7ab8), acc = hex(S.top?.accent, shade(top, .55)), kind = S.top?.kind ?? "shirt", x = new Set(S.extras ?? []), wool = kind === "sweater", tm = mat(top, wool ? { wool: true, r: 1 } : { r: .85 }), low = hex(S.bottom?.color, 0x35405a);
  const shape = S.ink && S.species === "person" ? [
    [0, -.03], [.2, -.02], [.29, .04], [.303, .14], [.309, .24],
    [.334, .425], [.335, .56], [.307, .644], [.234, .698], [.111, .772], [0, .799],
  ] : EGG;
  const shell = (k, y0, y1, m, open = 0) => { const pts = shape.filter(([, y]) => y >= y0 && y <= y1).map(([x, y]) => new THREE.Vector2(x * g * k, y)); const q = M(b, new THREE.LatheGeometry(pts, 40, open, tau - open * 2), m); q.scale.z = .86; return q; };
  shell(1, -1, 1, kind === "vest" || kind === "overalls" || kind === "jacket" || kind === "coat" ? mat(kind === "vest" || kind === "overalls" ? acc : CREAM) : tm);
  if (["jacket", "coat", "robe", "tracksuit"].includes(kind)) { shell(1.05, -1, .75, mat(top, { r: .85, both: true }), kind === "tracksuit" || kind === "robe" ? .06 : .28); if (kind !== "jacket" && kind !== "tracksuit") { const s = C(b, tm, 0, S.ink ? -.131 : -.2, 0, (S.ink ? .404 : .46) * g, S.ink ? .332 : .46, .36 * g); s.scale.z = S.ink ? .84 : .6 * g; if (S.ink) A.hem = s; } if (kind === "tracksuit") { line(b, acc, [0, .05, .325 * g], [0, .66, .2], .012); for (const d of [-1, 1]) A.cords = [...(A.cords ?? []), (() => { const q = G(b, d * .08, .66, .24 * max(1, g * .92)); tube(q, acc, [[0, 0, 0], [d * .01, -.1, .05], [d * .012, -.2, .07]], .013); return q; })()]; } }
  if (kind === "hoodie") {
    O(b, tm, 0, .55, -.225, .36 * g, .216, .21);
    T(b, mat(acc), 0, .65, -.05, .286, .066).rotation.x = PI / 2;
    for (const d of [-1, 1]) {
      const q = G(b, d * .085, .635, .237 * g);
      tube(q, CREAM, [[0, 0, 0], [d * .01, -.1, .05*g], [d * .019, -.24, .084*g]], .012);
      O(q, acc, d * .019, -.24, .084*g, .021, .034, .021);
      (A.cords ??= []).push(q);
    }
    B(b, tm, 0, .18, .28*g, .39*g, .155, .087, .038);
  }
  if (kind === "vest") shell(1.05, -1, .7, mat(top, { r: .85, both: true }), .3);
  if (kind === "overalls") { shell(1.045, -1, .36, tm); for (const d of [-1, 1]) line(b, tm, [d * .15 * g, .34, .3 * g], [d * .13, .76, .1], .03); B(b, tm, 0, .4, .275 * g, .3, .24, .06, .02).rotation.x = -.18; }
  if (kind === "stripes") for (const y of [.14, .3, .46, .6]) { const w = EGG.reduce((a, [x2, y2], i) => (y2 <= y ? mix(x2, EGG[i + 1]?.[0] ?? 0, (y - y2) / ((EGG[i + 1]?.[1] ?? 1) - y2)) : a), .3); const q = C(b, acc, 0, y, 0, (w + .012) * g, .07); q.scale.z = (w + .012) * g * .86; }
  if (kind === "uniform") { for (const y of [.56, .4, .24]) O(b, smooth(0xf0b428), .02, y, .315 * g * (y > .5 ? .8 : .95), .028, .028, .016); for (const d of [-1, 1]) B(b, 0xf0b428, d * .24 * g, .7, .02, .13, .03, .12, .01); }
  if (kind === "dress" || S.bottom?.skirt) { const c = kind === "dress" ? top : low, s = C(b, mat(c), 0, -.17, 0, .45 * g, .44, .33 * g); s.scale.z = S.ink ? .87 : .6 * g; if (kind === "dress") { const q = C(b, acc, 0, .06, 0, .36 * g, .06); q.scale.z = .31 * g; } }
  else if (!["coat", "robe"].includes(kind)) { const q = C(b, low, 0, .0, 0, .325 * g, .15); q.scale.z = .275 * g; }
  const collar = S.ink ? (A.collar = G(b)) : b;
  if (["shirt", "vest", "jacket", "uniform"].includes(kind)) for (const d of [-1, 1]) B(collar, kind === "shirt" ? acc : CREAM, d * .09, .74, .18, .17, .1, .03, .012).rotation.set(-.5, 0, d * .5);
  if (wool) { const q = T(collar, tm, 0, .74, .02, .17, .06); q.rotation.x = PI / 2; }
  if (x.has("apron")) { const a = shell(1.06, .0, .6, mat(hex(S.apronColor, 0xf2ead8), { both: true }), 0); a.geometry = new THREE.LatheGeometry(EGG.slice(1, 6).map(([p, y]) => new THREE.Vector2(p * g * 1.07, y)), 30, -1, 2); }
  if (x.has("tie")) { O(b, 0xb9222a, 0, .7, .235, .035); const t = B(b, 0xb9222a, 0, .54, .3 * max(1, g * .95), .08, .28, .02, .01); t.rotation.x = -.25; }
  if (x.has("bow")) for (const d of [-1, 1]) O(b, 0xb9222a, d * .07, .71, .24, .07, .045, .03);
  if (x.has("scarf")) { const s = mat(hex(S.scarfColor, 0xc8323a), { wool: true, r: 1 }), q = S.ink ? T(collar, s, 0, .723, .0, .188, .058) : T(b, s, 0, .76, .0, .2, .078); q.rotation.x = PI / 2; const e = G(b, .12, .7, .22); A.cords = [...(A.cords ?? []), e]; O(e, s, .02, -.17, .03, .075, .2, .035); }
  if (x.has("whistle") || x.has("medal")) { for (const d of [-1, 1]) tube(b, x.has("medal") ? 0x2f62d8 : 0x222222, [[d * .15, .72, .15], [d * .06, .52, .29 * g], [0, .42, .33 * g]], .012); const q = G(b, 0, .42, .33 * g); A.cords = [...(A.cords ?? []), q]; if (x.has("medal")) C(q, mat(0xf0b428, { m: .6, r: .4 }), 0, -.05, .02, .07, .02).rotation.x = PI / 2; else O(q, smooth(0xe8b020), 0, -.02, 0, .04); }
  if (x.has("badge")) { const q = C(b, smooth(0xf0b428), .15 * g, .5, .27 * g, .05, .02); q.rotation.x = PI / 2; }
  if (x.has("backpack")) { const c = hex(S.bagColor, 0xc8262c); B(b, c, 0, .38, -.38 * max(1, g * .9), .5, .6, .26, .1); B(b, shade(c, -.2), 0, .26, -.53 * max(1, g * .9), .36, .28, .1, .05); for (const d of [-1, 1]) tube(b, shade(c, -.2), [[d * .2, .7, -.25], [d * .24, .72, .08], [d * .27 * g, .45, .26 * g], [d * .3 * g, .15, -.2]], .03); }
  if (x.has("cape")) { A.cape = G(b, 0, .74, -.12); const q = M(A.cape, new THREE.CylinderGeometry(.2, .46 * g, .95, 24, 1, true, PI * .55, PI * .9), mat(hex(S.capeColor, 0xb9222a), { both: true }), 0, -.47, .02); q.scale.z = .8; }
  const h = A.head, sp = S.species ?? "person", hc = hex(S.hair?.color, 0x3a2a22); if (S.ink?.identity && !["person", "bird", "pig", "frog", "robot", "ghost", "alien"].includes(sp)) creature(A, o, S); else if (sp !== "person") beast(A, sp, o.skin, hex(S.ink?.trim ?? S.belly, fur[sp]?.[1] ?? 0xffffff)); if (sp === "person" && S.ink) human(A, o, S, hc); else if (sp === "person") hairOn(h, S.hat === "hood" ? "none" : S.hair?.style, hc);
  if (["tail", "braids"].includes(S.hair?.style) && sp === "person" && !S.ink) { const m = mat(hc, { r: .9 }); A.strands = (S.hair.style === "tail" ? [[0, .3, -.5]] : [[-.42, -.12, -.1], [.42, -.12, -.1]]).map(([a, y, z]) => { const q = G(h, a, y, z); O(q, m, 0, 0, 0, .12); O(q, mat(acc), 0, -.09, -.01, .085, .04, .085); O(q, m, 0, -.27, -.04, .105, .21, .11); return q; }); }
  A.cap = hatOn(A, S.hat, hex(S.hatColor, 0xb9222a));
  if (S.ink?.identity) finishOutfit(A, o, S);
  if (x.has("earrings")) for (const d of [-1, 1]) O(h, smooth(0xf0b428), d * .49, -.17, .05, .038);
  if (x.has("glasses") || x.has("sunglasses")) { const q = smooth(hex(S.glassesColor, 0x241c22), .3); for (const d of [-1, 1]) { if (x.has("sunglasses")) O(h, smooth(0x0b0b10, .12), d * .175, .02, .455, .135, .115, .03).rotation.y = d * .3; else T(h, q, d * .17, .015, .478, .12, .014).rotation.y = d * .3; line(h, q, [d * .285, .03, .43], [d * .49, .06, .1], .011); } line(h, q, [-.055, .04, .5], [.055, .04, .5], .012); }
  if (x.has("mustache") && !(sp === "person" && S.ink?.identity)) for (const d of [-1, 1]) for (const [a, y, r, s] of [[.07, -.115, .08, .05], [.15, -.14, .07, .042], [.22, -.145, .045, .03]]) O(h, mat(hc, { r: .9 }), d * a, y, .49 - a * .28, r, s, .045).rotation.z = d * -.35;
  if (x.has("beard")) { const m = mat(hc, { r: .95 }); for (let i = -5; i <= 5; i++) { const a = i * .2; O(h, m, sin(a) * .42, -.3 - cos(a * 1.3) * .1, cos(a) * .4, .13, .16, .11); } }
  if (x.has("eyepatch")) { const q = O(h, smooth(0x17131a, .5), -.17, .02, .46, .13, .13, .03); q.rotation.y = -.3; tube(h, 0x17131a, [[-.27, .1, .43], [.1, .3, .42], [.42, .28, .22]], .012); }
};
/** Body proportions from age, height and build. */
export function proportions(S) {
  const a = cl(Number(S.age) || 30, 2, 100), kid = a < 18, grow = [[2, .56, .4, 1.14], [6, .76, .56, 1.08], [9, .84, .64, 1.05], [12, .92, .76, 1.02], [15, .97, .84, 1], [18, 1.02, .9, 1]]; let p = grow[grow.length - 1].slice(1);
  if (kid) for (let i = 1; i < grow.length; i++) if (a <= grow[i][0]) { const [x, z] = [grow[i - 1], grow[i]], u = (a - x[0]) / (z[0] - x[0]); p = [1, 2, 3].map((j) => mix(x[j], z[j], u)); break; }
  if (a > 64) p = [.93, .68, 1]; const h = { short: .92, average: 1, tall: 1.1 }[S.height] ?? 1;
  if (S.ink && S.species === "person") {
    const adult = cl((a - 6) / 12), elderly = cl((a - 58) / 16);
    // The place kit has 0.54 m seats, 0.79 m tables and 2.2 m doors.
    // Match the skeleton to that scale before solving feet, arms or camera.
    return { size: p[0] * (Number.isFinite(S.height) ? S.height : h) * (.865 - .074 * adult + .084 * elderly),
      leg: a > 64 ? .94 : p[1] * (1 + .24 * adult),
      headK: mix(.92, .557, adult) + .034 * elderly,
      girth: (Number.isFinite(S.build) ? S.build : 1) * (.89 + .06 * elderly),
      neckHeight: .835 + .052 * adult - .014 * elderly,
      old: a > 64, kid, human: true };
  }
  return { size: p[0] * h * (S.ink && Number.isFinite(S.height) ? S.height : 1), leg: p[1] * (S.ink && !kid ? 1.11 : 1) * (S.height === "tall" ? 1.06 : S.height === "short" ? .94 : 1), headK: p[2] * (S.ink ? S.species === "person" && !kid ? .71 : a < 10 ? 1.03 : .87 : 1), girth: S.ink && Number.isFinite(S.build) ? S.build : { thin: .86, average: 1, broad: 1.18, round: 1.36 }[S.build] ?? 1, old: a > 64, kid };
}
const stableSeed = (id) => [...id].reduce((seed, c) => (seed * 31 + c.codePointAt(0)) % 997, 17);
let seeds = 0;
export function person(k, p, id, S) {
  if (S.species === "pet_dog" || S.species === "pet_cat") return pet(k, p, id, S);
  const q = proportions(S), sp = S.species ?? "person", skin = hex(S.skin, sp === "person" ? 0xfbe6d8 : fur[sp][0]), top = hex(S.top?.color, 0x4a7ab8), kind = S.top?.kind ?? "shirt", bare = kind === "vest" || kind === "overalls", sleeve = bare ? hex(S.top?.accent, CREAM) : top, dressy = kind === "dress" || S.bottom?.skirt, low = hex(S.bottom?.color, 0x35405a), gl = (S.extras ?? []).includes("gloves");
  const face = { ...(S.gender === "female" ? { lash: 1 } : {}), ...((S.extras ?? []).includes("blush") ? { blush: .7 } : {}), ...((S.extras ?? []).includes("mustache") ? { my: 4 } : {}), ...(q.old ? { brow: "#" + new THREE.Color(hex(S.hair?.color, 0xd8d2cc)).lerp(new THREE.Color(0x6a6266), .45).getHexString() } : {}) };
  if (["fox", "bear", "dog", "mouse", "rabbit", "cat", "pig", "bird"].includes(sp)) face.my = 4; if (sp === "robot") face.ink = "#0d2a3a";
  if (S.glowingEyes) face.glowingEyes = true;
  if (S.ink) face.life = { ...S.ink, young: S.age < 12, age: S.age, freckles: S.extras?.includes("freckles"), species: sp, muzzle: S.ink.muzzle ?? ["fox", "cat", "bear", "mouse", "rabbit", "dog"].includes(sp) };
  const A = actor(k, p, { who: id, size: q.size, leg: q.leg, girth: q.girth, headK: q.headK, neckHeight: q.neckHeight, skin, armC: sleeve, armR: (S.ink ? .084 : .068) + .02 * (q.girth - 1), legC: dressy ? (sp === "person" ? skin : shade(skin, -.1)) : low, legR: (S.ink ? .094 : .076) + .03 * (q.girth - 1), handC: gl ? hex(S.gloveColor, 0xf4eee2) : skin, shoe: hex(S.shoes, 0x3a3036), ...(S.ink ? { sole: 0x2b2028 } : {}), hands: "hand", handK: (q.human ? .861 : q.kid ? 1.05 : 1.15) * (1 + (q.girth - 1) * .4), shoulder: .05 * (q.girth - 1), seed: S.ink ? stableSeed(id) : ++seeds * 4 + 3, face, outfit: dress(S) });
  A.id = id; A.spec = S; A.prop = q; A.tall = q.size * (q.leg + .05 + (q.neckHeight ?? .78) + .4 * q.headK + .49 * q.headK) + (S.hat && !["none", "hood", "headscarf", "headband", "beanie"].includes(S.hat) ? .2 * q.size : .04) + (["rabbit"].includes(sp) ? .5 * q.size : ["fox", "cat", "frog"].includes(sp) ? .18 * q.size : 0);
  A.hip = q.size * (q.leg + .05); A.headY = A.hip + q.size * ((q.neckHeight ?? .78) + .4 * q.headK); A.headR = .5 * q.headK * q.size; A.reach = .74 * q.size; A.wide = .42 * q.girth * q.size;
  outline(A.root); return A;
}
function pet(k, p, id, S) {
  const c = hex(S.skin, S.species === "pet_dog" ? 0x9a5a2c : 0xe8812a), isDog = S.species === "pet_dog", D = isDog ? dog(k, p, c, shade(c, .45)) : cat(k, p), z = isDog ? 1.05 : .5; k.faces[k.faces.length - 1].pet = 1;
  const A = { id, spec: S, pet: S.species, root: D.root, head: D.head, prop: { size: z }, tall: isDog ? .75 : .72, hip: .3, headY: isDog ? .52 : .52, headR: .22, wide: isDog ? .5 : .28, reach: .5, size: z };
  A.pose = (q) => { D.pose({ x: q.x, y: q.y ?? 0, z: q.z, yaw: (q.yaw ?? 0) - (isDog ? PI / 2 : 0), size: z, hop: (q.hop ?? 0) + (q.walk !== undefined ? .06 * abs(sin(q.walk * PI)) : 0), run: q.walk !== undefined ? 1 : 0, tilt: q.nod ? -q.nod * .3 : 0, drink: q.mood === "sleepy" ? .6 : 0, shock: q.mood === "shock" || q.mood === "laugh" ? 1 : 0, smug: ["sly", "sleepy", "proud", "laugh"].includes(q.mood) ? 1 : 0, flat: q.crouch ?? 0 }); }; outline(D.root); return A;
}
