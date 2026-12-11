// Этап «звук»: голос со сдвигом, музыка и звуковые эффекты сводятся ffmpeg в одну дорожку,
// куски кадров склеиваются с ней без пересжатия видео; временные куски и сборка проекта удаляются.
import fs from "fs";
import path from "path";
import { run } from "../proc.js";
import { log, setStage } from "../job.js";
import { sfxPlan } from "../sfx.js";
import { DUCK } from "./beat.js";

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
  const lift = beat && !P.muteVoice ? ",loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" : "";
  let filter = `[0:a]asetpts=PTS-STARTPTS${lift},adelay=${delayMs}:all=1${P.muteVoice ? ",volume=0" : ""},apad[v]`;
  const mixIn = ["[v]"];
  if (musicFile) {
    aArgs.push("-stream_loop", "-1", "-i", musicPath);
    const fadeOut = Math.max(1, duration - 1.5);
    // A beat reel's soundtrack starts on its first downbeat at full level, so the first frame lands on a hit, and
    // ducks under the closing line (./beat.js); other reels fade the music in under the voice.
    const duck = beat?.voiceAt != null ? `,volume='1-${(1 - DUCK).toFixed(2)}*clip((t-${Math.max(0, beat.voiceAt - 0.2).toFixed(3)})/0.25,0,1)':eval=frame` : "";
    filter += beat
      ? `;[1:a]atrim=start=${beat.musicStart.toFixed(3)},asetpts=PTS-STARTPTS,volume=${P.musicVolume}${duck},afade=t=in:st=0:d=0.02,afade=t=out:st=${fadeOut.toFixed(2)}:d=1.5[m]`
      : `;[1:a]volume=${P.musicVolume},afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOut.toFixed(2)}:d=1.5[m]`;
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
