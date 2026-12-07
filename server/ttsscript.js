import { requestStyle } from "./styles.js";
// «Ролик целиком» с голосом студии (edge-tts): весь сценарий озвучивается заранее одним файлом с таймингами слов —
// дальше пакет идёт тем же путём, что и со своей озвучкой (части по ~2 мин, отрезок озвучки на каждую часть).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GAP, VOICE_UPLOADS, DEFAULT_VOICE, SILENT_SLOWER, MAX_RENDER_MIN } from "./config.js";
import { lumeanText } from "./lumean.js";
import { voiceApi } from "./voiceapi.js";
import { run, audioDuration, killAll, waitForRuns } from "./proc.js";
import { newTask, writes } from "./writer.js";
import { throwIfStopped } from "./operation.js";
import { synthParagraphs, ttsCacheFile } from "./tts.js";
import { scriptParas, headingOf } from "./batch.js";
import { ensureTiming } from "./voicetiming.js";
import { bilingualVoice, hasMarks, stripMarks } from "./bilingual.js";
import { ensurePlot } from "./plot.js";

/**
 * Тайминги склеенных абзацев: parts — [{ words: [{ w, s, e }] от начала абзаца, dur — длина абзаца, с }], между абзацами
 * пауза gap. Слова → [{ word, start, end }] от начала общего файла (формат файла таймингов своей озвучки).
 */
export function joinTimings(parts, gap) {
  const out = [];
  let t = 0;
  parts.forEach((p, i) => {
    for (const w of p.words) out.push({ word: w.w, start: +(t + w.s).toFixed(3), end: +(t + w.e).toFixed(3) });
    t += p.dur + (i < parts.length - 1 ? gap : 0);
  });
  return out;
}

const clampNum = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : 0);

/**
 * params — поля окна; если своя озвучка не выбрана, озвучивает сценарий edge-tts (заголовки разделов не читаются)
 * и возвращает params с voiceMode "file" и именами mp3 + таймингов в VOICE_UPLOADS. Готовая озвучка того же текста
 * и голоса берётся из папки (повторный предпросмотр частей и запуск не озвучивают заново), абзацы — из кэша озвучки.
 */
/** Ход озвучки сценария для окна (GET /api/batch/voice-status): озвучка всего ролика идёт до ответа на запрос, минутами. */
export const voiceStatus = { line: "", at: 0 };
export async function prepareScriptVoice(params, script, next, { forBatch = false } = {}) {
  const { voiceRequestId, ...input } = params;
  // Several productions may run at once, but the same request sent twice (a double click, a retried POST) must not
  // synthesize and pay for the narration twice.
  const requestId = String(voiceRequestId || "").slice(0, 80);
  if (requestId && [...writes.values()].some((t) => t.kind === "voice" && t.status === "running" && t.voiceRequestId === requestId))
    throw new Error("Студия уже выполняет эту озвучку — дождитесь конца или отмените её");
  const { task } = newTask("voice", () => {
    input.theme = requestStyle(input.theme, input.niche).id;
    if (!scriptParas(script).filter((p) => !headingOf(p)).length) throw new Error("В сценарии нет абзацев для озвучки");
  });
  task.previewContext = { theme: input.theme, cast: input.animeCharacter };
  task.preparingBatch = forBatch;
  task.voiceRequestId = String(voiceRequestId || (forBatch ? crypto.randomUUID() : "")).slice(0, 80);
  task.controller = new AbortController();
  task.stage = "Подготовка озвучки";
  task.cancelJob = () => killAll(task);
  Object.assign(voiceStatus, { id: task.id, requestId: task.voiceRequestId, status: "running", line: task.stage, at: Date.now() });
  const timer = setTimeout(() => { task.timedOut = true; killAll(task); }, MAX_RENDER_MIN * 60000);
  try {
    const planned = input.plotMode === "auto" && !input.plot
      ? await ensurePlot({ ...input, text: script }, task) : input;
    const prepared = await withScriptVoice(planned, script, task);
    throwIfStopped(task);
    task.status = "done"; // переход к пакету синхронный: новая задача сразу занимает writes
    const result = next(prepared);
    if (result?.kind === "batch") task.batchId = result.id;
    return result;
  } catch (e) {
    killAll(task); await waitForRuns(task);
    task.status = task.cancelled ? "cancelled" : "error";
    task.error = task.timedOut ? "Превышено время подготовки озвучки" : e.message;
    throw new Error(task.error, { cause: e });
  } finally {
    clearTimeout(timer); task.ended = Date.now();
    Object.assign(voiceStatus, { status: task.status, at: Date.now() });
  }
}

