import { toonEdit } from "../toontales-edit.js";
import { lifeRecording } from "../lifearc/timing.js";
import { selectPerformance } from "./whatif-dialogue.js";
// Этап «голос»: код сцены от ИИ (запись и проверка до рендера) и озвучка — каждый абзац отдельно,
// голосом студии (edge-tts, с кэшем по тексту) или своя озвучка из загруженного файла с таймингами.
import fs from "fs";
import path from "path";
import { readTimingWords, alignParagraphs } from "../voicefile.js";
import { ensureTiming } from "../voicetiming.js";
import { mmss } from "../util.js";
import { GAP, VOICE_UPLOADS } from "../config.js";
import { synthParagraphs } from "../tts.js";
import { run, audioDuration } from "../proc.js";
import { log, setStage } from "../job.js";
import { lintScene, shotsForGeneration } from "../lint.js";
import { checkSceneTypes } from "../typecheck.js";
import { splitText, readWords } from "./segments.js";
import { lumeanText } from "../lumean.js";
import { voiceApi } from "../voiceapi.js";
import { bilingualVoice, hasMarks, stripMarks } from "../bilingual.js";
import { metrics } from "../metrics.js";
import { spokenParagraphs } from "./beat.js";

/** ctx { job, P, dir, voicePath } → + chunks, durs, words, voiceDur, fileSegs; голос — в ctx.voicePath. */
export async function voiceStage(ctx) {
  const { job, P, dir, voicePath } = ctx;
  // 1. Код от ИИ — собственный исходник задачи, общий Scene.tsx не меняется во время сборки.
  // «Фитнес»: от ИИ — описание в JSON (проверено в params.js), Scene.tsx соберёт этап Blender (server/fitness.js)
  const fitness = P.niche === "fitness";
  if (P.code && !fitness) {
    ctx.sceneFile = path.join(dir, "Scene.tsx");
    fs.writeFileSync(ctx.sceneFile, P.code, { flag: "wx" });
    log(job, "Код записан в папку задачи");
    // проверка типов сцены — параллельно со сборкой, замечание добавит этап checks
    ctx.typeCheck = metrics.measure(job, "typecheck", () => checkSceneTypes(P.code, job.id, { dir, job }), { parallel: true });
  }

  // 2. Озвучка: каждая фраза/абзац отдельно → точные тайминги сцен
  const chunks = P.text ? splitText(P.text, !!P.code) : [];
  if (P.code && !fitness) {
    job.warnings = lintScene(P.code, chunks.length, P.theme, P.niche, P.text, P.langTarget);
    if (P.theme === "stickman") job.shots = shotsForGeneration(P.code);
    for (const w of job.warnings) log(job, "💡 " + w);
  }
  // A GainScan beat reel speaks only its closing line (server/pipeline/beat.js); its other paragraphs are on-screen
  // notes for the exercise demos, so only that line is voiced.
  const spoken = P.gainScan?.beat ? spokenParagraphs(chunks, P) : chunks;
  const spokenText = spoken === chunks ? P.text : spoken.join("\n\n");
  // сервис озвучки (Lumean, ElevenLabs — server/voiceapi.js)
  const V = spoken.length ? voiceApi(P) : null;
  if (V) job.controller ??= new AbortController();
  // «Урок»: вставки {ar: …} / {zh: …} — голосом носителя (второй голос), объяснение — первым; две озвучки и склейка
  // (server/bilingual.js) → файл + тайминги слов → дальше как «своя озвучка»
  if (V && V.v2 && spoken.some(hasMarks)) {
    setStage(job, `Озвучка ${V.name}: два голоса`, 1);
    const synth = async (text, which) => {
      const r = await V.file(text, which === "target" ? V.v2 : V.v1, (l) => log(job, (which === "target" ? "[носитель] " : "") + l), () => !!(job.cancelled || job.timedOut), { signal: job.controller.signal });
      return { file: path.join(VOICE_UPLOADS, r.audio), timing: r.timing ? path.join(VOICE_UPLOADS, r.timing) : "" };
    };
    const r = await bilingualVoice(spoken, { synth, out: VOICE_UPLOADS, voicesKey: V.pairKey, log: (l) => log(job, l), job });
    Object.assign(P, { voiceMode: "file", voiceAudio: r.audio, voiceTiming: r.timing || "" });
  }
  // сервис: весь текст одной озвучкой (кэш по тексту и голосу) → файл + тайминги слов → дальше как «своя озвучка»
  if (V && P.voiceMode !== "file") {
    setStage(job, `Озвучка ${V.name}`, 1);
    const record = (retakes=[],audition=false) => V.file(lumeanText(spoken.map(stripMarks)), V.v1, (l) => log(job, l), () => !!(job.cancelled || job.timedOut), { signal: job.controller.signal, retakes,audition });
    let r = await record();
    if (r.turns && P.whatIf?.assets?.production === "ensemble") {
      const selected = await selectPerformance(job,dir,spoken,r,record,V.v1);
      r=selected.take;
      ctx.directedSegments=selected.segments;
    }
    Object.assign(P, { voiceMode: "file", voiceAudio: r.audio, voiceTiming: r.timing || "" });
  }
  const voice = !spoken.length ? { durs: [], words: [], voiceDur: 0, fileSegs: null }
    : P.voiceMode === "file" ? await fileVoice(job, P, spoken, voicePath, Boolean(V), spokenText,ctx.directedSegments)
    : await studioVoice(job, P, spoken, dir, voicePath);
  Object.assign(ctx, { chunks, ...voice });
}

