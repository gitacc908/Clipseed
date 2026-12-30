// Озвучка через Lumean (lumean.app, публичный API): голос задаётся шаблоном из кабинета Lumean, текст уходит заказом,
// студия ждёт готовности и скачивает mp3 + тайминги слов (result.json, формат el-timestamps — его понимает readTimingWords).
// Ключ — переменная LUMEAN_KEY или файл voice-keys.json в папке студии ({"lumean": "…"}), не в git: у каждого свой.
// Нужные права ключа: voices.read, templates.read, templates.write, orders.write, orders.read, orders.download (пресет «full»).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ROOT, VOICE_UPLOADS } from "./config.js";
import { voiceRequest, voiceWait, voiceDownload, sharedVoice, checkVoice } from "./voice-request.js";
import { audioDuration } from "./proc.js";
import { readTimingWords } from "./voicefile.js";

const BASE = "https://api.lumean.app/api/public";
const KEYS_FILE = path.join(ROOT, "voice-keys.json");

export function lumeanKey() {
  if (process.env.LUMEAN_KEY) return process.env.LUMEAN_KEY;
  try { return JSON.parse(fs.readFileSync(KEYS_FILE, "utf8")).lumean || ""; } catch { return ""; }
}
export function saveLumeanKey(key) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(KEYS_FILE, "utf8")); } catch { /* нет файла */ }
  cur.lumean = String(key).trim();
  fs.writeFileSync(KEYS_FILE, JSON.stringify(cur, null, 2) + "\n");
}


// паузы — разметка Lumean {{pause=…}}: тишину вставляет сам Lumean, поставщику синтеза она не уходит и не оплачивается
export const PARA_PAUSE = 0.2, QUESTION_PAUSE = 0.5;
/**
 * Текст для заказа: абзацы через пустую строку, после абзаца — пауза PARA_PAUSE, после вопроса (и внутри абзаца, и в конце) —
 * QUESTION_PAUSE. «Why? Because…» → «Why? {{pause=0.5}} Because…».
 */
