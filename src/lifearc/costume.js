// Pieces sit on the moving bones of the shared biped, including bent
// forearms, heels, ears and tail. Nothing is pasted on the final picture.
import { THREE, B, C, G, M, O, T, line, mat, tube, lathe, PI, tau } from "../toontales/engine.js";

const shade = (c, t) => new THREE.Color(c).lerp(new THREE.Color(0x180f28), t).getHex();
const fabric = (c) => mat(c, { r: .9, sheen: .11, smooth: true });
const metal = (c) => mat(c, { m: .56, r: .36, smooth: true });
const tuft = (p, color, x, y, z, width, length, depth, axis) => {
  const mesh = M(p, new THREE.ConeGeometry(width / 2, length, 11), fabric(color), x, y, z);
  mesh.scale.z = depth / width;
  mesh.rotation.z = axis;
  return mesh;
};

export function creature(a, o, s) {
  const p = s.ink, h = a.head, fur = o.skin;
  const secondary = p.trim, edge = p.tip, inside = shade(secondary, .28);
  a.ears = [];
  for (const d of [-1, 1]) {
    const e = G(h, .31 * d, .32, -.03);
    e.rotation.z = -.36 * d;
    a.ears.push(e);
    const base = fabric(fur);
    switch (p.ears) {
      case "round":
      case "small": {
        const small = p.ears === "small", w = small ? .094 : .17;
        e.position.set(d * (small ? .461 : .385), small ? .145 : .34, -.049);
        O(e, base, 0, .02, 0, w, w, w * .6);
        O(e, inside, 0, .024, .043, w * .68, w * .68, w * .41);
        break;
      }
      case "floppy":
        e.position.set(d * .43, .22, -.07);
        O(e, fabric(edge), d * .12, -.21, .08, .12, .32, .15).rotation.z = .46 * d;
        break;
      case "long":
        O(e, base, 0, .36, 0, .121, .46, .094);
        O(e, fabric(inside), 0, .37, .047, .077, .36, .063);
        O(e, fabric(secondary), 0, .31, .09, .048, .275, .028);
        break;
      case "horn":
        C(e, metal(edge), 0, .16, 0, .115, .45, .003);
        for (const [y, r] of [[.035, .098], [.118, .072]]) T(e, metal(p.metal), 0, y, 0, r, .018).rotation.x = PI / 2;
        break;
      case "fin":
        for (let i = 0; i < 3; i++) tuft(e, i === 0 ? edge : fur, d * .16, .1 - .09 * i, -.04, .19, .35, .1, -d * (.25 + .4 * i));
        break;
      case "point": {
        const hat = s.hat && s.hat !== "none";
        e.position.set(d * (hat ? .395 : .28), .347, hat ? .075 : -.025);
        e.rotation.z = -d * (hat ? .47 : .31);
        const cone = lathe(e, fabric(fur), [[0, -.1], [.187, -.054], [.177, .05], [.109, .235], [.035, .382], [0, .413]]);
        cone.scale.z = .72;
        tuft(e, edge, 0, .328, 0, .184, .188, .146, 0);
        tuft(e, inside, 0, .139, .072, .241, .38, .1, 0);
        tuft(e, secondary, d * .012, .066, .105, .172, .214, .06, d * -.28);
        break;
      }
    }
    if (p.ruff === "cheeks" || p.ruff === "mane") {
      const grow = p.ruff === "mane" ? .115 : 0;
      for (let i = 0; i < 4; i++) {
        const c = i >= 2 ? secondary : fur;
        const f = tuft(h, c, d * (.428 - i * i * .009), -.049 - .076 * i, .065, .224, .32 + grow, .254, -d * (1.57 + .21 * i));
        f.rotation.y = -.23 * d;
      }
    }
    if (p.whiskers) {
      for (let i = 0; i < 3; i++) {
        const y = -.107 - i * .024;
        tube(h, fabric(0xf5e4c7), [[d * .15, y, .455], [d * .34, y + .018 - i * .024, .453], [d * .59, y - .035 - i * .057, .37]], .0045, 10);
      }
    }
  }
  if ((!s.hat || s.hat === "none") && ["mane", "crest", "cheeks"].includes(p.ruff)) {
    const lift = p.ruff === "crest" ? .16 : 0;
    for (let i = -1; i <= 1; i++) {
      const lock = tuft(h, i === 1 ? edge : fur, i * .091, .47, .04, .154, .245 - Math.abs(i) * .045 + lift, .21, -.49 - .32 * i);
      lock.rotation.x = -.36;
    }
  }
  if (p.muzzle) {
    const nose = mat(0x2c1822, { smooth: true, r: .33 });
    O(h, nose, 0, -.046, .487, .075, .046, .055);
    O(h, fabric(0xffe1bf), -.02, -.024, .534, .014, .006, .004);
    for (const d of [-1, 1]) O(h, shade(0x2c1822, .6), d * .045, -.051, .524, .018, .012, .009);
  }
  if (p.tail !== "none") {
    const t = a.tail = G(a.body, 0, .112, -.27);
    switch (p.tail) {
      case "plume":
        for (const [x, y, z, r, l, color] of [[.01, .05, -.28, .13, .33, fur], [.03, .22, -.51, .18, .33, fur], [.07, .42, -.71, .122, .24, secondary]]) {
          const m = O(t, fabric(color), x, y, z, r, r * 1.07, l);
          m.rotation.x = .45 + y;
        }
        break;
      case "taper":
        C(t, fabric(fur), 0, .06, -.39, .159, .91, .023).rotation.x = -1.37;
        break;
      case "tuft":
        O(t, fabric(secondary), 0, 0, -.1, .15, .14, .15);
        break;
      case "curl":
        tube(t, fabric(fur), [[0, 0, 0], [0, .01, -.29], [.08, .33, -.57], [.21, .6, -.42]], .054);
        O(t, fabric(edge), .21, .6, -.42, .065);
        break;
    }
  }
}

