import { jobs } from "../queue.js";
import { setGrokKey } from "../grok.js";
// Фоновый Claude в окне студии: вошёл ли CLI в аккаунт, вход / выход, «написать код через Claude», сборка с правками, ход задачи, отмена.
import express from "express";
import { fail } from "../util.js";
import { claudeStatus, startLogin, sendLoginCode, cancelLogin, claudeLogout, loginView, setApiKey, setModelChoice, setDeepseekKey } from "../claude.js";
import { setGeminiKey } from "../gemini.js";
import { writes, startWrite, startAuto, startPlot, cancelWrite, writeView, runningTasks } from "../writer.js";
import { MAX_PARALLEL_TASKS } from "../config.js";
import { startBatch, resumeBatch, stopBatch, skipImages, previewSplit, listBatches, batchView, deleteBatch } from "../batch.js";
import { prepareScriptVoice, voiceStatus } from "../ttsscript.js";

const router = express.Router();
export default router;

/**
 * Every production running now, oldest first: AI productions (each followed across its renders, revisions and language
 * editions) and renders started on their own. A render that belongs to a production is listed only under it.
 */
export function productions() {
  const list = [], owned = new Set();
  for (const task of writes.values()) {
    if (task.status !== "running") continue;
    if (task.jobId) owned.add(task.jobId);
    if (task.kind === "voice" && task.preparingBatch) {
      list.push({ kind: "batch", status: "submitting", voiceRequestId: task.voiceRequestId, voiceId: task.id, previewContext: task.previewContext, started: task.started });
    } else if (["auto", "write", "batch", "languages"].includes(task.kind)) {
      list.push({ kind: task.kind === "auto" ? "writer" : task.kind, id: task.id, status: "running", started: task.started,
        previewContext: task.previewContext || { theme: task.params?.theme ?? task.request?.theme, cast: task.params?.animeCharacter ?? task.request?.animeCharacter } });
    }
  }
  for (const job of jobs.values()) {
    if (job.status !== "running" && job.status !== "queued") continue;
    if (owned.has(job.id) || (job.owner && writes.get(job.owner)?.status === "running")) continue;
    list.push({ kind: "render", id: job.id, jobId: job.id, status: "running", started: Number.parseInt(job.id.slice(0, -4), 36) || 0,
      previewContext: { theme: job.params?.theme, cast: job.params?.anime?.character?.id ?? job.params?.animeCharacter } });
  }
  return list.sort((a, b) => (a.started || 0) - (b.started || 0));
}

router.get("/api/productions", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ productions: productions(), limit: MAX_PARALLEL_TASKS, running: runningTasks().length });
});
// Older windows follow one production: the oldest one still running.
router.get("/api/production/active", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(productions()[0] ?? null);
});

router.get("/api/claude/status", async (req, res) => res.json(await claudeStatus()));
// модель фонового Claude: sonnet (по умолчанию) | opus
router.post("/api/claude/model", (req, res) => {
  try { res.json({ model: setModelChoice(String(req.body?.model || "")) }); } catch (e) { fail(res, e, 400); }
});

// Вход в свой аккаунт Claude из окна: старт (браузер откроется сам; mode: claudeai — подписка, console — без подписки),
// ход, код со страницы входа, отмена, свой ключ API, выход
router.post("/api/claude/login", (req, res) => res.json(startLogin(req.body?.mode)));
router.get("/api/claude/login", (req, res) => res.json(loginView() || {}));
router.post("/api/claude/login/code", (req, res) => {
  try { res.json(sendLoginCode(req.body?.code)); } catch (e) { fail(res, e); }
});
router.post("/api/claude/login/cancel", (req, res) => { cancelLogin(); res.json({ ok: true }); });
router.post("/api/claude/key", async (req, res) => {
  try { await setApiKey(req.body?.key); res.json({ ok: true }); } catch (e) { fail(res, e); }
});
// ключ DeepSeek (проверяется запросом баланса); пустой — удалить
router.post("/api/claude/deepseek-key", async (req, res) => {
  try { res.json(await setDeepseekKey(req.body?.key)); } catch (e) { fail(res, e); }
});
// ключ Gemini из Google AI Studio (проверяется списком моделей, запоминается лучшая доступная); пустой — удалить
router.post("/api/claude/gemini-key", async (req, res) => {
  try { res.json(await setGeminiKey(req.body?.key)); } catch (e) { fail(res, e); }
});
router.post("/api/claude/grok-key", async (req, res) => {
  try { res.json(await setGrokKey(req.body?.key)); } catch (e) { fail(res, e); }
});
router.post("/api/claude/logout", async (req, res) => {
  try { await claudeLogout(); res.json({ ok: true }); } catch (e) { fail(res, e); }
});

