// Сборки и окно студии: настройки окна, прослушка голоса, запуск и ход сборки, история роликов, удаление,
// инструкция для ИИ и сборка по запросу ИИ-агента (/api/update-code ждёт конца рендера).
import { renderIndex } from "../render-history.js";
import express from "express";
import fs from "fs";
import path from "path";
import { num, sign, fail, allowCors } from "../util.js";
import { workoutCatalog, workoutThumbnail, workoutViews } from "../fitness/workout.js";
import { requestStyle, stylesByWeeklyUse } from "../styles.js";
import { clearRequirementCache, styleRequirements } from "../requirements.js";
import { MAX_PARALLEL_TASKS, PYTHON, MAX_SECONDS, MAX_SECONDS_BY_THEME, DEFAULT_VOICE, VOICES, RENDERS, MUSIC, DEFAULT_MUSIC_BY_THEME, SCORE_TRACK, PREVIEW, VOICE_UPLOADS, abs, privateNiches } from "../config.js";
import { topicGuide, writerGuide } from "../topic-narration.js";
import { usesStoryLoop } from "../story-loop.js";
import { agentGuide } from "../guide.js";
import { run } from "../proc.js";
import { DEFAULT_VOICE_MODE, requestedVoiceMode, voiceApi } from "../voiceapi.js";
import { RENDER_META, toRecycleBin } from "../renders.js";
import { normalize } from "../params.js";
import { DEMO, DEMO_MAX_CHARS } from "../demo.js";
import { jobs, enqueue, cancel, view } from "../queue.js";
import { busyState } from "../update.js";
import { mediaPath } from "../workspace.js";
import { OUTPUT_LANGUAGES } from "../languages.js";
import { GAINSCAN_LOOKS, defaultMusicLevel } from "../gainscan-looks.js";

const router = express.Router();
export default router;

// Только голос/музыка задачи; исходники и props.json через этот маршрут не раздаются.
router.get("/job-media/:id/:name", (req, res) => {
  const file = mediaPath(req.params.id, req.params.name);
  if (!file) return res.status(404).send("Нет медиафайла задачи");
  allowCors(res).sendFile(file);
});

router.post("/api/delete-render", async (req, res) => {
  try {
    const name = path.basename(String(req.body?.name || ""));
    const file = path.join(RENDERS, name);
    if (!/\.mp4$/i.test(name) || !fs.existsSync(file)) throw new Error("нет такого видео: " + name);
    await toRecycleBin(file);
    fs.rmSync(path.join(RENDER_META, name.replace(/\.mp4$/i, ".json")), { force: true });
    fs.rmSync(path.join(RENDERS, name.replace(/\.mp4$/i, ".sources.txt")), { force: true }); // источники кадров «Хроники»
    const stem = name.replace(/\.mp4$/i, ""); // Chronicle YouTube extras live in renders/youtube/<video name>/
    if (/^[\w-][\w .-]*$/.test(stem)) fs.rmSync(path.join(RENDERS, "youtube", stem), { recursive: true, force: true });
    res.json({ ok: true, name });
  } catch (e) { fail(res, e); }
});

// идёт ли сборка или склейка: ярлык студии (launcher/studio.ps1) не выключает сервер, пока она не кончится
router.get("/api/busy", (req, res) => res.json(busyState()));

router.get("/api/workout-thumbnail/:id", (req, res) => {
  const file = !DEMO && privateNiches().includes("fitness") && workoutThumbnail(req.params.id);
  if (!file) return res.sendStatus(404);
  res.sendFile(file);
});

// What the chosen style needs on this machine (tools, API keys, local runtimes) and which of them are missing.
router.get("/api/requirements", async (req, res) => {
  if (req.query.fresh) clearRequirementCache();
  try { res.json(await styleRequirements(String(req.query.theme || ""), { voiceMode: String(req.query.voiceMode || "chatterbox") })); }
  catch (e) { fail(res, e, 400); }
});

router.get("/api/options", (req, res) => {
  const music = fs
    .readdirSync(MUSIC)
    .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
  const niches = privateNiches();
  res.json({
    voices: VOICES.map(([id, label]) => ({ id, label })),
    outputLanguages: OUTPUT_LANGUAGES,
    music: [...music, SCORE_TRACK],
    defaultMusicByTheme: DEFAULT_MUSIC_BY_THEME,
    // the music level each style starts at, in percent (a GainScan beat reel's soundtrack is loud)
    defaultMusicLevelByTheme: Object.fromEntries([...GAINSCAN_LOOKS.map(({ id }) => id), "kutzergast", "atlastoons", "tinycinema", "inkstage", "toontales", "lifearc"].map((id) => [id, defaultMusicLevel(id)])),
    themes: stylesByWeeklyUse(process.env.STUDIO_METRICS || path.join(RENDERS, ".metrics")),
    privateNiches: niches,
    workoutExercises: !DEMO && niches.includes("fitness") ? workoutCatalog().map(({id, title, equipment}) => ({id, title, equipment})) : [],
    workoutViews,
    maxSeconds: MAX_SECONDS,
    maxParallel: MAX_PARALLEL_TASKS, // productions Studio runs at once (renders still take turns)
    maxSecondsByTheme: MAX_SECONDS_BY_THEME,
    defaultVoice: DEFAULT_VOICE,
    defaultVoiceMode: DEFAULT_VOICE_MODE,
    // режим демо (server/demo.js): окно прячет служебное и считает знаки текста
    demo: DEMO,
    demoMaxChars: DEMO_MAX_CHARS,
  });
});

