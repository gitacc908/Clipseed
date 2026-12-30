// Give a door a physical context on a location shoot. The scenery painting
// provides the horizon while these walls turn in perspective. A wall behind
// the lens can fly out just like one in an interior set.
import { THREE, G, B, C, T, O, V, PI, mat, line, tube, outline, rnd } from "../toontales/engine.js";
import { still } from "../toontales/sets.js";

const dark = 0x273044, brass = 0xc8944e;
const shade = (c, ink, amount) => new THREE.Color(c).lerp(new THREE.Color(ink), amount).getHex();
const bolt = (g, x, y, z) => O(g, brass, x, y, z, .025, .025, .013);

function tower(g, stone, band) {
  const mortar = shade(stone, dark, .68), edge = shade(stone, 0xffeac7, .3);
  const wall = G(g, 0, 0, -2.04), rand = rnd(stone);
  const radius = (y) => 1.94 - y * .062;
  C(wall, mortar, 0, 3.5, 0, radius(-.2), 7.4, radius(7.2));
  for (let j = 0; j < 17; j++) {
    const y = .04 + j * .423, r = radius(y);
    const count = 18, w = 2 * r * Math.tan(PI / count);
    for (let i = 0; i < count; i++) {
      const angle = (i + (j % 2) * .5) * 2 * PI / count;
      const color = j > 8 && j < 12 ? band : rand() > .86 ? edge : rand() > .65 ? shade(stone, dark, .12) : stone;
      const block = B(wall, color, r * Math.sin(angle), y, r * Math.cos(angle), w - .008, .415, .092, .009);
      block.rotation.set(-.062, angle, 0, "YXZ");
    }
  }
  for (const y of [.14, .46, 2.96, 6.93]) {
    C(wall, y === .14 ? dark : mortar, 0, y, 0, radius(y) + .152, .108);
    C(wall, edge, 0, y + .078, 0, radius(y) + .16, .052);
  }
  // Portholes, ladder and the iron rail of the gallery.
  for (const [a, y] of [[0, 3.48], [-.965, 1.76], [.965, 1.76], [-1.95, 3.48], [1.95, 3.48], [0, 5.78]]) {
    const h = G(wall, Math.sin(a) * (radius(y) + .06), y, Math.cos(a) * (radius(y) + .06));
    h.rotation.y = a;
    const pane = C(h, mat(0xe78138, { glow: .48 }), 0, 0, 0, .239, .1);
    pane.rotation.x = PI / 2;
    T(h, dark, 0, 0, 0, .237, .055);
    T(h, brass, 0, 0, .05, .233, .016);
    for (const d of [-1, 1]) B(h, dark, d * .082, 0, .056, .023, .45, .023, 0);
    B(h, dark, 0, 0, .056, .47, .027, .025, 0);
  }
  const ladder = G(wall);
  ladder.rotation.y = -.608;
  for (const x of [-.19, .19]) line(ladder, dark, [x, 0, 2.216], [x, 7.83, 1.74], .035);
  for (let y = .22; y < 7.87; y += .31) C(ladder, dark, 0, y, 2.22 - .061 * y, .024, .428).rotation.z = PI / 2;
  C(wall, dark, 0, 7.14, 0, 2.12, .18);
  C(wall, band, 0, 7.29, 0, 1.45, .27);
  for (let i = 0; i < 18; i++) {
    const a = PI * i / 9;
    C(wall, dark, 2 * Math.cos(a), 7.62, 2 * Math.sin(a), .029, .86);
    if (!(i % 2)) C(wall, dark, 1.3 * Math.cos(a), 8.3, 1.3 * Math.sin(a), .066, 1.95);
  }
  for (const y of [7.6, 8.05]) T(wall, dark, 0, y, 0, 2, .034).rotation.x = PI / 2;
  C(wall, mat(0x97d4d5, { r: .26, m: .47, smooth: true }), 0, 8.25, 0, 1.3, 1.69);
  C(wall, dark, 0, 9.13, 0, 1.64, .17);
  C(wall, band, 0, 9.68, 0, 1.63, 1.02, .086);
  C(wall, brass, 0, 10.48, 0, .05, .79);
  // Keep the original opening and hand target in the same place.
  B(g, mortar, 0, 1.156, -.244, 1.36, 2.53, .417);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      B(g, i % 3 ? edge : stone, d * .68, .196 + i * .292, -.036, .206, .279, .425);
    }
    const rail = G(g, d * .995, 0, .04);
    for (const z of [.01, .71]) C(rail, dark, 0, .463, z, .036, .79);
    tube(rail, brass, [[0, .87, -.04], [0, .86, .19], [0, .84, .45], [0, .802, .76]], .041, 10);
  }
  B(g, edge, 0, 2.365, .005, 1.718, .2, .448);
  B(g, brass, 0, 2.484, -.004, 1.779, .042, .446);
  B(g, mortar, 0, .004, .116, 2.229, .182, 1.232);
}

