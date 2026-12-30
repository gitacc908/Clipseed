// Finish the furniture against the same palette as the commissioned wall.
// Keep every handle, table top and standing mark at its kit coordinates.
import { THREE, B, C, T, O, line, mat, PI, rnd, lathe } from "../toontales/engine.js";

const ink = 0x252337, brass = 0xc28846, light = 0xedcd97;
const tint = (base, towards, u) => new THREE.Color(base).lerp(new THREE.Color(towards), u).getHex();
const hardware = () => mat(brass, { r: .4, m: .58, smooth: true });
const peg = (g, x, y, z, r = .014) => O(g, hardware(), x, y, z, r, r, r * .6);

export function shelfStock(spec, alias, explicit) {
  if (explicit && explicit !== "*") return explicit;
  if (spec.goods) return spec.goods;
  // The writer names an individual shelf after its contents. Prefer this
  // precise signal to the wider brief. An unmarked library still gets books.
  for (const raw of [alias, spec.scenery]) {
    const id = String(raw ?? "").toLowerCase();
    if (/books?|librar|archive|recordcase|pigeonhole/.test(id)) return "books";
    if (/soap|laundr|linen|drying line|washroom|towell?/.test(id)) return "linen";
    if (/sugar|spice|pantry|kitchen|flour|galley|preserve|storeroom/.test(id)) return "pantry";
    if (/tool|machine shop|workshop|garage|repair/.test(id)) return "tools";
    if (/glassware|elixir|apothecary|potion|chemist|medicine|bottle/.test(id)) return "bottles";
    if (/bakery|bread/.test(id)) return "bread";
    if (/toy/.test(id)) return "toys";
    if (/clock/.test(id)) return "clocks";
  }
}

function jar(g, x, y, z, color, size, bottle) {
  const wax = mat(color, { r: .59, smooth: true });
  const cap = tint(color, ink, .65), s = size;
  lathe(g, wax, [[0, 0], [.073, 0], [.085, .02], [.085, .58 * s], [.08, .66 * s],
    [bottle ? .031 : .074, .78 * s], [bottle ? .03 : .074, .95 * s], [0, .95 * s]], x, y, z);
  C(g, cap, x, y + .95 * s, z, bottle ? .036 : .081, .032);
  C(g, hardware(), x, y + .89 * s, z, bottle ? .038 : .081, .01);
  C(g, light, x, y + .36 * s, z, .086, .29 * s);
  B(g, tint(cap, brass, .11), x, y + .36 * s, z + .086, .032, .032, .006, 0).rotation.z = PI / 4;
}

function stock(g, kind, width, y, z, seed) {
  const row = (seed - 3) / 7;
  const random = rnd(109 + seed);
  const palette = [0xf0cb88, 0x8ebcb1, 0xbc7657, 0x748aa5, 0xe9dbb7, 0xa95740];
  if (kind === "linen" && row % 2 === 0) {
    const n = Math.max(1, Math.floor(width / .36));
    for (let i = 0; i < n; i++) {
      const x = width * ((i + .5) / n - .5), pile = 2 + Math.floor(random() * 3);
      for (let k = 0; k < pile; k++) {
        const c = palette[(i * 3 + k + row) % 5], py = y + .044 + .087 * k;
        const dx = x + (random() - .5) * .03;
        B(g, mat(c, { wool: true }), dx, py, z, .325, .09, .27, .031);
        B(g, tint(c, ink, .48), dx + .09, py, z + .135, .018, .079, .006, 0);
        B(g, tint(c, ink, .24), dx, py, z + .134, .274, .008, .006, 0);
      }
    }
    return;
  }
  const n = Math.max(1, Math.floor(width / .236));
  for (let i = 0; i < n; i++) {
    const x = width * ((i + .5) / n - .5) + .017 * (random() - .5);
    const color = palette[(i + 2 * seed) % palette.length];
    if (kind === "pantry" && (i + row) % 4 < 1) {
      B(g, tint(color, light, .54), x, y + .141, z, .21, .28, .225, .058);
      B(g, color, x, y + .29, z, .17, .04, .113, .012);
      B(g, tint(brass, ink, .42), x, y + .251, z, .21, .025, .211, .011);
    } else jar(g, x, y, z, color, .229 + random() * .119, kind === "linen");
  }
}

