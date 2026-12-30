import { reusable } from "../toontales/resources.js";
// Face and hair are modelled in head coordinates. Sculpt the face canvas
// and the skull to the same profile so ink stays attached through a turn.
import { THREE, G, M, O, T, V, mat, S, C, PI, tau } from "../toontales/engine.js";

const dye = (color, towards, t) => new THREE.Color(color).lerp(new THREE.Color(towards), t).getHex();
const satin = (color) => mat(color, { r: .87, smooth: true, sheen: .14 });
const profiles = new Map();
// Keep the drawn colour variations on the turning surface. Cropping a
// screen texture onto the face would make these marks slide during a pan.
function shaded(surface) {
  const m = surface.clone();
  m.vertexColors = true;
  return m;
}

function profile(patch, young, angular, senior) {
  const key = [patch, young, angular, senior].join(".");
  if (profiles.has(key)) return profiles.get(key);
  const geo = patch
    ? new THREE.SphereGeometry(1, 72, 52, PI / 2 - 1.15, 2.3, PI / 2 - 1, 2)
    : new THREE.SphereGeometry(1, 96, 64);
  const xyz = geo.attributes.position, colors = [];
  for (let i = 0; i < xyz.count; i++) {
    let x = xyz.getX(i), y = xyz.getY(i), z = xyz.getZ(i);
    const lower = S(.08, -.85, y), cheek = Math.exp(-((y + .15) ** 2) / .065);
    // A shallow brow and cheekbone, and a narrower jaw on adults. Keep
    // surface changes gradual across the edge of the painted face.
    const jaw = Math.exp(-((y + .55) ** 2) / .057);
    const temple = Math.exp(-((y - .06) ** 2) / .019);
    x *= (young ? .97 : .91) + cheek * .032 - lower * (young ? .064 : angular ? .082 : .15)
      + (young ? 0 : (angular ? .083 : .034) * jaw - .018 * temple);
    z += Math.max(0, z) * (lower * .102 + .036 * cheek - .016 * Math.exp(-y * y / .015));
    if (!young) z += Math.max(0, z) * (.022 * Math.exp(-((y - .15) ** 2) / .019) +
      (angular ? .105 : .046) * Math.exp(-((y + .74) ** 2) / .064));
    if (senior) {
      const hollow = Math.exp(-((y + .44) ** 2) / .045);
      x *= 1 - .094 * hollow + .042 * lower;
      z += Math.max(0, z) * (lower * .104 - .054 * hollow);
    }
    y *= 1 + lower * (young ? .006 : senior ? .11 : angular ? .141 : .094);
    const warm = cheek * S(.08, .34, Math.abs(x)) * S(.37, .77, z);
    const value = 1 - .16 * S(-.66, -.96, y) - .13 * S(.55, .84, y);
    colors.push(value + .09 * warm, value - .21 * warm, value - .114 * warm);
    xyz.setXYZ(i, x, y, z);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  profiles.set(key, reusable(geo));
  return geo;
}

function headShape(a, o, s) {
  const young = s.age < 12, angular = s.gender === "male", senior = s.age >= 55;
  a.skull.geometry = profile(false, young, angular, senior);
  a.patch.geometry = profile(true, young, angular, senior);
  const brightness = new THREE.Color(o.skin).getHSL({}).l;
  const bounce = S(.35, .045, brightness);
  const wrap = .061 + .57 * bounce;
  a.patch.material.emissiveIntensity += .24 * bounce;
  const skin = o.skin, skinM = mat(skin, { r: .78, smooth: true, glow: wrap });
  a.skull.material = shaded(skinM);
  const accent = satin(dye(skin, 0x8f4234, .36));
  C(a.torso, skinM, 0, .808, 0, .108, .277, .083);
  // Keep the arm seam inside the shoulder during a reach.
  for (const d of [-1, 1]) {
    O(a.body, satin(o.armC), d * .246 * o.girth, .59, 0, .107, .111, .119);
  }
  for (const { f } of a.legs) f.scale.set(.83, .91, .85);
  for (const d of [-1, 1]) {
    const ear = G(a.head, d * (young ? .469 : .438), -.073, .012);
    ear.rotation.set(.19, .22 * d, -.13 * d);
    O(ear, skinM, 0, 0, 0, .089, .132, .067);
    O(ear, accent, .027 * d, -.005, .041, .046, .078, .027);
    O(ear, skinM, .012 * d, -.027, .058, .029, .036, .024);
  }
  const nose = G(a.head, 0, -.093, .485);
  O(nose, skinM, 0, .025, .005, .036, young ? .063 : senior ? .091 : .089, .039).rotation.x = -.31;
  O(nose, skinM, 0, senior ? -.014 : -.011, .028, .051, .036, young ? .042 : senior ? .071 : .056);
  for (const d of [-1, 1]) O(nose, accent, d * .027, -.037, .039, .012, .006, .01);
}

// Sweep an elliptical lock along its own curved spine. The cross-section
// tapers at both ends and follows the head instead of the viewing angle.
function lock(parent, material, path, width, depth, facing = [0, 0, 1]) {
  const spine = new THREE.CatmullRomCurve3(path.map((p) => V(...p)));
  const verts = [], triangles = [], colors = [], layers = 18, sides = 16;
  for (let i = 0; i <= layers; i++) {
    const t = i / layers, center = spine.getPoint(t), tangent = spine.getTangent(t);
    const w = V(...facing).cross(tangent).normalize();
    const normal = tangent.clone().cross(w);
    const k = .012 + Math.sin(PI * t) ** .58 * (1.16 - .47 * t);
    for (let j = 0; j < sides; j++) {
      const angle = tau * j / sides;
      const p = center.clone().addScaledVector(w, k * width * Math.cos(angle)).addScaledVector(normal, k * depth * Math.sin(angle));
      verts.push(...p.toArray());
      // A broad shadow and two thin streaks following the parting.
      const streak = j === 3 ? .29 : j === 6 ? .14 : 0;
      const lift = .68 + .32 * Math.sin(angle) + streak * Math.sin(PI * t);
      colors.push(lift, lift * .97, .038 + lift * .97);
      if (i === layers) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      triangles.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  M(parent, g, shaded(material));
}

function crown(h, m, style) {
  // An open hairline leaves the forehead and brows visible. Move the part
  // off centre and carry comb ridges around to the nape.
  const g = new THREE.SphereGeometry(1, 96, 30, 0, tau, 0, PI * .98);
  const p = g.attributes.position, colors = [];
  for (let i = 0; i < p.count; i++) {
    const a = (g.attributes.uv.getX(i) - .25) * tau, u = 1 - g.attributes.uv.getY(i);
    const front = Math.cos(a);
    const line = style === "sides" ? 1.03 : style === "fringe" ? .48 : .6;
    const length = 2.38 - (1.19 + line * .32) * S(-.55, .76, front) + .085 * Math.sin(3 * a + .16);
    const theta = u * length;
    const sweep = a + .066 * Math.sin(a * 3 + u * 3.2) + .12 * u;
    const ridge = Math.sin(19 * sweep);
    const r = .527 + (.014 * ridge + .003 * Math.sin(sweep * 37)) * Math.sin(u * PI) - .035 * S(.89, 1, u);
    const ink = .97 - (.18 + .18 * ridge + .12 * Math.cos(sweep * 31)) * S(.03, .45, u) - .24 * S(.78, 1, u);
    colors.push(ink, ink, ink + .039);
    p.setXYZ(i, Math.sin(a) * r * Math.sin(theta), .535 * Math.cos(theta) + .016, Math.cos(a) * r * Math.sin(theta) - .027);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  M(h, g, shaded(m));
}

export function human(a, o, s, hc) {
  headShape(a, o, s);
  if (s.extras?.includes("mustache")) {
    const dark = satin(dye(hc, 0x241127, .28)), light = satin(hc);
    for (const d of [-1, 1]) {
      const curl = [[0, -.11, .515], [d * .063, -.13, .512], [d * .161, -.155, .484],
        [d * .222, -.157, .445], [d * .26, -.112, .412]];
      lock(a.head, dark, curl, .044, .042);
      lock(a.head, light, curl.map(([x, y, z]) => [x, y + .012, z + .023]), .028, .027);
    }
  }
  const style = s.hair?.style, hat = s.hat && s.hat !== "none";
  if (!style || style === "none" || (s.hat === "hood" || s.hat === "headscarf")) return;
  const h = a.head, base = satin(hc);
  const shadow = satin(dye(hc, 0x180c28, .4)), gleam = satin(dye(hc, 0xffc17b, .14));
  const tie = satin(s.top?.accent ?? s.ink.trim);
  if (style === "sides") {
    for (const d of [-1, 1]) for (let i = 0; i < 5; i++) {
      const z = .08 - .078 * i;
      O(h, i % 2 ? base : gleam, d * (.431 - .018 * i), .06, z, .075, .19, .09);
    }
    return;
  }
  crown(h, base, style);
  if (!hat && style === "curly") {
    for (let i = 0; i < 30; i++) {
      const az = i * 2.4, y = .09 + i * .015, r = Math.sqrt(.57 ** 2 - y ** 2) * .85;
      O(h, i % 3 ? base : shadow, r * Math.sin(az), y + .135 * Math.max(0, Math.cos(az)), r * Math.cos(az) - .03, .127, .112, .121);
    }
    return;
  }
  if (!hat && ["spiky", "mohawk"].includes(style)) {
    for (let i = -4; i <= 4; i++) {
      const x = style === "spiky" ? i * .082 : 0, z = style === "spiky" ? .13 : i * .083;
      lock(h, i % 2 ? base : shadow, [[x, .31, z], [x, .51 - x * x, z], [x * 1.4, .72 - z * z, z - .14]], .09, .09);
    }
    return;
  }
  if (!hat) {
    for (const d of [-1, 1]) {
      // Temples and shorter flyaways stay outside the eyebrow arc.
      const silver = s.age >= 55;
      if (style !== "fringe") {
        for (let j = 0; j < 3; j++) {
          const x = .408 + .016 * j;
          const side = [[d * .286, .423, .127], [d * .395, .234, .221],
            [d * x, .125, .181 - .023 * j], [d * (.418 + .012 * j), -.025 - j * .027, .154 - .012 * j]];
          lock(h, j === 2 ? shadow : j ? gleam : base, side, .036, .052);
          if (silver && j === 1) {
            lock(h, satin(dye(hc, 0xfff2ca, .42)), side.map(([a, y, z]) => [a + .019 * d, y, z + .03]), .014, .012);
          }
        }
      }
      const long = d === -1;
      for (let i = 0; i < (long ? 4 : 2); i++) {
        const dx = .018 * i, y = .269 + dx * 2, z = .455 - .015 * i;
        lock(h, i === 2 ? gleam : base, [[.115, .443, .187], [.13 + d * (long ? .19 : .083), .387 + dx, .358],
          [d * (.23 + dx), y, z - .06], [d * (.432 + dx), .033 + i * .047, .21 - dx]], .092 - .01 * i, .054);
      }
    }
    if (style === "fringe" || style === "bob") {
      for (let i = -3; i <= 3; i++) {
        const x = .092 * i, dz = x * x;
        lock(h, base, [[x, .427, .196 - dz], [x, .315, .4 - dz], [x - .048, .179, .46 - dz]], .069, .048);
      }
    }
  }
  if (["long", "bob"].includes(style)) {
    const end = style === "bob" ? -.449 : -.85;
    for (let i = 0; i <= 14; i++) {
      const angle = PI * (.38 + .089 * i);
      const x = Math.sin(angle), z = Math.cos(angle);
      const low = end + .086 * Math.sin(i * 3.73);
      lock(h, i % 3 ? base : shadow, [[x * .21, .437, z * .21], [x * .436, .183, z * .45],
        [x * .479, -.14, z * .472 - .033], [x * .411, low, z * .399 - .12]], .151, .104, [x, 0, z]);
    }
  }
  if (style === "bun" && !hat) {
    const bun = G(h, -.06, .441, -.28);
    O(bun, base, 0, .014, 0, .24, .206, .2);
    for (let i = 0; i < 6; i++) T(bun, i === 5 ? gleam : base, 0, 0, 0, .185, .039).rotation.y = i * .54;
    T(bun, tie, 0, -.074, .074, .166, .021).rotation.x = .75;
  }
  if (style === "braids" || style === "tail") {
    a.strands = (style === "tail" ? [0] : [-1, 1]).map((d) => {
      const strand = G(h, d * .44, d ? -.068 : .22, d ? -.118 : -.42);
      for (let j = 0; j < 7; j++) {
        const x = .036 * (j % 2 ? 1 : -1), radius = .094 - j * .005;
        const q = O(strand, j % 2 ? base : shadow, x, -.078 * j, -.09, radius, radius * 1.41, radius);
        q.rotation.z = x * 12;
      }
      O(strand, tie, 0, -.53, -.09, .071, .044, .078);
      O(strand, base, 0, -.612, -.102, .07, .091, .062);
      return strand;
    });
  }
}