function facade(g, stone, accent, style) {
  const edge = shade(stone, dark, .5);
  if (style !== "gate") {
    B(g, edge, 0, 1.63, -1.84, 4.91, 3.59, 3.55, 0);
    for (let i = 0; i < 15; i++) B(g, i % 3 ? stone : shade(stone, dark, .066), 0, .093 + .232 * i, -.076, 4.9, .229, .06, .012);
    for (const d of [-1, 1]) {
      const x = d * 1.59;
      B(g, accent, x, 1.55, .004, 1.124, 1.363, .125);
      B(g, mat(0xe5b568, { glow: .29 }), x, 1.55, .057, .936, 1.183, .055);
      B(g, dark, x, 1.55, .104, .045, 1.222, .068);
      for (const y of [1.32, 1.76]) B(g, dark, x, y, .104, .956, .052, .068);
      B(g, edge, x, .872, .077, 1.244, .102, .34);
      B(g, edge, d * 2.4, 1.61, .027, .166, 3.32, .231);
    }
    B(g, accent, 0, 3.39, -1.761, 5.441, .35, 4.191);
  }
  for (const d of [-1, 1]) {
    B(g, edge, d * .694, 1.254, 0, .216, 2.577, .266);
    for (const y of [.29, 1.17, 2.25]) bolt(g, d * .698, y, .143);
  }
  B(g, accent, 0, 2.404, 0, 1.934, .263, .461);
  B(g, dark, 0, .015, .074, 1.942, .094, .733);
}

// A flooded threshold has a shallow landing between the doorway and the
// clear working floor. The low joints let waves wash across its stones.
function landing(parent, x, z, stone) {
  const dx = -x, dz = .58 - z, length = Math.hypot(dx, dz);
  const g = G(parent, x, 0, z), random = rnd(stone);
  g.rotation.y = Math.atan2(dx, dz);
  const wet = shade(stone, 0x1a3650, .58), pale = shade(stone, 0xdbc49e, .18);
  const steps = Math.ceil((length + 1.1) / .51);
  for (let row = 0; row < steps; row++) {
    const mid = row * .51;
    const total = 2.08 + Math.min(1, mid) * Math.min(2.53, Math.abs(x) * .98);
    const sides = row % 2 ? 5 : 4, width = total / sides;
    for (let i = 0; i < sides; i++) {
      const lateral = width * (i - (sides - 1) * .5);
      const top = .051 + random() * .032 - (row === steps - 1 ? .024 : 0);
      const block = B(g, [wet, stone, wet, pale][Math.floor(random() * 4)],
        lateral, top - .13, mid, width - .02, .26, .498, .04);
      block.rotation.set(.026 * random(), 0, (random() - .5) * .043);
    }
    for (const d of [-1, 1]) {
      B(g, wet, d * (total * .5 + .076), -.057, mid, .158, .338, .493, .017);
      if (row === steps - 2 || row === 3) {
        const post = G(g, d * (total * .5 + .08), 0, mid);
        C(post, dark, 0, .121, 0, .088, .486);
        for (const y of [.21, .275, .371]) C(post, brass, 0, y, 0, .108, .04);
        if (row === steps - 2) T(post, brass, 0, .39, 0, .085, .015);
      }
    }
  }
  still(g);
  outline(g, .075);
}

