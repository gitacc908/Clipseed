// Однократная сборка карт: world-atlas (Natural Earth, public domain) → src/kit/maps/countries.ts
// Запуск: node scripts/build-maps.mjs
// Проекция Миллера, координаты: x = (lon + 180) * 10, y = (YMAX - miller(lat)) * 10 (в «градусах»).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { feature } from "topojson-client";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const topo = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/world-atlas/countries-50m.json"), "utf8"));
const geo = feature(topo, topo.objects.countries);

const DEG = 180 / Math.PI;
const miller = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (Math.max(-85, Math.min(85, lat)) / DEG))) * DEG;
const YMAX = miller(85);
const proj = ([lon, lat]) => [(lon + 180) * 10, (YMAX - miller(lat)) * 10];

// упрощение Дугласа—Пекера
const simplify = (pts, tol) => {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const area = (ring) => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(s / 2);
};

const TOL = 0.9; // ~0.09° — контур упрощён, но страна узнаваема
const out = {};
for (const f of geo.features) {
  const name = f.properties?.name;
  if (!name || !f.geometry) continue;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
  const rings = [];
  for (const poly of polys) {
    // кольцо замкнуто (первая точка = последней) — делим в самой дальней точке и упрощаем половины
    // части у 180-го меридиана (Чукотка, Фиджи): переносим западные долготы на +360, чтобы кольцо не тянулось через всю карту
    const lons = poly[0].map((p) => p[0]);
    const wraps = Math.max(...lons) - Math.min(...lons) > 300;
    const ring = poly[0].map(([lon, lat]) => proj([wraps && lon < 0 ? lon + 360 : lon, lat]));
    let far = 1, fd = 0;
    for (let i = 1; i < ring.length; i++) {
      const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
      if (d > fd) { fd = d; far = i; }
    }
    const outer = [...simplify(ring.slice(0, far + 1), TOL), ...simplify(ring.slice(far), TOL).slice(1)];
    if (outer.length >= 4) rings.push(outer); // дыры (внутренние кольца) не нужны для аппликации
  }
  if (!rings.length) continue;
  rings.sort((a, b) => area(b) - area(a));
  const biggest = area(rings[0]);
  // мелкие острова выкидываем (оставляем крупные и всё, что > 1% от главной части)
  const kept = rings.filter((r, i) => i === 0 || area(r) > Math.max(40, biggest * 0.01));
  const all = kept.flat();
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => +v.toFixed(1));
  const ring2d = (r) => "M" + r.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L") + "Z";
  // центр — центр главной части (для подписи и булавки)
  const m = kept[0];
  const cx = m.reduce((s, p) => s + p[0], 0) / m.length, cy = m.reduce((s, p) => s + p[1], 0) / m.length;
  out[name] = { d: kept.map(ring2d).join(""), m: ring2d(m), b, c: [+cx.toFixed(1), +cy.toFixed(1)] };
}

const header = `// СГЕНЕРИРОВАНО scripts/build-maps.mjs из world-atlas (Natural Earth, public domain). Не править вручную.
// d — весь контур страны, m — главная часть (для Morph), b — рамка [x0,y0,x1,y1], c — центр. Проекция Миллера, см. maps/index.tsx.
export type CountryShape = { d: string; m: string; b: [number, number, number, number]; c: [number, number] };
export const COUNTRIES: Record<string, CountryShape> = `;
fs.mkdirSync(path.join(ROOT, "src/kit/maps"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "src/kit/maps/countries.ts"), header + JSON.stringify(out) + ";\n");
console.log("countries:", Object.keys(out).length, "size KB:", Math.round(fs.statSync(path.join(ROOT, "src/kit/maps/countries.ts")).size / 1024));

// ── населённые пункты Natural Earth 1:10m (public domain) → src/kit/maps/cities.ts ──
const NE_PLACES = path.join(ROOT, ".cache/ne/ne_10m_populated_places_simple.geojson");
if (fs.existsSync(NE_PLACES)) {
  const pl = JSON.parse(fs.readFileSync(NE_PLACES, "utf8")).features;
  const rows = pl
    .map((f) => ({ n: f.properties.name, a: f.properties.nameascii, c: f.properties.adm0name, r: f.properties.scalerank, lo: +f.geometry.coordinates[0].toFixed(3), la: +f.geometry.coordinates[1].toFixed(3) }))
    .filter((r) => r.n);
  // компактно: [имя, долгота, широта, ранг (0 — крупнейшие), страна]
  const arr = rows.map((r) => [r.a || r.n, r.lo, r.la, r.r, r.c]);
  fs.writeFileSync(path.join(ROOT, "src/kit/maps/cities.ts"),
    "// СГЕНЕРИРОВАНО scripts/build-maps.mjs из Natural Earth populated places (public domain).\n" +
    "// [имя, долгота, широта, ранг 0..10 (0 — крупнейшие), страна]\nexport const CITIES: [string, number, number, number, string][] = " + JSON.stringify(arr) + ";\n");
  console.log("cities:", arr.length);
}
