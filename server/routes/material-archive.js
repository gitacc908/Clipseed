// Архив материалов: отдельный владелец длительной работы, каждый ZIP имеет своё имя.
import express from "express";
import fs from "node:fs";
import crypto from "node:crypto";
import { ROOT } from "../config.js";
import { fail } from "../util.js";
import { busyState } from "../update.js";
import { materialArchiveState, materialPath, receiveArchive, withMaterials, zipScript } from "../material-archive.js";
const router = express.Router();
export default router;
const idle = () => { const { builds, joins, claude } = busyState(); if (builds + joins + claude) throw new Error("Дождитесь завершения сборок и работы ИИ перед изменением материалов"); };
const report = (res, e) => { if (!res.destroyed && !res.headersSent) fail(res, e, e.status || 400); };

router.get("/api/materials-status", (_req, res) => { try { res.json(materialArchiveState()); } catch (e) { report(res, e); } });
router.post("/api/materials-export", async (_req, res) => {
  try {
    const result = await withMaterials("export", async () => {
      const name = `MotionStudio-materials-${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID()}.zip`;
      const result = await zipScript(["export", ROOT, materialPath(`.cache/exports/${name}`)]);
      return { ...result, url: `/api/materials-export/${name}` };
    });
    res.json({ status: "ok", ...result });
  } catch (e) { report(res, e); }
});
router.get("/api/materials-export/:file", (req, res) => {
  try {
    if (!/^MotionStudio-materials-\d{4}-\d{2}-\d{2}(?:-[a-f0-9-]{36})?\.zip$/.test(req.params.file)) return res.sendStatus(404);
    const file = materialPath(`.cache/exports/${req.params.file}`);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.status(404).send("Архив не найден — сохраните ещё раз");
    res.download(file);
  } catch (e) { report(res, e); }
});
router.post("/api/materials-import", async (req, res) => {
  try {
    idle();
    const result = await withMaterials("import", async () => {
      const tmp = await receiveArchive(req);
      try { return await zipScript(["import", ROOT, tmp, ...(req.query.replace === "1" ? ["replace"] : [])]); }
      finally { fs.rmSync(tmp, { force: true }); }
    });
    res.json({ status: "ok", ...result });
  } catch (e) { report(res, e); }
});
router.post("/api/materials-recover", async (_req, res) => {
  try { idle(); res.json({ status: "ok", ...await withMaterials("recover", () => zipScript(["recover", ROOT])) }); }
  catch (e) { report(res, e); }
});