export function entrance(parent, hideable, spec, surface, x, z, yaw) {
  const style = spec.entrance ?? (surface === "water" ? "tower" : "facade");
  if (style === "free") return;
  const g = G(parent, x, 0, z);
  g.rotation.y = yaw;
  const stone = shade(spec.colors?.wall ?? "#686572", 0xffefd7, style === "tower" ? .47 : .15);
  const accent = spec.colors?.door ?? "#aa5532";
  if (surface === "water") landing(parent, x, z, stone);
  if (style === "tower") tower(g, stone, accent);
  else facade(g, stone, accent, style);
  still(g);
  outline(g, .15);
  hideable.push({ o: g, n: V(Math.sin(yaw), 0, Math.cos(yaw)), p: V(x, 0, z) });
}

// Return angles reveal the sides of a room. Reuse the room palette on
// panel frames, dado rail and beams, interrupted by real window cutouts.
export function sideWall(wall, spec, width, height, holes) {
  const c = spec.colors?.wall ?? "#897462";
  const base = shade(c, dark, .26), edge = shade(c, 0xffe3bc, .18);
  const linear = ["train", "spaceship", "hospital", "school_hall"].includes(spec.kit);
  const post = linear ? .047 : .085, seam = linear ? brass : shade(base, dark, .47);
  const rail = (x, y, length, thick, depth, color) => {
    const q = B(wall, color, x, y, depth * .5 + .005, length, thick, depth, .004);
    q.castShadow = false;
  };
  rail(0, height - .105, width, .175, .152, base);
  rail(0, height - .217, width, .037, .123, seam);
  rail(0, height - .046, width, .064, .21, edge);
  const spans = [];
  let a = -width * .5;
  for (const [x, , w] of holes) {
    spans.push([a, x - w / 2 - .088]);
    a = x + w / 2 + .088;
  }
  spans.push([a, width / 2]);
  for (const [start, end] of spans) {
    const length = end - start;
    if (length < post * 2) continue;
    const n = Math.max(1, Math.round(length / (linear ? 1.36 : 1.11)));
    const mid = (end + start) / 2;
    for (let i = 0; i <= n; i++) {
      const x = start + post / 2 + (length - post) * i / n;
      rail(x, height / 2, post, height, .063, base);
      rail(x + post * .3, height / 2, post * .22, height, .069, edge);
      for (const y of [.29, .94, height - .33]) bolt(wall, x, y, .069);
    }
    for (const [y, size, depth, color] of [[.21, .057, .07, base], [.85, .144, .042, base],
      [.927, .041, .086, edge], [.964, .03, .078, seam]]) rail(mid, y, length, size, depth, color);
    if (!linear && length > .85) {
      const cells = Math.ceil(length / .22);
      for (let j = 1; j < cells; j++) rail(start + length * j / cells, .51, .014, .53, .019, base);
    }
  }
}

// The location catalogue describes an empty room. A desk, workbench or
// commissioned machine can be deeper than that room. Keep the same world
// coordinates for the floor plan, the blocking pass and the final camera.
const furniture = {
  table: [1.02, .6], desk: [1, .46], bed: [.87, 1.12], bench: [1.17, .33],
  workbench: [1, .45], shelf: [.89, .22], wall_shelf: [.76, .2],
  bookcase: [.95, .28], door_frame: [.66, .16], barrel: [.41, .41],
};

export function fitRoom(base, set) {
  let { w, d, h, door } = base;
  if (!base.indoor) return base;
  h = Math.max(h, 3.28);
  const allow = (x, z, angle, left, back) => {
    const c = Math.abs(Math.cos(angle ?? 0)), s = Math.abs(Math.sin(angle ?? 0));
    w = Math.max(w, 2 * (Math.abs(x) + c * left + s * back + .085));
    d = Math.max(d, 2 * (Math.abs(z) + s * left + c * back + .085));
  };
  for (const p of set.add ?? []) {
    const dims = furniture[p.piece] ?? [.55, .5];
    allow(p.x, p.z, p.turn, ...dims);
  }
  for (const p of set.install ?? []) {
    allow(p.x, p.z, p.turn, p.span / 2, p.span / 2);
    h = Math.max(h, p.span + .26);
  }
  // In the train kit the stock doorway is in the middle of the scenery
  // wall. Put the usable door at the carriage end, clear of the machinery.
  if (set.kit === "train") door = ["right", .13 * d];
  return { ...base, w, d, h, door };
}
