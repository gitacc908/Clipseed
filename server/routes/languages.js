import express from "express";
import { fail } from "../util.js";
import { cancelWrite } from "../writer.js";
import { startLanguages, loadLanguages, languagesView } from "../multilingual.js";

const router = express.Router();
export default router;
router.post("/api/languages", (req, res) => {
  try { res.json(languagesView(startLanguages(req.body || {}))); }
  catch (e) { fail(res, e, e.status || 400); }
});
router.get("/api/languages/:id", (req, res) => {
  const task = loadLanguages(req.params.id);
  if (!task) return fail(res, new Error("Языковой пакет не найден."), 404);
  res.json(languagesView(task));
});
router.post("/api/languages/:id/cancel", (req, res) => {
  const task = loadLanguages(req.params.id);
  if (!task) return fail(res, new Error("Языковой пакет не найден."), 404);
  if (task.status === "running") cancelWrite(task);
  res.json({ ok: true });
});
router.post("/api/languages/:id/retry", (req, res) => {
  try {
    const previous = loadLanguages(req.params.id);
    if (!previous || previous.status === "running") throw new Error("Пакет не найден или ещё выполняется.");
    if (previous.outputs.every((o) => o.status === "done")) throw new Error("Все языковые версии уже готовы.");
    res.json(languagesView(startLanguages(previous.request, previous)));
  } catch (e) { fail(res, e, e.status || 400); }
});
router.get("/api/languages/:id/:language/script", (req, res) => {
  const edition = loadLanguages(req.params.id)?.outputs.find((o) => o.language === req.params.language);
  if (!edition?.text) return fail(res, new Error("Перевод ещё не готов."), 404);
  res.type("text/plain; charset=utf-8").send(edition.text);
});