router.post("/api/claude/write", (req, res) => {
  try {
    const b = req.body || {};
    res.json(writeView(startWrite({ theme: b.theme, niche: b.niche, fromTopic: b.fromTopic, gymFromTopic: b.gymFromTopic, gymAnatomy:b.gymAnatomy, rate: b.rate, durationMode: b.durationMode, durationSeconds: b.durationSeconds, animeTopic: b.animeTopic, animeCharacter: b.animeCharacter, sourceLanguage: b.sourceLanguage, text: b.text, voiceMode: b.voiceMode, format: b.format, idea: b.idea, plot: b.plot, plotMode: b.plotMode, langNative: b.langNative, langTarget: b.langTarget })));
  } catch (e) { fail(res, e, e.status || 400); }
});

router.post("/api/plot", (req, res) => {
  try { res.json(writeView(startPlot(req.body || {}))); }
  catch (e) { fail(res, e, e.status || 400); }
});

// Сборка с правками: тело — те же поля, что у /api/render; write — сначала написать код, fromJob — править готовую сборку
router.post("/api/claude/auto", (req, res) => {
  try {
    const { write, fromJob, ...params } = req.body || {};
    res.json(writeView(startAuto(params, { write: !!write, fromJob: String(fromJob || "") })));
  } catch (e) { fail(res, e, e.status || 400); }
});

router.get("/api/claude/write/:id", (req, res) => {
  const t = writes.get(req.params.id);
  if (!t) return fail(res, new Error("Задача не найдена"), 404);
  res.json(writeView(t));
});

router.post("/api/claude/write/:id/cancel", (req, res) => {
  const t = writes.get(req.params.id);
  if (!t) return fail(res, new Error("Задача не найдена"), 404);
  cancelWrite(t);
  res.json({ ok: true });
});

// ───────── Ролик целиком (server/batch.js): тело — поля окна (стиль, своя озвучка, музыка…) + script ─────────
const batchOf = (req, res) => {
  const t = writes.get(req.params.id);
  if (!t || t.kind !== "batch") { fail(res, new Error("Пакет не найден"), 404); return null; }
  return t;
};
// без своей озвучки сценарий сначала озвучивается голосом студии (edge-tts) — дальше как со своей
router.post("/api/batch/split", async (req, res) => {
  try { const { script, ...params } = req.body || {}; res.json(await prepareScriptVoice(params, script, (p) => ({ parts: previewSplit(p, script) }))); }
  catch (e) { fail(res, e); }
});
router.post("/api/batch", async (req, res) => {
  try { const { script, ...params } = req.body || {}; res.json(await prepareScriptVoice(params, script, (p) => batchView(startBatch(p, script)), { forBatch: true })); }
  catch (e) { fail(res, e); }
});
router.get("/api/batch/voice-status", (req, res) => {
  const requestId = req.query.requestId;
  if (!requestId) return res.json(Date.now() - voiceStatus.at < 10 * 60e3 ? voiceStatus : { line: "" });
  const task = [...writes.values()].find(t => t.kind === "voice" && t.voiceRequestId === requestId);
  if (!task) return res.json({ line: "" });
  res.json({ requestId, id: task.id, status: task.status, line: task.stage, batchId: task.batchId, error: task.error });
});
router.get("/api/batches", (req, res) => res.json(listBatches()));
router.post("/api/batch/:id/delete", (req, res) => {
  try { deleteBatch(req.params.id); res.json({ ok: true }); } catch (e) { fail(res, e); }
});
router.get("/api/batch/:id", (req, res) => { const t = batchOf(req, res); if (t) res.json(batchView(t)); });
router.post("/api/batch/:id/stop", (req, res) => { const t = batchOf(req, res); if (t) { stopBatch(t); res.json({ ok: true }); } });
router.post("/api/batch/:id/skip-images", (req, res) => { const t = batchOf(req, res); if (t) { skipImages(t); res.json({ ok: true }); } });
router.post("/api/batch/:id/resume", (req, res) => {
  try {
    const t = writes.get(req.params.id);
    if (t?.status === "running") throw new Error("Пакет уже идёт");
    if (t) writes.delete(t.id); // остановленный в этом запуске сервера — продолжаем с диска
    res.json(batchView(resumeBatch(req.params.id)));
  } catch (e) { fail(res, e); }
});
