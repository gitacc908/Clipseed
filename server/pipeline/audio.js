import { musicDips } from "../whatif-sound.js";
// Этап «звук»: голос со сдвигом, музыка и звуковые эффекты сводятся ffmpeg в одну дорожку,
// куски кадров склеиваются с ней без пересжатия видео; временные куски и сборка проекта удаляются.
import fs from "fs";
import path from "path";
import { run } from "../proc.js";
import { log, setStage } from "../job.js";
import { sfxPlan } from "../sfx.js";
import { DUCK } from "./beat.js";

export async function verifyFrameCount(job, file, expected) {
  const lines = await run(job, "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames", "-of", "default=noprint_wrappers=1", file]);
  // A display matrix or other side data can add an empty column in CSV.
  const actual = Number(lines.find(line => /^nb_frames=\d+$/.test(line))?.split("=")[1]);
  if (actual !== expected) throw Error("What If · expected " + expected + " video frames after assembly, found " + (Number.isFinite(actual) ? actual : "no frame count"));
  return actual;
}

/** ctx после этапа «кадры» → готовый ролик ctx.out со звуком; + delayMs (сдвиг голоса для сведений о сборке). */
export async function audioStage(ctx) {
  const { job, P, dir, voicePath, lead, duration, musicFile, musicPath, out, totalFrames, pieces, bundleDir, beat } = ctx;
  // звук: голос со сдвигом voiceDelay + музыка (громкость, плавное начало и конец) — как в AiWrapper/Paper
  setStage(job, "Сборка видео", 93);
  const audioPath = path.join(dir, "audio.m4a");
  const delayMs = Math.round((Math.round(lead * P.fps) / P.fps) * 1000);
  const aArgs = ["-y", "-i", voicePath];
  // asetpts: у вырезанного отрезка mp3 начинается не с нуля (служебная задержка кодировщика) — выравниваем начало
  // «Без голоса»: дорожка голоса остаётся основой длины, но тихая — в ролике только звуки и музыка
  // A beat reel's closing line is lifted to the loudness of the soundtrack around it (−16 LUFS, about 8 dB over the
  // ducked music), so the CTA is not buried and the reel does not drop in level on its end card.
  // A Deep Dive film is mastered to its skill's target (about −15 LUFS), so its voice is levelled the same way.
  const lift = (beat || P.kutzergast || P.theme === "atlastoons" || P.tinyCinema || P.theme === "flatscience" || P.toonTales || P.inkStage) && !P.muteVoice ? `,loudnorm=I=${P.kutzergast ? -14.3 : -16}:TP=-1.5:LRA=11,aresample=48000` : "";
  const directed = P.whatIf?.assets?.production === "ensemble";
  const stereo = directed ? "aformat=channel_layouts=stereo," : "";
  let filter = `[0:a]asetpts=PTS-STARTPTS${lift},${stereo}adelay=${delayMs}:all=1${P.muteVoice ? ",volume=0" : ""},apad[v]`;
  const mixIn = ["[v]"];
  if (musicFile) {
    aArgs.push("-stream_loop", "-1", "-i", musicPath);
    const expression = directed && ctx.whatIfTracks ? musicDips(ctx.whatIfTracks) : "";
    const fadeOut = Math.max(1, duration - 1.5);
    // A beat reel's soundtrack starts on its first downbeat at full level, so the first frame lands on a hit, and
    // ducks under the closing line (./beat.js); other reels fade the music in under the voice.
    const duck = beat?.voiceAt != null ? `,volume='1-${(1 - DUCK).toFixed(2)}*clip((t-${Math.max(0, beat.voiceAt - 0.2).toFixed(3)})/0.25,0,1)':eval=frame` : "";
    filter += beat
      ? `;[1:a]atrim=start=${beat.musicStart.toFixed(3)},asetpts=PTS-STARTPTS,volume=${P.musicVolume}${duck},afade=t=in:st=0:d=0.02,afade=t=out:st=${fadeOut.toFixed(2)}:d=1.5[m]`
      : `;[1:a]volume=${P.musicVolume}${expression},afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOut.toFixed(2)}:d=1.5[m]`;
    mixIn.push("[m]");
  }
  // звуковые эффекты: метки [SFX]/[AMB] из рендера → файлы из sfx/ (свои) или assets/sfx (встроенные)
  if (P.sfx) {
    const plan = sfxPlan(job, totalFrames / P.fps, P.sfxVolume, musicFile ? 2 : 1, P.niche, directed, ...(P.toonTales ? [Math.max(400, Math.ceil(totalFrames / P.fps * 5))] : []));
    if (directed) fs.writeFileSync(path.join(dir,"whatif-sound.json"),JSON.stringify({
      gain:P.sfxVolume,effects:[...(job.sfx?.values()??[])].sort((a,b)=>a.t-b.t),summary:plan.summary
    },null,2));
    aArgs.push(...plan.inputs);
    if (plan.filters.length) filter += ";" + plan.filters.join(";");
    mixIn.push(...plan.labels);
    if (plan.summary) log(job, "🔊 " + plan.summary);
  }
  let mapA = "[v]";
  if (mixIn.length > 1) {
    filter += `;${mixIn.join("")}amix=inputs=${mixIn.length}:duration=first:normalize=0,alimiter=limit=${P.kutzergast || P.theme === "atlastoons" || P.tinyCinema || P.toonTales || P.inkStage ? 0.84 : 0.97}:level=false${directed?":latency=true":""}[a]`;
    mapA = "[a]";
  }
  // схема смешивания бывает длинной (сотня звуков) — передаём файлом
  const filterPath = path.join(dir, "mix.txt");
  fs.writeFileSync(filterPath, filter, "utf8");
  // Also supported by Ubuntu 24.04's FFmpeg 6.1 (the -/ syntax needs newer FFmpeg).
  aArgs.push("-filter_complex_script", filterPath, "-map", mapA, "-t", (totalFrames / P.fps).toFixed(3), "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", audioPath);
  // Long animation mixes can run below real time with thousands of delayed effects.
  // Keep the standard watchdog for short clips and allow up to three times the running time for dense mixes.
  const mixTimeout = mixIn.length > 2 ? Math.max(600000, Math.ceil(3000 * totalFrames / P.fps)) : undefined;
  await run(job, "ffmpeg", aArgs, undefined, mixTimeout);

  // склейка кусков + звук, без пересжатия видео
  const listPath = path.join(dir, "parts.txt");
  // длина куска — точная: в mp4 она округлена до мс (175 кадров = 5,833 с), и склейка сдвигала бы метки времени
  // следующего куска — кадры на стыке шли бы неровно (у Remotion метки ровные, у пульта — нет)
  fs.writeFileSync(listPath, pieces.map((pc) => `file '${pc.file.replace(/\\/g, "/").replaceAll("'", "'\\''")}'\nduration ${((pc.b - pc.a + 1) / P.fps).toFixed(6)}`).join("\n"), "utf8");
  await run(job, "ffmpeg", [
    "-y", "-f", "concat", "-safe", "0", "-i", listPath, "-i", audioPath,
    // Both ensemble streams already have a fixed end. With B frames, -shortest
    // can discard the last reordered packets when the AAC stream reaches EOF.
    "-map", "0:v", "-map", "1:a", "-c", "copy", "-movflags", "+faststart", ...(directed || P.toonTales ? [] : ["-shortest"]), out,
  ]);
  if (directed || P.toonTales) await verifyFrameCount(job, out, totalFrames);
  for (const pc of pieces) fs.rmSync(pc.file, { force: true });
  fs.rmSync(bundleDir, { recursive: true, force: true });

  Object.assign(ctx, { delayMs });
}
