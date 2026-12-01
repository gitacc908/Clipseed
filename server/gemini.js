// Google Gemini (выбор «gemini» в панели «🤖 ИИ-аккаунт»): прямые запросы в Gemini API по ключу из Google AI Studio,
// без Claude Code CLI. Бесплатный уровень (free tier) — с лимитом запросов в минуту и в день. Gemini видит картинки:
// контактные листы и листы кадров «Хроники», названные в задании путями, прикладываются к запросу (у Claude это делает Read).
import fs from "fs";
import path from "path";
import { ROOT, SHOTS } from "./config.js";
import { sleep } from "./util.js";
import { insideShots } from "./screenshots.js";

const API = process.env.STUDIO_GEMINI_API || "https://generativelanguage.googleapis.com/v1beta";
const KEY_FILE = process.env.STUDIO_GEMINI_KEY || path.join(ROOT, ".cache", "gemini-api-key");
// какую модель взять: своя через окружение или лучшая доступная ключу (см. pickModel)
const MODEL_FILE = process.env.STUDIO_GEMINI_MODEL_FILE || path.join(ROOT, ".cache", "gemini-model");
const TIMEOUT_MS = 12 * 60000;
const MAX_IMAGES = 10;
const MAX_WAITS = 6; // ожиданий минутного лимита на один запрос
const BUSY_WAITS = (process.env.STUDIO_GEMINI_BUSY_WAITS || "15,30,60").split(",").map(Number); // «модель перегружена» (503/500): подождать и повторить, потом — следующая модель

export const readGeminiKey = () => { try { return fs.readFileSync(KEY_FILE, "utf8").trim(); } catch { return ""; } };
const readModel = () => process.env.STUDIO_GEMINI_MODEL || (() => { try { return fs.readFileSync(MODEL_FILE, "utf8").trim(); } catch { return ""; } })();

/** Сколько ушло на Gemini с запуска сервера: запросы и токены (бесплатный уровень считает запросы — по ним видно, на сколько роликов хватит лимита). */
export const geminiUsage = { requests: 0, inTokens: 0, outTokens: 0, images: 0 };

const headers = (key) => ({ "content-type": "application/json", "x-goog-api-key": key });

/**
 * Модели в порядке выбора: новее — лучше; при равной версии стабильная лучше preview, flash лучше pro (у pro на бесплатном
 * уровне лимит в разы меньше). Только текстовые модели gemini-<версия>-(flash|pro) — без lite, image, tts, live, embedding.
 */
