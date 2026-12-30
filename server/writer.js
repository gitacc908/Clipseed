import { whatIfGuide } from "./whatif-guide.js";
import { isCoachStyle, coachPrompt, writeCoachBoard } from "./board/coach.js";
import { stickPrompt, writeStickBoard } from "./board/stickstory.js";
import { whatIfPrompt, writeWhatIf } from "./board/whatif.js";
import { ifYouPrompt, writeIfYou } from "./board/ifyou.js";
import { inkStagePrompt, writeInkStage } from "./board/inkstage.js";
import { flatSciencePrompt, writeFlatScience } from "./board/flatscience.js";
import { tinycinemaPrompt, writeTinyCinema } from "./board/tinycinema.js";
import { lifeGuide } from "./lifearc/guides.js";
import { toontalesPrompt, writeToonTales } from "./board/toontales.js";
import { atlasPrompt, writeAtlasToons } from "./board/atlastoons.js";
import { kutzergastPrompt, writeKutzergast } from "./board/kutzergast.js";
import { chroniclePrompt, writeChronicleBoard } from "./board/chronicle.js";
import { gainscanPrompt, writeGainScanBoard } from "./board/gainscan.js";
// Задачи фонового Claude (до MAX_PARALLEL_TASKS одновременно; у каждой свои файлы и свой id, окно опрашивает ход по id;
// сборки всё равно идут по одной через очередь рендера):
//   write — инструкция стиля + текст выпуска → абзацы озвучки и Scene.tsx;
//   auto  — то же (или код из окна) → сборка → если есть ошибка или замечания, до MAX_FIXES правок Claude
//           по замечаниям и контактному листу, каждая со своей сборкой. Итог — последний удачный вариант.
import fs from "fs";
import path from "path";
import { askClaude, parseCode, applyFix, killTree, getModelChoice, modelLabel, OTHER_MODELS, SEES_IMAGES } from "./claude.js";
import { isTopicRequest, validateTopic, writeTopicNarration } from "./topic-narration.js";
import { artworkCheckpoint } from "./artwork-review.js";
import { isFitness, fitnessPrompt, parseFitnessAnswer } from "./fitness-writer.js";
import { requestStyle } from "./styles.js";
import { agentGuide } from "./guide.js";
import { RENDERS, MAX_PARALLEL_TASKS } from "./config.js";
import { screenshotPath } from "./screenshots.js";
import { normalize } from "./params.js";
import { jobs, enqueue, cancel } from "./queue.js";
import { RENDER_META, toRecycleBin } from "./renders.js";
import { throwIfStopped } from "./operation.js";
import { plotNote, generatePlot, ensurePlot } from "./plot.js";
import { isGainScan } from "./gainscan-looks.js";
import { lumeanStyle, requestedVoiceMode } from "./voiceapi.js";
import { lumeanKey } from "./lumean.js";
import { recordCheck } from "./runlog.js";

export const writes = new Map();
export const MAX_FIXES = 2;
let seq = 0;

