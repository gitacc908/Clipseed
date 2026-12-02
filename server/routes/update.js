// Маршруты обновления программы: версия и проверка папки обновлений, запуск обновления, его ход (server/update.js).
import express from "express";
import { fail } from "../util.js";
import { checkUpdate, startUpdate, updateStatus, startRecovery, VERSION } from "../update.js";

const router = express.Router();
// Installation changes the local application. Accept browser commands only from this local Studio.
router.use("/api/update", (req, res, next) => {
  if (req.method !== "POST") return next();
  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
  const origin = req.get("origin");
  const localHost = ["127.0.0.1", "localhost", "[::1]"].includes(req.hostname);
  if (!local || !localHost || (origin && origin !== req.protocol + "://" + req.get("host")) ||
      req.get("sec-fetch-site") === "cross-site")
    return res.status(403).json({ message: "Open Clipseed locally to install an update." });
  next();
});
router.get("/api/update/health", (_req, res) => res.json({ current: VERSION, instance: process.env.STUDIO_UPDATE_TOKEN || "" }));
router.post("/api/update/recover", async (_req, res) => { try { await startRecovery(); res.json({ ok: true }); } catch (e) { fail(res, e); } });

// ?check=1 — спросить Диск заново, а не взять ответ за последние 10 минут
router.get("/api/version", async (req, res) => {
  try { res.json(await checkUpdate(req.query.check === "1")); } catch (e) { fail(res, e); }
});

router.post("/api/update", async (req, res) => {
  try { await startUpdate(req.body?.version); res.json({ ok: true }); } catch (e) { fail(res, e); }
});

router.get("/api/update/status", (req, res) => res.json(updateStatus()));

export default router;
