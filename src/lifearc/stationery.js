// A document belongs to the set. It can be picked up, folded, stamped,
// read in an insert and carried into another scene in the same condition.
import { THREE, G, M, B, P, mat, paint, rnd, V, tau, HAND } from "../toontales/engine.js";
import { releaseDrawing } from "../toontales/resources.js";
import { sculpt } from "./models.js";

function hull(points) {
  const side = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const half = (pts) => {
    const row = [];
    for (const p of pts) {
      while (row.length > 1 && side(row.at(-2), row.at(-1), p) <= 0) row.pop();
      row.push(p);
    }
    row.pop();
    return row;
  };
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  return [...half(points), ...half(points.reverse())];
}

// The model shop builds out of simple solids. Project each solid from
// one three-quarter view, ink the contour and paint from back to front.
function engraving(g, spec, x, y, size) {
  const rig = G(), layers = [];
  try {
    sculpt(rig, spec, true);
    rig.rotation.set(.16, -.23, 0);
    rig.updateMatrixWorld(true);
    rig.traverse((obj) => {
      if (!obj.isMesh || obj.material.transparent) return;
      const attr = obj.geometry.attributes.position, points = [];
      for (let i = 0; i < attr.count; ++i) points.push(V().fromBufferAttribute(attr, i).applyMatrix4(obj.matrixWorld));
      layers.push({ z: obj.matrixWorld.elements[14], color: "#" + obj.material.color.getHexString(), path: hull(points) });
    });
  } finally { releaseDrawing(rig); }
  g.save();
  g.translate(x, y);
  g.scale(size * .5, -size * .5);
  g.lineJoin = "round";
  g.strokeStyle = "#462833";
  g.lineWidth = 3 / size;
  for (const { color, path } of layers.sort((a, b) => a.z - b.z)) {
    g.beginPath();
    for (const p of path) g.lineTo(p.x, p.y);
    g.closePath();
    g.fillStyle = color;
    g.fill(); g.stroke();
  }
  g.restore();
}

function label(g, str, x, y, w, h, ink, font = HAND) {
  g.fillStyle = ink;
  g.font = (font === HAND ? "400 " : "bold ") + h + "px " + font;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(str, x, y, w);
}

export function paperId(id) {
  return id.toLowerCase().replace(/[_-]?(?:signed|approved|stamped|burned|torn|sealed|marked|open|folded|copy)$/, "") || id;
}

function map(g, w, h, random, spec, subject) {
  g.save();
  g.beginPath(); g.rect(22, 22, w - 44, h - 44); g.clip();
  g.strokeStyle = "#75452c39"; g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < w; i += 45) {
    g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i);
  }
  g.stroke();
  // Contours, small settlements and changes of direction along a route.
  for (let i = 0; i < 9; i++) {
    const x = random() * w, y = random() * h, r = random() * .8 + .35;
    for (let band = 6; band > 0; band--) {
      g.beginPath();
      for (let j = 0; j <= 90; ++j) {
        const u = j * tau / 90, a = 5 + band * (17 + Math.sin(3 * u + x) * 4 + Math.cos(5 * u + y) * 1.6);
        g.lineTo(x + Math.cos(u) * 1.53 * a * r, y + Math.sin(u) * a * r);
      }
      g.closePath(); g.fillStyle = "#56907e0c"; g.fill();
      g.strokeStyle = "#594b3457"; g.lineWidth = 2; g.stroke();
    }
  }
  const end = [.74 * w, .53 * h], path = new Path2D();
  path.moveTo(-3, h * .64);
  path.bezierCurveTo(.16 * w, .92 * h, .18 * w, .28 * h, .37 * w, (.34 + random() * .3) * h);
  path.bezierCurveTo(.54 * w, .92 * h, .65 * w, .77 * h, ...end);
  for (const [color, width, dash] of [["#382b2f", 12, []], ["#f4d7a2", 7, []], ["#a33b2a", 6, [12, 9]]]) {
    g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.stroke(path);
  }
  g.setLineDash([]);
  g.strokeStyle = "#53342c"; g.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = random() * w * .4 + w * .3, b = end[1] + 44 + random() * 24;
    g.fillStyle = i % 3 ? "#c98251" : "#e8caa1";
    g.fillRect(a, b, 22, 17); g.strokeRect(a, b, 22, 17);
    g.fillStyle = "#8d3c30"; g.beginPath();
    g.moveTo(a - 4, b); g.lineTo(a + 10, b - 13); g.lineTo(a + 26, b); g.fill(); g.stroke();
  }
  g.save();
  g.translate(124, 122); g.strokeStyle = "#713d30";
  for (const r of [50, 62, 67]) { g.beginPath(); g.arc(0, 0, r, 0, tau); g.stroke(); }
  for (let i = 0; i < 8; ++i) {
    g.rotate(tau / 8); g.fillStyle = i % 2 ? "#a23426" : "#42282a";
    g.beginPath(); g.moveTo(-11, 13); g.lineTo(0, i % 2 ? 81 : 44); g.lineTo(11, 13); g.fill();
  }
  g.restore();
  if (subject) engraving(g, subject, end[0], end[1] - h * .21, h * .46);
  else {
    g.translate(...end);
    g.lineCap = "round"; g.strokeStyle = "#aa2115"; g.lineWidth = 18;
    g.beginPath(); g.moveTo(-24, -30); g.lineTo(27, 27); g.moveTo(21, -31); g.lineTo(-19, 26); g.stroke();
  }
  g.restore();
  if (spec.text) {
    g.save();
    g.translate(w * .65, h * .78); g.rotate(-.2);
    g.strokeStyle = "#941e1c"; g.lineWidth = 7;
    g.strokeRect(-w * .264, -52, w * .528, 104);
    label(g, spec.text, 0, 5, .484 * w, 86, "#931d19", "serif");
    g.restore();
  }
}

