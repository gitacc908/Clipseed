// Точные контуры стран для заливки территорий у кадров: /country-shape?name=North Korea&tol=0.02.
// Контур из Natural Earth 1:10m (.cache/ne, не в git) в проекции карт студии, упрощённый под масштаб (tol — допуск в единицах проекции).
import fs from "fs";
import path from "path";
import { ROOT } from "./config.js";

let NE_COUNTRIES = null;
let dataStamp = "";
const shapeCache = new Map();
const dataFile = path.join(ROOT, ".cache", "ne", "ne_10m_admin_0_countries.geojson");
const ringValid = (ring) => Array.isArray(ring) && ring.length >= 3 && ring.every((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
const polygonValid = (poly) => Array.isArray(poly) && poly.length > 0 && poly.every(ringValid);
const featureValid = (f) => f?.properties && f.geometry && (f.geometry.type === "Polygon" ? polygonValid(f.geometry.coordinates)
  : f.geometry.type === "MultiPolygon" && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length > 0 && f.geometry.coordinates.every(polygonValid));
function loadCountries() {
  let st;
  try { st = fs.statSync(dataFile); }
  catch (e) {
    if (e.code !== "ENOENT") throw e;
    NE_COUNTRIES = null; dataStamp = ""; shapeCache.clear(); return false;
  }
  const stamp = `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
  if (stamp === dataStamp) return NE_COUNTRIES !== null;
  // При замене набора старые SVG и старые отрицательные результаты больше не действуют.
  NE_COUNTRIES = null; shapeCache.clear(); dataStamp = stamp;
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (!data || !Array.isArray(data.features) || !data.features.length || !data.features.every(featureValid)) return false;
    NE_COUNTRIES = data.features;
  } catch (e) { if (!(e instanceof SyntaxError)) { dataStamp = ""; throw e; } }
  return NE_COUNTRIES !== null;
}
export const countryDataReady = () => loadCountries();
const MDEG = 180 / Math.PI;
const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + (0.4 * Math.max(-85, Math.min(85, lat))) / MDEG)) * MDEG;
const MYMAX = millerY(85);
const projLL = (lo, la) => [(lo + 180) * 10, (MYMAX - millerY(la)) * 10];
function simplifyDP(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
export function countryShape(name, tol = 0.02) {
  name = String(name || "").trim();
  if (!name) return null;
  if (!loadCountries()) return null;
  const key = name.toLowerCase() + "|" + tol;
  if (shapeCache.has(key)) return shapeCache.get(key);
  const n = name.toLowerCase();
  // сначала точное название страны, потом остальные поля; SOVEREIGNT — последним (иначе «United Kingdom» находит Фолкленды)
  let feat = null;
  for (const k of ["NAME", "ADMIN", "NAME_EN", "NAME_LONG", "SOVEREIGNT"]) {
    feat = NE_COUNTRIES.find((f) => String(f.properties[k] ?? "").toLowerCase() === n);
    if (feat) break;
  }
  // названия в наборах различаются («Macedonia» / «North Macedonia», «Bosnia and Herz.») — ищем по вхождению и по сокращению
  if (!feat) {
    const bare = n.replace(/\./g, "").trim();
    feat = NE_COUNTRIES.find((f) => ["NAME", "NAME_LONG", "ADMIN"].some((k) => {
      const v = String(f.properties[k] ?? "").toLowerCase().replace(/\./g, "");
      return v && (v.includes(bare) || bare.includes(v) || v.startsWith(bare.split(" ")[0] + " ") && bare.split(" ")[0].length > 4);
    }));
  }
  if (!feat) return null;
  const g = feat.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  let d = "", big = 0, c = [0, 0], bb = null;
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polys) for (const ring of poly) {
    // кольцо замкнуто (первая точка = последней) — упрощаем двумя половинами, иначе отрезок вырождается в точку
    const raw = ring.map(([lo, la]) => projLL(lo, la));
    const mid = Math.floor(raw.length / 2);
    const pts = raw.length < 8 ? raw : [...simplifyDP(raw.slice(0, mid + 1), tol), ...simplifyDP(raw.slice(mid), tol).slice(1)];
    if (pts.length < 3) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const area = (x1 - x0) * (y1 - y0);
    if (area < tol * tol * 30) continue; // крошечные острова на этом масштабе не видны
    d += "M" + pts.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join(" L") + " Z ";
    b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
    if (area > big) {
      // центр масс контура (визуальный центр страны), а не центр рамки — подпись ложится в середину территории
      let A = 0, cx = 0, cy = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
        A += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f;
      }
      big = area;
      bb = [x0, y0, x1, y1];
      c = Math.abs(A) > 1e-9 ? [cx / (3 * A), cy / (3 * A)] : [(x0 + x1) / 2, (y0 + y1) / 2];
    }
  }
  const out = d ? { d: d.trim(), c, b, bb } : null; // bb — рамка самого большого контура (материк без далёких островов)
  shapeCache.set(key, out);
  return out;
}
