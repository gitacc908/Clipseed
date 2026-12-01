// Рельефные карты стиля «Тактика» (src/kit/tactical/, TerrainMap): рендер запрашивает /terrain?X0..&w&h&p[&ref][&f]
// — картинка строится один раз (scripts/terrain.py: плитки высот Terrarium, спутник NASA GIBS, берег/реки/дороги Natural Earth
// из .cache/ne), дальше отдаётся из кэша .cache/terrain_img. ref — масштаб общей карты (детальные куски под наезды камеры).
// Не больше 2 построений одновременно (память). Суффикс версии кэша (v13) — поднимать при любом изменении вида в terrain.py.
// Вид satellite берёт снимок Sentinel-2 cloudless (CC BY 4.0): job в запросе → подпись источника в renders/<ролик>.sources.txt.
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { clamp } from "../util.js";
import { ROOT, PYTHON, mk } from "../config.js";
import { ensureData } from "../update.js";
import { jobs, log } from "../job.js";
import { RENDERS } from "../config.js";
import { addSources } from "../stock.js";

const TERRAIN = mk(".cache", "terrain_img");
const PALETTES = ["auto", "temperate", "desert", "winter", "jungle", "steppe", "parchment", "operational", "snow", "satellite", "graphic"];

const terrainJobs = new Map();
const terrainQueue = [];
let terrainRunning = 0;
function terrainSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = () => {
      terrainRunning++;
      fn().then(resolve, reject).finally(() => {
        terrainRunning--;
        if (terrainQueue.length) terrainQueue.shift()();
      });
    };
    terrainRunning < 2 ? run() : terrainQueue.push(run);
  });
}

export function buildTerrain(q) {
  const n = (v, lo, hi) => clamp(Number(v), lo, hi);
  const X0 = n(q.X0, -100, 4000), Y0 = n(q.Y0, -100, 3000), X1 = n(q.X1, -100, 4000), Y1 = n(q.Y1, -100, 3000);
  const w = Math.round(n(q.w, 64, 8192)), h = Math.round(n(q.h, 64, 8192));
  const pal = PALETTES.includes(q.p) ? q.p : "auto";
  const ref = q.ref != null ? n(q.ref, 1e-6, 100) : 0;
  // дополнительные слои рельефа: дороги, железные дороги
  // vec — реки и дороги в картинку не рисовать: кит рисует их вектором поверх (buildLines)
  const feat = String(q.f || "").split(",").filter((x) => ["roads", "rail", "vec"].includes(x)).sort().join(",");
  if (!(X1 > X0 && Y1 > Y0)) return Promise.reject(new Error("bad box"));
  const key = crypto.createHash("sha1").update([X0.toFixed(3), Y0.toFixed(3), X1.toFixed(3), Y1.toFixed(3), w, h, pal, ref.toFixed(6), feat].join("|") + "|v13").digest("hex").slice(0, 20);
  // детальные куски (ref) — WebP с прозрачными краями, общая карта — JPEG
  const file = path.join(TERRAIN, key + (ref ? ".webp" : ".jpg"));
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (!terrainJobs.has(key)) {
    // данных карт нет (докачиваются) — рельеф строится после них, иначе выйдет без берега и рек
    const pr = terrainSlot(() => ensureData().then(() => new Promise((resolve, reject) => {
      const args = [X0, Y0, X1, Y1, w, h, pal, file, ref || 0, feat];
      const child = spawn(PYTHON, ["scripts/terrain.py", ...args].map(String), { cwd: ROOT, windowsHide: true });
      let err = "";
      child.stderr.on("data", (d) => (err += d));
      child.on("error", reject);
      child.on("close", (code) => (code === 0 && fs.existsSync(file) ? resolve(file) : reject(new Error("рельеф: " + err.slice(-400)))));
    }))).finally(() => terrainJobs.delete(key));
    terrainJobs.set(key, pr);
  }
  return terrainJobs.get(key);
}

