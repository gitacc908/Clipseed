// Локальные отчёты: новые операции записываются автоматически, старые ролики не пересчитываются.
import express from "express";
import { metrics } from "../metrics.js";
import { fail } from "../util.js";
const router = express.Router();
router.get("/api/metrics", async (req, res) => {
  try { res.set("Cache-Control", "no-store").json(await metrics.list(req.query.limit)); }
  catch (e) { fail(res, e, 500); }
});
router.get("/api/metrics/:file", async (req, res) => {
  try { const record = await metrics.read(req.params.file); res.set("Cache-Control", "no-store").attachment(req.params.file).json(record); }
  catch (e) { fail(res, e, e.code === "ENOENT" ? 404 : 400); }
});
export default router;