// These options are constructed locally. None of the model or set data
// sent by the writer contains code to run.
export function preparePiece(name, options, spec, alias, height) {
  if (name === "shelf" || name === "wall_shelf") {
    const stockKind = shelfStock(spec, alias, options.goods);
    if (stockKind === "linen" || stockKind === "pantry") {
      options.stock = stock;
      options.goods = stockKind;
    } else if (stockKind) options.goods = stockKind;
  }
  if (!options.color && name === "kitchen") options.color = tint(spec.colors?.wall ?? 0x75918c, light, .18);
  if (name === "stove") {
    const factory = /boiler|furnace|firebox|foundry|forge|smelt|coal|steam engine/i.test(alias + " " + spec.scenery);
    options.enamel = options.color ?? (factory ? 0x403641 : 0xece6da);
    if (factory) options.flue = height;
  }
}

export function joinery(g, name, o, spec, gap) {
  const wall = spec.colors?.wall ?? 0x8b7770;
  const timber = tint(spec.colors?.door ?? 0x925c39, ink, .43), rail = tint(wall, ink, .57);
  if (name === "stove") {
    const steel = mat(0x353348, { m: .41, r: .53 });
    for (const d of [-1, 1]) {
      B(g, steel, d * .302, .419, .331, .044, .491, .03);
      B(g, steel, 0, .419 + d * .239, .331, .644, .044, .03);
      B(g, rail, 0, .45 + d * .4, .31, .754, .03, .046);
      for (const y of [.184, .657]) peg(g, d * .303, y, .36, .019);
      line(g, steel, [d * .201, .621, .335], [d * .201, .62, .419], .023);
    }
    line(g, hardware(), [-.247, .62, .42], [.247, .62, .42], .023);
    for (const x of [-.254, -.087, .087, .254]) {
      C(g, steel, x, .771, .342, .047, .049).rotation.x = PI / 2;
      B(g, hardware(), x, .77, .37, .013, .065, .014, .004).rotation.z = x * 2;
    }
    if (o.flue) {
      const ember = mat(0xff731b, { glow: .99, smooth: true });
      for (let i = 0; i < 5; i++) {
        B(g, ember, 0, .278 + i * .063, .347, .469, .026, .015);
      }
      const length = o.flue - .914;
      C(g, steel, -.167, .916 + length / 2, -.129, .114, length);
      for (const y of [.965, 1.1, 1.75, o.flue - .15]) {
        C(g, rail, -.167, y, -.129, .136, .105);
        C(g, hardware(), -.167, y, -.128, .137, .024);
      }
    }
  }
  if (name === "shelf" || name === "wall_shelf") {
    const w = o.w ?? (name === "shelf" ? 1.7 : 1.5);
    if (name === "shelf") {
      const h = o.h ?? 2.2;
      B(g, timber, 0, h + .018, 0, w + .16, .07, .49);
      B(g, hardware(), 0, h - .017, .225, w + .11, .026, .02, 0);
      B(g, timber, 0, .057, .025, w + .12, .11, .462);
      for (const d of [-1, 1]) {
        B(g, timber, d * w / 2, h / 2, .21, .093, h, .044, .009);
        for (const y of [.168, h - .126, h * .5]) peg(g, d * w / 2, y, .237, .021);
      }
    } else {
      const depth = Math.max(.2, Math.min(gap, 1.35));
      for (const d of [-1, 1]) {
        const x = d * w * .37;
        B(g, rail, x, 1.51, -depth, .077, .575, .092, .009);
        B(g, timber, x, 1.555, .04 - depth / 2, .06, .055, depth + .08, .009);
        line(g, hardware(), [x, 1.29, -depth + .024], [x, 1.55, .036], .014);
      }
    }
  }
  if (name === "kitchen") {
    for (let i = 0; i < 4; i++) B(g, tint(o.color, rail, .15), -1.08 + .72 * i, .421, .33, .493, .518, .021);
    if (o.clearWindow) return;
    // The upper bank needs a frame behind it.
    for (const d of [-1, 1]) {
      B(g, rail, 1.396 * d, 1.291, -.255, .077, .809, .108);
      B(g, timber, 1.405 * d, 1.95, -.117, .092, .74, .368);
      for (const y of [1.089, 1.51, 1.79]) peg(g, d * 1.396, y, -.198);
    }
    B(g, timber, 0, 1.56, -.101, 2.988, .081, .4);
    B(g, hardware(), 0, 1.548, .109, 2.918, .02, .016, 0);
    B(g, timber, 0, 2.327, -.088, 3.07, .086, .442);
    for (let i = 0; i < 4; i++) {
      const x = -1.08 + .72 * i;
      B(g, tint(o.color, light, .28), x, 1.959, .084, .508, .416, .024);
      peg(g, x + (i % 2 ? -.208 : .208), 1.728, .11, .031);
    }
  }
  if (name === "table" || name === "workbench") {
    const width = o.w ?? (name === "table" ? 1.5 : 2), depth = o.d ?? (name === "table" ? .9 : .8);
    const y = name === "table" ? .682 : .739;
    for (const d of [-1, 1]) {
      B(g, timber, 0, y, d * (depth * .5 - .074), width - .099, .117, .073, .008);
      B(g, timber, d * (width * .5 - .074), y, 0, .072, .118, depth - .19, .006);
      for (const x of [-1, 1]) peg(g, x * (width * .5 - .124), y, d * (depth * .5 - .01), .017);
    }
  }
  if (name === "round_table" || name === "stool") {
    const table = name === "round_table";
    T(g, hardware(), 0, table ? .75 : .6, 0, table ? .579 : .23, .011).rotation.x = PI / 2;
    if (!table) T(g, rail, 0, .19, 0, .197, .019).rotation.x = PI / 2;
    else for (const y of [.116, .652]) C(g, timber, 0, y, 0, .102, .17, .065);
  }
  if (name === "chair") {
    for (const d of [-1, 1]) {
      line(g, timber, [d * .19, .18, -.191], [d * .19, .18, .191], .018);
      O(g, hardware(), d * .2, 1.106, -.27, .037);
    }
    B(g, tint(wall, ink, .22), 0, .98, -.232, .318, .167, .035);
    line(g, timber, [-.194, .201, -.15], [.194, .201, -.15], .022);
  }
  if (name === "counter") {
    const width = o.w ?? 2.6;
    B(g, hardware(), 0, .94, .318, width, .045, .054);
    B(g, timber, 0, .046, .303, width + .053, .084, .14);
    for (const d of [-1, 1]) {
      line(g, rail, [d * width * .41, .16, .31], [d * width * .41, .16, .48], .022);
      B(g, timber, d * (width / 2 - .032), .5, .31, .099, .95, .061);
    }
    line(g, hardware(), [-width * .48, .16, .48], [width * .48, .16, .48], .026);
  }
  if (name === "bed") {
    const trim = tint(o.color ?? 0x7daac0, light, .65);
    for (const d of [-1, 1]) {
      for (const end of [-1, 1]) {
        const height = end < 0 ? 1.202 : .689;
        C(g, timber, d * .599, height / 2, end * 1.08, .061, height);
        O(g, hardware(), d * .599, height, end * 1.08, .062);
      }
      B(g, timber, 0, d < 0 ? 1.139 : .628, d * 1.082, 1.201, .056, .127);
      B(g, timber, d * .612, .21, 0, .037, .065, 2.15);
    }
    B(g, rail, 0, .978, -1.027, 1.088, .22, .04, .014);
    B(g, rail, 0, .423, 1.119, 1.077, .27, .043, .019);
    for (let i = -2; i <= 2; i++) peg(g, i * .201, .442, 1.151, .023);
    B(g, trim, 0, .627, -.277, 1.219, .058, .155, .027);
    for (const z of [-.216, -.251]) B(g, rail, 0, .657, z, 1.184, .009, .011, 0);
  }
  if (name === "crate") {
    for (const d of [-1, 1]) {
      B(g, timber, d * .283, .3, .32, .061, .61, .041);
      B(g, rail, d * .283, .601, 0, .072, .019, .602, 0);
      for (const y of [.04, .55]) peg(g, d * .283, y, .347, .018);
    }
    B(g, rail, 0, .445, .317, .195, .084, .034);
    line(g, hardware(), [-.083, .45, .36], [.083, .45, .36], .019);
  }
  if (name === "barrel") {
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8;
      for (const [r1, r2, y1, y2] of [[.272, .342, .004, .42], [.342, .272, .42, .846]]) {
        line(g, timber, [r1 * Math.sin(a), y1, r1 * Math.cos(a)], [r2 * Math.sin(a), y2, r2 * Math.cos(a)], .005);
      }
    }
    for (const y of [.044, .808]) T(g, rail, 0, y, 0, .279, .014).rotation.x = PI / 2;
  }
  if (name === "door_frame" && gap > .14 && gap < 2.7) {
    // A deep reveal connects the frame to the backing wall.
    B(g, rail, 0, 1.14, -gap / 2 - .01, 1.11, 2.273, Math.max(.07, gap - .064), .01);
    B(g, timber, 0, 2.31, -gap / 2 + .046, 1.281, .061, gap + .206);
  }
}