function documentPage(g, w, h, rand, spec, subject) {
  if (!spec.text && !subject) return;
  g.fillStyle = "#8b2522"; g.fillRect(47, 53, w - 94, 12);
  for (let row = 0; row < 16; ++row) {
    if (row >= 5 && row <= 10 || subject && row < 6) continue;
    const y = row * 43 + 100;
    g.fillStyle = "#483f36b3";
    for (let x = 55; x < w - 110; ) {
      const size = 23 + rand() * 40;
      g.fillRect(x, y, size, 7); x += 12 + size;
    }
  }
  if (subject) engraving(g, subject, w / 2, 185, 198);
  if (spec.text) {
    const lines = spec.text.split(/\s*\/\s*/).slice(0, 3);
    lines.forEach((s, i) => label(g, s, w / 2, h / 2 + (i - lines.length / 2 + .5) * 86, w * .84, 92, "#311b16", "serif"));
  }
  g.translate(w * .76, h * .849); g.rotate(-.33);
  g.fillStyle = "#962b21"; g.strokeStyle = "#8d2423"; g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, 62, 0, tau); g.stroke();
  g.beginPath(); g.arc(0, 0, 54, 0, tau); g.fill();
  g.fillStyle = "#e2ae72"; g.beginPath();
  for (let n = 0; n < 16; n++) {
    const a = n * tau / 16, r = n % 2 ? 14 : 41;
    g.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  g.fill();
}

export function sheetArt(id, spec, subject) {
  const chart = spec.kit === "map";
  const seed = [...paperId(id)].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 17);
  const rand = rnd(seed);
  return paint(chart ? 960 : 644, chart ? 692 : 828, (g, w, h) => {
    g.fillStyle = spec.color || (chart ? "#efdcb2" : "#fff4d8"); g.fillRect(0, 0, w, h);
    if (chart || subject || spec.text) {
      g.strokeStyle = "#563021"; g.lineWidth = 3;
      for (const i of [15, 22]) g.strokeRect(i, i, w - i * 2, h - i * 2);
      g.save();
      if (chart) map(g, w, h, rand, spec, subject);
      else documentPage(g, w, h, rand, spec, subject);
      g.restore();
    }
    for (const x of chart ? [.25, .5, .75] : [.5]) {
      const fold = g.createLinearGradient(w * x - 18, 0, w * x + 18, 0);
      fold.addColorStop(0, "#62411500"); fold.addColorStop(.48, "#6b4d2333");
      fold.addColorStop(.5, "#fff8e088"); fold.addColorStop(1, "#fff8e000");
      g.fillStyle = fold; g.fillRect(w * x - 18, 0, 36, h);
    }
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = i % 2 ? "#7c411a2e" : "#fff8cb44";
      g.fillRect(rand() * w, rand() * h, rand() * 5 + 1, 2);
    }
  });
}

