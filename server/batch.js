// Ролик целиком: сценарий (.txt) + своя озвучка (mp3 + тайминги lumean) → готовый ролик без участия человека.
//   1. сценарий делится на части ~2 мин по таймингам абзацев (splitScript);
//   2. Claude пишет код всех частей подряд (часть N знает, какие фоны уже заняты);
//   3. стикманам нужны новые картинки — один общий список шотов, пакет ждёт, пока их положат в папки;
//   4. каждая часть: сборка + до 2 правок (polish в writer.js);
//   5. склейка частей с укороченными паузами на стыках (runMontage) → готовый ролик.
// Состояние пакета — .cache/batches/<id>.json после каждого шага: после перезапуска сервера пакет продолжается с того же места.
import fs from "fs";
import path from "path";
import { isArchivedStyle, requestStyle } from "./styles.js";
import { RENDERS, VOICE_UPLOADS } from "./config.js";
import { stripComments, sleep } from "./util.js";
import { readTimingWords, alignParagraphs } from "./voicefile.js";
import { stripMarks } from "./bilingual.js";
import { askClaude, parseAnswer, killTree, spent } from "./claude.js";
import { writes, newTask, runTask, storyboardOf, polish, doneStage, writeScene } from "./writer.js";
import { mergeShots } from "./lint.js";
import { tacticalLook } from "./lint/tactical.js";
import { montages, runMontage, cancelMontage } from "./montage.js";
import { jobs, cancel } from "./queue.js";
import { throwIfStopped } from "./operation.js";
import { ensurePlot } from "./plot.js";
import { HEADING_SECONDS, loadBatch, savedBatches, hideBatch, saveBatch as save, partRenderParams } from "./batch-state.js";
export { BATCHES, HEADING_SECONDS } from "./batch-state.js";

export const PART_SECONDS = 120; // целевая длина части
export const PART_SOFT_MAX = 150; // абзац, с которым часть стала бы длиннее, начинает новую часть
export const PART_MAX = 180; // хвост присоединяется к последней части, только если она не станет длиннее

// частей пишется одновременно: написание (минуты на часть) — самое долгое в пакете
const WRITERS = 2;

/**
 * Заголовок раздела: одна строка до 10 слов без точки в конце, ЗАГЛАВНЫМИ («FIRE THAT NEVER GETS A NIGHT OFF»)
 * или с «#» в начале. Возвращает текст заголовка (без «#») или "".
 */
