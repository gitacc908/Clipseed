// Задача на сборку ролика: реестр задач, лог и стадия для окна, оценка остатка.
import crypto from "crypto";
import { metrics } from "./metrics.js";

export const jobs = new Map();

export function newJob(params) {
  const id = Date.now().toString(36) + crypto.randomBytes(2).toString("hex");
  const job = {
    id,
    params,
    status: "queued",
    stage: "В очереди",
    progress: 0,
    log: [],
    error: null,
    videoUrl: null,
    screenshots: [],
    sheetUrl: null,
    sheets: [],
    warnings: [],
    duration: null,
    voiceSeconds: null,
    segments: null,
    child: null,
    cancelled: false,
    timedOut: false,
    rendered: 0,
  };
  job.finished = new Promise((r) => (job._done = r));
  metrics.begin(job, "render", { theme: params?.theme, niche: params?.niche, fps: params?.fps, voiceMode: params?.voiceMode || "studio" });
  jobs.set(id, job);
  return job;
}

export const log = (job, msg) => {
  job.log.push(msg);
  if (job.log.length > 300) job.log.shift();
  console.log(`[${job.id}] ${msg}`);
};
export const setStage = (job, stage, progress) => {
  job.stage = stage;
  if (progress != null) job.progress = Math.max(job.progress, progress);
};

// Оценка остатка: по скорости рендера кадров + ~10 с на склейку и скриншоты
export function etaSeconds(j) {
  if (j.status !== "running" || !j.framesStartedAt || !j.totalFrames || j.rendered < 10) return null;
  const spent = (Date.now() - j.framesStartedAt) / 1000;
  const left = (spent / j.rendered) * (j.totalFrames - j.rendered);
  return Math.round(left + 10);
}