// Close the upper corners in wide shots. All of this travels with the
// removable ceiling, so the same set can also be photographed overhead.
export function ceilingDetails(g, spec, width, height, depth) {
  const industrial = /train|spaceship|workshop|school_hall/.test(spec.kit) ||
    /carriage|steel|riveted|iron ribs|boiler|pipes/.test(spec.scenery ?? "");
  const wall = spec.colors?.wall ?? 0x867265;
  const beam = tint(industrial ? wall : spec.colors?.door ?? wall, ink, .59);
  const trim = tint(beam, industrial ? brass : light, .28);
  const count = Math.max(2, Math.round(depth / (industrial ? 1.55 : 1.87)));
  for (const d of [-1, 1]) {
    B(g, beam, d * (width / 2 - .11), height - .055, 0, .25, .11, depth, .014);
    B(g, trim, d * (width / 2 - .247), height - .022, 0, .077, .045, depth, .006);
    B(g, beam, 0, height - .061, d * (depth / 2 - .055), width, .119, .124, .012);
  }
  for (let i = 1; i < count; i++) {
    const z = i * depth / count - depth / 2;
    B(g, beam, 0, height - .042, z, width, .09, .171, .013);
    B(g, trim, 0, height - .091, z, width, .018, .12, .005);
    for (const d of [-1, 1]) {
      const x = d * (width / 2 - .332);
      B(g, beam, x, height - .212, z, .792, .166, .181).rotation.z = -d * .657;
      for (const dx of [-.19, .19]) peg(g, x + dx, height - .212 - d * .145 * Math.sign(dx), z + .091);
    }
  }
  if (industrial) {
    for (const d of [-1, 1]) {
      const x = d * width * .31;
      C(g, tint(brass, ink, .45), x, height - .152, 0, .041, depth).rotation.x = PI / 2;
      for (let i = 1; i < count; i++) {
        const z = i * depth / count - depth / 2;
        C(g, hardware(), x, height - .136, z, .07, .114).rotation.x = PI / 2;
      }
    }
  }
  if (height > 3.14 && !spec.install?.length) {
    const h = height - .11;
    const bulb = mat(0xffcb86, { smooth: true, r: .55, glow: .92 });
    for (const x of width > 6 ? [-width * .24, width * .24] : [0]) {
      C(g, beam, x, h, 0, .245, .086, .161);
      O(g, bulb, x, h - .041, 0, .204, .08, .204);
      T(g, hardware(), x, h - .043, 0, .21, .018).rotation.x = PI / 2;
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
}
