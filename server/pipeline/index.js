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
    if (P.artMode==="auto") {
      const {prepareArtwork,reviewRender}=await import("./artwork.js");
      stages.splice(2,0,["artwork selection",prepareArtwork]);
      stages.push(["artwork review",reviewRender]);
    }
    if (P.secondLook) {
      const { reviewStoryRender } = await import("./secondlook.js");
      stages.push(["story frame review",reviewStoryRender]);
    }
    for (const [key, stage] of stages) {
      throwIfStopped(job);
      await metrics.measure(job, key, () => stage(ctx));
      if (key === "props") metrics.context(job, { videoSeconds: ctx.duration, width: ctx.width, height: ctx.height });
      throwIfStopped(job);
    }
    await metrics.measure(job, "publish", async () => {
      stageRenderText(ctx.output, path.join(RENDER_META, job.outName + ".json"), JSON.stringify(ctx.renderMeta));
      job.videoUrl = await publishRender(ctx.output, job, ctx.totalFrames / P.fps);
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
