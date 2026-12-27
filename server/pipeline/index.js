// Сборка ролика по этапам. Каждый этап берёт нужное из ctx и дописывает туда свои результаты.
import path from "path";
import { createWorkspace, syncStudioPreview } from "../workspace.js";
import { log } from "../job.js";
import { voiceStage } from "./voice.js";
import { propsStage } from "./props.js";
import { framesStage } from "./frames.js";
import { audioStage } from "./audio.js";
import { checksStage } from "./checks.js";
// «Фитнес» (личная ниша) — этап Blender подгружается только для неё
async function visualStages(ctx) {
  if (ctx.P.toonTales) return [["visual", (await import("./toon-frames.js")).toonFramesStage]];
  if (ctx.P.niche !== "fitness") return [["visual", framesStage]];
  const { parseShot, blenderPath, fitnessStage } = await import("../fitness.js");
  const shot = parseShot(ctx.P.code);
  if (Object.hasOwn(shot, "workout")) {
    const { renderWorkout } = await import("../fitness/workout.js");
    return [["visual", () => renderWorkout(ctx, shot, blenderPath({ workout: true }))]];
  }
  return [["blender", fitnessStage], ["visual", framesStage]];
}
import { typeNotes } from "../typecheck.js";
import { throwIfStopped } from "../operation.js";
import { RENDER_META } from "../renders.js";
import { stageRenderText, publishRender, discardRender } from "../render-output.js";
import { metrics } from "../metrics.js";
import fs from "fs";

/** Chronicle: subtitles, a description with chapters and a thumbnail in renders/youtube/<video>/, published with the video. */
async function stageYoutubeExtras(ctx) {
  const { job, P } = ctx;
  // Loaded only for Chronicle renders, so the pipeline's own imports stay as they were.
  const [{ RENDERS }, { inspectScene }, { youtubeExtras }] = await Promise.all([
    import("../config.js"), import("../motion-lab/moments.js"), import("../youtube.js")]);
  const props = JSON.parse(fs.readFileSync(ctx.propsPath, "utf8"));
  const shots = inspectScene(P.code, "chronicle").shots ?? [];
  const extras = await youtubeExtras({ props, shots, publicDir: ctx.publicDir, workDir: ctx.output.dir });
  const dir = path.join(RENDERS, "youtube", job.outName);
  stageRenderText(ctx.output, path.join(dir, "subtitles.srt"), extras.srt);
  stageRenderText(ctx.output, path.join(dir, "description.txt"), extras.description);
  if (extras.thumbnail) ctx.output.assets.set(path.join(dir, "thumbnail.jpg"), extras.thumbnail);
  log(job, `📺 YouTube: subtitles, description (${extras.chapters.length} chapters)${extras.thumbnail ? ", thumbnail" : ""}`);
}

/** Toon Tales keeps its picture free of words: the subtitles are a file beside the film. */
async function stageSubtitles(ctx) {
  const [{ RENDERS }, { subtitles }] = await Promise.all([import("../config.js"), import("../youtube.js")]);
  stageRenderText(ctx.output, path.join(RENDERS, "youtube", ctx.job.outName, "subtitles.srt"), subtitles(ctx.job.segments, 0));
}

export async function execute(job) {
  throwIfStopped(job);
  const P = job.params;
  const dir = createWorkspace(job.id);
  // голос этой задачи — в её папке: общий public/voiceover.mp3 могла бы перезаписать другая сборка, идущая параллельно
  const voicePath = path.join(dir, "voiceover.mp3");

  const ctx = { job, P, dir, voicePath };
  try {
    // «Фитнес»: после props кадры рендерит Blender (server/fitness.js), пульт кладёт надписи поверх
    const stages = [["voice", voiceStage], ["props", propsStage], ...await visualStages(ctx), ["audio", audioStage], ["checks", checksStage]];
    for (const [key, stage] of stages) {
      throwIfStopped(job);
      await metrics.measure(job, key, () => stage(ctx));
      if (key === "props") metrics.context(job, { videoSeconds: ctx.duration, width: ctx.width, height: ctx.height });
      throwIfStopped(job);
    }
    await metrics.measure(job, "publish", async () => {
      // The frame review's verdict travels with the video, so Exports can mark a flagged reel after a restart.
      stageRenderText(ctx.output, path.join(RENDER_META, job.outName + ".json"), JSON.stringify({ ...ctx.renderMeta, ...(job.review ? { review: job.review } : {}) }));
      if (P.theme === "chronicle") await stageYoutubeExtras(ctx).catch((e) => log(job, `⚠ YouTube extras not made: ${e.message}`));
      if (P.theme === "toontales") await stageSubtitles(ctx).catch((e) => log(job, `⚠ Subtitles not made: ${e.message}`));
      job.videoUrl = await publishRender(ctx.output, job, ctx.totalFrames / P.fps);
      try { ctx.frameCheckpoint?.clear(); } catch (error) { log(job,"What If checkpoint: "+error.message); }
      try { if (!ctx.workoutExport) syncStudioPreview(ctx); } catch (e) { log(job, `⚠ Предпросмотр Studio не обновлён: ${e.message}`); }
    });
  } catch (e) {
    // сборка упала — ошибки типов сцены часто и есть причина: дописываем их к ошибке (она уходит ИИ на правку)
    const tn = ctx.typeCheck && !job.cancelled && !job.timedOut ? typeNotes(await ctx.typeCheck) : [];
    if (tn.length && e instanceof Error) e.message += "\n\n" + tn[0];
    throw e;
  } finally {
    discardRender(ctx.output);
  }
}
