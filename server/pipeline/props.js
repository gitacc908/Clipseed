// Этап «props»: длительность, тихий голос без текста, собственные музыка/public, сегменты и props.json задачи.
import fs from "fs";
import path from "path";
import { clamp, stem } from "../util.js";
import { ROOT, PORT, LEAD, TAIL, maxSeconds, MUSIC, SCORE_TRACK, listPeople, listCharacters, listClipart, listBackgrounds } from "../config.js";
import { run } from "../proc.js";
import { log } from "../job.js";
import { dims } from "../params.js";
import { DEMO } from "../demo.js";
import { introBackground } from "../lint.js";
import { recordedSegments, makeSegments } from "./segments.js";
import { beatTiming, DUCK } from "./beat.js";
import { markBeatPlayed } from "../beat-tracks.js";
import { stageStickAssets } from "../stickstory-art.js";
import { inspectPerformance } from "../board/whatif-check.js";
import { recordedTracks } from "../board/whatif-ensemble.js";
import { stageWhatIf } from "../whatif-art.js";
import { stageIfYou } from "../ifyou-art.js";
import { chapters as inkChapters } from "../../shared/inkstage.ts";
import { stageChronicleAssets } from "../chronicle-art.js";
import { stageGainScanAssets, stageGainScanBoard } from "../gainscan-art.js";
import { preparePublic } from "../workspace.js";
import { HOLD } from "../kutzergast-stage.js";
import { HOLD as CINEMA_HOLD, hushes } from "../../shared/tinycinema.ts";
import { stageLife } from "../lifearc/art.js";
import { HOLD as TOON_HOLD, hushes as toonHushes, timeToon } from "../../shared/toontales.ts";
import { cueTime } from "../../shared/whatif.ts";

/** Герои заставки стикманов: первые два персонажа студии, которые встречаются в коде (нет таких — первые два из папки). */
export function introCast(code) {
  const chars = listCharacters().map(stem);
  const byLow = new Map(chars.map((c) => [c.toLowerCase(), c]));
  const seen = [...code.matchAll(/<Stickman\b[^>]*?who="([^"]+)"/g)].map((m) => byLow.get(m[1].toLowerCase())).filter(Boolean);
  const cast = [...new Set(seen)];
  return (cast.length ? cast : chars).slice(0, 2);
}

