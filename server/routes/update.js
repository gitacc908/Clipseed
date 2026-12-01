// Маршруты обновления программы: версия и проверка папки обновлений, запуск обновления, его ход (server/update.js).
import express from "express";
import { fail } from "../util.js";
import { checkUpdate, startUpdate, updateStatus, startRecovery, VERSION } from "../update.js";

const router = express.Router();
router.get("/api/update/health", (_req, res) => res.json({ current: VERSION, instance: process.env.STUDIO_UPDATE_TOKEN || "" }));
router.post("/api/update/recover", async (_req, res) => { try { await startRecovery(); res.json({ ok: true }); } catch (e) { fail(res, e); } });

// ?check=1 — спросить Диск заново, а не взять ответ за последние 10 минут
router.get("/api/version", async (req, res) => {
  try { res.json(await checkUpdate(req.query.check === "1")); } catch (e) { fail(res, e); }
});

router.post("/api/update", async (req, res) => {
  try { await startUpdate(); res.json({ ok: true }); } catch (e) { fail(res, e); }
});

router.get("/api/update/status", (req, res) => res.json(updateStatus()));

export default router;
