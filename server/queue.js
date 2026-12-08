// Очередь сборок: задачи идут строго по одной; таймаут, отмена, уборка старых задач, ответ для окна.
import fs from "fs";
import path from "path";
import { fmtTime } from "./util.js";
import { MAX_RENDER_MIN, ERROR_LOG, JOBS } from "./config.js";
import { killAll, waitForRuns } from "./proc.js";
import { throwIfStopped } from "./operation.js";
import { jobs, newJob, log, etaSeconds } from "./job.js";
import { execute } from "./pipeline/index.js";
import { metrics } from "./metrics.js";
import { recordCheck } from "./runlog.js";

export { jobs };

const queue = [];
let running = false;

async function pump() {
  if (running) return;
  const job = queue.shift();
  if (!job) return;
  running = true;
  job.status = "running";
  job.startedAt = Date.now();
  metrics.start(job);
  job.stage = "Запуск";
  const timer = setTimeout(() => {
    job.timedOut = true;
    killAll(job);
  }, MAX_RENDER_MIN * 60000);

  try {
    await execute(job);
    throwIfStopped(job);
    job.status = "done";
    job.stage = "Готово";
    job.progress = 100;
    fs.rmSync(ERROR_LOG, { force: true });
    log(job, `Готово за ${fmtTime((Date.now() - job.startedAt) / 1000)}`);
    for (const warning of job.warnings ?? []) recordCheck(job, "automatic checks", "note", { reason: warning });
    recordCheck(job, "render", "pass", { ms: Date.now() - job.startedAt });
  } catch (e) {
    killAll(job);
    await waitForRuns(job); // очередь остаётся занятой до завершения остальных процессов задачи
    if (job.cancelled) {
      job.status = "cancelled";
      job.stage = "Отменено";
    } else {
      job.status = "error";
      job.stage = "Ошибка";
      const tail = (e.tail || []).join("\n");
      job.error =
        (job.timedOut
          ? `Превышено время рендера (${MAX_RENDER_MIN} мин)\n`
          : "") +
        e.message +
        (tail ? "\n" + tail : "");
      fs.writeFileSync(ERROR_LOG, job.error, "utf8");
      log(job, "Ошибка: " + e.message);
      recordCheck(job, "render", "fail", { reason: job.error, ms: Date.now() - job.startedAt });
    }
  } finally {
    job.finishedAt = Date.now();
    clearTimeout(timer);
    metrics.context(job, { videoSeconds: job.duration, output: job.outName });
    await metrics.finish(job);
    running = false;
    job._done(job);
    // чистим старые задачи
    for (const [id, j] of jobs) {
      if (jobs.size <= 30) break;
      if (
        j.status === "done" ||
        j.status === "error" ||
        j.status === "cancelled"
      ) {
        jobs.delete(id);
        fs.rmSync(path.join(JOBS, id), { recursive: true, force: true });
      }
    }
    pump();
  }
}

export function enqueue(params) {
  const job = newJob(params);
  queue.push(job);
  pump();
  return job;
}

export function cancel(job) {
  if (job.status === "queued") {
    const index = queue.indexOf(job);
    if (index >= 0) queue.splice(index, 1);
    job.cancelled = true;
    job.status = "cancelled";
    job.stage = "Отменено";
    job.finishedAt = Date.now();
    metrics.finish(job).then(() => job._done(job));
  } else if (job.status === "running") {
    job.cancelled = true;
    killAll(job);
  }
}

export const view = (j) => ({
  id: j.id,
  status: j.status,
  stage: j.stage,
  progress: Math.round(j.progress),
  rendered: j.rendered,
  totalFrames: j.totalFrames,
  previewUrl: j.status === "running" && j.previewFile
    ? `/api/jobs/${j.id}/preview.jpg?frame=${j.previewFrame}` : undefined,
  log: j.log.slice(-60),
  error: j.error,
  videoUrl: j.videoUrl,
  artworkIssue: j.artworkIssue?.reason,
  // The frame review's verdict on the published video: verified, flagged (objections) or unreviewed.
  review: j.review,
  theme: j.params?.theme,
  sourcesUrl: j.videoUrl && j.sourcesSaved && j.outName ? `/renders/${encodeURIComponent(j.outName)}.sources.txt` : undefined, // «Хроника»: авторы и лицензии кадров
  screenshots: j.screenshots,
  sheetUrl: j.sheetUrl,
  sheets: j.sheets,
  warnings: j.warnings,
  shots: j.shots,
  duration: j.duration,
  voiceSeconds: j.voiceSeconds,
  voiceUsed: j.voiceUsed,
  queuePos: queue.indexOf(j) + 1,
  // время: сколько прошло, оценка остатка (по скорости рендера кадров), итог
  elapsed: j.startedAt ? Math.round(((j.finishedAt ?? Date.now()) - j.startedAt) / 1000) : null,
  eta: etaSeconds(j),
  metrics: metrics.view(j),
});