// подпись снимка Sentinel-2 (обязательна по CC BY 4.0) — в файл источников ролика, один раз на задачу
export const S2_CREDIT = { src: "Sentinel-2 cloudless (EOX)", author: "EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)", license: "CC BY 4.0", page: "https://cloudless.eox.at" };
export function creditS2(file, jobId) {
  const job = jobId ? jobs.get(String(jobId)) : null;
  if (!job || job.s2Sourced || !fs.existsSync(file + ".s2")) return;
  job.s2Sourced = true;
  addSources(job, [S2_CREDIT], RENDERS);
  log(job, "🛰 Спутник Sentinel-2 (CC BY 4.0): подпись источника — в файле «Источники кадров» рядом с роликом, вставьте её в описание на YouTube");
}

/**
 * Линии района вектором (реки, берега, дороги, железные дороги) — JSON для SVG поверх рельефа: при наезде камеры
 * остаются острыми. Тот же ref, что у общей карты (отбор и толщины как в картинке), кэш — .cache/terrain_img/<ключ>.lines.json.
 */
export function buildLines(q) {
  const n = (v, lo, hi) => clamp(Number(v), lo, hi);
  const X0 = n(q.X0, -100, 4000), Y0 = n(q.Y0, -100, 3000), X1 = n(q.X1, -100, 4000), Y1 = n(q.Y1, -100, 3000);
  const pal = PALETTES.includes(q.p) ? q.p : "auto";
  const ref = n(q.ref, 1e-6, 100);
  const feat = String(q.f || "").split(",").filter((x) => ["roads", "rail"].includes(x)).sort().join(",");
  if (!(X1 > X0 && Y1 > Y0)) return Promise.reject(new Error("bad box"));
  const key = crypto.createHash("sha1").update([X0.toFixed(3), Y0.toFixed(3), X1.toFixed(3), Y1.toFixed(3), pal, ref.toFixed(6), feat].join("|") + "|lines1").digest("hex").slice(0, 20);
  const file = path.join(TERRAIN, key + ".lines.json");
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (!terrainJobs.has(key)) {
    const pr = terrainSlot(() => ensureData().then(() => new Promise((resolve, reject) => {
      const child = spawn(PYTHON, ["scripts/terrain.py", "--lines", X0, Y0, X1, Y1, ref, pal, feat || "-", file].map(String), { cwd: ROOT, windowsHide: true });
      let err = "";
      child.stderr.on("data", (d) => (err += d));
      child.on("error", reject);
      child.on("close", (code) => (code === 0 && fs.existsSync(file) ? resolve(file) : reject(new Error("линии карты: " + err.slice(-400)))));
    }))).finally(() => terrainJobs.delete(key));
    terrainJobs.set(key, pr);
  }
  return terrainJobs.get(key);
}

const router = express.Router();

router.get("/terrain/lines", async (req, res) => {
  try {
    const file = await buildLines(req.query);
    res.set("Access-Control-Allow-Origin", "*").set("Cache-Control", "max-age=31536000").type("application/json").sendFile(file);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(500).set("Access-Control-Allow-Origin", "*").json({ error: e.message });
  }
});

router.get("/terrain", async (req, res) => {
  try {
    // check=1: не ждать построения — сразу ответить, готово ли (рендер опрашивает короткими запросами,
    // а не держит минутами открытое соединение)
    if (req.query.check) {
      const pr = buildTerrain(req.query);
      const st = await Promise.race([pr.then(() => true, (e) => e), new Promise((r) => setTimeout(() => r(false), 50))]);
      res.set("Access-Control-Allow-Origin", "*").set("Cache-Control", "no-store");
      if (st instanceof Error) {
        console.log("⚠ " + st.message);
        return res.status(500).json({ ready: false, error: st.message });
      }
      return res.json({ ready: st });
    }
    const file = await buildTerrain(req.query);
    creditS2(file, req.query.job);
    res.set("Access-Control-Allow-Origin", "*").set("Cache-Control", "max-age=31536000").sendFile(file);
  } catch (e) {
    console.log("⚠ " + e.message);
    res.status(500).send(e.message);
  }
});

export default router;
