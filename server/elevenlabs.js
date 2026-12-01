// Озвучка напрямую через ElevenLabs (api.elevenlabs.io) — как Lumean, но без посредника: голос — voice_id из своих голосов
// ElevenLabs, текст уходит запросом text-to-speech/with-timestamps, студия склеивает mp3 частей и пишет тайминги слов
// ({ words: [...] } — формат readTimingWords). Ключ у каждого свой, только на его компьютере (не в git и не в пакете обновления):
// вставленный в окне (voice-keys.json, {"elevenlabs": "…"}) → переменная ELEVENLABS_API_KEY / ELEVENLABS_KEY → .env.local
// в папке студии (его пишет `npx @elevenlabs/cli onboard init`). Нужные права ключа: Text to Speech, Voices (read; write —
// чтобы «Взять» голос из каталога).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { parseEnv } from "util";
import { ROOT, VOICE_UPLOADS } from "./config.js";
import { voiceRequest, voiceWait, sharedVoice, checkVoice } from "./voice-request.js";
import { run, audioDuration } from "./proc.js";

const BASE = "https://api.elevenlabs.io";
const KEYS_FILE = path.join(ROOT, "voice-keys.json");
const ENV_FILE = path.join(ROOT, ".env.local");
const MODEL = "eleven_multilingual_v2";
const PART_CHARS = 2500; // часть одного запроса (у модели предел 10 000 знаков; короткие части реже падают и раньше видно ход)

export function elevenKey() {
  try { const k = JSON.parse(fs.readFileSync(KEYS_FILE, "utf8")).elevenlabs; if (k) return k; } catch { /* нет файла */ }
  if (process.env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_KEY) return process.env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_KEY;
  try { return parseEnv(fs.readFileSync(ENV_FILE, "utf8")).ELEVENLABS_API_KEY || ""; } catch { return ""; }
}
export function saveElevenKey(key) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(KEYS_FILE, "utf8")); } catch { /* нет файла */ }
  cur.elevenlabs = String(key).trim();
  fs.writeFileSync(KEYS_FILE, JSON.stringify(cur, null, 2) + "\n");
}

