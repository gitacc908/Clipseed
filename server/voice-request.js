// Транспорт и совместное выполнение озвучки: отмена одного потребителя не отменяет остальных.
import fs from "fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";
import { killAll } from "./proc.js";

export const checkVoice = ({ signal, isCancelled } = {}) => {
  if (signal?.aborted || isCancelled?.()) throw new Error("Отменено");
};

export async function voiceWait(ms, options = {}) {
  checkVoice(options);
  await delay(Math.min(Math.max(ms, 0), 120000), undefined, { signal: options.signal });
  checkVoice(options);
}

export async function voiceRequest(url, init, options = {}, read = async (r) => {
  try { return await r.json(); }
  catch (e) { if (!r.ok && e instanceof SyntaxError) return {}; throw e; }
}) {
  checkVoice(options);
  const signal = AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(options.timeoutMs ?? 120000)]);
  try {
    const response = await fetch(url, { ...init, signal });
    const data = await read(response);
    checkVoice(options);
    return { response, data };
  } catch (e) {
    checkVoice(options);
    if (signal.aborted) throw new Error("Сервис озвучки не ответил вовремя", { cause: e });
    throw e;
  }
}

export async function voiceDownload(url, out, options) {
  const tmp = out + ".download";
  try {
    await voiceRequest(url, {}, { ...options, timeoutMs: 300000 }, async (r) => {
      if (!r.ok) throw new Error(`Файл озвучки не скачался (${r.status})`);
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(tmp), { signal: options?.signal });
    });
    fs.renameSync(tmp, out);
  } finally { fs.rmSync(tmp, { force: true }); }
}

export function sharedVoice(pending, key, work, log, isCancelled, signal) {
  const options = { isCancelled, signal };
  try { checkVoice(options); } catch (e) { return Promise.reject(e); }
  let entry = pending.get(key);
  if (entry?.job.controller.signal.aborted)
    return entry.promise.catch(() => {}).then(() => sharedVoice(pending, key, work, log, isCancelled, signal));
  if (!entry) {
    const job = { controller: new AbortController() };
    entry = { job, callers: new Set() };
    entry.promise = Promise.resolve().then(() => {
      checkVoice({ signal: job.controller.signal });
      return work({ job, signal: job.controller.signal, isCancelled: () => job.controller.signal.aborted,
        log: (line) => { for (const caller of entry.callers) caller.log(line); } });
    }).finally(() => { if (pending.get(key) === entry) pending.delete(key); });
    pending.set(key, entry);
  } else log("🎙 Этот текст уже озвучивается — жду тот же результат");
  return new Promise((resolve, reject) => {
    const caller = { log }; entry.callers.add(caller);
    let cancelled = false;
    const cancel = () => {
      if (cancelled) return;
      cancelled = true; entry.callers.delete(caller);
      if (!entry.callers.size) { entry.job.cancelled = true; killAll(entry.job); }
      else reject(new Error("Отменено"));
    };
    const timer = setInterval(() => { if (isCancelled()) cancel(); }, 100);
    timer.unref?.();
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted || isCancelled()) cancel();
    entry.promise.then((r) => cancelled ? reject(new Error("Отменено")) : resolve(r), (e) => reject(cancelled ? new Error("Отменено") : e)).finally(() => {
      clearInterval(timer); signal?.removeEventListener("abort", cancel); entry.callers.delete(caller);
    });
  });
}
