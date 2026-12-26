import { repairStoryArt } from "./secondlook-art.js";
import { storyCode, storyPrompt, writeStory } from "./board/secondlook.js";
import { isCoachStyle, coachPrompt, writeCoachBoard } from "./board/coach.js";
import { stickPrompt, writeStickBoard } from "./board/stickstory.js";
import { whatIfPrompt, writeWhatIf } from "./board/whatif.js";
import { ifYouPrompt, writeIfYou } from "./board/ifyou.js";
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
import { animePrompt, parseAnimeBoard, paragraphs as animeParagraphs } from "./board/anime.js";
import { isTopicRequest, validateTopic, writeTopicNarration } from "./topic-narration.js";
import { gymPrompt, parseGymBoard, sourceLines as gymParagraphs } from "./board/chalkgym.js";
import { approvals, matchRule, rulePrompt } from "./motion-lab/rules.js";
import { mergeShotRepairs, readBoardJSON } from "./board/artwork-repair.js";
import { inspectScene } from "./motion-lab/moments.js";
import { jobDir } from "./workspace.js";
import { artworkCheckpoint, savedSelection, artworkCatalog, pendingCandidates, checkShot, checkNewArtwork, planArtwork, rememberSelection, qualifyGenerated, observeArtwork, moveItem, shotArtwork } from "./artwork-review.js";
import { animeMoves, ensureAnimeMove, publishLabMove, scopeDraftRequests } from "./anime-moves.js";
import { isFitness, fitnessPrompt, parseFitnessAnswer } from "./fitness-writer.js";
import { requestStyle } from "./styles.js";
import { agentGuide } from "./guide.js";
import { RENDERS, MAX_PARALLEL_TASKS } from "./config.js";
import { screenshotPath } from "./screenshots.js";
import { normalize } from "./params.js";
import { jobs, enqueue, cancel } from "./queue.js";
import { RENDER_META, toRecycleBin } from "./renders.js";
import { lintScene } from "./lint.js";
import { splitText } from "./pipeline/segments.js";
import { throwIfStopped } from "./operation.js";
import { plotNote, generatePlot, ensurePlot } from "./plot.js";
import { isGainScan } from "./gainscan-looks.js";
import { TABLE_READS, aimNote, tableRead } from "./table-read.js";
import { learnLessons, readLessons } from "./lessons.js";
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

export function writePrompt(params, locked = false) {
  const style = requestStyle(params.theme, params.niche);
  if (isTopicRequest(params)) validateTopic(params);
  if (isFitness(params)) {
    const context = [FACTS_RULE, params.idea, params.plotMode === "off" ? "" : plotNote(params.plot)].filter(Boolean).join("\n\n");
    return fitnessPrompt(params, agentGuide(params.theme, params.niche), context);
  }
  if (style.id === "secondlook") return storyPrompt(params);
  if (isCoachStyle(style.id)) return coachPrompt(params);
  if (style.id === "stickstory") return stickPrompt(params);
  if (style.id === "whatif") return whatIfPrompt(params);
  if (style.id === "ifyou") return ifYouPrompt(params);
  if (style.id === "chronicle") return chroniclePrompt(params);
  if (isGainScan(style.id)) return gainscanPrompt(params);
  return style.id === "anime" ? animePrompt({ ...params, keepBeats: locked }) : gymPrompt(params);
}