export function lumeanText(paras) {
  return paras.map((p) => {
    const t = String(p).trim().replace(/\?(["»”’')\]]*)\s+(?=\S)/g, `?$1 {{pause=${QUESTION_PAUSE}}} `);
    return t + ` {{pause=${/\?["»”’')\]]*$/.test(t) ? QUESTION_PAUSE : PARA_PAUSE}}}`;
  }).join("\n\n");
}

/** Запрос к API: ответ — data из конверта; ошибка — понятный текст (403 — нет прав у ключа, 402 — нет денег, 429 — подождать и повторить). */
async function api(method, p, body, options = {}) {
  const key = lumeanKey();
  if (!key) throw new Error("Нет ключа Lumean — вставьте его в шаге «Звук» (кабинет Lumean → «Мои API-ключи», пресет full)");
  for (let attempt = 0; ; attempt++) {
    const { response: r, data: j } = await voiceRequest(BASE + p, {
      method,
      headers: { "X-API-KEY": key, "X-Locale": "ru", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }, options);
    if (r.ok) return j.data;
    if (r.status === 429 && attempt < (options.retries ?? 6)) {
      const wait = Number(r.headers.get("retry-after")) || 5 * (attempt + 1);
      await voiceWait(wait * 1000, options);
      continue;
    }
    const why = r.status === 401 ? "ключ Lumean недействителен"
      : r.status === 403 ? "у ключа Lumean нет прав — в кабинете Lumean создайте ключ с пресетом «full» (нужны voices.read, templates.read, templates.write, orders.write, orders.read, orders.download)"
      : r.status === 402 ? "на балансе Lumean не хватает средств или закончилась квота подписки"
      : j.message || `ошибка ${r.status}`;
    throw new Error(`Lumean: ${why}${j.reason ? ` (${j.reason})` : ""}`);
  }
}

/** Голоса = шаблоны озвучки из кабинета Lumean: [{ id, name, service, voice }]. */
export async function lumeanTemplates({ withDelivery = false } = {}) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const d = await api("GET", `/templates?per_page=30&page=${page}`); // не больше 30 на страницу, страницы с единицы
    const list = d?.items ?? (Array.isArray(d) ? d : []);
    for (const t of list) {
      const tts = t.config?.tts_settings;
      if (!tts) continue; // только озвучка (не картинки, не музыка)
      const item = { id: t.id, name: t.name, service: t.service_key, voice: tts.voice_id ?? "" };
      if (withDelivery && t.service_key === "elevenlabs" &&
          ["eleven_multilingual_v2", "eleven_v3", "eleven_v4"].includes(tts.model_id)) {
        item.canAct = true;
      }
      if (withDelivery && t.service_key === "elevenlabs" && tts.model_id === "eleven_multilingual_v2") {
        item.delivery = { speed: tts.voice_settings?.speed ?? 1, stability: tts.voice_settings?.stability ?? 0.5 };
      }
      out.push(item);
    }
    const last = d?.last_page ?? 1;
    if (!list.length || page >= last) break;
  }
  return out;
}

/**
 * Каталог голосов ElevenLabs через Lumean (быстрый старт, шаг 1): поиск, язык (по умолчанию русский), пол.
 * Studio нумерует страницы с нуля, Lumean с единицы.
 */
export async function lumeanVoices({ search = "", lang = "ru", gender = "", page = 0 } = {}) {
  const q = new URLSearchParams({ provider: "elevenlabs", page: String(Math.max(0, Math.trunc(Number(page) || 0)) + 1), per_page: "30" });
  if (search) q.set("search", String(search).slice(0, 100));
  if (lang) q.set("language", lang);
  if (gender === "male" || gender === "female") q.set("gender", gender);
  const d = await api("GET", `/voices?${q}`);
  return {
    hasMore: !!d?.has_more,
    voices: (d?.items ?? []).map((v) => ({
      id: v.voice_id, name: v.name ?? v.voice_id, preview: v.preview_url ?? "",
      gender: v.gender ?? "", age: v.age ?? "", accent: v.accent ?? "", lang: v.language ?? "",
      desc: String(v.description ?? v.descriptive ?? v.use_case ?? "").slice(0, 120),
    })).filter((v) => v.id),
  };
}

/** Шаблон озвучки с этим голосом (быстрый старт, шаг 2): модель eleven_multilingual_v2, настройки по умолчанию. */
// settings — голос под стиль (server/style-voices.js): stability и speed; title — имя шаблона целиком.
export async function createLumeanTemplate(voiceId, name, settings = {}, title = "") {
  const t = await api("POST", "/templates", {
    service_key: "elevenlabs",
    name: title || `Студия · ${String(name || voiceId).slice(0, 60)}`,
    config: {
      tts_settings: {
        mode: "mode_v1", model_id: settings.model ?? "eleven_multilingual_v2", voice_id: voiceId, advanced_voice_settings: true,
        voice_settings: { stability: settings.stability ?? 0.5, similarity_boost: 0.75, use_speaker_boost: true, speed: settings.speed ?? 1.0 },
      },
    },
  });
  return { id: t.id, name: t.name, service: t.service_key, voice: voiceId };
}

// A dropped connection after submission can leave a completed recording on the
// service. Only repeat reads of an accepted order, never the order itself.
async function readAcceptedOrder(read, options) {
  for (let attempt = 0; ; attempt++) {
    try { return await read(); }
    catch (error) {
      checkVoice(options);
      const dropped = error instanceof TypeError && ["fetch failed", "terminated"].includes(error.message);
      if (attempt >= 2 || (!dropped && error.cause?.name !== "TimeoutError")) throw error;
      options.log?.(`Lumean: соединение прервалось, повторяю запрос по тому же заказу (${attempt + 1}/2)`);
      await voiceWait(1000 * (attempt + 1), options);
    }
  }
}

/** Скачать файл заказа по пути из result.files[] / service_files[] (путь → временная ссылка → файл). */
async function fetchFile(p, out, options) {
  await readAcceptedOrder(async () => {
    const d = await api("POST", "/storage/url", { path: p, download: true }, options);
    await voiceDownload(d.url, out, options);
  }, options);
}

/**
 * Озвучить текст голосом шаблона → { audio, timing } — имена файлов в .cache/voice_uploads (как «своя озвучка»).
 * Кэш по тексту и шаблону: тот же текст тем же голосом второй раз не заказывается (и не оплачивается).
 * timing — тайминги слов от Lumean (result.json) или "" — тогда студия распознает слова сама.
 */
const ordering = new Map(); // текст+голос → идущий заказ: повторное нажатие ждёт его, а не заказывает (и не оплачивает) второй
function speechIdentity(text, templateId, delivery) {
  // Preserve saved reads. Vocal acting selects the tag-capable model for this
  // request only. The voice id and the account template stay unchanged.
  let key = templateId + "|" + text, override;
  if (delivery !== undefined) {
    const { speed, stability, model } = delivery;
    if (model !== undefined && model !== "eleven_v4") throw new Error("Lumean: unsupported acting model.");
    if (!Number.isFinite(speed) || speed < 0.7 || speed > 1.2 ||
        !Number.isFinite(stability) || stability < 0 || stability > 1)
      throw new Error("Lumean: invalid speed or stability.");
    override = { tts_settings: { voice_settings: { speed, stability } } };
    if (model) Object.assign(override.tts_settings, { model_id: model, language_code: "en", advanced_voice_settings: true });
    key = JSON.stringify([model ? "acting-v4-en-1" : "performance-v1", templateId, text, speed, stability]);
  }
  return { k: crypto.createHash("sha1").update(key).digest("hex").slice(0, 16), override };
}

export function lumeanTakeId(text, templateId, delivery) {
  return "lumean_" + speechIdentity(text, templateId, delivery).k;
}

export function lumeanVoiceFile(text, templateId, log = () => {}, isCancelled = () => false, { signal, delivery } = {}) {
  const { k, override } = speechIdentity(text, templateId, delivery);
  return sharedVoice(ordering, k, (options) => orderVoice(k, text, templateId, options.log, options.isCancelled, { ...options, override }), log, isCancelled, signal);
}

async function orderVoice(key, text, templateId, log, isCancelled, options) {
  checkVoice(options);
  if (!templateId) throw new Error("Lumean: выберите голос (шаблон) в шаге «Звук»");
  const audio = `lumean_${key}.mp3`, timing = `lumean_${key}.json`;
  const A = path.join(VOICE_UPLOADS, audio), T = path.join(VOICE_UPLOADS, timing);
  if (fs.existsSync(A)) {
    log("🔁 Озвучка Lumean из прошлого раза (тот же текст и голос)");
    return { audio, timing: fs.existsSync(T) ? timing : "" };
  }
  log(`🎙 Lumean: заказ озвучки (${text.length} знаков)…`);
  const order = await api("POST", "/orders", { template_id: templateId, input_text: text, name: `motion-studio ${key}`,
    ...(options.override ? { config_override: options.override } : {}) }, options);
  try {
  let o = order, retried = false, lastPct = -1;
  const t0 = Date.now();
  for (;;) {
    if (isCancelled()) {
      throw new Error("Отменено");
    }
    o = await readAcceptedOrder(() => api("GET", `/orders/${order.id}`, undefined, options), options);
    if (o.status === "completed" || o.status === "result_delivered") break;
    if (o.status === "partially_completed" && !retried) {
      retried = true; // упавшие фрагменты — один повтор
      log("Lumean: часть фрагментов не озвучилась — повторяю их");
      await api("POST", `/orders/${order.id}/items/retry-failed`, undefined, options);
    } else if (["partially_completed", "failed", "cancelled", "compensated"].includes(o.status)) {
      throw new Error(`Lumean: озвучка не выполнена (${o.status})`);
    }
    const pct = Math.round(o.progress_percent ?? 0);
    if (pct !== lastPct && pct % 10 === 0) { lastPct = pct; log(`🎙 Lumean: ${pct}%`); }
    if (Date.now() - t0 > 60 * 60 * 1000) throw new Error("Lumean: озвучка не готова за час");
    await voiceWait(4000, options);
  }
  const files = o.result?.files ?? [], service = o.result?.service_files ?? [];
  const main = files.find((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f)) ?? files[0];
  if (!main) throw new Error("Lumean: в готовом заказе нет аудио");
  const tmp = A + ".part";
  await fetchFile(main, tmp, options);
  checkVoice(options);
  fs.renameSync(tmp, A);
  const tj = service.find((f) => /result\.json$/i.test(f));
  let got = "";
  if (tj) {
    try { await fetchFile(tj, T, options); got = timing; } catch (e) { checkVoice(options); log("⚠ Lumean: тайминги слов не скачались — распознаю сам: " + e.message); }
  }
  // тайминги должны совпадать со звуком (паузы {{pause}} вставлены в звук — учтены ли они в таймингах); нет — распознаём сами
  if (got) {
    try {
      const w = readTimingWords(T), dur = await audioDuration(A);
      const end = w.length ? w[w.length - 1].end : 0;
      if (!w.length || end > dur + 0.5 || end < dur - 3) throw new Error(`последнее слово в ${end.toFixed(1)} с, а звук ${dur.toFixed(1)} с`);
    } catch (e) {
      log("⚠ Lumean: тайминги слов не совпадают со звуком — распознаю слова сам (" + e.message + ")");
      fs.rmSync(T, { force: true });
      got = "";
    }
  }
  log(`🎙 Lumean: озвучка готова${got ? " (с таймингами слов)" : ""}`);
  return { audio, timing: got };
  } catch (e) {
    if (isCancelled()) await api("POST", `/orders/${order.id}/cancel`, undefined, { timeoutMs: 10000, retries: 0 }).catch(() => {});
    throw e;
  }
}