export function page(parent, id, spec, subject) {
  const chart = spec.kit === "map", width = chart ? .5 : .28, height = .36;
  const paper = sheetArt(id, spec, subject);
  const material = mat(paper, { r: .96, both: true, glow: .081 });
  const heat = { value: 0 };
  // Print on both sides for a reverse angle, and take away the paper
  // itself along the same uneven line as the glowing edge.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.burn = heat;
    shader.fragmentShader = "uniform float burn;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `
        vec2 ink = vMapUv;
        if (!gl_FrontFacing) ink.x = 1. - ink.x;
        diffuseColor *= texture2D(map, ink);
        vec2 p = vMapUv;
        float edge = p.y + .045*sin(p.x*16.) + .023*sin(p.x*38.+p.y*11.) + .015*cos(p.x*99.+p.y*36.) + .05*p.x;
        float space = edge + .12 - 1.31*burn;
        if (space < 0.) discard;
        diffuseColor.rgb *= .06 + .94*smoothstep(.014, .108, space);
      `)
      .replace("#include <emissivemap_fragment>", `
        totalEmissiveRadiance *= texture2D(map, ink).rgb;
        totalEmissiveRadiance += vec3(3.1, .4, .028)*(1.-smoothstep(.002, .026, space));
      `);
  };
  const geo = new THREE.PlaneGeometry(width, height, 24, 18);
  const q = M(parent, geo, material);
  q.userData.noInk = true;
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  let previous;
  const act = (_, t, state) => {
    const burn = state?.burn ?? 0;
    if (burn === previous) return;
    previous = heat.value = burn;
    q.visible = burn < 1;
    q.castShadow = burn < .46;
    if (!q.visible) return;
    for (let i = 0; i < pos.count; ++i) {
      const x = uv.getX(i), y = uv.getY(i);
      // A shallow accordion crease holds the sheet off the table. Curl
      // the surviving edge round a small radius as the paper disappears.
      const crease = .007 * Math.abs(2 * ((x * (chart ? 2 : 1)) % 1) - 1);
      const lift = Math.max(0, burn - y + .18) * Math.min(1, burn * 12);
      pos.setY(i, (y - .5) * height + .135 * lift);
      pos.setZ(i, crease + Math.sin(x * Math.PI) * .005 + lift * (.24 + .062 * Math.cos(x * 12)));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  act(0, 0);
  return act;
}

export function ledger(parent, spec) {
  const cover = spec.color || "#874634", gold = mat(0xe5a964, { m: .48, r: .43 });
  const w = spec.kit === "book" ? .31 : .26, h = .35;
  const spine = G(parent, -w * .5);
  B(spine, cover, 0, 0, 0, .041, h, .077, .014);
  B(spine, cover, w / 2, 0, -.032, w, h, .016, .006);
  for (let i = 0; i < 4; i++)
    B(spine, i % 2 ? 0xdec695 : 0xffefca, w / 2, 0, -.016 + .012 * i, w - .026, h - .03, .012, .003);
  const jacket = G(spine, 0, 0, .033);
  B(jacket, cover, w / 2, 0, 0, w, h, .016, .006);
  for (const y of [-.14, -.118, .118, .14]) B(spine, gold, 0, y, 0, .042, .008, .08, .004);
  const texture = paint(540, 660, (g, W, H) => {
    g.fillStyle = cover; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#e8bd83"; g.lineWidth = 4;
    for (const inset of [18, 28]) g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    if (!spec.text) return;
    g.fillStyle = "#f7e8c5"; g.fillRect(54, 159, W - 108, 170);
    label(g, spec.text, W / 2, 254, W - 131, 132, "#201922", "serif");
    g.fillStyle = "#e8bd83"; g.fillRect(96, 471, W - 192, 5);
  });
  P(jacket, mat(texture, { r: .78 }), w * .512, 0, .009, w - .026, h - .012);
  return (u) => { jacket.rotation.y = -2.68 * u; };
}