/** Запрос к API: ответ — JSON; ошибка — понятный текст (401 — ключ или квота, 429 — подождать и повторить). */
async function api(method, p, body, options = {}) {
  const key = elevenKey();
  if (!key) throw new Error("Нет ключа ElevenLabs — вставьте его в шаге «Звук» (elevenlabs.io → Developers → API Keys)");
  for (let attempt = 0; ; attempt++) {
    const { response: r, data: j } = await voiceRequest(BASE + p, {
      method,
      headers: { "xi-api-key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }, options);
    if (r.ok) return j;
    const st = j.detail?.status ?? "", msg = j.detail?.message ?? (typeof j.detail === "string" ? j.detail : "");
    // занято (много запросов разом, сервис перегружен) — подождать и повторить
    if ((r.status === 429 || r.status >= 500) && attempt < 6) {
      await voiceWait((Number(r.headers.get("retry-after")) || 5 * (attempt + 1)) * 1000, options);
      continue;
    }
    const why = st === "quota_exceeded" ? "закончились символы в подписке ElevenLabs"
      : st === "missing_permissions" ? `у ключа ElevenLabs нет прав (${msg}) — в настройках ключа включите Text to Speech и Voices`
      : r.status === 401 ? (msg || "ключ ElevenLabs недействителен")
      : st === "voice_limit_reached" ? "в аккаунте ElevenLabs нет места для нового голоса — удалите ненужный в My Voices"
      : msg || `ошибка ${r.status}`;
    throw new Error(`ElevenLabs: ${why}`);
  }
}

/** Свои голоса аккаунта (свои, клоны и взятые из каталога): [{ id, name, info }]. */
export async function elevenVoices() {
  const out = [];
  let token = "";
  for (let page = 0; page < 10; page++) {
    const d = await api("GET", `/v2/voices?page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ""}`);
    for (const v of d.voices ?? []) {
      const l = v.labels ?? {};
      out.push({ id: v.voice_id, name: v.name ?? v.voice_id, info: [l.gender, l.age, l.accent, v.category].filter(Boolean).join(", ") });
    }
    token = d.next_page_token ?? "";
    if (!d.has_more || !token) break;
  }
  return out;
}

/** Каталог голосов ElevenLabs (Voice Library): поиск, язык (по умолчанию русский), пол; страницы с нуля. */
export async function elevenLibrary({ search = "", lang = "ru", gender = "", page = 0 } = {}) {
  const q = new URLSearchParams({ page: String(page), page_size: "30" });
  if (search) q.set("search", String(search).slice(0, 100));
  if (lang) q.set("language", lang);
  if (gender === "male" || gender === "female") q.set("gender", gender);
  const d = await api("GET", `/v1/shared-voices?${q}`);
  return {
    hasMore: !!d.has_more,
    voices: (d.voices ?? []).map((v) => ({
      id: v.voice_id, owner: v.public_owner_id ?? "", name: v.name ?? v.voice_id, preview: v.preview_url ?? "",
      gender: v.gender ?? "", age: v.age ?? "", accent: v.accent ?? "", lang: v.language ?? "",
      desc: String(v.description ?? v.descriptive ?? v.use_case ?? "").slice(0, 120),
    })).filter((v) => v.id && v.owner),
  };
}

/** Взять голос из каталога в свои голоса аккаунта (так его можно озвучивать через API) → { id, name }. */
export async function addElevenVoice(owner, voiceId, name) {
  const d = await api("POST", `/v1/voices/add/${encodeURIComponent(owner)}/${encodeURIComponent(voiceId)}`, { new_name: `Студия · ${String(name || voiceId).slice(0, 60)}` });
  return { id: d.voice_id ?? voiceId, name };
}

/** Абзацы текста (с разметкой пауз Lumean {{pause=X}} — её пишет lumeanText и bilingual.js) → части до PART_CHARS знаков. */
function splitParts(text) {
  const parts = [];
  let cur = "";
  for (const para of String(text).split(/\n\s*\n/)) {
    if (cur && cur.length + para.length + 2 > PART_CHARS) { parts.push(cur); cur = ""; }
    cur = cur ? cur + "\n\n" + para : para;
  }
  if (cur) parts.push(cur);
  return parts;
}
// пауза Lumean → тег ElevenLabs (модель v2 понимает <break time="…s" />, до 3 с)
const toBreaks = (t) => t.replace(/\{\{pause=([\d.]+)\}\}/g, (_, s) => ` <break time="${Math.min(3, Number(s)).toFixed(1)}s" /> `);

/** Посимвольные тайминги ответа → слова со сдвигом off; кусочки тега <break …/> — не слова. */
function alignWords(al, off) {
  const out = [];
  let cur = null;
  const push = () => { if (cur && !/[<>]|^time=|^\/$/.test(cur.w)) out.push(cur); cur = null; };
  (al?.characters ?? []).forEach((ch, i) => {
    if (/\s/.test(ch)) return push();
    const s = al.character_start_times_seconds[i] + off, e = al.character_end_times_seconds[i] + off;
    if (!cur) cur = { w: ch, start: s, end: e };
    else { cur.w += ch; cur.end = e; }
  });
  push();
  return out;
}

/**
 * Озвучить текст голосом voiceId → { audio, timing } — имена файлов в .cache/voice_uploads (как «своя озвучка»).
 * Кэш по тексту и голосу: тот же текст тем же голосом второй раз не озвучивается (и символы не тратятся).
 */
const ordering = new Map(); // текст+голос → идущая озвучка: повторное нажатие ждёт её, а не тратит символы второй раз
export function elevenVoiceFile(text, voiceId, log = () => {}, isCancelled = () => false, { signal } = {}) {
  const k = crypto.createHash("sha1").update(`${voiceId}|${MODEL}|${text}`).digest("hex").slice(0, 16);
  return sharedVoice(ordering, k, (options) => synthVoice(k, text, voiceId, options.log, options.isCancelled, options), log, isCancelled, signal);
}

async function synthVoice(key, text, voiceId, log, isCancelled, options) {
  checkVoice(options);
  if (!voiceId) throw new Error("ElevenLabs: выберите голос в шаге «Звук»");
  const audio = `eleven_${key}.mp3`, timing = `eleven_${key}.json`;
  const A = path.join(VOICE_UPLOADS, audio), T = path.join(VOICE_UPLOADS, timing);
  if (fs.existsSync(A) && fs.existsSync(T)) {
    log("🔁 Озвучка ElevenLabs из прошлого раза (тот же текст и голос)");
    return { audio, timing };
  }
  const parts = splitParts(text);
  log(`🎙 ElevenLabs: озвучка (${text.replace(/\{\{pause=[\d.]+\}\}/g, "").length} знаков, частей: ${parts.length})…`);
  const tmp = path.join(VOICE_UPLOADS, `eleven_${key}_parts`);
  fs.mkdirSync(tmp, { recursive: true });
  const files = [], words = [];
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    if (isCancelled()) throw new Error("Отменено");
    const f = path.join(tmp, `${i}.mp3`), fj = f + ".json";
    // часть уже озвучена прошлой (прерванной) попыткой — не тратить символы снова
    if (!fs.existsSync(f) || !fs.existsSync(fj)) {
      const d = await api("POST", `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, {
        text: toBreaks(parts[i]), model_id: MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: 1.0 },
        // соседний текст — для ровной интонации на стыке частей (сам не озвучивается)
        previous_text: i > 0 ? toBreaks(parts[i - 1]).slice(-1000) : undefined,
        next_text: i < parts.length - 1 ? toBreaks(parts[i + 1]).slice(0, 1000) : undefined,
      }, options);
      if (!d.audio_base64) throw new Error("ElevenLabs: в ответе нет звука");
      fs.writeFileSync(fj, JSON.stringify(d.alignment ?? {}));
      fs.writeFileSync(f, Buffer.from(d.audio_base64, "base64"));
    }
    words.push(...alignWords(JSON.parse(fs.readFileSync(fj, "utf8")), off));
    off += await audioDuration(f);
    files.push(f);
    if (parts.length > 1) log(`🎙 ElevenLabs: часть ${i + 1} из ${parts.length}`);
  }
  // склейка частей в один mp3 (пересжатие — чтобы стыки шли ровно и длина совпадала с таймингами)
  const list = path.join(tmp, "list.txt");
  fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
  checkVoice(options);
  await run(options.job, "ffmpeg",["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c:a", "libmp3lame", "-b:a", "128k", A + ".part.mp3"]);
  checkVoice(options);
  fs.renameSync(A + ".part.mp3", A);
  fs.writeFileSync(T, JSON.stringify({ format: "studio-words/v1", source: "elevenlabs", voice: voiceId, words: words.map((w) => ({ word: w.w, start: +w.start.toFixed(3), end: +w.end.toFixed(3) })) }));
  fs.rmSync(tmp, { recursive: true, force: true });
  log(`🎙 ElevenLabs: озвучка готова (${Math.round(off)} с, слов: ${words.length})`);
  return { audio, timing };
}