export function headingOf(p) {
  p = String(p).trim();
  if (/\n/.test(p)) return "";
  const md = p.match(/^#{1,3}\s+(.+)$/);
  const t = md ? md[1].trim() : p;
  if (!t || t.split(/\s+/).length > 10 || /[.!?…,;:]$/.test(t)) return "";
  if (md) return t;
  const letters = t.replace(/[^A-Za-zА-Яа-яЁё]/g, "");
  return letters.length >= 3 && letters === letters.toUpperCase() ? t : "";
}

/** Сценарий → абзацы (через пустую строку). Строка «TITLE: …» / «НАЗВАНИЕ: …» — название ролика, не озвучивается — выбрасывается. */
export function scriptParas(script) {
  return String(script).replace(/^﻿/, "").replace(/\r/g, "").replace(/^[ \t]*(TITLE|НАЗВАНИЕ)[ \t]*:.*$/gim, "")
    .split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/**
 * Сценарий → части ~2 мин строго по границам абзацев (абзацы — через пустую строку, как в сценарии; абзац не режется).
 * Заголовок раздела всегда начинает новую часть и становится заголовком её заставки (heading), в текст части не идёт.
 * Внутри раздела новая часть начинается перед абзацем, когда текущая уже набрала target, или когда с этим абзацем
 * она стала бы длиннее softMax (2.5 мин); другая неозвученная строка — место разреза уже с 60% target.
 * Короткий хвост (< 40% target) не отделяется, если последняя часть с ним не длиннее max (3 мин).
 * Длиннее 3 мин часть бывает, только если в ней один очень длинный абзац.
 */
export function splitScript(script, words, target = PART_SECONDS, softMax = PART_SOFT_MAX, max = PART_MAX) {
  const paras = scriptParas(script);
  if (!paras.length) throw new Error("Сценарий пустой");
  const heads = paras.map(headingOf);
  const al = alignParagraphs(paras.map(stripMarks), words); // «Урок»: метки {ar: …} в озвучке — просто слова
  // время части — по абзацам текста; заголовок (даже если диктор его прочёл) в часть не входит
  const isText = (i) => !heads[i] && !al[i].skipped;
  const voiced = al.map((a, i) => (isText(i) ? i : -1)).filter((i) => i >= 0);
  if (!voiced.length) throw new Error("В сценарии нет озвученных абзацев");
  const lastEnd = al[voiced[voiced.length - 1]].end;
  const startOf = (i) => { const v = voiced.find((j) => j >= i); return v === undefined ? lastEnd : al[v].start; };
  const groups = [];
  let cur = [], curStart = null;
  paras.forEach((p, i) => {
    const a = al[i];
    if (heads[i] && curStart !== null) { groups.push(cur); cur = []; curStart = null; } // новый раздел — новая часть
    else if (cur.length && curStart !== null) {
      const len = startOf(i) - curStart, rest = lastEnd - startOf(i);
      const withIt = a.skipped ? len : a.end - curStart; // длина части, если добавить этот абзац
      const full = len >= target * (a.skipped ? 0.6 : 1) || withIt > softMax;
      // короткий хвост остаётся в этой части, если с ним она не длиннее max
      const tailFits = rest < target * 0.4 && lastEnd - curStart <= max;
      if (full && !tailFits) { groups.push(cur); cur = []; curStart = null; }
    }
    cur.push(i);
    if (curStart === null && isText(i)) curStart = a.start;
  });
  if (cur.length) groups.push(cur);
  // часть без единого озвученного абзаца (заголовок в самом конце, два заголовка подряд) — не часть
  const real = groups.filter((g) => g.some(isText));
  return real.map((g, k) => {
    const v = g.filter(isText);
    const start = al[v[0]].start, end = al[v[v.length - 1]].end;
    // заголовок части — последний перед её первым абзацем (у продолжения длинного раздела заголовка нет)
    const lead = g.slice(0, g.findIndex(isText)).filter((i) => heads[i]);
    const heading = lead.length ? heads[lead[lead.length - 1]] : "";
    return { index: k + 1, total: real.length, heading, text: g.filter((i) => !heads[i]).map((i) => paras[i]).join("\n\n"),
      start: +start.toFixed(2), end: +end.toFixed(2), seconds: +(end - start).toFixed(1) };
  });
}

/** Фоны (<Backdrop name>) по сценам части — по одному на сцену, «» где своего фона нет. */
export const backdropSeq = (code) =>
  stripComments(String(code || "")).split(/<Shot\b/).slice(1).map((s) => (s.match(/<Backdrop\b[^>]*?name="([^"]+)"/) || [])[1] || "");

/** Какие фоны уже заняты частями до этой: { count: Map имя→раз, last: фон последней сцены }. */
function usedBefore(parts, upto) {
  const count = new Map();
  let last = "";
  for (const p of parts.slice(0, upto)) for (const b of backdropSeq(p.code)) { if (b) count.set(b, (count.get(b) || 0) + 1); last = b; }
  return { count, last };
}

/** Правило фонов для задания части: каждый фон ≤ 2 раз за ролик и не в соседних сценах. */
export function backdropRule(parts, i) {
  const { count, last } = usedBefore(parts, i);
  const list = [...count].map(([n, k]) => `${n} ×${k}${k >= 2 ? " (больше нельзя)" : " (можно ещё один раз)"}`);
  return "ФОНЫ ВО ВСЁМ РОЛИКЕ: каждый свой фон (<Backdrop name>) — не больше 2 раз за ВЕСЬ ролик (все части вместе) и никогда в двух сценах подряд." +
    (list.length ? ` В прошлых частях уже были: ${list.join(", ")}.` : "") +
    (last ? ` Прошлая часть закончилась фоном ${last} — первая сцена этой части на другом фоне.` : "") + askedBefore(parts, i);
}

/** Картинки, уже заказанные прошлыми частями (их ещё нет в папках): то же место или предмет — то же имя, без нового описания. */
function askedBefore(parts, i) {
  const a = mergeShots(parts.slice(0, i).map((p) => p.code));
  if (!a) return "";
  return "\nКАРТИНКИ, УЖЕ ЗАКАЗАННЫЕ ДЛЯ ПРОШЛЫХ ЧАСТЕЙ (их сгенерируют один раз на весь ролик):" +
    (a.bgNames.length ? ` фоны — ${a.bgNames.join(", ")};` : "") + (a.clipNames.length ? ` предметы и животные — ${a.clipNames.join(", ")};` : "") +
    " нужен такой же фон или предмет — бери ЭТО имя и НЕ описывай его заново в «ШОТЫ ДЛЯ ГЕНЕРАЦИИ»; новое имя — только для другого места или предмета.";
}

/** Нарушения правила фонов в части i с учётом прошлых частей → замечания для правки. */
export function backdropNotes(parts, i) {
  const { count, last } = usedBefore(parts, i);
  const notes = [];
  let prev = last;
  backdropSeq(parts[i].code).forEach((b, k) => {
    if (!b) { prev = ""; return; }
    const n = (count.get(b) || 0) + 1;
    count.set(b, n);
    if (n > 2) notes.push(`Фон ${b} в сцене ${k + 1} — уже ${n}-й раз за ролик (можно не больше 2): возьми другой фон.`);
    if (b === prev) notes.push(`Фон ${b} в сценах ${k ? `${k} и ${k + 1}` : "1 и в последней сцене прошлой части"} подряд — смени фон одной из них.`);
    prev = b;
  });
  return notes;
}

/** «Тактика»: вид уже написанных частей до i — основная подложка (чаще всех, кроме спутника) и цвет армии по флагу. */
function lookBefore(parts, i) {
  const looks = parts.slice(0, i).filter((p) => p.code).map((p) => tacticalLook(p.code));
  const count = new Map();
  for (const l of looks) for (const p of l.palettes) if (p !== "satellite") count.set(p, (count.get(p) || 0) + 1);
  const palette = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const sides = new Map();
  for (const l of looks) for (const [f, s] of l.sides) if (!sides.has(f)) sides.set(f, [...s][0]);
  return { palette, sides };
}

/** Правило единого вида для задания части i «Тактики»: ролик MacArthur из 9 частей вышел с тремя подложками и
 *  разными цветами одной страны — каждая часть писалась сама по себе. */
export function tacticalRule(parts, i) {
  const { palette, sides } = lookBefore(parts, i);
  return "ЕДИНЫЙ ВИД ВСЕГО РОЛИКА (все части — один ролик): " +
    (palette ? `подложка карт — palette="${palette}", как в прошлых частях (другую — только если местность другая: пустыня, зимний бой крупным планом); ` : "одна подложка карт (palette) на весь ролик — operational, если местность не пустыня; ") +
    (i > 0 ? "спутник (satellite) и политическую карту Atlas в этой части не ставь — они только в начале ролика; " : "") +
    (sides.size ? `цвета армий как в прошлых частях: ${[...sides].map(([f, s]) => `flag="${f}" — side="${s}"`).join(", ")}; ` : "") +
    "цвет армии (side) один на весь ролик — у фишек, областей (Territory), зон, стрелок и линий фронта; color вручную не пиши.";
}

/** Расхождения вида части i с прошлыми частями → замечания для правки. */
export function tacticalNotes(parts, i) {
  if (!i) return [];
  const { palette, sides } = lookBefore(parts, i);
  const me = tacticalLook(parts[i].code);
  const notes = [];
  const own = [...new Set(me.palettes.filter((p) => p !== "satellite"))];
  const pair = (a, b) => [a, b].every((p) => p === "operational" || p === "snow");
  const off = own.filter((p) => palette && p !== palette && !pair(p, palette));
  if (off.length) notes.push(`Подложка ${off.map((p) => `palette="${p}"`).join(", ")}, а в прошлых частях ролика — palette="${palette}": если место действия той же местности, верни "${palette}" (одна подложка на весь ролик); другую оставь, только если местность действительно другая (пустыня, зимний бой крупным планом).`);
  if (me.palettes.includes("satellite")) notes.push(`Спутник (palette="satellite") в части ${i + 1} — тёмный снимок посреди ролика выбивается: спутник только в начале ролика, здесь — palette="${palette || "operational"}".`);
  if (me.atlas) notes.push(`Политическая карта Atlas в части ${i + 1} — пёстрые страны посреди ролика: стороны покажи Territory с side, как в прошлых частях.`);
  const diff = [...me.sides].filter(([f, s]) => sides.has(f) && ![...s].every((x) => x === sides.get(f))).map(([f]) => `flag="${f}" — в прошлых частях side="${sides.get(f)}"`);
  if (diff.length) notes.push(`Цвет армии не тот, что в прошлых частях: ${diff.join("; ")} — поставь тот же side у фишек, областей, зон и стрелок этой армии.`);
  return notes;
}

// ───────── состояние пакета ─────────
export const batchView = (t) => ({
  id: t.id, kind: "batch", artworkPreview: t.artworkPreview, status: t.status, stage: t.stage, phase: t.phase, error: t.error, log: t.log, jobId: t.jobId,
  waiting: t.waiting, final: t.final, recovery: t.recovery, seconds: Math.round(((t.ended ?? Date.now()) - t.started) / 1000), theme: t.params?.theme,
  jobPct: t.jobId ? jobs.get(t.jobId)?.progress ?? null : null, montagePct: montages.get("b" + t.id)?.progress ?? null,
  parts: (t.parts || []).map((p) => ({ index: p.index, heading: p.heading || "", seconds: p.seconds, written: !!p.code, video: p.video || "", rounds: p.rounds ?? null, left: p.left ?? null, words: p.text.split(/\s+/).length })),
});

/** Незаконченные пакеты с диска (после перезапуска сервера) — окно предлагает их продолжить. */
export function listBatches() {
  return savedBatches().flatMap(({ id, state: b, error }) => {
    const live = writes.get(id);
    if (live?.status === "running") return [];
    if (!b) return [{ id, broken: true, error }];
    // done выставляется после сохранения: этап надёжнее сохранённого статуса.
    if (b.phase === "done" || live?.status === "done") return [];
    return [{ id, created: b.created, theme: b.params?.theme, niche: b.params?.niche, parts: b.parts.length,
      written: b.parts.filter((p) => p.code).length, built: b.parts.filter((p) => p.video).length,
      stage: live?.stage || b.stage, error: live?.error || b.error || "", recovery: b.recovery }];
  });
}

/** Убрать ролик из списков, сохранив JSON, резервную копию и собранные видео. */
export function deleteBatch(id) {
  if (!/^w[a-z0-9]+$/.test(String(id))) throw new Error("Неверный номер ролика");
  if (writes.get(id)?.status === "running") throw new Error("Этот ролик сейчас собирается — сначала остановите его");
  hideBatch(id);
  writes.delete(id);
}

/** Разбить без запуска — предпросмотр частей в окне. */
export function previewSplit(params, script) {
  const words = timingWords(params);
  return splitScript(script, words);
}

function timingWords(params) {
  requestStyle(params.theme, params.niche);
  if (params.voiceMode !== "file" || !params.voiceAudio || !params.voiceTiming)
    throw new Error("Нет озвучки всего ролика: загрузите её в шаге «Звук» («Своя озвучка») или выберите голос студии");
  const f = path.join(VOICE_UPLOADS, path.basename(params.voiceTiming));
  if (!fs.existsSync(f)) throw new Error("Файл таймингов не найден — загрузите его в шаге «Звук» ещё раз");
  return readTimingWords(f);
}

/** Новый пакет: params — поля окна (стиль, озвучка, музыка, формат…), script — текст сценария. */
export function startBatch(params, script) {
  params = { ...params, theme: requestStyle(params.theme, params.niche).id };
  let parts;
  const { task } = newTask("batch", () => { parts = splitScript(script, timingWords(params)); return ""; });
  const { text: _t, code: _c, ...rest } = params;
  Object.assign(task, { created: new Date().toISOString(), params: rest, parts, script: String(script), phase: "write" });
  try { save(task); } catch (e) { writes.delete(task.id); throw e; }
  return go(task);
}

const needsWriting = part => !part.code && !(part.video && fs.existsSync(path.join(RENDERS, part.video)));

/** Продолжить пакет с диска: написанные части не пишутся заново, собранные не собираются. */
export function resumeBatch(id) {
  const saved = loadBatch(id);
  if (saved.parts.some(needsWriting)) {
    requestStyle(saved.params.theme, saved.params.niche);
  }
  const { task } = newTask("batch", () => "");
  writes.delete(task.id);
  Object.assign(task, saved, { id: saved.id, status: "running", error: null, started: Date.now(), ended: undefined, log: saved.log || [] });
  task.recovery = saved.recovery;
  writes.set(task.id, task);
  task.log.push("Продолжение после перезапуска");
  if (saved.recovery) task.log.push(saved.recovery);
  return go(task);
}


function go(task) {
  const P = task.params, total = task.parts.length;
  task.cancelJob = () => { const j = jobs.get(task.jobId); if (j) cancel(j); cancelMontage(task.montage); };
  const step = (stage) => { task.stage = stage; save(task); };
  // расход Claude за этот запуск (и прошлые, если ролик продолжали после перезапуска) — в task.spentUsd
  const usd0 = spent.usd;
  const tally = () => { task.spentUsd = (task.spentUsd ?? 0) + spent.usd - usd0; };
  return runTask(task, async () => {
    try {
      if (P.plotMode === "auto" && !P.plot && task.parts.every(needsWriting)) {
        const planned = await ensurePlot({ ...P, text: task.script }, task);
        P.plot = planned.plot;
        save(task);
      }
      // 1. код частей, 2. картинки стикманов, 3. сборка и правки каждой части.
      // Кроме стикманов (им нужен общий список картинок до сборки): пока Claude пишет часть i + 1, студия собирает часть i —
      // написание (сеть) прячется за рендером (процессор). Пишущий цикл — со своим task-объектом для askClaude (свой процесс CLI).
      const overlap = P.theme !== "stickman";
      let failed = null, rendering = false;
      const check = () => { if (failed) throw failed; throwIfStopped(task); };
      const stop = (e) => {
        failed ??= e;
        task.failure = failed;
        killTree(task.child);
        task.cancelJob?.();
      };
      // части пишутся по WRITERS одновременно: у каждого пишущего свой процесс CLI (отмена убивает все)
      const writers = Array.from({ length: WRITERS }, () => ({ get cancelled() { return task.cancelled || !!failed; }, set artworkPreview(drawing) { task.artworkPreview = drawing; }, child: null }));
      const prevCancel = task.cancelJob;
      task.cancelJob = () => { prevCancel(); for (const w of writers) killTree(w.child); };
      // пока идёт сборка, строку состояния занимает она; ход написания — в журнал
      const wstep = (stage) => (overlap && rendering ? save(task) : step(stage));
      let next = 0;
      const writeOne = async (w) => {
        for (;;) {
          while (next < total && !needsWriting(task.parts[next])) next++; // каждую часть берёт один пишущий: next только растёт
          if (next >= total || w.cancelled) return;
          const i = next++, part = task.parts[i];
          if (!rendering) task.phase = "write";
          const extra = [P.theme === "stickman" ? backdropRule(task.parts, i) : P.theme === "tactical" ? tacticalRule(task.parts, i) : "",
            part.heading ? `Часть открывается заставкой студии с заголовком раздела «${part.heading}» (${HEADING_SECONDS} с) — сам заголовок в кадре не рисуй и TitleCard не ставь.` : ""].filter(Boolean).join("\n");
          // раскадровка ближайшей уже написанной части перед этой (соседняя может ещё писаться параллельно)
          const prevBoard = storyboardOf(task.parts.slice(0, i).reverse().find((p) => p.code)?.code ?? "");
          const wp = { ...P, text: part.text, voiceMode: "file", part: { index: i + 1, total }, extra, script: task.script, prevBoard };
          const owner = overlap || WRITERS > 1 ? w : task;
          const r = await writeScene(wp, owner, (st) => wstep(`Часть ${i + 1} из ${total}: ${st}`));
          check();
          if (owner !== task && owner.log?.length) task.log.push(...owner.log.splice(0).map((l) => `Часть ${i + 1}: ${l}`));
          Object.assign(part, { sceneText: r.text, code: r.code });
          task.log.push(`Часть ${i + 1}: код написан (${r.model}${r.cost != null ? `, $${r.cost.toFixed(2)}` : ""})`);
          wstep(`Часть ${i + 1} из ${total}: код готов`);
        }
      };
      const writeAll = async () => {
        await Promise.allSettled(writers.map((w) => writeOne(w).catch(stop)));
        check();
      };
      const renderAll = async () => {
        for (const [i, part] of task.parts.entries()) {
          check();
          if (part.video && fs.existsSync(path.join(RENDERS, part.video))) continue; // собрана до перезапуска
          // часть ещё пишется — ждём её код (пишущий цикл идёт параллельно)
          while (!part.code) {
            check();
            await sleep(1000);
          }
          check();
          task.phase = "render";
          rendering = true;
          // заставка части: заголовок раздела на 3.5 с; у первой части без заголовка — название из окна, как раньше
          // stockSeries — «Хроника»: части одного ролика не берут одни и те же стоковые кадры (server/stock.js)
          // chapter — «02 / 05»: номер раздела среди частей с заголовком (у «Хроники» заставка — карточка главы)
          const params = partRenderParams(task, i);
          const notes = P.theme === "stickman" ? backdropNotes(task.parts, i) : P.theme === "tactical" ? tacticalNotes(task.parts, i) : [];
          const r = await polish(task, params, { text: part.sceneText, code: part.code, archived: isArchivedStyle(P), extraNotes: notes, label: `Часть ${i + 1} из ${total}` });
          check();
          rendering = false;
          if (r.job.status !== "done") throw new Error(`Часть ${i + 1} не собралась и после правок:\n` + String(r.job.error || "").slice(0, 1500));
          Object.assign(part, { code: r.code, video: path.basename(r.job.videoUrl), rounds: r.rounds, left: r.left });
          task.log.push(`Часть ${i + 1}: ${doneStage(r)} → ${part.video}`);
          step(`Часть ${i + 1} из ${total}: ${doneStage(r)}`);
        }
      };
      if (overlap) {
        await Promise.allSettled([writeAll().catch(stop), renderAll().catch(stop)]);
        check();
      } else {
        await writeAll();
        // картинки для стикманов: один общий список на весь ролик
        task.phase = "images";
        for (;;) {
          const need = mergeShots(task.parts.filter(p => !p.video || !fs.existsSync(path.join(RENDERS, p.video))).map(p => p.code)); // каждое имя один раз, фоны и предметы отдельными блоками
          const names = need?.names ?? [];
          if (!names.length || task.skipImages) break;
          task.waiting = { names, text: need.text };
          step(`Ждёт картинки: ${names.length} — сгенерируйте по списку и загрузите в «Мои материалы» (под стилями) под теми же именами`);
          await sleep(5000);
          if (task.cancelled) throw new Error("Отменено");
        }
        task.waiting = null;
        await renderAll();
      }
      // 4. склейка
      check();
      task.phase = "montage";
      if (total === 1) {
        const src = task.parts[0].video.replace(/\.mp4$/i, ".sources.txt");
        task.final = { name: task.parts[0].video, url: "/renders/" + task.parts[0].video, sources: fs.existsSync(path.join(RENDERS, src)) ? "/renders/" + encodeURIComponent(src) : undefined };
      }
      else {
        const m = { id: "b" + task.id, refs: task.parts.map((p) => p.video), trim: true, status: "running", progress: 0 };
        montages.set(m.id, m); task.montage = m;
        const tick = setInterval(() => (task.stage = `Склейка ${total} частей: ${m.progress}%`), 1000);
        try { await runMontage(m); } finally { clearInterval(tick); }
        task.final = { name: m.outName + ".mp4", url: m.url, sources: m.sources ? `/renders/${encodeURIComponent(m.outName)}.sources.txt` : undefined };
      }
      task.phase = "done";
      task.needsMontage = false;
      tally();
      task.log.push(`Готово: ${task.final.name}` + (task.spentUsd ? ` · Claude за ролик: $${task.spentUsd.toFixed(2)} по тарифу API (написание, правки, проверка кадров)` : ""));
      step(`Готово: ${task.final.name}`);
    } catch (e) {
      task.stage = task.cancelled ? "Остановлено — можно продолжить" : "Ошибка — можно продолжить";
      // причина — в файл пакета и в журнал (runTask запишет error в задачу уже после сохранения)
      task.error = e.message;
      tally();
      task.log.push(`Ошибка: ${String(e.message).slice(0, 800)}`);
      save(task);
      throw e;
    }
  });
}

export function stopBatch(task) {
  task.cancelled = true;
  killTree(task.child);
  task.cancelJob?.();
}

/** Не ждать картинок: собрать с запасными (InkScene / встроенный клипарт). */
export function skipImages(task) { task.skipImages = true; }