/** ctx после этапа «голос» → + intro, lead, duration, musicFile, width, height, propsPath. */
export async function propsStage(ctx) {
  const { job, P, dir, voicePath, chunks, durs, words, voiceDur, fileSegs } = ctx;
  // 3. Длительность
  const intro = P.intro || 0;
  // A GainScan beat reel is timed by its soundtrack (./beat.js): its voice is the closing line, on the end card.
  const beat = P.gainScan?.beat ? await beatTiming({ P, chunks, voiceDur, words, fileSegs, maxSeconds: maxSeconds(P.theme) }) : null;
  const lead = ctx.timedToon ? 0 : beat ? beat.voiceAt ?? 0 : LEAD + intro; // голос начинается после заставки
  let duration;
  // Chronicle: the chosen length sets how long the script is written; the video ends with the narration.
  const manual = P.durationMode === "manual" && !(["chronicle", "whatif", "ifyou", "inkstage", "kutzergast", "atlastoons", "flatscience", "tinycinema", "toontales", "lifearc"].includes(P.theme) && voiceDur);
  if (ctx.timedToon) duration = ctx.timedToon.duration;
  else if (beat) duration = beat.duration;
  else if (manual || !voiceDur) duration = P.durationSeconds;
  else duration = voiceDur + lead + (P.kutzergast ? HOLD : P.tinyCinema ? CINEMA_HOLD : P.toonTales ? TOON_HOLD : P.theme === "atlastoons" || P.inkStage ? 1.4 : TAIL);
  const MAX_SECONDS = maxSeconds(P.theme);
  if ((P.requireFullVoice || P.theme === "lifearc" || P.whatIf?.assets?.production==="ensemble") && duration > MAX_SECONDS)
    throw new Error(`Языковая версия слишком длинная (${Math.ceil(duration)} с). Максимум ${MAX_SECONDS} с: сократите текст или создайте несколько частей.`);
  duration = clamp(duration, 3, MAX_SECONDS);
  if (beat) markBeatPlayed(P.music);
  if (beat) log(job, `🥁 ${P.gainScan.beat.aura ? P.gainScan.beat.aura + " · " : ""}${path.basename(P.music || "") || "No music"}: ${beat.grid.bpm} BPM, cut every ${beat.unit.toFixed(2)} s from ${beat.musicStart.toFixed(2)} s; ${chunks.length} shots, ${duration.toFixed(1)} s${beat.voiceAt === null ? ", no voice" : `, closing line at ${beat.voiceAt.toFixed(2)} s`}`);
  if (voiceDur && lead + voiceDur > duration + 0.05) {
    log(
      job,
      `⚠ Голос (${voiceDur.toFixed(1)} с) длиннее видео (${duration.toFixed(1)} с) — конец будет обрезан`,
    );
  }
  job.duration = +duration.toFixed(2);
  job.voiceSeconds = voiceDur ? +voiceDur.toFixed(2) : null;

  // Без текста — тихий файл, чтобы <Audio> не падал и не играл старый голос (and a beat reel with nothing spoken)
  if (!P.text || (beat && !voiceDur)) {
    await run(job, "ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=24000:cl=mono",
      "-t",
      String(duration),
      "-q:a",
      "9",
      voicePath,
    ]);
  }

  job.segments = ctx.timedToon ? ctx.timedToon.segments : beat ? beat.segments : !chunks.length
    ? []
    : fileSegs
      // своя озвучка: границы сцен — посередине пауз между абзацами, время слов — из таймингов сервиса
      ? recordedSegments(chunks, fileSegs, lead, intro, duration)
      : makeSegments(chunks, durs, lead, voiceDur, duration, words, intro);

  // 4. Музыка и адреса озвучки принадлежат задаче; общие public/music.* не удаляются.
  const serverUrl = `http://127.0.0.1:${PORT}`, mediaUrl = `${serverUrl}/job-media/${job.id}/`;
  let musicPath = "";
  let musicFile = "";
  const scored = P.music === SCORE_TRACK;
  if (scored) { musicFile = "music.wav"; musicPath = path.join(dir, musicFile); }
  else if (P.music) {
    musicFile = "music" + path.extname(P.music).toLowerCase();
    musicPath = path.join(dir, musicFile);
    fs.copyFileSync(path.join(MUSIC, P.music), musicPath);
  }
  if (scored && P.toonTales) {
    // One melody for the film, dressed for every chapter; it is silent before the marked moments and steps back for words.
    const segs = job.segments, shots = P.toonTales.shots, seed = [...P.text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973;
    const chapters = timeToon(shots, segs, duration).filter((s) => s.score).map((s) => ({ at: s.start, mood: s.score })), hush = toonHushes(shots, segs, duration);
    fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify({ duration, seed, chapters, hush, words: P.muteVoice ? [] : segs.flatMap((g) => (g.words ?? []).map((w) => [w.start, w.end])) }));
    await run(job, process.execPath, [path.join(ROOT, "server", "toontales-score.mjs"), path.join(dir, "score.json"), musicPath]);
    log(job, `🎼 Music made for this film: ${chapters.map((c) => c.mood).join(", ")}; silent ${hush.length} time(s)`);
  } else if (scored && P.inkStage) {
    // The same small orchestra plays the mood the storyboard gives each passage.
    const segs = job.segments, seed = [...P.text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973, chapters = inkChapters(P.inkStage.scores.map((score) => ({ score })), segs);
    fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify({ duration, seed, chapters, hush: [], words: P.muteVoice ? [] : segs.flatMap((g) => (g.words ?? []).map((w) => [w.start, w.end])) }));
    await run(job, process.execPath, [path.join(ROOT, "server", "toontales-score.mjs"), path.join(dir, "score.json"), musicPath]);
    log(job, `🎼 Music made for this film: ${chapters.map((c) => c.mood).join(", ")}`);
  } else if (scored && P.tinyCinema) {
    const seed = [...P.text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9973, hush = job.segments.length ? hushes(P.tinyCinema.shots, job.segments, duration) : [];
    fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify({ duration, bed: P.tinyCinema.bed, hush, seed }));
    await run(job, process.execPath, [path.join(ROOT, "server", "cinema-score.mjs"), path.join(dir, "score.json"), musicPath]);
    log(job, `🎼 ${P.tinyCinema.bed} music made for this film, silent ${hush.length} time(s)`);
  } else if (scored) {
    const segs = job.segments, starts = segs.map((g) => g.start);
    const hits = (P.kutzergast?.hits ?? []).map(([i, phrase, occurrence]) => cueTime(segs[i], { phrase, occurrence }));
    const spec = { duration, starts: starts.length ? [0, ...starts.slice(1)] : [0], words: P.muteVoice ? [] : segs.flatMap((g) => (g.words?.length ? g.words.map((w) => [w.start, w.end]) : [[g.start, g.end]])),
      hits, seed: [...P.text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 997 };
    fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify(spec));
    await run(job, process.execPath, [path.join(ROOT, "server", P.theme === "atlastoons" ? "atlastoons-score.mjs" : "score.mjs"), path.join(dir, "score.json"), musicPath]);
    log(job, "🎼 Original score composed for this video's cuts");
  }
  const publicDir = preparePublic(dir, voicePath, musicPath, P.coach?.style);

  if (P.stickStory) stageStickAssets(P.stickStory.art, publicDir);
  if (P.whatIf) stageWhatIf(P.whatIf, publicDir);
  if (P.toonTales?.plates) stageLife(P.toonTales.plates, publicDir);
  if (P.ifYou) stageIfYou(P.ifYou, publicDir);
  if (P.chronicle) stageChronicleAssets(P.chronicle, publicDir);
  if (P.gainScan) { stageGainScanAssets(P.gainScan.clips, publicDir); stageGainScanBoard(P.gainScan.board, publicDir); }

  // 5. Props для Remotion
  const [width, height] = dims(P.format, P.quality);
  const props = {
    durationInSeconds: duration,
    fps: P.fps,
    width,
    height,
    title: P.title,
    language: ({ zh: "zh-CN", pt: "pt-BR" })[P.outputLanguage] || P.outputLanguage,
    subtitle: P.subtitle,
    chapter: P.chapter || undefined,
    segments: job.segments,
    voiceDelay: lead,
    intro,
    serverUrl,
    jobId: job.id, // «Хроника»: подбор кадров пишет ход в журнал этой задачи
    demo: DEMO, // водяной знак DEMO (src/AiWrapper.tsx)
    voiceFile: mediaUrl + "voiceover.mp3",
    musicFile: musicFile ? mediaUrl + musicFile : "",
    musicVolume: P.musicVolume,
    theme: P.theme,
    ...(P.stickStory ? { stickStory:P.stickStory } : {}),
    ...(P.whatIf?.board ? {whatIf:{assets:P.whatIf.assets,tracks:recordedTracks(P.whatIf.board,job.segments,P.fps)}} : {}),
    ...(P.chronicle ? { chronicle:P.chronicle } : {}),
    ...(P.gainScan ? { gainScan: beat ? { ...P.gainScan, beat: { ...P.gainScan.beat, bpm: beat.grid.bpm, unit: beat.unit, voiceAt: beat.voiceAt } } : P.gainScan } : {}),
    // A beat reel's soundtrack starts on its first downbeat and ducks under the closing line (the render mixes the same).
    ...(beat ? { musicStart: beat.musicStart, musicDuck: beat.voiceAt === null ? undefined : { at: beat.voiceAt, level: DUCK } } : {}),
    ...(P.coach ? { coach: P.coach } : {}),
    niche: P.niche, // оформление ниши поверх paper (Stage берёт его сам)
    people: listPeople(),
    characters: listCharacters().map((f) => f.replace(/\.[^.]+$/, "")),
    clipart: listClipart().map((f) => f.replace(/\.[^.]+$/, "")),
    backgrounds: listBackgrounds().map(stem),
    introBg: P.theme === "stickman" && P.code ? introBackground(P.code) : undefined,
    introCast: P.theme === "stickman" && P.code ? introCast(P.code) : undefined,
  };
  if (props.whatIf) {
    ctx.whatIfTracks=props.whatIf.tracks;
    const check = inspectPerformance(props.whatIf, Math.round(duration * P.fps));
    fs.writeFileSync(path.join(dir, "whatif-check.json"), JSON.stringify(check));
    if (check.issues.length) {
      const { frame, reason } = check.issues[0];
      throw Error(`What If frame ${frame}: ${reason}. Review the staging before rendering.`);
    }
    log(job, `What If · ${props.whatIf.tracks.views.length} views, ${check.grips} grip checks, ${check.visibleFaces} face checks`);
  }
  const propsPath = path.join(dir, "props.json");
  fs.writeFileSync(propsPath, JSON.stringify(props), "utf8");

  Object.assign(ctx, { intro, lead, duration, musicFile, musicPath, publicDir, width, height, propsPath, beat });
}