// эти замечания правкой кода не исправить: картинки ждут генерации, абзацы без озвучки — дело текста
const UNFIXABLE = /^(Ждут генерации во Flow|Своя озвучка: абзацы|Голос:)/;
// сборка упала не из-за кода (программы, сеть, диск, своя озвучка) — правка кода не поможет, Claude не зовём: зря тратит лимит
const ENV_ERROR = /Языковая версия слишком длинная|Не найден Remotion CLI|Не удалось скачать Chrome|Страница пульта не открылась|PULT_CHROME|npm install|spawn \S+ ENOENT|ENOSPC|ECONNREFUSED|ECONNRESET|ETIMEDOUT|getaddrinfo|Своя озвучка|No module named|edge.?tts|No audio was received/i;
// случайный сбой сборки: браузер рендера не открыл свой адрес (net::ERR_…), рендер не дождался сервера (подбор стоков,
// портрет, рельеф, контуры) — тот же код со второй попытки собирается (подбор к тому времени уже в кэше)
const FLAKY_ERROR = /net::ERR_[A-Z_]+|Runtime\.callFunctionOn timed out|Target closed|Session closed|Protocol error \(|Timeout \(\d+ms\) exceeded[\s\S]*delayRender\(\) handles:[\s\S]*(стоки|портрет|Рельеф|Линии карты|Контуры|Персонаж)/i;
export const flakyError = (error) => FLAKY_ERROR.test(String(error || ""));
export const envError = (error) => ENV_ERROR.test(String(error || "")) || flakyError(error);

/** Замечания сборки, ради которых стоит звать Claude на правку. */
export const fixable = (warnings = []) => warnings.filter((w) => !UNFIXABLE.test(w));

// цифры, даты и имена в кадре — только из сценария: ИИ любит дописать «правдоподобные» цены и годы, которых в тексте нет
export const FACTS_RULE = "ФАКТЫ — ТОЛЬКО ИЗ ТЕКСТА. Цифры, даты, цены, проценты, имена, названия и подписи в кадре бери только из текста озвучки " +
  "(всего сценария, если он дан). Чего в тексте нет — не придумывай, даже если знаешь «правильное» значение: покажи это образом, " +
  "действием или сравнением без цифр. Каждая сцена показывает то, о чём говорит диктор именно в этот момент.";

/**
 * Задание для Claude поверх инструкции: строгий формат ответа, готовая озвучка, правило фактов.
 * Для части длинного ролика: part { index, total }, script — весь сценарий (контекст), prevBoard — раскадровка прошлой части,
 * extra — правила студии (фоны и т. п.).
 */
const SILENT_NOTE = "Ролик БЕЗ ГОЛОСА: диктора не слышно — зритель читает субтитры и надписи и слышит только звуки. Текст абзацев — то, что будет в субтитрах. " +
  "Ключевые слова и цифры показывай крупно на экране и держи каждую надпись столько, чтобы её успели прочитать; события ставь на слова (cue), как обычно.\n\n";

/** Формат кадра — в задание и правки: без этого Claude строит шортс как широкий ролик. */
export const formatNote = (format) => format === "9:16"
  ? "ФОРМАТ РОЛИКА: вертикальный шортс 9:16 (кадр 1080×1920, в коде `portrait` из useUnits() = true). Строй кадр сверху вниз, а не слева направо: " +
    "один главный предмет крупно по центру, остальное — над и под ним; ширина любого блока ≤ W * 0.9 (считай от W, не числами вроде 1100). " +
    "Важное держи между 10% и 74% высоты: на 79% — субтитры, ниже — подпись YouTube; справа (x > W * 0.85) на высоте 45–90% — кнопки YouTube, туда не ставь цифры и надписи. " +
    "Смена кадра каждые 2–3 секунды. Есть в инструкции раздел «Шортсы» — следуй ему.\n\n"
  : format === "1:1" ? "ФОРМАТ РОЛИКА: квадрат 1:1 (кадр 1080×1080): ширина и высота одинаковые — не растягивай сцену в ширину, важное держи в центральных 80%.\n\n" : "";

export function writePrompt(params) {
  const style = requestStyle(params.theme, params.niche);
  if (isTopicRequest(params)) validateTopic(params);
  if (isFitness(params)) {
    const context = [FACTS_RULE, params.idea, params.plotMode === "off" ? "" : plotNote(params.plot)].filter(Boolean).join("\n\n");
    return fitnessPrompt(params, agentGuide(params.theme, params.niche), context);
  }
  if (isCoachStyle(style.id)) return coachPrompt(params);
  if (style.id === "stickstory") return stickPrompt(params);
  if (style.id === "whatif") return whatIfPrompt(params);
  if (style.id === "ifyou") return ifYouPrompt(params);
  if (style.id === "inkstage") return inkStagePrompt(params);
  if (style.id === "flatscience") return flatSciencePrompt(params);
  if (style.id === "atlastoons") return atlasPrompt(params);
  if (style.id === "kutzergast") return kutzergastPrompt(params);
  if (["toontales", "lifearc"].includes(style.id)) return toontalesPrompt(params);
  if (style.id === "tinycinema") return tinycinemaPrompt(params);
  if (style.id === "chronicle") return chroniclePrompt(params);
  if (isGainScan(style.id)) return gainscanPrompt(params);
  throw Error("Missing writing prompt for " + style.id);
}

// Automatic shot planning needs the finished voiceover, even in the multilingual entry point.
export async function planBeforeWriting(params, task) {
  if (!isTopicRequest(params)) return ensurePlot(params, task);
  validateTopic(params);
  plotNote(params.plot);
  return params;
}

// Topic scripts are written by Claude Opus while the panel model (Codex) does everything else: the user chose Claude's
// scripts after a Codex-vs-Claude bake-off (2026-12-07). CLIPSEED_SCRIPT_WRITER=sonnet|opus picks the Claude model;
// =panel follows the panel. Any other panel choice (Claude, local, DeepSeek, Gemini, Grok) is kept as is.
export function scriptWriter(choice = getModelChoice(), env = process.env) {
  const pick = env.CLIPSEED_SCRIPT_WRITER;
  if (pick === "panel" || choice !== "codex") return undefined;
  return ["sonnet", "opus"].includes(pick) ? pick : "opus";
}

/** Текст и код сцены от модели: обычный режим — Scene.tsx от модели; режим раскадровки — JSON → Scene.tsx студии. */
export async function writeScene(params, task, onStage) {
  params = { ...params, theme: requestStyle(params.theme, params.niche).id };
  const fitness = isFitness(params);
  if (!isTopicRequest(params)) return writeStoryboard(params, task, onStage);
  let narrationCost = 0, priced = true;
  const checkpoint = !fitness && artworkCheckpoint("narration", [...(params.theme==="whatif"?[whatIfGuide("story")]:params.theme==="lifearc"?[lifeGuide("story"),lifeGuide("story-edit")]:[]), params.theme, params.niche, params.text, params.idea,
    params.sourceLanguage, params.rate, params.plotMode, params.plot, params.format,
    ...(params.durationMode === "manual" ? ["manual", params.durationSeconds ?? params.durationInSeconds] : [])]);
  const prior = checkpoint && checkpoint.read();
  if (checkpoint) task.narrationCheckpoint = checkpoint;
  const write = use => writeTopicNarration(params, async (request, stage) => {
    throwIfStopped(task);
    const reply = await askClaude(request, task, message => onStage?.(stage + " · " + message), use ? { use, noWait: true } : undefined);
    throwIfStopped(task);
    if (Number.isFinite(reply.cost)) narrationCost += reply.cost;
    else priced = false;
    return reply.text;
  }, (stage, attempt, reason, final) => recordCheck(task, "script", final ? "fail" : "retry", { attempt, cause: stage.replace(/ \d+\/\d+$/, ""), reason }),
    (prompt, stage) => artworkCheckpoint("whatif-writing", [use ?? getModelChoice(), stage, prompt]));
  const writer = scriptWriter();
  // A Claude limit, sign-in problem or failed format check falls back to the panel model rather than stopping the reel.
  const narration = prior?.narration ?? await (writer ? write(writer).catch(e => {
    throwIfStopped(task);
    task.log?.push(`Script · ${modelLabel(writer)} could not write it (${String(e.message).slice(0, 160)}); writing with ${modelLabel(getModelChoice())}`);
    recordCheck(task, "script", "retry", { cause: "writer fallback", model: modelLabel(writer), reason: e.message });
    return write();
  }) : write());
  task.text = narration.text;
  if (!prior) recordCheck(task, "script", "pass");
  if (narration.scriptNotes && !prior) task.log?.push("Script doctor · " + narration.scriptNotes);
  if (checkpoint && !prior) checkpoint.save({ narration });
  const approved = await ensurePlot({ ...params, plot: prior?.plot ?? params.plot, ...narration, artTopic:params.text, fromTopic: false }, task);
  throwIfStopped(task);
  task.plot = approved.plot;
  if (checkpoint) checkpoint.save({ narration, plot: approved.plot });
  const result = await writeStoryboard(approved, task, message => onStage?.("Storyboard · " + message));
  return { ...result, plot: approved.plot, sourceLanguage: approved.sourceLanguage,
    cost: priced && Number.isFinite(result.cost) ? narrationCost + result.cost : undefined };
}

async function writeStoryboard(params, task, onStage) {
  if (isFitness(params)) {
    const reply = await askClaude(writePrompt(params), task, onStage);
    return { ...parseFitnessAnswer(reply.text, params.text), model: reply.model, cost: reply.cost };
  }
  if (isCoachStyle(params.theme)) return writeCoachBoard(params, task, onStage);
  if (params.theme === "stickstory") return writeStickBoard(params, task, onStage);
  if (params.theme === "whatif") return writeWhatIf(params, task, onStage);
  if (params.theme === "ifyou") return writeIfYou(params, task, onStage);
  if (params.theme === "inkstage") return writeInkStage(params, task, onStage);
  if (params.theme === "flatscience") return writeFlatScience(params, task, onStage);
  if (params.theme === "atlastoons") return writeAtlasToons(params, task, onStage);
  if (params.theme === "kutzergast") return writeKutzergast(params, task, onStage);
  if (["toontales", "lifearc"].includes(params.theme)) return writeToonTales(params, task, onStage);
  if (params.theme === "tinycinema") return writeTinyCinema(params, task, onStage);
  if (params.theme === "chronicle") return writeChronicleBoard(params, task, onStage);
  if (isGainScan(params.theme)) return writeGainScanBoard(params, task, onStage);
  throw Error("Missing storyboard writer for " + params.theme);
}

/** Раскадровка из кода сцены (первый комментарий с «РАСКАДРОВКА») — для следующей части; длинная — обрезается. */
export function storyboardOf(code, max = 4000) {
  const m = String(code || "").match(/\/\*([\s\S]*?РАСКАДРОВКА[\s\S]*?)\*\//i);
  return m ? m[1].trim().slice(0, max) : "";
}

/** Правка после сборки: ошибка или замечания, контактные листы (Claude смотрит их через Read), текущие текст и код. */
// правки — обычный режим рассуждений: точечные исправления, а не сочинение сцен (быстрее в ~1.5 раза)
export const FIX_EFFORT = "medium";
const EDIT_TAIL = "Верни ТОЛЬКО правки — блоки замены, без пояснений. Каждый блок:\n\n" +
  "<<<<<<< FIND\n(кусок ТЕКУЩЕГО Scene.tsx, скопированный дословно: 2–15 строк целиком, такой, что встречается в файле один раз)\n=======\n(чем его заменить)\n>>>>>>> REPLACE\n\n" +
  "Блоков сколько нужно, куски не пересекаются. Неизменённое не повторяй. Только если меняется больше половины файла — верни вместо блоков один блок ```tsx с Scene.tsx целиком.\n";
const FULL_TAIL = "Верни РОВНО один блок ```tsx — исправленный Scene.tsx целиком, ничего вокруг него.\n";

export function fixPrompt({ theme, niche, text, code, round, error, warnings = [], sheets = [], muteVoice, voiceMode, before = false, format, full = false, outputLanguage, outputLanguageLabel }) {
  if (isFitness({ theme, niche })) return fitnessPrompt({ text, code, error, warnings, sheets }, agentGuide(theme, niche), FACTS_RULE);
  return agentGuide(theme, niche) + `\n\n---\n\n# ПРАВКА ОТ СТУДИИ (${before ? "до сборки" : `${round} из ${MAX_FIXES}`})\n\n` +
    (before ? "Студия проверила твой Scene.tsx ДО сборки видео (проверка кода). Ответ разбирает программа, человек его не читает.\n\n"
      : "Студия собрала твой Scene.tsx. Ответ разбирает программа, человек его не читает.\n\n") + formatNote(format) +
    (outputLanguage ? `This is a localized edition in ${outputLanguageLabel || outputLanguage}. Keep all viewer-facing text in that language. Fix only the reported problems; preserve its footage, asset paths, scene order and layout. Never translate it back to Russian or English.\n\n` : "") +
    (muteVoice || voiceMode === "silent" ? SILENT_NOTE : "") +
    (sheets.length ? `СНАЧАЛА открой инструментом Read ${sheets.length > 1 ? `все ${sheets.length} контактных листа` : "контактный лист"} — по кадру из каждой сцены, с таймкодами: ${sheets.join(", ")}. По ним найди всё, что видно глазами: мелкие объекты и надписи, наложения, вылезшее за край кадра, пустые и застывшие кадры, сцену не про то, что говорит диктор — и исправь вместе с замечаниями ниже.\n\n` : "") +
    (error ? "Сборка упала с ошибкой:\n\n```\n" + String(error).slice(-4000) + "\n```\n\n"
      : warnings.length ? "Автопроверка нашла замечания — исправь каждое:\n\n" + warnings.map((w) => "- " + w).join("\n") + "\n\n"
      : "Автопроверка замечаний не нашла — пользователь просит улучшить ролик по контактному листу.\n\n") +
    "Правка не должна создавать новых проблем: если меняешь раскладку, глагол или переход одной сцены — сверь с соседними сценами, чтобы не получить новый повтор; главный объект не больше кадра и не за краем.\n\n" +
    FACTS_RULE + "\n\n" +
    "Текст озвучки не меняется (он уже озвучен):\n\n```text\n" + String(text).trim() + "\n```\n\n" +
    "Текущий Scene.tsx:\n\n```tsx\n" + String(code).trim() + "\n```\n\n" +
    (full ? FULL_TAIL : EDIT_TAIL);
}

export const writeView = (t) => ({
  id: t.id, kind: t.kind, status: t.status, stage: t.stage, model: t.model, text: t.text, code: t.code, plot: t.plot, error: t.error,
  ...(t.whatIfPlan ? { whatIfPlan: t.whatIfPlan } : {}),
  artworkPreview: t.artworkPreview, jobId: t.jobId, round: t.round, left: t.left, review: t.review, log: t.log, seconds: Math.round(((t.ended ?? Date.now()) - t.started) / 1000),
});

export const runningTasks = () => [...writes.values()].filter((t) => t.status === "running");

/** A new production may start while fewer than MAX_PARALLEL_TASKS are running. */
export function newTask(kind, check) {
  const running = runningTasks().length;
  if (running >= MAX_PARALLEL_TASKS) {
    const e = new Error(`Studio is already making ${running} ${running === 1 ? "video" : "videos"} at once (the limit is ${MAX_PARALLEL_TASKS}). ` +
      "Wait for one to finish or stop one. The limit is CLIPSEED_PARALLEL_TASKS.");
    e.status = 429;
    throw e;
  }
  const prompt = check(); // ошибка задания (нет текста, нет файла инструкции) — сразу в ответ, а не в фоне
  const task = { id: `w${Date.now().toString(36)}${++seq}`, kind, status: "running", stage: "Запуск ИИ…", started: Date.now(), log: [] };
  writes.set(task.id, task);
  return { task, prompt };
}

/** Запуск задачи в фоне: body(task) делает работу, ошибки и отмена — в статус задачи. */
export function runTask(task, body, onEnd) {
  (async () => {
    let failure;
    try { throwIfStopped(task); await body(); throwIfStopped(task); task.narrationCheckpoint?.clear(); task.status = "done"; }
    catch (e) { failure = e; Object.assign(task, { status: task.cancelled ? "cancelled" : "error", stage: task.cancelled ? "Отменено" : "Ошибка", error: e.message }); }
    task.ended = Date.now();
    try { onEnd?.(failure); } catch { /* The run log never changes a production's result. */ }
  })();
  return task;
}

const needText = (p) => { if (!String(p.text || "").trim()) throw new Error("Вставьте текст выпуска в поле «Текст озвучки»"); };

// The provider's text estimate covers just this request. Reused drafts
// and staging can have been paid for on a previous attempt.
function recordWritingEstimate(task,result){
  if(task.whatIfPlan && Number.isFinite(result.cost)){
    task.whatIfPlan.textEstimateUsd=result.cost;
    task.log?.push("What If · writing and direction this run · $"+result.cost.toFixed(3)+" API estimate");
  }
}

export function startWrite(params) {
  params = { ...params, theme: requestStyle(params.theme, params.niche).id };
  const { task } = newTask("write", () => (needText(params), writePrompt(params)));
  task.previewContext = { theme: params.theme, text: String(params.text).slice(0, 200) };
  return runTask(task, async () => {
    params = await planBeforeWriting(params, task);
    task.plot = params.plot;
    const r = await writeScene(params, task, (s) => (task.stage = s));
    recordWritingEstimate(task,r);
    Object.assign(task, { text: r.text, code: r.code, model: r.model, stage: "Готово" });
  });
}

export function startPlot(params) {
  params = { ...params, theme: requestStyle(params.theme, params.niche).id };
  const { task } = newTask("plot", () => { needText(params); return ""; });
  return runTask(task, async () => {
    Object.assign(task, await generatePlot(params, task), { stage: "Сюжет готов — можно отредактировать" });
  });
}

/** Сборка + до MAX_FIXES правок. write — сначала Claude пишет код по тексту; fromJob — начать с правок уже готовой сборки. */
export function startAuto(params, { write = false, fromJob = "" } = {}) {
  params = { ...params, theme: requestStyle(params.theme, params.niche).id };
  const prev = fromJob ? jobs.get(fromJob) : null;
  const { task } = newTask("auto", () => {
    needText(params);
    if (fromJob && !["done", "error"].includes(prev?.status)) throw new Error("Сборка для правок не найдена — соберите видео ещё раз");
    // The drawing takes much longer than the check: a film that has no narrator to go to stops before it starts.
    if (lumeanStyle(params.theme) && !["silent", "file"].includes(requestedVoiceMode(params))) {
      if (requestedVoiceMode(params) !== "lumean") throw new Error("This style is narrated by a Lumean voice. Choose Lumean in the voice settings, or use your own recording.");
      if (!lumeanKey()) throw new Error("This style is narrated by a Lumean voice and no Lumean API key is saved. Open Voice → All voice providers → Lumean, paste your key, then make the video.");
    }
    if (!write && !String(params.code || "").trim()) throw new Error("Нет кода сцены — вставьте его в шаг 3 или нажмите «Написать через ИИ»");
    return write ? writePrompt(params) : "";
  });
  task.previewContext = { theme: params.theme, text: String(params.text).slice(0, 200) };
  task.cancelJob = () => { const j = jobs.get(task.jobId); if (j) cancel(j); };
  return runTask(task, async () => {
    let { text, code } = params;
    if (write) {
      params = await planBeforeWriting(params, task);
      task.plot = params.plot;
      const r = await writeScene(params, task, (s) => (task.stage = s));
      recordWritingEstimate(task,r);
      ({ text, code } = r);
      if (r.sourceLanguage) params = { ...params, artTopic:isTopicRequest(params)?params.text:"", sourceLanguage: r.sourceLanguage, plot: r.plot };
      Object.assign(task, { text, code, model: r.model });
      // Chronicle: the board's title and thumbnail hook go to the render for its YouTube extras.
      if (params.theme === "chronicle") params = { ...params, title: params.title || r.title || "", subtitle: params.subtitle || r.thumbnail || "" };
      if (isGainScan(params.theme)) params = { ...params, title: params.title || r.title || "" };
    }
    const r = await polish(task, params, { text, code, prev });
    if (r.job.status !== "done") throw new Error("Сборка не удалась и после правок:\n" + String(r.job.error || "").slice(0, 1500));
    task.review = r.job.review;
    task.stage = doneStage(r);
  }, (error) => {
    if (task.cancelled) return recordCheck(task, "production", "note", { reason: "Stopped", ms: Date.now() - task.started });
    const review = task.review;
    recordCheck(task, "production", error ? "fail" : review && review.status !== "verified" ? "flag" : "pass",
      { reason: error?.message ?? (review?.status !== "verified" ? review?.reason : undefined), ms: Date.now() - task.started });
  });
}

export const doneStage = (r) => (r.rounds ? `Готово после ${r.rounds} ${r.rounds === 1 ? "правки" : "правок"}` : "Готово") +
  (r.left ? `, замечаний осталось: ${r.left}` : ", замечаний нет") +
  (r.job?.review?.status === "flagged" ? " · frame review flagged it: " + String(r.job.review.reason).slice(0, 300)
    : r.job?.review?.status === "unreviewed" ? " · frame review did not run" : "");

/**
 * Сборка и до MAX_FIXES правок одной части. prev — уже готовая сборка (кнопка «Исправить»: первая правка и без замечаний),
 * extraNotes — замечания студии сверх автопроверки (повтор фонов между частями), идут в первую правку.
 * Итог — последний удачный вариант: { job, code, rounds, left }; лишние ролики автосборки — в Корзину.
 * task: stage / jobId / code / round / log для окна, cancelled для отмены.
 */
export async function polish(task, params, { text, code, prev = null, extraNotes = [], label = "", archived = false }) {
  throwIfStopped(task);
  const codeOf = new Map(); // id сборки → её код (вернуть код итогового варианта)
  const made = []; // сборки, которые студия сделала сама
  const pre = label ? label + ": " : "";
  const render = async (stage) => {
    throwIfStopped(task);
    const job = enqueue(normalize({ ...params, text, code }, { savedScene: archived }));
    job.owner = task.id; // the production list shows this render under its production, not as a second video
    codeOf.set(job.id, code); made.push(job);
    Object.assign(task, { jobId: job.id, stage: pre + stage });
    await job.finished;
    if (job.status === "cancelled" && !task.failure) task.cancelled = true; // отмена дочерней сборки из-за сбоя пакета — ошибка
    throwIfStopped(task);
    if (job.timedOut) throw new Error(job.error || "Превышено время выполнения задачи");
    if (job.status === "error" && flakyError(job.error) && !stage.endsWith("(повтор)")) {
      task.log.push(`${pre}Сборка сорвалась не из-за кода (${String(job.error).match(FLAKY_ERROR)[0].slice(0, 60)}…) — собираю ещё раз без правки`);
      return render(`${stage} (повтор)`);
    }
    return job;
  };
  // правка: Claude присылает блоки замены (быстро); блок не лёг — тот же запрос ещё раз, но с файлом целиком
  const only = params.fixModel === "sonnet" ? ["sonnet"] : undefined;
  const askFix = async (args, stage, label) => {
    throwIfStopped(task);
    const r = await askClaude(fixPrompt(args), task, stage, { only, effort: FIX_EFFORT });
    throwIfStopped(task);
    try { return { r, code: isFitness(args) ? parseFitnessAnswer(r.text, args.text).code : applyFix(args.code, r.text) }; }
    catch (e) {
      throwIfStopped(task);
      task.log.push(`${pre}${label}: правки не легли (${String(e.message).slice(0, 120)}) — прошу код целиком`);
      const r2 = await askClaude(fixPrompt({ ...args, full: true }), task, stage, { only, effort: FIX_EFFORT });
      throwIfStopped(task);
      return { r: r2, code: isFitness(args) ? parseFitnessAnswer(r2.text, args.text).code : parseCode(r2.text) };
    }
  };
  let job = prev ?? (await render("Сборка видео"));
  if (prev) codeOf.set(prev.id, code);
  // The frame review flags a published render instead of failing it, so a flagged render is a result too: the best one
  // so far is kept, and a later render replaces it unless the review objects to more passages there (a tie goes to the
  // later render, which carries the repair).
  let good = null, rounds = 0;
  const keep = (j) => { if (j.status === "done" && (!good || objections(j) <= objections(good))) good = j; };
  keep(job);
  for (let round = 1; !archived && round <= MAX_FIXES; round++) {
    // Studio builds these scenes from a validated storyboard; a code edit cannot improve them.
    if (isCoachStyle(params.theme) || params.theme === "stickstory" || params.theme === "whatif" || params.theme === "ifyou" || params.theme === "inkstage" || params.theme === "flatscience" || params.theme === "kutzergast" || params.theme === "atlastoons" || params.theme === "tinycinema" || ["toontales", "lifearc"].includes(params.theme) || params.theme === "chronicle" || isGainScan(params.theme)) break;
    // Translated editions keep the source design. Style suggestions remain visible
    // for review; only an actual render error can trigger a localized code repair.
    if (params.outputLanguage && job.status === "done") break;
    const notes = job.status === "done" ? [...fixable(job.warnings), ...(round === 1 ? extraNotes : [])] : [];
    // кнопка «Исправить» нажата вручную — первая правка и без замечаний (по контактному листу)
    if (job.status === "done" && !notes.length && !(prev && round === 1)) break;
    if (job.status === "error" && envError(job.error)) {
      if (good) break;
      throw new Error("Сборка не удалась не из-за кода — правка через ИИ тут не поможет:\n" + String(job.error).slice(0, 1500));
    }
    task.round = rounds = round;
    // полные пути: Claude работает в своей временной папке, а STUDIO_SHOTS бывает относительным
    const urls = job.status !== "done" ? [] : job.sheets?.length ? job.sheets : job.sheetUrl ? [job.sheetUrl] : [];
    // DeepSeek и локальная модель картинки не смотрят — контактные листы им не предлагаем, только замечания
    const sheets = OTHER_MODELS.includes(getModelChoice()) && !SEES_IMAGES.includes(getModelChoice()) ? [] : urls.map(screenshotPath).filter(Boolean);
    const fx = await askFix({ ...params, text, code, round, error: job.status === "error" ? job.error : "", warnings: notes, sheets },
      (s) => (task.stage = `${pre}Правка ${round} из ${MAX_FIXES}: ${s}`), `Правка ${round}`);
    const r = fx.r;
    code = fx.code;
    Object.assign(task, { code, model: r.model });
    task.log.push(`${pre}Правка ${round}: ${job.status === "error" ? "ошибка сборки" : `замечаний ${notes.length}`}` +
      (sheets.length ? (r.images ? `, листы приложены к запросу (${r.images})` : r.turns > 1 ? `, Claude открыл контактные листы (${sheets.length})` : ", контактные листы Claude НЕ открывал") : "") +
      ` (${r.model}${r.cost != null ? `, $${r.cost.toFixed(2)}` : ""})`);
    recordCheck(task, "code fix", "retry", { attempt: round, model: r.model,
      reason: job.status === "error" ? job.error : notes.length ? notes.length + " notes: " + notes[0] : "Fix requested by hand" });
    job = await render(`Сборка после правки ${round} из ${MAX_FIXES}`);
    keep(job);
  }
  // последняя правка сломала сборку — остаётся последний удачный вариант
  const final = good ?? job;
  for (const j of made) if (j !== final && j.videoUrl) await recycle(j.videoUrl);
  const res = { job: final, code: codeOf.get(final.id), rounds, left: final.status === "done" ? fixable(final.warnings).length : null };
  Object.assign(task, { jobId: final.id, code: res.code, text, left: res.left });
  return res;
}

/** How many passages the frame review objects to in a published render; an unreviewed render sits between none and one. */
const objections = (job) => job.review?.status === "flagged" ? Math.max(1, job.review.issues?.length ?? 0) : job.review?.status === "unreviewed" ? 0.5 : 0;

/** Промежуточный ролик автосборки → в Корзину (можно вернуть), вместе с его паузами для склейки. */
export async function recycle(videoUrl) {
  const name = path.basename(videoUrl.split("?")[0]);
  const file = path.join(RENDERS, name);
  try {
    if (fs.existsSync(file)) await toRecycleBin(file);
    fs.rmSync(path.join(RENDER_META, name.replace(/\.mp4$/i, ".json")), { force: true });
    fs.rmSync(path.join(RENDERS, name.replace(/\.mp4$/i, ".sources.txt")), { force: true }); // источники кадров «Хроники»
    const stem = name.replace(/\.mp4$/i, ""); // Chronicle YouTube extras live in renders/youtube/<video name>/
    if (/^[\w-][\w .-]*$/.test(stem)) fs.rmSync(path.join(RENDERS, "youtube", stem), { recursive: true, force: true });
  } catch {}
}

export function cancelWrite(task) {
  task.cancelled = true;
  killTree(task.child);
  task.cancelJob?.();
}
