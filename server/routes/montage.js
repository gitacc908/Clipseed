// Склейка частей в один ролик: сведения о ролике, загрузка чужого файла, запуск, ход и отмена склейки.
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fail } from "../util.js";
import { MONTAGE_UP, montages, montageFile, probeVideo, runMontage, cancelMontage } from "../montage.js";
import { metrics } from "../metrics.js";

const router = express.Router();
export default router;
router.get("/api/clipinfo", async (req, res) => {
  try {
    const ref = String(req.query.ref || "");
    const f = montageFile(ref);
    if (!f) return fail(res, new Error("нет такого ролика: " + ref), 404);
    const i = await probeVideo(f);
    res.json({ ref, name: ref.startsWith("up:") ? String(req.query.label || ref.slice(3)) : path.basename(f), size: fs.statSync(f).size, ...i });
  } catch (e) { fail(res, e); }
});
// перетащенный файл не из папки renders — сохраняем потоком (ролики большие)
router.post("/api/montage-upload", (req, res) => {
  const ext = path.extname(String(req.query.name || "")).toLowerCase();
  if (![".mp4", ".mov", ".mkv", ".webm"].includes(ext)) return fail(res, new Error("нужен видеофайл: mp4, mov, mkv, webm"));
  fs.mkdirSync(MONTAGE_UP, { recursive: true });
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext;
  const ws = fs.createWriteStream(path.join(MONTAGE_UP, id));
  req.pipe(ws);
  ws.on("finish", () => res.json({ ref: "up:" + id }));
  ws.on("error", (e) => fail(res, e));
});
router.post("/api/montage", (req, res) => {
  const refs = Array.isArray(req.body?.refs) ? req.body.refs.map(String) : [];
  if (refs.length < 2) return fail(res, new Error("для склейки нужно хотя бы два ролика"));
  const missing = refs.filter((r) => !montageFile(r));
  if (missing.length) return fail(res, new Error("не найдены: " + missing.join(", ")));
  const m = { id: Date.now().toString(36) + crypto.randomBytes(4).toString("hex"), refs, cuts: req.body?.cuts, trim: req.body?.trim !== false, status: "running", progress: 0 };
  montages.set(m.id, m);
  runMontage(m).catch(() => {}); // статус и причина записываются общим исполнителем
  res.json({ id: m.id });
});
router.get("/api/montage/:id", (req, res) => {
  const m = montages.get(req.params.id);
  if (!m) return fail(res, new Error("нет такой склейки"), 404);
  res.json({ status: m.status, progress: m.progress, url: m.url, name: m.outName, total: m.total, error: m.error,
    sourcesUrl: m.sources ? `/renders/${encodeURIComponent(m.outName)}.sources.txt` : undefined, metrics: metrics.view(m) });
});
router.post("/api/montage/:id/cancel", (req, res) => {
  const m = montages.get(req.params.id);
  cancelMontage(m);
  res.json({ ok: true });
});