/** Своя озвучка: абзацы части ищутся в общей озвучке по таймингам слов (нет файла таймингов — распознаются), отрезок вырезается. */
async function fileVoice(job, P, chunks, voicePath, generatedForTheseChunks, text = P.text, directed) {
  if (!P.voiceTiming) {
    setStage(job, "Своя озвучка: распознаю тайминги слов", 2);
    P.voiceTiming = await ensureTiming(P.voiceAudio, stripMarks(text), job, (l) => log(job, "🎧 " + l));
  }
  setStage(job, "Своя озвучка: поиск абзацев", 2);
  const edit = await toonEdit(P, chunks);
  if (edit) {
    log(job, "Using the supplied Toon Tales soundtrack and cut times.");
    await run(job, "ffmpeg", ["-y", "-i", path.join(VOICE_UPLOADS, P.voiceAudio), "-c:a", "libmp3lame", "-b:a", "256k", voicePath]);
    return { durs: [], words: [], voiceDur: edit.duration, timedToon: edit };
  }
  const all = readTimingWords(path.join(VOICE_UPLOADS, P.voiceTiming));
  let found;
  const take = P.theme === "lifearc" ? lifeRecording(path.join(VOICE_UPLOADS, P.voiceAudio), chunks.map(stripMarks), all, (msg) => log(job, msg)) : null;
  if (take) generatedForTheseChunks = true;
  try { found = directed ?? take ?? alignParagraphs(chunks.map(stripMarks), all); }
  catch (e) { throw new Error("Своя озвучка: " + e.message); }
  const src = path.join(VOICE_UPLOADS, P.voiceAudio);
  const total = await audioDuration(src);
  const voiced = found.filter((p) => !p.skipped);
  // отрезок части: от первого слова до последнего, с небольшим запасом (не залезая в соседние слова)
  const firstI = all.findIndex((w) => w.start >= voiced[0].start - 0.001);
  const lastI = all.findIndex((w) => w.end >= voiced[voiced.length - 1].end - 0.001);
  const prevEnd = firstI > 0 ? all[firstI - 1].end : 0, nextStart = lastI >= 0 && lastI < all.length - 1 ? all[lastI + 1].start : total;
  // The provider spoke this exact script. Word recognition may miss a final word,
  // so use its timings for captions but retain the complete generated recording.
  const c0 = generatedForTheseChunks ? 0 : Math.max(0, prevEnd, voiced[0].start - 0.15);
  const c1 = generatedForTheseChunks ? total : Math.min(total, nextStart, voiced[voiced.length - 1].end + 0.35);
  await run(job, "ffmpeg", ["-y", "-ss", c0.toFixed(3), "-to", c1.toFixed(3), "-i", src, "-c:a", "libmp3lame", "-b:a", "192k", voicePath]);
  const voiceDur = await audioDuration(voicePath);
  // абзацы части с таймингами от начала вырезанного отрезка
  const fileSegs = found.map((p) => ({ start: p.start - c0, end: p.end - c0, ...(p.voices?{voices:p.voices.map(t=>({...t,start:t.start-c0,end:t.end-c0}))}:{}), words: p.words.map((w) => ({ w: w.w, start: w.start - c0, end: w.end - c0 })), skipped: p.skipped }));
  const isPart = c0 > 1 || c1 < total - 1;
  log(job, `🎙 Своя озвучка: ${isPart ? `часть ${mmss(c0)}–${mmss(c1)} из ${mmss(total)}` : `весь файл (${mmss(total)})`}, абзацев ${found.length}, совпадение слов ${Math.round((voiced.reduce((a, p) => a + (p.match??1), 0) / voiced.length) * 100)}%`);
  const skipped = found.map((p, i) => (p.skipped ? i + 1 : 0)).filter(Boolean);
  if (skipped.length) {
    const note = `Своя озвучка: абзацы ${skipped.join(", ")} не озвучены (заголовки/пометки?) — их сцены нулевой длины. Удали их из текста и попроси ИИ убрать их сцены.`;
    job.warnings = [...(job.warnings || []), note];
    log(job, "💡 " + note);
  }
  return { durs: [], words: [], voiceDur, fileSegs };
}

