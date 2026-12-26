// Этап «props»: длительность, тихий голос без текста, собственные музыка/public, сегменты и props.json задачи.
import fs from "fs";
import path from "path";
import { clamp, stem } from "../util.js";
import { PORT, LEAD, TAIL, maxSeconds, MUSIC, listPeople, listCharacters, listClipart, listBackgrounds } from "../config.js";
import { run } from "../proc.js";
import { log } from "../job.js";
import { dims } from "../params.js";
import { DEMO } from "../demo.js";
import { introBackground } from "../lint.js";
import { makeSegments } from "./segments.js";
import { beatTiming, DUCK } from "./beat.js";
import { markBeatPlayed } from "../beat-tracks.js";
import { stageStoryAssets } from "../secondlook-art.js";
import { stageStickAssets } from "../stickstory-art.js";
import { inspectPerformance } from "../board/whatif-check.js";
import { recordedTracks } from "../board/whatif-ensemble.js";
import { stageWhatIf } from "../whatif-art.js";
import { stageIfYou } from "../ifyou-art.js";
import { stageChronicleAssets } from "../chronicle-art.js";
import { stageGainScanAssets, stageGainScanBoard } from "../gainscan-art.js";
import { preparePublic } from "../workspace.js";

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
  const lead = beat ? beat.voiceAt ?? 0 : LEAD + intro; // голос начинается после заставки
  let duration;
  // Chronicle: the chosen length sets how long the script is written; the video ends with the narration.
  const manual = P.durationMode === "manual" && !(["chronicle", "whatif", "ifyou"].includes(P.theme) && voiceDur);
  if (beat) duration = beat.duration;
  else if (manual || !voiceDur) duration = P.durationSeconds;
  else duration = voiceDur + lead + (P.secondLook ? Math.max(1.5,TAIL) : TAIL);
  if (P.secondLook && P.artTopic && P.durationMode !== "manual") duration = Math.max(15,duration);
  if (P.secondLook && voiceDur && duration < lead + voiceDur)
    throw Error("Second Look needs the complete narration. Choose automatic duration or a longer ending.");
  const MAX_SECONDS = maxSeconds(P.theme);
  if ((P.requireFullVoice || P.whatIf?.assets?.production==="ensemble") && duration > MAX_SECONDS)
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

  // 4. Музыка и адреса озвучки принадлежат задаче; общие public/music.* не удаляются.
  const serverUrl = `http://127.0.0.1:${PORT}`, mediaUrl = `${serverUrl}/job-media/${job.id}/`;
  let musicPath = "";
  let musicFile = "";
  if (P.music) {
    musicFile = "music" + path.extname(P.music).toLowerCase();
    musicPath = path.join(dir, musicFile);
    fs.copyFileSync(path.join(MUSIC, P.music), musicPath);
  }
  const publicDir = preparePublic(dir, voicePath, musicPath, P.anime?.character.id, P.anime && Object.values(P.anime.character.moves || {}).map(m => m.file), P.chalkGym && Object.values(P.chalkGym.moves).map(m => m.file), P.coach?.style);

  if (P.secondLook) stageStoryAssets(P.secondLook.art, publicDir);
  if (P.stickStory) stageStickAssets(P.stickStory.art, publicDir);
  if (P.whatIf) stageWhatIf(P.whatIf, publicDir);
  if (P.ifYou) stageIfYou(P.ifYou, publicDir);
  if (P.chronicle) stageChronicleAssets(P.chronicle, publicDir);
  if (P.gainScan) { stageGainScanAssets(P.gainScan.clips, publicDir); stageGainScanBoard(P.gainScan.board, publicDir); }

  // 5. Props для Remotion
  const [width, height] = dims(P.format, P.quality);
  job.segments = beat ? beat.segments : !chunks.length
    ? []
    : fileSegs
      // своя озвучка: границы сцен — посередине пауз между абзацами, время слов — из таймингов сервиса
      ? fileSegs.map((p, i) => {
        const bound = (k) => lead + (fileSegs[k - 1].end + fileSegs[k].start) / 2;
        const start = i === 0 ? intro : bound(i);
        const end = i === fileSegs.length - 1 ? duration : bound(i + 1);
        return {
          text: chunks[i], start: +start.toFixed(2), end: +Math.max(start, end).toFixed(2),
          ...(p.voices ? {voices:p.voices.map(t=>({...t,start:t.start+lead,end:t.end+lead}))} : {}),
          words: p.words.map((w) => ({ w: w.w, start: +(lead + w.start).toFixed(3), end: +(lead + w.end).toFixed(3) })),
        };
      })
      : makeSegments(chunks, durs, lead, voiceDur, duration, words, intro);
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
    ...(P.chalkGym ? { chalkGym: P.chalkGym } : {}),
    ...(P.secondLook ? { secondLook:P.secondLook } : {}),
    ...(P.stickStory ? { stickStory:P.stickStory } : {}),
    ...(P.whatIf?.board ? {whatIf:{assets:P.whatIf.assets,tracks:recordedTracks(P.whatIf.board,job.segments,P.fps)}} : {}),
    ...(P.chronicle ? { chronicle:P.chronicle } : {}),
    ...(P.gainScan ? { gainScan: beat ? { ...P.gainScan, beat: { ...P.gainScan.beat, bpm: beat.grid.bpm, unit: beat.unit, voiceAt: beat.voiceAt } } : P.gainScan } : {}),
    // A beat reel's soundtrack starts on its first downbeat and ducks under the closing line (the render mixes the same).
    ...(beat ? { musicStart: beat.musicStart, musicDuck: beat.voiceAt === null ? undefined : { at: beat.voiceAt, level: DUCK } } : {}),
    ...(P.anime ? { anime: P.anime } : {}),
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