export async function withScriptVoice(params, script, job = {}) {
  throwIfStopped(job);
  const say = (line) => { throwIfStopped(job); Object.assign(voiceStatus, { line, at: Date.now() }); job.stage = line; };
  const voiceFile = async (V, text, voice, log = say) => {
    throwIfStopped(job);
    const r = await V.file(text, voice, log, () => !!(job.cancelled || job.timedOut), { signal: job.controller?.signal });
    throwIfStopped(job); return r;
  };
  say("");
  const V = voiceApi(params);
  if (V) {
    // сценарий без заголовков разделов → сервис (Lumean, ElevenLabs) одной озвучкой (кэш по тексту и голосу) → как своя озвучка всего ролика
    V.need();
    const paras = scriptParas(script).filter((p) => !headingOf(p));
    if (!paras.length) throw new Error("В сценарии нет абзацев для озвучки");
    // «Урок» с голосом носителя: вставки {ar: …} — вторым голосом, объяснение — первым (server/bilingual.js), весь сценарий сразу
    if (params.theme === "lesson" && V.v2 && paras.some(hasMarks)) {
      const synth = async (text, which) => {
        const r = await voiceFile(V, text, which === "target" ? V.v2 : V.v1, (l) => say((which === "target" ? "[носитель] " : "") + l));
        return { file: path.join(VOICE_UPLOADS, r.audio), timing: r.timing ? path.join(VOICE_UPLOADS, r.timing) : "" };
      };
      const r = await bilingualVoice(paras, { synth, out: VOICE_UPLOADS, voicesKey: V.pairKey, log: say, job });
      return { ...params, voiceMode: "file", voiceAudio: r.audio, voiceTiming: r.timing };
    }
    const r = await voiceFile(V, lumeanText(paras.map(stripMarks)), V.v1);
    const out = { ...params, voiceMode: "file", voiceAudio: r.audio };
    return r.timing ? { ...out, voiceTiming: r.timing } : { ...out, voiceTiming: await ensureTiming(r.audio, stripMarks(paras.join("\n\n")), job, say) };
  }
  if (params.voiceMode === "file") {
    if (!params.voiceAudio) throw new Error("Своя озвучка: загрузите в шаге «Звук» озвучку всего ролика (mp3)");
    // без файла таймингов — распознать слова в озвучке (текст сценария — подсказка)
    return params.voiceTiming ? params : { ...params, voiceTiming: await ensureTiming(params.voiceAudio, stripMarks(scriptParas(script).join("\n\n")), job, say) };
  }
  const voice = String(params.voice || DEFAULT_VOICE).trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]+){1,3}$/.test(voice)) throw new Error("Некорректный ID голоса");
  const silent = params.voiceMode === "silent";
  const rate = Math.max(-50, Math.min(50, clampNum(params.rate, -50, 50) - (silent ? SILENT_SLOWER : 0))), pitch = clampNum(params.pitch, -50, 50);
  const paras = scriptParas(script).filter((p) => !headingOf(p)).map(stripMarks); // урок голосом студии — вставки тем же голосом
  if (!paras.length) throw new Error("В сценарии нет абзацев для озвучки");
  const opts = { voice, rate, pitch };
  // имя общего файла — по ключам абзацев (тот же кэш, что у обычной сборки, server/tts.js) и паузе между ними
  const key = crypto.createHash("sha1").update(paras.map((t) => path.basename(ttsCacheFile(t, opts), ".mp3")).join("|") + "|gap" + GAP).digest("hex").slice(0, 16);
  const audio = `tts_${key}.mp3`, timing = `tts_${key}.json`;
  const out = { ...params, voiceMode: "file", voiceAudio: audio, voiceTiming: timing, ...(silent ? { muteVoice: true } : {}) };
  if (fs.existsSync(path.join(VOICE_UPLOADS, audio)) && fs.existsSync(path.join(VOICE_UPLOADS, timing))) return out;

  const dir = fs.mkdtempSync(path.join(VOICE_UPLOADS, "tts-"));
  try {
    let files;
    try { ({ files } = await synthParagraphs(paras, opts, { dir, job })); }
    catch (e) { throw new Error("Озвучка edge-tts не удалась: " + ((e.tail ?? []).slice(-3).join(" ") || e.message).slice(0, 400)); }
    // абзацы → WAV (точная длина в сэмплах) с паузой GAP между ними; слова сдвигаются на начало своего абзаца
    const gap = path.join(dir, "gap.wav");
    await run(job, "ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", String(GAP), "-c:a", "pcm_s16le", gap]);
    const parts = [], list = [];
    for (const [i, f] of files.entries()) {
      const wav = path.join(dir, `p${i}.wav`);
      await run(job, "ffmpeg", ["-y", "-i", f, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
      parts.push({ words: JSON.parse(fs.readFileSync(f + ".words.json", "utf8")), dur: await audioDuration(wav) });
      list.push(wav);
      if (i < files.length - 1) list.push(gap);
    }
    const words = joinTimings(parts, GAP);
    const listFile = path.join(dir, "list.txt");
    fs.writeFileSync(listFile, list.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"), "utf8");
    await run(job, "ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c:a", "libmp3lame", "-b:a", "128k", path.join(dir, "all.mp3")]);
    throwIfStopped(job);
    fs.writeFileSync(path.join(VOICE_UPLOADS, timing), JSON.stringify({ source: "edge-tts", voice, words }), "utf8");
    fs.renameSync(path.join(dir, "all.mp3"), path.join(VOICE_UPLOADS, audio));
    return out;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