/** Голос студии (edge-tts): каждый абзац отдельно (кэш — server/tts.js) → точные тайминги сцен, склейка с паузой GAP. */
async function studioVoice(job, P, chunks, dir, voicePath) {
  setStage(job, "Озвучка (edge-tts)", 2);
  const { files, fresh, voice } = await synthParagraphs(chunks.map(stripMarks), { voice: P.voice, rate: P.rate, pitch: P.pitch }, { dir, job, onLine: (l) => log(job, l) });
  job.voiceUsed = voice || P.voice;
  if (voice && voice !== P.voice) job.warnings.push(`Голос: ${P.voice} недоступен; использован ${voice} на том же языке.`);
  if (!fresh.length) log(job, `🔁 Текст и голос не менялись — озвучка из прошлого раза (${chunks.length} абз.)`);
  else if (fresh.length < chunks.length)
    log(job, `🔁 Озвучка: ${chunks.length - fresh.length} абз. из прошлого раза, заново — ${fresh.length} (абз. ${fresh.map((i) => i + 1).join(", ")})`);
  // копии абзацев рядом с задачей: по ним считаются длительности сцен и тайминги слов
  const outs = files.map((f, i) => {
    const out = path.join(dir, `seg_${i}.mp3`);
    fs.copyFileSync(f, out);
    fs.copyFileSync(f + ".words.json", out + ".words.json");
    return out;
  });
  const durs = [], words = [];
  for (const out of outs) {
    durs.push(await audioDuration(out));
    words.push(readWords(out));
  }
  if (outs.length === 1) fs.copyFileSync(outs[0], voicePath);
  else {
    const gap = path.join(dir, "gap.mp3");
    await run(job, "ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", String(GAP), "-c:a", "libmp3lame", "-b:a", "48k", gap]);
    const q = (f) => `file '${f.replace(/\\/g, "/")}'`;
    const listPath = path.join(dir, "list.txt");
    fs.writeFileSync(listPath, outs.map((o, i) => (i < outs.length - 1 ? q(o) + "\n" + q(gap) : q(o))).join("\n"), "utf8");
    await run(job, "ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c:a", "libmp3lame", "-b:a", "128k", voicePath]);
  }
  const voiceDur = await audioDuration(voicePath);
  log(job, `Голос готов: ${voiceDur.toFixed(1)} с, сцен: ${chunks.length}`);
  return { durs, words, voiceDur, fileSegs: null };
}
