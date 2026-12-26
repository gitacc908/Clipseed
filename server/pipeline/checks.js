import {checkMovie} from "./whatif-proof.js";
// Этап «проверки»: скриншоты и контактный лист для ИИ, замечания по готовому видео (пустые и застывшие кадры,
// ужатый текст, нет клипартов), сведения о сборке для склейки и адрес ролика.
import fs from "fs";
import path from "path";
import { clamp } from "../util.js";
import { jobShots } from "../screenshots.js";
import { run } from "../proc.js";
import { log, setStage } from "../job.js";
import { throwIfStopped } from "../operation.js";
import { typeNotes } from "../typecheck.js";
import { metrics } from "../metrics.js";
import { frameCheck, emptyNotes, textfitNotes, overlapNotes, offframeNotes, mapHideNotes, clutterNotes, sparseNotes, cutNotes, stillNotes } from "../notes.js";

const FONT = process.platform === "win32" ? "fontfile='C\\:/Windows/Fonts/arial.ttf':" : "";
const STAMP = "x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=4";
const SHEET_FRAMES = 20; // кадров на один лист (5×4): больше — ИИ не разглядит мелочи
const MAX_FRAMES = 80; // листов не больше 4

/**
 * Запасной способ, если рендер не дал меток [SHOT]: склейки сцен по смене картинки (ffmpeg scene), кадр — из середины каждой сцены;
 * сцена длиннее ~6 с (камера, долгий план) — несколько кадров через ~4 с. Склейки ближе 0.8 с — один переход.
 */
export async function sceneTimes(job, out, duration) {
  const cuts = [];
  await run(job, "ffmpeg", ["-hide_banner", "-i", out, "-an", "-vf", "scale=320:-2,select='gt(scene,0.3)',showinfo", "-f", "null", "-"],
    (line) => { const m = line.match(/pts_time:([\d.]+)/); if (m) cuts.push(Number(m[1])); });
  return timesFromCuts(cuts, duration);
}

/** Склейки → моменты кадров (чистая функция, для тестов). */
export function timesFromCuts(cuts, duration, maxFrames = MAX_FRAMES) {
  const b = [0];
  for (const c of [...cuts].sort((x, y) => x - y)) if (c - b[b.length - 1] >= 0.8 && duration - c >= 0.4) b.push(c);
  b.push(duration);
  let t = [];
  for (let i = 0; i < b.length - 1; i++) {
    const a = b[i], len = b[i + 1] - a, k = Math.max(1, Math.round(len / 4));
    for (let j = 0; j < k; j++) t.push(+(a + (len * (j + 0.5)) / k).toFixed(2));
  }
  // слишком много сцен — равномерно прореживаем до maxFrames, первый и последний кадр остаются
  if (t.length > maxFrames) t = Array.from({ length: maxFrames }, (_, i) => t[Math.round((i * (t.length - 1)) / (maxFrames - 1))]);
  return t;
}