export function rankModels(names) {
  const parse = (n) => {
    const m = String(n).replace(/^models\//, "").match(/^gemini-(\d+(?:\.\d+)?)-(flash|pro)(-preview(?:-[\w-]+)?)?$/);
    return m ? { id: m[0], ver: Number(m[1]), pro: m[2] === "pro", preview: !!m[3] } : null;
  };
  return names.map(parse).filter(Boolean)
    .sort((a, b) => b.ver - a.ver || a.preview - b.preview || a.pro - b.pro)
    .map((x) => x.id);
}

/** Модели, доступные ключу (generateContent), лучшие — первыми. */
async function listModels(key) {
  const r = await fetch(`${API}/models?pageSize=1000`, { headers: headers(key), signal: AbortSignal.timeout(10000) });
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error("ключ не подошёл");
  if (!r.ok) throw new Error(`Gemini ответил ${r.status}`);
  const j = await r.json();
  return rankModels((j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name));
}

/** Состояние для окна: { ok, model, error, usage }. */
export async function geminiStatus() {
  const key = readGeminiKey();
  if (!key) return { ok: false, error: "нет ключа" };
  return { ok: true, model: readModel() || "выберется при первом запросе", usage: { ...geminiUsage } };
}

/** Сохранить ключ (проверив его списком моделей и запомнив лучшую); пустой — удалить. */
export async function setGeminiKey(key) {
  const k = String(key || "").trim();
  if (!k) { fs.rmSync(KEY_FILE, { force: true }); fs.rmSync(MODEL_FILE, { force: true }); return { ok: false, error: "нет ключа" }; }
  // форматы ключей Google: старый «AIza…» и новый «AQ.…» (с точкой)
  if (!/^[\w.-]{30,}$/.test(k)) throw new Error("Это не похоже на ключ Gemini: возьмите его в Google AI Studio → Get API key (начинается с AIza или AQ.)");
  let models;
  try { models = await listModels(k); }
  catch (e) { throw new Error(`Ключ Gemini не прошёл проверку: ${e.message}`); }
  if (!models.length) throw new Error("Ключу Gemini не доступна ни одна подходящая модель (gemini-…-flash / pro)");
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  fs.writeFileSync(KEY_FILE, k + "\n", { mode: 0o600 });
  fs.writeFileSync(MODEL_FILE, models[0], "utf8");
  return { ok: true, model: models[0] };
}

// ───────── картинки из задания ─────────
// пути к .jpg/.png в тексте задания (контактные листы, листы кадров) — только из папки снимков студии
// полный или относительный путь (папка снимков может быть задана относительной — STUDIO_SHOTS); чужие папки отсекает проверка ниже
const PATH_RE = /[^\s"'`<>|*?\n()]+\.(?:jpe?g|png)\b/gi;
export function imagesIn(text, root = SHOTS) {
  const out = [];
  for (const m of String(text).matchAll(PATH_RE)) {
    const f = path.resolve(m[0]);
    if (!insideShots(f, root) || out.includes(f)) continue;
    try {
      if (!insideShots(fs.realpathSync(f), fs.realpathSync(root))) continue;
      const st = fs.statSync(f);
      if (st.isFile() && st.size < 15e6) out.push(f);
    } catch {}
    if (out.length >= MAX_IMAGES) break;
  }
  return out;
}

// ───────── ответ и ошибки ─────────
const textOf = (j) => (j?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("");
/** Через сколько секунд повторить (минутный лимит): из RetryInfo; null — лимит дневной или время не сказано. */
export function retryAfter(err) {
  const det = err?.error?.details || [];
  const perDay = det.some((d) => (d.violations || []).some((v) => /PerDay/i.test(`${v.quotaId || ""} ${v.quotaMetric || ""}`)));
  if (perDay) return null;
  const ri = det.find((d) => /RetryInfo/.test(d["@type"] || ""));
  const s = ri?.retryDelay ? parseFloat(ri.retryDelay) : NaN;
  return Number.isFinite(s) ? s : 60;
}
// модель не входит в бесплатный уровень (лимит 0) или недоступна ключу — пробуем следующую
const notForKey = (status, msg) => status === 404 || status === 403 || /limit:\s*0\b|not (found|supported)|free.?tier/i.test(msg);

/**
 * Один запрос к Gemini: инструкция стиля — системной, задание (с приложенными картинками) — сообщением.
 * task: отмена (task.child.abort) и task.cancelled. Возвращает { text, model, turns, images }.
 */
export async function askGemini({ system, user }, task) {
  const key = readGeminiKey();
  if (!key) throw new Error("Нет ключа Gemini: вставьте его в панели «🤖 ИИ-аккаунт» (Google AI Studio → Get API key)");
  const imgs = imagesIn(user);
  const parts = [{ text: user + (imgs.length ? `\n\n(Картинки, названные выше путями, приложены к этому сообщению в том же порядке — ${imgs.length} шт.; инструмент Read не нужен.)` : "") }];
  for (const f of imgs) parts.push({ inline_data: { mime_type: /\.png$/i.test(f) ? "image/png" : "image/jpeg", data: fs.readFileSync(f).toString("base64") } });
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { maxOutputTokens: 65536, temperature: 0.7 },
  });
  let models = readModel() ? [readModel()] : [];
  if (!models.length) { models = await listModels(key); if (models[0]) fs.writeFileSync(MODEL_FILE, models[0], "utf8"); }
  let lastErr, overloaded = false;
  for (let mi = 0; mi < models.length && mi < 4; mi++) {
    const model = models[mi];
    for (let wait = 0; ; wait++) {
      if (task?.cancelled) throw new Error("Отменено");
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(new Error("timeout")), TIMEOUT_MS);
      if (task) task.child = { abort: () => ctl.abort(new Error("cancel")) };
      let r, j;
      try {
        r = await fetch(`${API}/models/${model}:generateContent`, { method: "POST", headers: headers(key), body, signal: ctl.signal });
        j = await r.json().catch(() => null);
      } catch (e) {
        if (task?.cancelled) throw new Error("Отменено");
        throw new Error(/timeout/.test(String(ctl.signal.reason?.message)) ? `Gemini не ответил за ${TIMEOUT_MS / 60000} мин` : `Нет связи с Gemini API (${e.message})`);
      } finally { clearTimeout(timer); if (task?.child?.abort) task.child = null; }
      geminiUsage.requests += 1;
      if (r.ok) {
        const text = textOf(j);
        const u = j?.usageMetadata || {};
        geminiUsage.inTokens += u.promptTokenCount || 0;
        geminiUsage.outTokens += (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0);
        geminiUsage.images += imgs.length;
        if (!text.trim()) throw new Error(`Gemini вернул пустой ответ (${j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || "без причины"})`);
        // запасная модель после перегрузки — только на этот раз; запоминаем лишь замену недоступной модели
        if (!overloaded && readModel() !== model) fs.writeFileSync(MODEL_FILE, model, "utf8");
        return { text, model: `Gemini (${model})`, turns: 1, images: imgs.length };
      }
      const msg = String(j?.error?.message || `код ${r.status}`).slice(0, 400);
      if (r.status === 400 && /api.?key/i.test(msg)) throw new Error(`Gemini не принял ключ — вставьте ключ заново в панели «🤖 ИИ-аккаунт». (${msg})`);
      if (r.status === 429 && !/limit:\s*0\b/.test(msg)) {
        const s = retryAfter(j);
        // какая квота сработала — Google пишет только в details (сообщение у всех одинаковое): в текст ошибки, чтобы было видно
        const quota = (j?.error?.details || []).flatMap((d) => d.violations || []).map((v) => `${v.quotaId || v.quotaMetric || ""}${v.quotaValue ? ` = ${v.quotaValue}` : ""}`).filter(Boolean).join("; ");
        if (s == null) {
          // дневная квота — у каждой модели своя: пробуем следующую, не запоминая её
          overloaded = true;
          lastErr = new Error(`Дневной лимит бесплатного Gemini исчерпан у всех моделей — обновится завтра (по времени Google). (${quota || msg})`);
          if (models.length === 1) models = [model, ...(await listModels(key)).filter((m) => m !== model)];
          break;
        }
        if (wait >= MAX_WAITS) throw new Error(`Gemini: лимит запросов в минуту не отпускает — попробуйте позже. (${quota || msg})`);
        const until = Date.now() + (Math.min(s, 120) + 2) * 1000;
        if (task) task.stage = `⏸ Лимит Gemini в минуту${quota ? ` (${quota})` : ""} — повтор через ${Math.ceil((until - Date.now()) / 1000)} с`;
        while (Date.now() < until) { if (task?.cancelled) throw new Error("Отменено"); await sleep(1000); }
        continue;
      }
      if (notForKey(r.status, msg)) {
        lastErr = new Error(`Модель ${model} недоступна этому ключу (${msg})`);
        // запомненная модель не подошла — берём список заново и идём по нему
        if (mi === 0 && models.length === 1) { models = [model, ...(await listModels(key)).filter((m) => m !== model)]; fs.rmSync(MODEL_FILE, { force: true }); }
        break;
      }
      // перегрузка у Google («high demand», 503) обычно на минуты: ждём с ростом паузы, потом пробуем следующую модель
      if (r.status >= 500) {
        if (wait < BUSY_WAITS.length) {
          const until = Date.now() + BUSY_WAITS[wait] * 1000;
          if (task) task.stage = `⏸ Gemini перегружен — повтор через ${BUSY_WAITS[wait]} с`;
          while (Date.now() < until) { if (task?.cancelled) throw new Error("Отменено"); await sleep(1000); }
          continue;
        }
        overloaded = true;
        lastErr = new Error(`Gemini перегружен (${model}) — попробуйте позже. (${msg})`);
        if (models.length === 1) models = [model, ...(await listModels(key)).filter((m) => m !== model)];
        break;
      }
      throw new Error(`Gemini: ${msg}`);
    }
  }
  throw lastErr ?? new Error("Gemini: нет доступной модели");
}