// Automatic shot planning needs the finished voiceover, even in the multilingual entry point.
export async function planBeforeWriting(params, task) {
  if (params.theme === "secondlook") { storyPrompt(params); return params; }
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
  if (params.theme === "secondlook") return writeStory(params, task, onStage);
  const fitness = isFitness(params);
  if (!isTopicRequest(params)) return writeStoryboard(params, task, onStage, /\n\s*\n/.test(params.text));
  let narrationCost = 0, priced = true;
  const checkpoint = !fitness && artworkCheckpoint("narration", [...(params.theme==="whatif"?["acting-2"]:[]), params.theme, params.niche, params.text, params.idea, params.animeCharacter,
    params.sourceLanguage, params.rate, params.plotMode, params.plot, params.format, params.gymAnatomy,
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
  const approved = await ensurePlot({ ...params, plot: prior?.plot ?? params.plot, ...narration, artTopic:params.text, fromTopic: false, gymFromTopic: false, animeTopic: false }, task);
  throwIfStopped(task);
  task.plot = approved.plot;
  if (checkpoint) checkpoint.save({ narration, plot: approved.plot });
  const result = await writeStoryboard(approved, task, message => onStage?.("Storyboard · " + message), true);
  return { ...result, plot: approved.plot, sourceLanguage: approved.sourceLanguage,
    cost: priced && Number.isFinite(result.cost) ? narrationCost + result.cost : undefined };
}

async function writeStoryboard(params, task, onStage, locked) {
  if (isFitness(params)) {
    const reply = await askClaude(writePrompt(params), task, onStage);
    return { ...parseFitnessAnswer(reply.text, params.text), model: reply.model, cost: reply.cost };
  }
  if (isCoachStyle(params.theme)) return writeCoachBoard(params, task, onStage);
  if (params.theme === "stickstory") return writeStickBoard(params, task, onStage);
  if (params.theme === "whatif") return writeWhatIf(params, task, onStage);
  if (params.theme === "ifyou") return writeIfYou(params, task, onStage);
  if (params.theme === "chronicle") return writeChronicleBoard(params, task, onStage);
  if (isGainScan(params.theme)) return writeGainScanBoard(params, task, onStage);
  return writeStyleBoard(params, task, onStage, { locked });
}

// Both Studio and Motion Lab call this selector. Draft rules are an explicit Lab input.
export async function writeStyleBoard(
  params,
  task,
  onStage,
  { draftRule, audition = false, locked = false, failedJob, previousCode } = {}
) {
  const gym = params.theme === "chalkgym";
  const parse = gym ? parseGymBoard : parseAnimeBoard;
  const boardParams = { ...params, keepBeats: locked };
  const rules = approvals(params);
  if (draftRule) rules.unshift(draftRule);
  const draftId = audition && draftRule ? (gym ? draftRule.shot.exercise : draftRule.shot.asset) : undefined;
  const lines = gym ? gymParagraphs(boardParams) : animeParagraphs(params.text, locked);
  const selected = lines.map((line) => matchRule(rules, line));
  const character = gym ? "coach" : params.animeCharacter || "ren";
  const stage = audition ? true : "pending";
  onStage?.("Claude · inspecting the artwork library");
  const catalog = await artworkCatalog(params, task, draftId);
  const candidates = audition ? [] : pendingCandidates(params, lines, catalog);
  for (const c of candidates) catalog["asset:" + c.id] = {
    kind: c.move.kind ?? "movement", hash: c.hash, ...c.observation, staged: true
  };
  const examples = selected.map((r) => (r ? { phrase: r.phrase, shot: r.shot, when: r.when } : null));
  onStage?.("Claude · matching artwork to narration");
  const plans = await planArtwork(params, lines, catalog, examples, task);
  const priorReceipt = previousCode && savedSelection({ theme: params.theme, anime: gym ? undefined : { character: { id: character } }, code: previousCode, text: params.text });
  const failure = failedJob?.artworkIssue;
  const previousShots = previousCode && inspectScene(previousCode, params.theme).shots;
  const checkpoint = !audition && artworkCheckpoint("storyboards", [params.theme, character, lines, params.artTopic, params.idea,
    params.plot, params.format, params.gymAnatomy, params.extra, params.part, params.script, rules,
    Object.entries(catalog).filter(([key]) => !key.startsWith("asset:")).map(([key, value]) => [key, value.hash])]);
  const saved = checkpoint && checkpoint.read();
  const failedIndices = new Set((failure?.issues ?? saved?.issues ?? []).map(issue => issue.index));
  const priorPlan = failedJob ? priorReceipt?.decisions : saved?.decisions;
  // Preserve a passing selection only while its approved artwork is still the same version.
  if (priorPlan?.length === lines.length) priorPlan.forEach((plan, i) => {
    if (!failedIndices.has(i) && lines[i].includes(plan.quote) && plan.chosen.every((key, j) => catalog[key] && (catalog[key].hash ?? null) === plan.hashes[j]))
      plans[i] = { ...plan, allowed: [...new Set([...plan.allowed, ...plan.chosen])] };
  });
  const usableRules = rules.filter(
    (rule) =>
      lines.some((_, i) => {
        try {
          checkShot(params.theme, rule.shot, plans[i], catalog, params.gymAnatomy !== "off");
          return true;
        } catch {
          return false;
        }
      })
  );
  const keys = new Set(plans.flatMap((p) => p.allowed));
  const choices = Object.entries(catalog).filter(([id]) => keys.has(id));
  const options = { ...boardParams, artworkChoices: choices };
  const brief = gym ? gymPrompt(options, usableRules) : animePrompt(options, usableRules);
  const request =
    brief + aimNote(params.theme) +
    "\nCodex matched these passages to verified artwork. For each passage use only its allowed assets. Request new artwork only where newArt is true, or when explicitly repairing a rejected render for that passage. Key prefixes describe catalog types, omit them in shot fields. If a precise muscle label or visible marking is required and the movement cannot render it, request a static targeted illustration. Never put stage directions in display text. Use one request ID for shared missing evidence across passages. Keep each asset description under 900 characters. A readable sign belongs on its named object. A camera preference is optional unless the spoken line depends on it. Passage requirements in order: " +
    JSON.stringify(plans);
  let board = failedJob && previousShots?.length === lines.length
    ? { scenes: priorReceipt?.scenes ?? previousShots, assets: [] } : saved?.board;
  let issues = failedJob ? failure?.issues : saved?.issues;
  let useSaved = !!board && !issues?.length;
  const skippedRules = new Set([...(saved?.skippedRules ?? []), ...(issues ?? []).map(issue => issue.index)]);
  if (failedJob && board && issues?.length && checkpoint)
    checkpoint.save({board, issues, decisions:priorPlan, skippedRules:[...skippedRules]});
  let feedback = "", cost, model;
  // A table read checks the planned scenes before anything is drawn. Its rounds do not use up the repair attempts.
  // A repair after a rejected render rereads only the passages being repaired: the others passed the frame check.
  let limit = 3, reads = 0, fallback = null, redrawn = false, ruleTries = 0;
  const readScenes = new Map(), sceneKey = (shot) => JSON.stringify(shot);
  for (let attempt = 0; attempt < limit; attempt++) {
    throwIfStopped(task);
    const exact = lines.map((line, i) => skippedRules.has(i) ? undefined : matchRule(usableRules, line));
    let answer, candidate;
    try {
      if (board && issues?.length) {
        const indices = [...new Set(issues.map(issue => issue.index))];
        const prompt = request + "\nReturn a patch for the existing board as JSON {replacements:[{index,scene}],assets:[...]}. " +
          "Return exactly one complete scene for each of these zero-based indices, even if scenes share an asset: " + JSON.stringify(indices) + ". " +
          "Keep the entire spoken text. Reuse a fitting drawing for a crop, timing or playback change. For a replacement drawing, give its revised design a fresh ID. " +
          "Preserve continuity with adjacent shots. Current scenes and asset requests: " + JSON.stringify(board) +
          "\nFailed placements: " + JSON.stringify(issues) + feedback;
        const reply = await askClaude(prompt, task, onStage);
        answer = reply.text; model = reply.model;
        if (Number.isFinite(reply.cost)) cost = (cost ?? 0) + reply.cost;
        candidate = mergeShotRepairs(board, readBoardJSON(answer), issues, params.theme);
      } else if (useSaved) {
        candidate = board;
        useSaved = false;
        model = "Saved storyboard";
      } else if (!attempt && exact.every(Boolean)) {
        candidate = { scenes: exact.map(r => r.shot) };
        model = draftRule ? "Motion Lab audition rules" : "Approved Motion Lab rules";
        cost = 0;
      } else {
        const reply = await askClaude(request + feedback, task, onStage);
        answer = reply.text; model = reply.model;
        if (Number.isFinite(reply.cost)) cost = (cost ?? 0) + reply.cost;
        candidate = readBoardJSON(answer);
      }
      const field = gym ? "exercise" : "asset";
      const stagedChoices = candidates.filter(c => candidate.scenes?.some((row, i) =>
        row?.[field] === c.id && plans[i]?.allowed.includes("asset:" + c.id)));
      if (stagedChoices.length) {
        const assets = [...(candidate.assets ?? [])];
        for (const {id, move} of stagedChoices) if (!assets.some(a => a.id === id))
          assets.push({id, description: move.description, kind: move.kind ?? "movement"});
        candidate = { ...candidate, assets };
      }
      const published = animeMoves(character, params.theme);
      const showDrawing = (move, index) => {
        if (!move || !Number.isInteger(index) || index < 0) return;
        const base = gym ? "chalkgym" : "anime/" + encodeURIComponent(character);
        task.artworkPreview = {
          url: "/motion-lab/public/" + base + "/" + move.file, frames: move.frames, size: move.size,
          line: lines[index], shot: index + 1, total: lines.length,
        };
      };
      // A restarted or repeated board can refer to an asset already promoted by this writer.
      if (Array.isArray(candidate.assets)) candidate = { ...candidate, assets: candidate.assets.filter(a =>
        !published[a.id] || published[a.id].description !== a.description || (published[a.id].kind ?? "movement") !== (a.kind ?? "movement")) };
      const scoped = scopeDraftRequests(JSON.stringify(candidate), animeMoves(character, params.theme, stage), params.theme);
      const result = parse(scoped, boardParams, usableRules, draftId, skippedRules);
      candidate = readBoardJSON(scoped);
      const facts = { ...catalog }, files = new Map(), pending = [];
      const firstExisting = result.shots.findIndex(shot => published[gym ? shot.exercise : shot.asset]);
      if (firstExisting >= 0) {
        const shot = result.shots[firstExisting];
        showDrawing(published[gym ? shot.exercise : shot.asset], firstExisting);
      }
      const newKeys = new Set(result.assets.map(a => "asset:" + a.id));
      const unmet = [];
      for (const [i, shot] of result.shots.entries()) {
        try {
          if (!issues?.some(issue => issue.index === i) && !failedIndices.has(i))
            checkNewArtwork(params.theme, shot, new Set([...newKeys].filter(key => !catalog[key]?.staged || !plans[i].allowed.includes(key))), plans[i]);
          if (!shotArtwork(params.theme, shot).some(k => newKeys.has(k)))
            checkShot(params.theme, shot, plans[i], facts, params.gymAnatomy !== "off");
        } catch (e) { unmet.push({ index: i, quote: plans[i].quote, reason: e.message }); }
      }
      // With every turn spent, a board that renders and only breaks a selection rule (artwork the plan did not list, a
      // muscle it did not name) goes ahead with the objection, as a doubted drawing does, and the frame review of the
      // finished video decides. A reel was lost after twenty minutes over a muscle the map has no name for (2026-12-08).
      const lastRuleTurn = attempt >= limit - 1 && ruleTries >= 2 && !fallback;
      const ruleDoubts = new Map(lastRuleTurn ? unmet.map(row => [row.index, row.reason]) : []);
      if (unmet.length && !lastRuleTurn) throw Object.assign(Error(unmet[0].reason), { issues: unmet });
      if (checkpoint) checkpoint.save({ board: candidate, skippedRules: [...skippedRules] });
      if (!audition && reads < TABLE_READS && !/Motion Lab/.test(model ?? "")) {
        const unread = result.shots.flatMap((shot, i) =>
          (failedJob && !failedIndices.has(i)) || readScenes.get(i) === sceneKey(shot) ? [] : [i]);
        if (unread.length) {
          reads++;
          onStage?.("Claude · table read: checking the plan before drawing");
          const doubts = await tableRead({ style: params.theme, topic: params.artTopic, direction: params.idea, brief, lines, plans,
            shots: result.shots, assets: result.assets, catalog, indices: unread }, task);
          for (const i of unread) readScenes.set(i, sceneKey(result.shots[i]));
          if (doubts.length) {
            limit++;
            fallback = candidate;
            task.log?.push("Table read · fixing before drawing: " + doubts.map(d => "passage " + (d.index + 1) + ": " + d.reason.replace(/^Table read: /, "")).join(" | "));
            // When the table read finds that no existing artwork can show a passage, its plan may now ask for a new drawing;
            // otherwise the writer is caught between "draw a new one" and the plan's "reuse a verified candidate" (2026-12-07).
            for (const d of doubts) if (d.newDrawing && plans[d.index]) {
              plans[d.index].newArt = true;
              plans[d.index].gap = d.reason.replace(/^Table read: /, "");
            }
            const rejected = new Map((failure?.issues ?? []).map(issue => [issue.index, issue.reason]));
            throw Object.assign(Error(doubts[0].reason), { tableRead: true, issues: doubts.map(d => rejected.has(d.index)
              ? { ...d, reason: d.reason + " The finished video was rejected for: " + rejected.get(d.index) } : d) });
          }
        }
      }
      for (const asset of result.assets) {
        const key = "asset:" + asset.id;
        const uses = result.shots.flatMap((shot, i) => shotArtwork(params.theme, shot).includes(key) ? [i] : []);
        const previous = issues?.find(issue => uses.includes(issue.index));
        const referenceKey = previous?.key ?? uses.flatMap(i => plans[i].references ?? [])[0];
        const previousId = referenceKey?.replace(/^asset:/, "");
        const earlier = previousId && (animeMoves(character, params.theme, stage)[previousId] ?? published[previousId]);
        const frameSheet = previous && failedJob && path.join(jobDir(failedJob.id), "artwork-frames", (previous.index + 1) + ".jpg");
        const context = { topic: params.artTopic, direction: params.idea,
          priorImage: frameSheet && fs.existsSync(frameSheet) ? frameSheet : earlier && moveItem(params, previousId, earlier).file,
          passages: uses.map(i => ({ text: lines[i], need: plans[i].need, gap: plans[i].gap,
            cue: plans[i].cues, correction: issues?.find(issue => issue.index === i)?.reason })) };
        try {
          await ensureAnimeMove(character, asset, task, onStage, undefined, params.theme, stage, context);
          const move = animeMoves(character, params.theme, stage)[asset.id];
          showDrawing(move, uses[0]);
          const item = moveItem(params, asset.id, move);
          const [record] = await observeArtwork([item], task);
          facts[key] = { kind: record.kind, hash: record.hash, ...record.observation, studies: record.studies };
          files.set(key, item.file);
          pending.push([asset.id, move.file]);
        } catch (e) {
          throwIfStopped(task);
          throw Object.assign(e, { drawn: true, issues: uses.map(index => ({ index, key, quote: plans[index].quote, reason: e.message })) });
        }
      }
      const placements = result.shots.flatMap((shot, i) =>
        shotArtwork(params.theme, shot).filter(key => newKeys.has(key)).map(key => ({
          shotIndex: i, key, shot, text: lines[i], plan: plans[i], observed: facts[key], file: files.get(key)
        }))
      );
      // With the repairs spent, a drawing its check still doubts stays in the reel with the objection, and the frame
      // review of the finished video decides. One unconvincing drawing no longer costs the other shots: two reels were
      // thrown away after 20 and 25 minutes with every other passage passing (anime, 2026-12-07).
      const lastTurn = attempt >= limit - 1 && redrawn && !fallback;
      const checks = placements.length ? await qualifyGenerated(placements, task, undefined, { advise: lastTurn })
        .catch(e => { throw Object.assign(e, { drawn: true, placement: true }); }) : [];
      const doubts = new Map();
      checks.forEach((check, k) => { if (check.verdict !== "pass" && !doubts.has(placements[k].shotIndex)) doubts.set(placements[k].shotIndex, check.reason); });
      if (doubts.size) task.log?.push("Artwork selection · no repairs left; the reel goes ahead and the frame review decides: " +
        [...doubts].map(([i, reason]) => "passage " + (i + 1) + ": " + reason).join(" | "));
      const decisions = result.shots.map((shot, i) => {
        const plan = plans[i],
          index = placements.findIndex((p) => p.shotIndex === i);
        const allowed = [...plan.allowed],
          verified = { ...facts };
        if (index >= 0) {
          const { key } = placements[index];
          allowed.push(key);
          verified[key] = { ...facts[key], marks: [...new Set([...facts[key].marks, ...(checks[index].verdict === "pass" ? checks[index].marks : [])])] };
        }
        let chosen;
        try { chosen = checkShot(params.theme, shot, { ...plan, allowed }, verified, params.gymAnatomy !== "off"); }
        catch (e) {
          chosen = shotArtwork(params.theme, shot);
          if (!lastRuleTurn || !chosen.every(key => verified[key])) throw Object.assign(e, { issues: [{index:i, key:placements[index]?.key, quote:plan.quote, reason:e.message}] });
          ruleDoubts.set(i, e.message);
        }
        // An earlier doubt stays with the passage only while the doubted drawing is still the one it shows.
        const kept = plan.doubt && plan.chosen?.length === chosen.length && chosen.every((key, j) => key === plan.chosen[j]);
        return {
          ...plan,
          chosen,
          hashes: chosen.map((k) => verified[k].hash ?? null),
          observedMarks: chosen.map((k) => verified[k].marks),
          revision: !skippedRules.has(i) ? (exact[i]?.revision ?? candidate.scenes[i].variantId) : undefined,
          doubt: doubts.get(i) ?? ruleDoubts.get(i) ?? (kept ? plan.doubt : undefined)
        };
      });
      for (const [i, reason] of ruleDoubts) recordCheck(task, "storyboard", "note", { attempt: attempt + 1, cause: "rules", passage: i + 1, reason });
      if (ruleDoubts.size) task.log?.push("Artwork selection · no turns left; the reel goes ahead and the frame review decides: " +
        [...ruleDoubts].map(([i, reason]) => "passage " + (i + 1) + ": " + reason).join(" | "));
      throwIfStopped(task);
      if (!audition) for (const [id, file] of pending) publishLabMove(character, params.theme, id, file, stage);
      if (!audition) {
        result.code = rememberSelection(params, result, decisions, candidate.scenes);
        checkpoint.save({ board: candidate, decisions, skippedRules: [...skippedRules] });
      }
      recordCheck(task, "storyboard", "pass", { attempt: attempt + 1, model });
      return { ...result, artwork: decisions, model, cost };
    } catch (error) {
      throwIfStopped(task);
      // What stopped this attempt: the table read, a drawing or its placement check, or a storyboard rule.
      const check = { attempt: attempt + 1, reason: error.message, passage: Number.isInteger(error.issues?.[0]?.index) ? error.issues[0].index + 1 : undefined,
        cause: error.tableRead ? "table read" : error.placement ? "placement" : error.drawn ? "drawing" : "rules" };
      if (error.issues?.length && candidate) {
        board = candidate;
        issues = error.issues;
        for (const issue of issues) skippedRules.add(issue.index);
        if (checkpoint) checkpoint.save({ board, issues, skippedRules: [...skippedRules] });
      }
      task.log?.push("Artwork selection · " + error.message);
      // A fix the table read asked for must never cost a plan that already passed every check: when the repairs run
      // out, the reel goes ahead with that plan and the final frame check decides.
      if (attempt >= limit - 1 && fallback) {
        task.log?.push("Table read · its fixes could not be applied; continuing with the plan that passed every check.");
        recordCheck(task, "storyboard", "retry", check);
        board = fallback; issues = undefined; useSaved = true; reads = TABLE_READS; fallback = null; limit++;
        continue;
      }
      // A drawing that failed its check is the costliest failure; the plan always gets one turn to work around it.
      if (attempt >= limit - 1 && error.drawn && !redrawn) { redrawn = true; limit++; }
      // A plan that only breaks a storyboard rule costs one text answer to fix, far less than losing the reel.
      else if (attempt >= limit - 1 && !error.drawn && !error.tableRead && ruleTries < 2) { ruleTries++; limit++; }
      recordCheck(task, "storyboard", attempt >= limit - 1 ? "fail" : "retry", check);
      if (attempt >= limit - 1) throw error;
      feedback = "\nCorrect this attempt: " + error.message;
      // The generator has had its tries at this design: the same subject under a new ID repeats the loss (three barbell
      // squats in a row, fifteen drawings, anime 2026-12-07).
      if (error.drawn && !error.placement) feedback += "\nThe image generator could not draw this after several tries. Do not request the same subject again under a new ID. " +
        "Show these passages with artwork that already exists and on-screen labels, or request a simpler drawing without the part that failed.";
      if (!issues?.length && answer) feedback += "\nPrevious board: " + answer.slice(0, 11000);
      if (!issues?.length) exact.forEach((rule, i) => { if (rule) skippedRules.add(i); });
    }
  }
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
  task.previewContext = { theme: params.theme, cast: params.animeCharacter, text: String(params.text).slice(0, 200) };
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
    if (!write && !String(params.code || "").trim()) throw new Error("Нет кода сцены — вставьте его в шаг 3 или нажмите «Написать через ИИ»");
    return write ? writePrompt(params) : "";
  });
  task.previewContext = { theme: params.theme, cast: params.animeCharacter, text: String(params.text).slice(0, 200) };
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
  // правка до сборки: замечания проверки кода известны без рендера — Claude правит их сразу, и сборок (самое долгое) меньше
  if (params.theme !== "secondlook" && params.theme !== "stickstory" && params.theme !== "whatif" && params.theme !== "ifyou" && params.theme !== "chronicle" && !isGainScan(params.theme) && !isCoachStyle(params.theme) && !archived && !prev && code && !params.outputLanguage && !isFitness(params)) {
    try {
      const pre0 = fixable(lintScene(code, splitText(text, true).length, params.theme, params.niche || "", text, params.langTarget || ""));
      if (pre0.length) {
        const { r, code: fixed } = await askFix({ ...params, text, code, round: 0, warnings: pre0, before: true },
          (s) => (task.stage = `${pre}Правка до сборки: ${s}`), "Правка до сборки");
        if (fixed.trim().length > 50) {
          code = fixed;
          Object.assign(task, { code, model: r.model });
          task.log.push(`${pre}Правка до сборки: замечаний проверки кода ${pre0.length} (${r.model}${r.cost != null ? `, $${r.cost.toFixed(2)}` : ""})`);
        }
      }
    } catch (e) {
      throwIfStopped(task);
      task.log.push(`${pre}Правка до сборки не удалась — собираю как есть: ${String(e.message).slice(0, 200)}`);
    }
  }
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
    if (isCoachStyle(params.theme) || params.theme === "stickstory" || params.theme === "whatif" || params.theme === "ifyou" || params.theme === "chronicle" || isGainScan(params.theme)) break;
    if (params.theme === "secondlook") {
      if (!job.storyIssue) break;
      recordCheck(task, "repair", "retry", { attempt: round, reason: job.storyIssue.reason });
      const shots = inspectScene(code, params.theme).shots;
      try { code = storyCode(await repairStoryArt(shots, job.storyIssue, task, stage => task.stage=pre+stage)); }
      catch (e) {
        throwIfStopped(task);
        if (!good) throw e;
        task.log.push("Kept the best render after an unsuccessful revision: " + e.message);
        recordCheck(task, "repair", "fail", { attempt: round, reason: e.message });
        break;
      }
      task.log.push("Second Look · revised " + job.storyIssue.view + ": " + job.storyIssue.reason);
      job = await render("Rendering revised story artwork");
      rounds = round;
      keep(job);
      continue;
    }
    // Translated editions keep the source design. Style suggestions remain visible
    // for review; only an actual render error can trigger a localized code repair.
    if (params.outputLanguage && job.status === "done") break;
    const notes = job.status === "done" ? [...fixable(job.warnings), ...(round === 1 ? extraNotes : [])] : [];
    // кнопка «Исправить» нажата вручную — первая правка и без замечаний (по контактному листу)
    if (job.status === "done" && !notes.length && !job.artworkIssue && !(prev && round === 1)) break;
    if (job.status === "error" && envError(job.error)) {
      if (good) break;
      throw new Error("Сборка не удалась не из-за кода — правка через ИИ тут не поможет:\n" + String(job.error).slice(0, 1500));
    }
    task.round = rounds = round;
    const artworkIssue = job.artworkIssue ?? (job.status === "done" && !extraNotes.length && job.motionIssue);
    if (artworkIssue) {
      // A rejection that cost a render becomes a rule the next reel of this style is planned around (prompts/lessons).
      if (job.review?.status === "flagged" && artworkIssue === job.artworkIssue && artworkIssue.issues?.length) {
        const shots = inspectScene(code, params.theme).shots;
        let brief = "";
        try { brief = params.theme === "chalkgym" ? gymPrompt({ ...params, text, gymFromTopic: false }) : params.theme === "anime" ? animePrompt({ ...params, text }) : ""; }
        catch { /* the rules are then learned without the style's brief */ }
        learnLessons(params.theme, artworkIssue.issues.map(issue => ({
          passage: job.segments?.[issue.index]?.text ?? issue.quote, scene: shots[issue.index], reason: issue.reason
        })), { brief }).then(rules => {
          if (!rules.length) return;
          task.log.push("Lessons · " + rules.join(" | "));
          // The script is locked for this reel's repairs, so a line no scene can show fails every round. When the cause
          // is the script, a retry writes a new one with the rule instead of reusing the saved script (seen 2026-12-07:
          // a partial rep scripted in a bench reel failed every repair).
          const scripted = readLessons(params.theme).some(r => r.stage === "narration" && rules.includes(r.rule));
          if (scripted && task.narrationCheckpoint) {
            task.narrationCheckpoint.clear();
            task.narrationCheckpoint = null;
            task.log.push("Lessons · the next attempt at this topic writes a new script");
          }
        },
          e => task.log.push("Lessons not saved: " + String(e.message).slice(0, 200)));
      }
      if (!artworkIssue.repairable) {
        if (!good) throw Error(job.error || artworkIssue.reason);
        task.log.push("Frame review · this scene has no storyboard to repair; kept the render as it is.");
        break;
      }
      recordCheck(task, "repair", "retry", { attempt: round, reason: artworkIssue.reason });
      try {
        const correction = await writeStyleBoard({...params, text, fromTopic:false, gymFromTopic:false, animeTopic:false},
          task, s => task.stage = pre + s, {locked:true, failedJob:{id:job.id, artworkIssue}, previousCode:code});
        code = correction.code;
        Object.assign(task, {code, model:correction.model});
      } catch (e) {
        throwIfStopped(task);
        if (!good) throw e;
        task.log.push("Kept the best render after an unsuccessful revision: " + e.message);
        recordCheck(task, "repair", "fail", { attempt: round, reason: e.message });
        break;
      }
      task.log.push("Re-selected artwork after frame review: "+artworkIssue.reason);
      job=await render("Rendering corrected artwork");
      keep(job);
      continue;
    }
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