// Прослушать голос без рендера
router.post("/api/voice-preview", async (req, res) => {
  try {
    const b = req.body || {};
    const text = String(b.text || "")
      .trim()
      .slice(0, 400);
    if (!text) throw new Error("Введите текст");
    if (requestedVoiceMode(b) === "chatterbox") {
      if (DEMO) return res.sendStatus(403);
      const narrator = voiceApi(b);
      const { audio } = await narrator.file(text, narrator.v1);
      return res.json({ url: `/api/chatterbox-preview/${audio}` });
    }
    const voice = String(b.voice || DEFAULT_VOICE).trim();
    if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]+){1,3}$/.test(voice))
      throw new Error("Некорректный ID голоса");
    const name = `p_${Date.now()}.mp3`;
    for (const f of fs.readdirSync(PREVIEW))
      fs.rmSync(path.join(PREVIEW, f), { force: true });
    const cfgPath = path.join(PREVIEW, "voice.json");
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        text,
        voice,
        out: path.join(PREVIEW, name),
        rate: `${sign(num(b.rate, -50, 50, 0))}%`,
        pitch: `${sign(num(b.pitch, -50, 50, 0))}Hz`,
      }),
      "utf8",
    );
    await run({}, PYTHON, ["scripts/generate_voice.py", cfgPath]);
    res.json({ url: `/preview/${name}` });
  } catch (e) {
    fail(
      res,
      new Error(e.message + "\n" + (e.tail || []).slice(-6).join("\n")),
      500,
    );
  }
});

router.get("/api/chatterbox-preview/:file", (req, res) => {
  const { file } = req.params;
  if (DEMO || !/^chatterbox_[a-f0-9]{64}\.wav$/.test(file)) return res.sendStatus(404);
  res.sendFile(file, { root: VOICE_UPLOADS });
});

router.post("/api/render", (req, res) => {
  try {
    const job = enqueue(normalize(req.body || {}));
    res.json({ id: job.id });
  } catch (e) {
    fail(res, e);
  }
});

router.get("/api/jobs/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return fail(res, new Error("Задача не найдена"), 404);
  res.json(view(job));
});

router.get("/api/jobs/:id/preview.jpg", async (req, res) => {
  const job = jobs.get(req.params.id);
  res.set("Cache-Control", "no-store");
  if (job?.status !== "running" || !job.previewFile) return res.sendStatus(404);
  try {
    res.type("jpeg").send(await fs.promises.readFile(job.previewFile));
  } catch {
    res.sendStatus(404);
  }
});

router.post("/api/jobs/:id/cancel", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return fail(res, new Error("Задача не найдена"), 404);
  cancel(job);
  res.json({ ok: true });
});

router.get("/api/history", (req, res) => {
  const exportsByName = DEMO ? new Map() : renderIndex();
  const list = fs
    .readdirSync(RENDERS)
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => {
      const st = fs.statSync(path.join(RENDERS, f));
      return { ...exportsByName.get(f), name: f, url: `/renders/${f}`, size: st.size, time: st.mtimeMs };
    })
    .sort((a, b) => b.time - a.time)
    .slice(0, 15);
  res.json(list);
});

// Инструкция для ИИ-агента (кнопка «Скопировать инструкцию» в окне)
router.get("/api/agent-guide", (req, res) => {
  try {
    const { theme, niche } = req.query;
    const style = requestStyle(theme, niche);
    const narration = usesStoryLoop(style.id) ? writerGuide({ theme: style.id }) : topicGuide;
    res.type("text/plain; charset=utf-8").send(agentGuide(theme, niche) + "\n\n## Original narration from a topic\n\n" + narration);
  } catch (e) { fail(res, e, e.status || 400); }
});

// Режим ИИ: тот же формат запроса, что и раньше. Отвечает, когда рендер закончен.
router.post("/api/update-code", async (req, res) => {
  const body = req.body || {};
  if (!body.code)
    return res
      .status(400)
      .json({ status: "error", message: "Код компонента не передан" });
  try {
    console.log("\n📥 Запрос от ИИ на сборку видео");
    const job = enqueue(normalize(body));
    await job.finished;
    if (job.status !== "done") {
      return res
        .status(500)
        .json({ status: "error", log: job.error || job.stage });
    }
    res.json({
      status: "success",
      videoUrl: abs(job.videoUrl),
      screenshots: job.screenshots.map(abs),
      sheet: job.sheetUrl ? abs(job.sheetUrl) : null,
      warnings: job.warnings,
      durationInSeconds: job.duration,
      voiceSeconds: job.voiceSeconds,
      segments: job.segments,
    });
  } catch (e) {
    fail(res, e);
  }
});