function pin(g, symbol, metal, fill) {
  if (symbol === "none") return;
  const c = C(g, metal, 0, 0, 0, .053, .017);
  c.rotation.x = PI / 2;
  const face = C(g, fill, 0, 0, .008, .043, .017);
  face.rotation.x = PI / 2;
  if (symbol === "diamond") B(g, metal, 0, 0, .02, .043, .043, .006, 0).rotation.z = .785;
  if (symbol === "leaf" || symbol === "wing") {
    for (let i = 0; i < 3; i++) O(g, metal, (i - 1) * .012, i * .014 - .014, .022, .024, .006, .005).rotation.z = .34;
  }
  if (symbol === "sun" || symbol === "star") {
    const n = symbol === "star" ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const r = tau * i / n;
      const ray = B(g, metal, Math.sin(r) * .02, Math.cos(r) * .02, .019, .006, .026, .005, 0);
      ray.rotation.z = -r;
    }
    O(g, metal, 0, 0, .021, .015, .015, .004);
  }
}

export function finishOutfit(a, o, s) {
  const p = s.ink, g = o.girth, top = s.top?.color ?? "#47526a", accent = s.top?.accent ?? p.trim;
  const leather = fabric(shade(top, .43)), fastener = metal(p.metal), border = fabric(accent);
  const boots = fabric(s.shoes ?? "#3d2934"), seam = fabric(shade(s.shoes ?? "#3d2934", .32));
  // Unit cylinders along the arms and legs are posed by the joint solver.
  for (const { b } of a.arms) {
    C(b[1], leather, 0, .36, 0, 1.22, .24);
    C(b[1], border, 0, .285, 0, 1.24, .052);
    C(b[1], border, 0, .444, 0, 1.24, .014);
    C(b[0], fabric(o.armC), 0, -.13, 0, 1.08, .64, 1.28);
    C(b[0], border, 0, .186, 0, 1.09, .034);
  }
  for (const leg of a.legs) {
    const { b, f } = leg;
    leg.boot = G(b[1]);
    C(leg.boot, boots, 0, .245, 0, 1.32, .5, 1.42);
    C(leg.boot, seam, 0, .06, 0, 1.46, .095);
    C(leg.boot, border, 0, .119, 0, 1.37, .022);
    for (const i of [-1, 1]) line(f, seam, [i * .105, .173, .211], [-i * .086, .226, .068], .009);
  }
  if (s.species === "person" && s.top?.kind === "overalls") {
    // Straps follow the chest onto the shoulder, even on a broad build.
    const cloth = fabric(top);
    for (const d of [-1, 1]) {
      tube(a.body, cloth, [[d * .131*g, .414, .311*g], [d * .154*g, .54, .271*g],
        [d * .148*g, .667, .215*g], [d * .139*g, .742, .053*g], [d * .16*g, .57, -.236*g],
        [d * .071*g, .241, -.264*g]], .038);
      O(a.body, fastener, d * .134*g, .445, .344*g, .029, .028, .014);
    }
  }
  if (a.hem) {
    const belt = C(a.body, leather, 0, .061, 0, .359 * g, .064, .351 * g);
    belt.scale.z = .88;
    B(a.body, fastener, 0, .061, .305 * g, .101, .071, .021, .01);
  }
  if (s.species === "person" && s.hat === "headscarf") {
    const cloth = fabric(s.hatColor || "#a92d30");
    const fold = G(a.head, 0, .02, -.038);
    O(fold, cloth, 0, .292, .026, .496, .28, .442);
    O(fold, cloth, .048, -.127, -.484, .146, .099, .132);
    for (const d of [-1, 1])
      O(fold, cloth, d * .131, -.213, -.494, .109, .208, .084).rotation.set(.29, 0, d * .73);
  }
  if (p.cloth !== "plain") {
    const jacket = ["jacket", "coat", "vest"].includes(s.top?.kind);
    for (const d of [-1, 1]) {
      if (jacket) tube(a.body, border, [[d * .085 * g, .08, .328 * g], [d * .105 * g, .25, .326 * g], [d * .093 * g, .51, .269 * g], [d * .061 * g, .67, .19 * g]], .01);
      if (p.cloth === "utility") {
        const pocket = G(a.body, d * .215 * g, .194, .252 * g);
        pocket.rotation.y = d * .57;
        B(pocket, leather, 0, 0, 0, .156, .16, .047, .019);
        B(pocket, fabric(top), 0, .025, .037, .149, .071, .022, .01);
        O(pocket, fastener, 0, .009, .05, .012, .012, .005);
      }
    }
    if (p.cloth === "toggles" || jacket) for (const [y, z] of [[.512, .286], [.355, .332], [.194, .342]]) {
      if (p.cloth === "toggles") {
        line(a.body, leather, [-.13 * g, y, z * g], [.13 * g, y, z * g], .009);
        O(a.body, fastener, 0, y, z * g + .012, .061, .017, .015);
      } else O(a.body, fastener, -.078, y, z * g, .018, .018, .012);
    }
  }
  const badge = G(a.body, -.16 * g, .516, .249 * g);
  badge.rotation.set(-.25, -.51, 0);
  pin(badge, p.emblem, fastener, leather);
  if (a.cap && s.hat === "beanie") {
    a.cap.scale.set(.93, .79, .93);
    a.cap.position.y = .364;
    a.cap.position.z = -.052;
  }
}
