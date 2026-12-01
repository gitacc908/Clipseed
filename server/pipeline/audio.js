// Этап «звук»: голос со сдвигом, музыка и звуковые эффекты сводятся ffmpeg в одну дорожку,
// куски кадров склеиваются с ней без пересжатия видео; временные куски и сборка проекта удаляются.
import fs from "fs";
import path from "path";
import { run } from "../proc.js";
import { log, setStage } from "../job.js";
import { sfxPlan } from "../sfx.js";

/** ctx после этапа «кадры» → готовый ролик ctx.out со звуком; + delayMs (сдвиг голоса для сведений о сборке). */
export async function audioStage(ctx) {
  const { job, P, dir, voicePath, lead, duration, musicFile, musicPath, out, totalFrames, pieces, bundleDir } = ctx;
  // звук: голос со сдвигом voiceDelay + музыка (громкость, плавное начало и конец) — как в AiWrapper/Paper
  setStage(job, "Сборка видео", 93);
  const audioPath = path.join(dir, "audio.m4a");
  const delayMs = Math.round((Math.round(lead * P.fps) / P.fps) * 1000);
  const aArgs = ["-y", "-i", voicePath];
  // asetpts: у вырезанного отрезка mp3 начинается не с нуля (служебная задержка кодировщика) — выравниваем начало
  // «Без голоса»: дорожка голоса остаётся основой длины, но тихая — в ролике только звуки и музыка
  let filter = `[0:a]asetpts=PTS-STARTPTS,adelay=${delayMs}:all=1${P.muteVoice ? ",volume=0" : ""},apad[v]`;
  const mixIn = ["[v]"];
  if (musicFile) {
    aArgs.push("-stream_loop", "-1", "-i", musicPath);
    const fadeOut = Math.max(1, duration - 1.5);
    filter += `;[1:a]volume=${P.musicVolume},afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOut.toFixed(2)}:d=1.5[m]`;
    mixIn.push("[m]");
  }
  // звуковые эффекты: метки [SFX]/[AMB] из рендера → файлы из sfx/ (свои) или assets/sfx (встроенные)
  if (P.sfx) {
    const plan = sfxPlan(job, totalFrames / P.fps, P.sfxVolume, musicFile ? 2 : 1, P.niche);
    aArgs.push(...plan.inputs);
    if (plan.filters.length) filter += ";" + plan.filters.join(";");
    mixIn.push(...plan.labels);
    if (plan.summary) log(job, "🔊 " + plan.summary);
  }
  let mapA = "[v]";
  if (mixIn.length > 1) {
    filter += `;${mixIn.join("")}amix=inputs=${mixIn.length}:duration=first:normalize=0,alimiter=limit=0.97:level=false[a]`;
    mapA = "[a]";
  }
  // схема смешивания бывает длинной (сотня звуков) — передаём файлом
  const filterPath = path.join(dir, "mix.txt");
  fs.writeFileSync(filterPath, filter, "utf8");
  // Also supported by Ubuntu 24.04's FFmpeg 6.1 (the -/ syntax needs newer FFmpeg).
  aArgs.push("-filter_complex_script", filterPath, "-map", mapA, "-t", (totalFrames / P.fps).toFixed(3), "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", audioPath);
  await run(job, "ffmpeg", aArgs);

  // склейка кусков + звук, без пересжатия видео
  const listPath = path.join(dir, "parts.txt");
  // длина куска — точная: в mp4 она округлена до мс (175 кадров = 5,833 с), и склейка сдвигала бы метки времени
  // следующего куска — кадры на стыке шли бы неровно (у Remotion метки ровные, у пульта — нет)
  fs.writeFileSync(listPath, pieces.map((pc) => `file '${pc.file.replace(/\\/g, "/").replaceAll("'", "'\\''")}'\nduration ${((pc.b - pc.a + 1) / P.fps).toFixed(6)}`).join("\n"), "utf8");
  await run(job, "ffmpeg", [
    "-y", "-f", "concat", "-safe", "0", "-i", listPath, "-i", audioPath,
    "-map", "0:v", "-map", "1:a", "-c", "copy", "-movflags", "+faststart", "-shortest", out,
  ]);
  for (const pc of pieces) fs.rmSync(pc.file, { force: true });
  fs.rmSync(bundleDir, { recursive: true, force: true });

  Object.assign(ctx, { delayMs });
}