/** Кадры в моменты times → листы по SHEET_FRAMES с таймкодом «м:сс.с»; возвращает адреса листов. */
export async function sheetsAt(job, out, times) {
  const shots = jobShots(job);
  fs.mkdirSync(shots.dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(shots.dir, ".sc-"));
  try {
    for (const [i, t] of times.entries()) {
      const stamp = `${Math.floor(t / 60)}\\:${(t % 60).toFixed(1).padStart(4, "0")}`;
      await run(job, "ffmpeg", ["-y", "-ss", t.toFixed(2), "-i", out, "-frames:v", "1", "-vf",
        `scale=480:-2,drawtext=${FONT}text='${stamp}':${STAMP}`, "-q:v", "3", path.join(tmp, `f_${String(i).padStart(3, "0")}.jpg`)]);
    }
    const urls = [];
    // кадры поровну между листами (21 → 11 + 10), а не 20 + 1
    const per = Math.ceil(times.length / Math.ceil(times.length / SHEET_FRAMES));
    for (let s = 0; s * per < times.length; s++) {
      const n = Math.min(per, times.length - s * per);
      const name = `sheet_${job.id}${s ? "_" + (s + 1) : ""}.jpg`;
      await run(job, "ffmpeg", ["-y", "-start_number", String(s * per), "-i", path.join(tmp, "f_%03d.jpg"), "-frames:v", "1",
        "-vf", `tile=5x${Math.ceil(n / 5)}:nb_frames=${n}:padding=4:color=white`, "-q:v", "3", path.join(shots.dir, name)]);
      urls.push(`${shots.url}/${name}`);
    }
    return urls;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** ctx после этапа «звук» → job.screenshots, job.sheetUrl / job.sheets, job.warnings, job.videoUrl. */
export async function checksStage(ctx) {
  const { job, P, voiceDur, intro, duration, width, height, out, totalFrames, delayMs } = ctx;
  const shots = jobShots(job);
  fs.mkdirSync(shots.dir, { recursive: true });
  // 7. Скриншоты для ИИ — до 20 равномерных кадров
  setStage(job, "Скриншоты", 96);
  try {
    const count = clamp(Math.ceil(duration * 2), 4, 20);
    await run(job, "ffmpeg", [
      "-y",
      "-i",
      out,
      "-vf",
      `fps=${(count / duration).toFixed(4)},scale=w=960:h=960:force_original_aspect_ratio=decrease:force_divisible_by=2`,
      "-frames:v",
      String(count),
      "-q:v",
      "4",
      path.join(shots.dir, "frame_%03d.jpg"),
    ]);
    job.screenshots = fs
      .readdirSync(shots.dir)
      .filter((f) => f.startsWith("frame_"))
      .sort()
      .map((f) => `${shots.url}/${f}`);
  } catch (e) {
    if (job.cancelled) throw e;
    log(job, `⚠ Скриншоты не созданы: ${e.message}`);
  }
  // Контактные листы: по кадру из середины каждой сцены (длинная сцена — каждые ~4 с), по 20 кадров на лист —
  // ИИ видит каждую сцену, а не равномерную выборку, где короткие сцены стикманов (2–3 с) проскакивают
  setStage(job, "Контактный лист", 97);
  try {
    // начала сцен — из меток [SHOT] рендера (время сцены + пауза перед голосом); нет меток — склейки по смене картинки
    // (a beat reel's voice starts on its end card, so its shot marks are already in reel time)
    const starts = [...(job.shotStarts ?? [])].map((t) => t + (ctx.beat || P.whatIf?.assets?.production==="ensemble" ? 0 : delayMs / 1000));
    const times = starts.length >= 2 ? timesFromCuts(starts, duration) : await sceneTimes(job, out, duration);
    job.sheets = await metrics.measure(job, "sheets", () => sheetsAt(job, out, times), { parent: "checks" });
    job.sheetUrl = job.sheets[0];
  } catch (e) {
    if (job.cancelled) throw e;
    log(job, `⚠ Контактный лист по сценам не создан (${e.message}) — равномерный`);
    try {
      const sheet = `sheet_${job.id}.jpg`;
      const n = clamp(Math.ceil(duration / 1.5), 6, 35);
      await run(job, "ffmpeg", [
        "-y", "-i", out, "-vf",
        `fps=${(n / duration).toFixed(4)},scale=480:-2,drawtext=${FONT}text='%{pts\\:hms}':${STAMP},tile=5x${Math.ceil(n / 5)}:padding=4:color=white`,
        "-frames:v", "1", "-q:v", "3", path.join(shots.dir, sheet),
      ]);
      job.sheetUrl = `${shots.url}/${sheet}`;
      job.sheets = [job.sheetUrl];
    } catch (e2) {
      if (job.cancelled) throw e2;
      log(job, `⚠ Контактный лист не создан: ${e2.message}`);
    }
  }

  // ошибки типов в коде сцены (server/typecheck.js) — замечание ИИ
  if (ctx.typeCheck) {
    const tn = typeNotes(await ctx.typeCheck);
    if (tn.length) {
      job.warnings = [...(job.warnings || []), ...tn];
      for (const w of tn) log(job, "💡 " + w);
    }
  }

  // Проверка готового видео на пустые кадры (предметы занимают мало места) — замечание уходит ИИ вместе с контактным листом
  if (P.code) {
    try {
      const fc = await metrics.measure(job, "framecheck", () => frameCheck(out, job), { parent: "checks" });
      // у «стикманов» белый лист с одним предметом — сам стиль; пустым считаем только почти голый кадр
      const fcs = P.theme === "stickman" ? { ...fc, empty: fc.empty.filter((tt) => (fc.frames.find((x) => x.t === tt)?.coverage ?? 0) < 0.03) } : fc;
      // у «Хроники» кадр всегда целиком — видео или фото: «пустых кадров» не бывает
      // These native passages receive a separate encoded-frame check of the requested hold and approach.
      const intendedHolds = P.secondLook ? job.segments : ctx.artwork?.kind === "storyboard" ? ctx.artwork.passages.flatMap(({shot}, i) =>
        (shot.phase || shot.curl === "half-hold" || (shot.pose === "movement" && ["start","end"].includes(shot.playback)))
          ? [job.segments[i]] : []) : [];
      const motionNotes = stillNotes(fc, P.theme, P.niche, intendedHolds, ranges => {
        if (ctx.artwork?.kind !== "storyboard") return;
        const issues = ctx.artwork.passages.flatMap((p, index) => {
          const seg = job.segments[index];
          if (!ranges.some(([a,b]) => Math.min(b,seg.end) - Math.max(a,seg.start) >= .5)) return [];
          return [{ index, quote:p.quote, revision:p.revision, key:p.assets?.find(a => a.id.startsWith("asset:"))?.id,
            reason:"The picture stays still through this spoken passage. Time a useful camera, phase or graphic change to the words using the existing art." }];
        });
        if (issues.length) job.motionIssue = { reason:issues[0].reason, issues, repairable:true };
      });
      const notes = (P.theme === "stock" || P.theme === "lesson" ? [] : emptyNotes(fcs)).concat(motionNotes, textfitNotes(job), overlapNotes(job), offframeNotes(job), mapHideNotes(job), clutterNotes(job), sparseNotes(job), cutNotes(job));
      if (job.noclip?.size)
        notes.push(`Нет клипартов: ${[...job.noclip].join(", ")} — вместо них стоит пустая рамка «?». Возьми встроенные (список CLIP_NAMES в инструкции) или попроси пользователя загрузить картинку с таким именем в «Мои материалы» (под стилями).`);
      if (notes.length) {
        job.warnings = [...(job.warnings || []), ...notes];
        for (const w of notes) log(job, "💡 " + w);
      }
    } catch (e) {
      if (job.cancelled) throw e;
      log(job, `⚠ Проверка кадров не выполнена: ${e.message}`);
    }
  }

  if(P.whatIf?.assets?.production==="ensemble"){
    try {
      await metrics.measure(job,"whatif-film",()=>checkMovie(ctx),{parent:"checks"});
    } catch (e){
      throwIfStopped(job);
      const note="What If · encoded action check unavailable: "+e.message;
      (job.warnings??=[]).push(note);log(job,note);
    }
  }
  throwIfStopped(job);
  ctx.renderMeta = {
    jobId: job.id, artMode: P.artMode, theme: P.theme, fps: P.fps, width, height, duration: totalFrames / P.fps,
    lead: delayMs / 1000, voiceEnd: delayMs / 1000 + voiceDur, intro,
  };
}
