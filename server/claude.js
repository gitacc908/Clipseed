import { askGrok, grokStatus } from "./grok.js";
// Фоновый Claude: Claude Code CLI в режиме -p по аккаунту пользователя. Три способа входа — из окна студии:
// подписка Claude (Pro / Max), аккаунт Anthropic Console или свой ключ API (оба — оплата по использованию, без подписки).
// Без окна и без сохранения чата (--no-session-persistence); из инструментов — только Read (смотреть контактный лист).
// Запуск во временной папке: туда не попадают CLAUDE.md и память проекта, Claude видит только инструкцию и задание.
import { spawn } from "child_process";
import { randomUUID } from "crypto";
import fs from "fs";
import { throwIfStopped } from "./operation.js";
import os from "os";
import path from "path";
import { SHOTS, ROOT } from "./config.js";
import { sleep } from "./util.js";
import { askGemini, geminiStatus } from "./gemini.js";
import { askCodex, codexStatus } from "./codex.js";
import { DEMO } from "./demo.js";

const WIN_CLI = path.join(process.env.APPDATA || "", "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
export const CLAUDE_BIN = process.env.CLAUDE_BIN || (process.platform === "win32" && fs.existsSync(WIN_CLI) ? WIN_CLI : "claude");
const WORK = path.join(os.tmpdir(), "motion-studio-claude");
const TIMEOUT_MS = 20 * 60000; // длинная инструкция + большой Scene.tsx: обычно 2–6 мин
// модель фонового Claude — выбор в панели «ИИ-аккаунт»: Sonnet (по умолчанию, высокий уровень усилий — расход лимита
// в разы меньше) или Opus (сложные ролики; только Opus — без перехода на Sonnet, недоступен — ошибка). Хранится в .cache этого компьютера.
const MODEL_FILE = process.env.STUDIO_CLAUDE_MODEL || path.join(ROOT, ".cache", "claude-model");
export const getModelChoice = () => { if (DEMO) return "gemini"; try { const m = fs.readFileSync(MODEL_FILE, "utf8").trim(); return ["opus", "local", "deepseek", "gemini", "codex", "grok"].includes(m) ? m : "sonnet"; } catch { return "codex"; } };
export function setModelChoice(m) {
  if (!["sonnet", "opus", "local", "deepseek", "gemini", "codex", "grok"].includes(m)) throw new Error("Модель: sonnet, opus, local, deepseek, gemini, codex или grok");
  fs.mkdirSync(path.dirname(MODEL_FILE), { recursive: true });
  fs.writeFileSync(MODEL_FILE, m, "utf8");
  return m;
}
export const modelOrder = () => ({ opus: ["opus"], local: ["local"], deepseek: ["deepseek"], gemini: ["gemini"], codex: ["codex"], grok: ["grok"] })[getModelChoice()] ?? ["sonnet"];
/** Модель не от Anthropic (локальная, DeepSeek, Gemini): без лимитов подписки Claude, правки — на ней же. */
export const OTHER_MODELS = ["local", "deepseek", "gemini", "codex", "grok"];
// Codex only generates images; every text and picture review runs on Claude: the panel's Claude model, else Opus.
export const claudeModel = () => ["opus", "sonnet"].includes(getModelChoice()) ? getModelChoice() : "opus";
/** Из них видят картинки (контактные листы, кадры «Хроники») — им листы прикладываются к запросу (server/gemini.js). */
export const SEES_IMAGES = ["gemini", "codex", "grok"];
const SONNET_EFFORT = "high"; // уровень усилий Claude (Sonnet и Opus), если запрос не задал свой

// Локальная модель (выбор «local»): тот же Claude Code CLI, но запросы уходят в Ollama на этом компьютере —
// без аккаунта, лимитов и интернета. Модель — своя сборка с длинным контекстом (ollama create … PARAMETER num_ctx 65536).
export const LOCAL_MODEL = process.env.STUDIO_LOCAL_MODEL || "gemma4-studio";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const LOCAL_TIMEOUT_MS = 45 * 60000; // локальная модель пишет 25–30 токенов/с: Scene.tsx ~5–10 мин, с запасом на медленные модели
const localEnv = () => { const e = { ...process.env, ANTHROPIC_BASE_URL: OLLAMA_URL, ANTHROPIC_AUTH_TOKEN: "ollama" }; delete e.ANTHROPIC_API_KEY; return e; };
export const modelLabel = (m) => (m === "local" ? `локальная модель ${LOCAL_MODEL}` : m === "grok" ? "Grok" : m === "deepseek" ? "DeepSeek" : m === "gemini" ? "Gemini" : m === "codex" ? "Codex" : `Claude (${m})`);

// DeepSeek (выбор «deepseek»): тот же CLI, запросы — в API DeepSeek в формате Anthropic, оплата с баланса DeepSeek по ключу.
// Имя модели — алиас opus: DeepSeek сам сопоставляет claude-opus-* с deepseek-v4-pro (остальные имена — с v4-flash).
const DEEPSEEK_URL = "https://api.deepseek.com/anthropic";
const DS_KEY_FILE = process.env.STUDIO_DEEPSEEK_KEY || path.join(ROOT, ".cache", "deepseek-api-key");
const readDsKey = () => { try { return fs.readFileSync(DS_KEY_FILE, "utf8").trim(); } catch { return ""; } };
const deepseekEnv = () => { const e = { ...process.env, ANTHROPIC_BASE_URL: DEEPSEEK_URL, ANTHROPIC_AUTH_TOKEN: readDsKey() }; delete e.ANTHROPIC_API_KEY; return e; };

/** Баланс DeepSeek по ключу: { ok, balance, error }. Заодно проверка, что ключ живой. */
export async function deepseekBalance(key = readDsKey()) {
  if (!key) return { ok: false, error: "нет ключа" };
  try {
    const r = await fetch("https://api.deepseek.com/user/balance", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401 || r.status === 403) return { ok: false, error: "ключ не подошёл" };
    if (!r.ok) return { ok: false, error: `DeepSeek ответил ${r.status}` };
    const j = await r.json();
    const b = (j.balance_infos || [])[0];
    return { ok: true, available: !!j.is_available, balance: b ? `${b.total_balance} ${b.currency}` : "" };
  } catch (e) { return { ok: false, error: `нет связи с api.deepseek.com (${e.message})` }; }
}
/** Сохранить ключ DeepSeek (проверив его); пустой — удалить. */
export async function setDeepseekKey(key) {
  const k = String(key || "").trim();
  if (!k) { fs.rmSync(DS_KEY_FILE, { force: true }); return { ok: true }; }
  if (!/^sk-[\w-]{16,}$/.test(k)) throw new Error("Это не похоже на ключ DeepSeek: он начинается с sk- (platform.deepseek.com → API keys)");
  const b = await deepseekBalance(k);
  if (!b.ok) throw new Error(`Ключ DeepSeek не прошёл проверку: ${b.error}`);
  fs.mkdirSync(path.dirname(DS_KEY_FILE), { recursive: true });
  fs.writeFileSync(DS_KEY_FILE, k + "\n", { mode: 0o600 });
  return b;
}

// Свой ключ API (вход без подписки): лежит в .cache этого компьютера, в git, обновления и zip материалов не попадает.
// Есть ключ — CLI получает его в ANTHROPIC_API_KEY и работает по нему, даже если вошли и по подписке.
const KEY_FILE = process.env.STUDIO_CLAUDE_KEY || path.join(ROOT, ".cache", "claude-api-key");
const readKey = () => { try { return fs.readFileSync(KEY_FILE, "utf8").trim(); } catch { return ""; } };
const cliEnv = () => { const key = readKey(); return key ? { ...process.env, ANTHROPIC_API_KEY: key } : process.env; };

const SYSTEM = "Ты — сценарист и режиссёр моушн-роликов, работаешь внутри студии без человека: твой ответ разбирает программа. " +
  "Следуй инструкции из сообщения. Ничего не запускай и не создавай файлов; инструмент Read — только чтобы посмотреть картинку, если о ней попросят.";

function killTree(child) {
  if (child?.abort) return child.abort(); // запрос к Gemini API — не процесс, а fetch
  if (!child?.pid) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGKILL");
}

/**
 * Инструкция стиля (всё до «# ЗАДАНИЕ / ПРАВКА ОТ СТУДИИ») уходит в системный промпт, задание — сообщением.
 * Системный промпт одинаков во всех запросах одного стиля — Claude берёт его из кэша, а кэш почти не тратит лимит.
 */
export function splitPrompt(prompt) {
  const i = prompt.search(/\n\n---\n\n# (ЗАДАНИЕ|ПРАВКА) ОТ СТУДИИ/);
  return i < 0 ? { system: SYSTEM, user: prompt } : { system: SYSTEM + "\n\n---\n\n" + prompt.slice(0, i).trim(), user: prompt.slice(i).replace(/^\n\n---\n\n/, "") };
}

/**
 * Один запрос к CLI: задание уходит через stdin, ответ — JSON с полем result. task нужен для отмены (task.child).
 * --strict-mcp-config и --setting-sources project: без MCP-серверов, плагинов и настроек пользователя — иначе их
 * описания (~115 тыс. токенов на запрос при подключённых MCP) уходят в каждый запрос и съедают лимит.
 */
// Pictures for a Claude review travel inside the message (stream-json input): one turn, no file permissions needed.
const MEDIA = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
function imageBlock(file) {
  const type = MEDIA[path.extname(file).toLowerCase()];
  if (!type) throw new Error(`Unsupported review image: ${path.basename(file)}`);
  const data = fs.readFileSync(file);
  if (data.length > 5 * 1024 * 1024) throw new Error(`Review image over 5 MB: ${path.basename(file)}`);
  return { type: "image", source: { type: "base64", media_type: type, data: data.toString("base64") } };
}
const resultEvent = (out) => out.trim().split("\n").map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter((e) => e?.type === "result").pop() ?? null;

function once(prompt, model, task, effort = SONNET_EFFORT, timeoutMs = 0, images = []) {
  if (model === "grok") return askGrok(splitPrompt(prompt), task, { timeoutMs });
  if (model === "gemini") return askGemini(splitPrompt(prompt), task);
  if (model === "codex") return askCodex(splitPrompt(prompt), task, { timeoutMs, ...(images.length ? { reviewImages: images } : {}) });
  fs.mkdirSync(WORK, { recursive: true });
  const { system, user } = splitPrompt(prompt);
  // Unique per request: parallel productions can ask in the same millisecond, and each request deletes its file when done.
  const sysFile = path.join(WORK, `system-${process.pid}-${Date.now()}-${randomUUID()}.md`);
  fs.writeFileSync(sysFile, system, "utf8");
  const local = model === "local", ds = model === "deepseek", other = local || ds;
  if (ds && !readDsKey()) return Promise.reject(new Error("Нет ключа DeepSeek: вставьте его в панели «🤖 ИИ-аккаунт» (platform.deepseek.com → API keys)"));
  const pictures = images.length > 0 && !other;
  let message;
  try { message = pictures && JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: user }, ...images.map(imageBlock)] } }) + "\n"; }
  catch (e) { fs.rmSync(sysFile, { force: true }); return Promise.reject(e); }
  // не-Anthropic моделям — без инструментов: картинки контактного листа они не смотрят, а вызовы Read путают маленькие модели
  const args = ["-p", "--model", local ? LOCAL_MODEL : ds ? "opus" : model, "--output-format", pictures ? "stream-json" : "json", "--no-session-persistence",
    ...(pictures ? ["--input-format", "stream-json", "--verbose"] : []),
    ...(other ? ["--tools", ""] : ["--tools", "Read", "--allowedTools", "Read", "--add-dir", path.resolve(SHOTS)]),
    "--system-prompt-file", sysFile, "--strict-mcp-config", "--setting-sources", "project"];
  // уровень усилий — и для Opus: по умолчанию у Opus 5.5 он medium, для длинного Scene.tsx этого мало
  if (!other) args.push("--effort", effort);
  const limitMs = timeoutMs || (local ? LOCAL_TIMEOUT_MS : TIMEOUT_MS);
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, args, { cwd: WORK, windowsHide: true, env: local ? localEnv() : ds ? deepseekEnv() : cliEnv() });
    child.on("close", () => fs.rmSync(sysFile, { force: true }));
    if (task) task.child = child;
    const timer = setTimeout(() => { child.hung = true; killTree(child); }, limitMs);
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => reject(new Error(`Не удалось запустить Claude Code (${CLAUDE_BIN}): ${e.message}. Установите: npm install -g @anthropic-ai/claude-code`)));
    child.on("close", (code) => {
      clearTimeout(timer);
      if (task?.child === child) task.child = null;
      try { throwIfStopped(task); } catch (e) { return reject(e); }
      if (child.hung) return reject(new Error(`${local ? "Локальная модель" : ds ? "DeepSeek" : "Claude"} не ответил${local ? "а" : ""} за ${limitMs / 60000} мин`));
      let j = null;
      try { j = pictures ? resultEvent(out) : JSON.parse(out); } catch {}
      // в modelUsage бывает и Haiku — Claude Code берёт её для служебных мелочей; показываем модель ответа
      const used = Object.keys(j?.modelUsage ?? {}).filter((m) => !/haiku/i.test(m));
      // turns > 1 — Claude пользовался инструментом (Read контактного листа)
      // cost — цена ответа по тарифу API (по подписке не списывается, но лимит расходуется примерно так же)
      // цену CLI считает по тарифу Claude — для DeepSeek и локальной модели она неверна, не показываем
      if (j && !j.is_error && typeof j.result === "string") {
        if (!other && Number.isFinite(j.total_cost_usd)) spent.usd += j.total_cost_usd;
        return resolve({ text: j.result, model: ds ? "DeepSeek" : used.join(", ") || model, turns: j.num_turns ?? 1, cost: other ? undefined : j.total_cost_usd });
      }
      const msg = (j?.result || err || out || `код ${code}`).toString().trim().slice(0, 600);
      if (local && /ECONNREFUSED|connect|fetch failed|not found|404/i.test(msg))
        return reject(new Error(`Локальная модель недоступна: запустите Ollama и проверьте, что модель ${LOCAL_MODEL} есть в «ollama list». (${msg})`));
      if (ds && /\b401\b|auth|api.?key/i.test(msg)) return reject(new Error(`DeepSeek не принял ключ — вставьте ключ заново в панели «🤖 ИИ-аккаунт». (${msg})`));
      if (ds && /\b402\b|insufficient|balance/i.test(msg)) return reject(new Error(`На балансе DeepSeek закончились деньги — пополните на platform.deepseek.com. (${msg})`));
      reject(new Error(other ? msg : explain(msg)));
    });
    child.stdin.end(pictures ? message : user, "utf8");
  });
}

/** Ошибка CLI → понятный текст для окна (вход, ключ, деньги на счёте Console). */
export function explain(msg) {
  if (/invalid (x-)?api.?key|api key.*invalid|fix external api key/i.test(msg)) return `Ключ API не подошёл: войдите в Claude заново (панель «🤖 ИИ-аккаунт» в окне студии). (${msg})`;
  if (/credit balance|insufficient.*(credit|fund)|billing/i.test(msg)) return `На счёте Anthropic Console закончились деньги — пополните баланс на console.anthropic.com (Billing). (${msg})`;
  if (/log ?in|logged|auth|\/login/i.test(msg)) return `Claude Code не вошёл в аккаунт: войдите в панели «🤖 ИИ-аккаунт» окна студии. (${msg})`;
  return msg;
}

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/**
 * Ответ Claude Code — «лимит исчерпан»? Тогда когда он обновится: Date, null — лимит, но время не сказано;
 * undefined — это не лимит. Понимает «usage limit reached|1760000000» и «5-hour limit reached ∙ resets 2pm» /
 * «resets 3:30pm (Asia/Bishkek)» / «resets Mon 9am» (время — по часам этого компьютера).
 */
export function limitReset(msg, now = new Date()) {
  const s = String(msg);
  if (!/usage limit|limit reached|hit your (usage )?limit|out of (extra )?usage|rate.?limit|(5-hour|weekly|session|opus) limit/i.test(s)) return undefined;
  const ep = s.match(/\|(\d{10})\b/);
  if (ep) return new Date(Number(ep[1]) * 1000);
  const m = s.match(/resets?\s+(?:at\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)\w*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  let h = Number(m[2]) % 24;
  const min = Number(m[3] || 0), ap = (m[4] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  const d = new Date(now);
  d.setHours(h, min, 0, 0);
  if (m[1]) { const want = DAYS.indexOf(m[1].toLowerCase()); while (d.getDay() !== want || d <= now) d.setDate(d.getDate() + 1); }
  else if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}
const hhmm = (ms) => new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

/**
 * Запрос к модели из панели (getModelChoice): Sonnet; или Opus, при ошибке — Sonnet. onStage(текст) показывает ход в окне.
 * Лимит подписки исчерпан у обеих моделей — ждёт, пока он обновится (время из ответа Claude + 2 мин; не сказано —
 * 30 мин), и повторяет тот же запрос; дольше суток — ошибка (недельный лимит): продолжать вручную.
 * only — свой список моделей (правки на Sonnet ради лимита: ["sonnet"]); выбран Opus — всё только на Opus, only не действует.
 * timeoutMs — свой срок на один ответ (проверка кадров — минуты, а не 20 мин); noWait — лимит исчерпан: ошибка сразу, без ожидания
 * сброса (проверка кадров идёт внутри рендера — ждать часами нельзя, подбор обойдётся без неё).
 */
/** Сколько всего ушло на Claude с запуска сервера (цена по тарифу API): «Ролик целиком» берёт разницу в начале и в конце —
 *  туда попадают написание, правки и проверка стоковых кадров. */
export const spent = { usd: 0 };

// use — one named model regardless of the panel choice (topic scripts go to Claude while Codex runs the panel).
// images — picture files a Claude model sees inside the message (artwork and frame reviews).
export async function askClaude(prompt, task, onStage = () => {}, { only, effort, needsClaude, timeoutMs = 0, noWait = false, use, images = [] } = {}) {
  for (let waits = 0; ; waits++) {
    let last, limited;
    // выбран Opus — каждый запрос (написание, правки, проверка кадров) только на Opus, без перехода на Sonnet
    // выбрана локальная модель или DeepSeek — всё на ней, и правки тоже (only — экономия лимита Claude, им он не нужен);
    // кроме запросов с картинками (needsClaude): эти модели картинки не смотрят
    const choice = getModelChoice();
    const other = OTHER_MODELS.includes(choice) && (!needsClaude || SEES_IMAGES.includes(choice));
    const claudeOnly = (ms) => ms.filter((m) => !OTHER_MODELS.includes(m));
    const models = use ? [use] : other ? [choice] : choice === "opus" ? ["opus"] : only?.length ? only : claudeOnly(modelOrder());
    for (const model of models.length ? models : ["sonnet"]) {
      throwIfStopped(task);
      onStage(`${modelLabel(model)} пишет ответ…`);
      try { const answer = await once(prompt, model, task, effort, timeoutMs, images); throwIfStopped(task); return answer; }
      catch (e) {
        last = e;
        throwIfStopped(task);
        if (task?.cancelled || OTHER_MODELS.includes(model) ||/не вошёл|Не удалось запустить|Ключ API не подошёл|закончились деньги/.test(e.message)) throw e;
        const r = limitReset(e.message);
        limited = r === undefined ? undefined : r; // ждать — только если и последняя модель упёрлась в лимит
      }
    }
    if (limited === undefined || waits >= 8) throw last;
    if (noWait) throw new Error("Лимит Claude исчерпан — " + last.message.slice(0, 160));
    const at = limited && limited.getTime() > Date.now() ? limited.getTime() + 2 * 60e3 : Date.now() + 30 * 60e3;
    if (at - Date.now() > 26 * 3600e3)
      throw new Error(`Лимит Claude исчерпан до ${limited.toLocaleString("ru-RU")} — это дольше суток. Когда лимит обновится, нажмите «Продолжить». (${last.message.slice(0, 200)})`);
    if (task) task.limitUntil = at;
    onStage(`⏸ Лимит Claude исчерпан — продолжу сам в ${hhmm(at)}${limited ? "" : " (время сброса Claude не назвал — пробую каждые 30 мин)"}`);
    while (Date.now() < at) { throwIfStopped(task); await sleep(5000); }
    if (task) task.limitUntil = null;
  }
}

/**
 * Вошёл ли CLI в аккаунт: { installed, loggedIn, account, plan, method, login }. method: "subscription" — подписка
 * Claude, "console" — аккаунт Anthropic Console, "api_key" — свой ключ; login — идёт ли вход из окна.
 */
/** Ollama запущена и в ней есть локальная модель студии? { name, ok, error } */
export async function localStatus() {
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2000) });
    const names = ((await r.json()).models || []).map((m) => m.name);
    const ok = names.some((n) => n === LOCAL_MODEL || n === `${LOCAL_MODEL}:latest`);
    return { name: LOCAL_MODEL, ok, error: ok ? "" : `в Ollama нет модели ${LOCAL_MODEL}` };
  } catch { return { name: LOCAL_MODEL, ok: false, error: "Ollama не запущена" }; }
}

export async function claudeStatus() {
  const [s, local, deepseek, gemini, codex] = await Promise.all([cliStatus(), localStatus(),
    readDsKey() ? (getModelChoice() === "deepseek" ? deepseekBalance() : { ok: true, balance: "" }) : { ok: false, error: "нет ключа" }, geminiStatus(), codexStatus()]);
  return { ...s, model: getModelChoice(), local, deepseek, gemini, codex, grok: grokStatus() };
}
function cliStatus() {
  return new Promise((resolve) => {
    const child = spawn(CLAUDE_BIN, ["auth", "status"], { windowsHide: true, env: cliEnv() });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => resolve({ installed: false, loggedIn: false, login: loginView() }));
    child.on("close", () => {
      try {
        const j = JSON.parse(out);
        const plan = j.subscriptionType || "";
        const method = j.authMethod === "api_key" || j.apiKeySource ? "api_key" : plan ? "subscription" : j.loggedIn ? "console" : "";
        resolve({ installed: true, loggedIn: !!j.loggedIn, account: j.email || j.account?.email || "", plan, method, login: loginView(), model: getModelChoice() });
      } catch { resolve({ installed: true, loggedIn: false, login: loginView(), model: getModelChoice() }); }
    });
  });
}

// ───────── Вход в аккаунт Claude из окна студии (у каждого коллеги — своя подписка) ─────────
// `claude auth login` сам открывает браузер по умолчанию и, если вход прошёл там, завершается сам.
// Запасной путь: ссылка из его вывода (страница входа показывает код) — код из окна уходит ему в stdin.
// Пока вход не закончен, прежний аккаунт остаётся: «Сменить аккаунт» = новый вход, отмена ничего не ломает.
const LOGIN_TIMEOUT_MS = 10 * 60000;
let login = null; // { child, status: "waiting"|"checking"|"done"|"error"|"cancelled", url, error }

export const loginView = () => login && { status: login.status, url: login.url || "", error: login.error || "" };

/** Вход: mode "claudeai" — подписка Claude (Pro / Max), "console" — Anthropic Console, оплата по использованию. */
export function startLogin(mode = "claudeai") {
  if (login?.status === "waiting" || login?.status === "checking") cancelLogin(); // передумали со способом входа
  const child = spawn(CLAUDE_BIN, ["auth", "login", mode === "console" ? "--console" : "--claudeai"], { windowsHide: true });
  const me = (login = { child, status: "waiting", url: "", error: "" });
  let out = "";
  const timer = setTimeout(() => { if (me.status === "waiting") { me.status = "error"; me.error = "Вход не закончен за 10 минут — начните заново"; killTree(child); } }, LOGIN_TIMEOUT_MS);
  const read = (d) => {
    out += d;
    me.url ||= out.match(/https:\/\/\S+oauth\S+/)?.[0] || "";
  };
  child.stdout.on("data", read);
  child.stderr.on("data", read);
  child.on("error", (e) => { me.status = "error"; me.error = `Не удалось запустить Claude Code (${CLAUDE_BIN}): ${e.message}. Установите: npm install -g @anthropic-ai/claude-code`; });
  child.on("close", (code) => {
    clearTimeout(timer);
    me.child = null;
    if (me.status !== "waiting" && me.status !== "checking") return; // отменён или уже ошибка
    if (code === 0) { saveKey(""); me.status = "done"; return; } // вошли по аккаунту — свой ключ больше не нужен
    me.status = "error";
    const msg = out.split("\n").map((l) => l.trim()).filter((l) => /fail|error|invalid/i.test(l)).pop()?.replace(/^.*>\s*/, "") || `код ${code}`;
    me.error = /400|invalid/i.test(msg) ? `Код не подошёл — начните вход заново и вставьте свежий код целиком (${msg})` : `Вход не удался: ${msg}`;
  });
  return loginView();
}

/** Код со страницы входа (запасной путь, когда браузер не вернул вход сам). */
export function sendLoginCode(code) {
  const c = String(code || "").trim();
  if (!c) throw new Error("Вставьте код со страницы входа");
  if (!login?.child || login.status !== "waiting") throw new Error("Вход не идёт — нажмите «Войти в Claude» ещё раз");
  login.status = "checking";
  login.child.stdin.write(c + "\n");
  return loginView();
}

export function cancelLogin() {
  if (login?.child) { login.status = "cancelled"; killTree(login.child); }
  login = null;
}

/** Свой ключ API: проверка у Anthropic (список моделей — бесплатно) и запись в .cache. */
export async function setApiKey(key) {
  const k = String(key || "").trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(k)) throw new Error("Это не похоже на ключ API Anthropic: он начинается с sk-ant- (console.anthropic.com → API Keys)");
  let r;
  try { r = await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": k, "anthropic-version": "2023-06-01" } }); }
  catch (e) { throw new Error(`Не удалось проверить ключ — нет связи с api.anthropic.com (${e.message})`); }
  if (r.status === 401 || r.status === 403) throw new Error("Ключ не подошёл: Anthropic его не принял (отозван или с ошибкой)");
  if (!r.ok) throw new Error(`Anthropic ответил ${r.status} — попробуйте ещё раз позже`);
  cancelLogin();
  saveKey(k);
}
function saveKey(k) {
  if (!k) { fs.rmSync(KEY_FILE, { force: true }); return; }
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  fs.writeFileSync(KEY_FILE, k + "\n", { mode: 0o600 });
}

/** Выйти из аккаунта Claude на этом компьютере (и забыть свой ключ API). */
export function claudeLogout() {
  cancelLogin();
  saveKey("");
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, ["auth", "logout"], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", (e) => reject(e));
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(out.trim() || `код ${code}`))));
  });
}

const fences = (answer) => [...String(answer).matchAll(/```([\w-]*)[^\n]*\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1].toLowerCase(), body: m[2].trim(), at: m.index }));
const codeBlock = (blocks) => {
  const code = blocks.filter((b) => /export\s+const\s+Scene\b/.test(b.body)).pop();
  if (!code) throw new Error("В ответе Claude нет кода Scene.tsx");
  return code;
};

/**
 * Ответ на правку → новый код. Правка приходит блоками замены (быстро: Claude пишет только изменённые куски)
 *   <<<<<<< FIND / кусок текущего кода / ======= / чем заменить / >>>>>>> REPLACE
 * или, если правок много, Scene.tsx целиком. Кусок ищется точно, потом — без учёта отступов и пробелов по краям строк.
 * Кусок не нашёлся (или нашёлся дважды) — ошибка: студия попросит файл целиком.
 */
export function applyFix(code, answer) {
  const full = fences(answer).filter((b) => /export\s+const\s+Scene\b/.test(b.body) && !/^<{7}/m.test(b.body)).pop();
  if (full) return full.body + "\n";
  const s = applyBlocks(code, answer);
  if (!/export\s+const\s+Scene\b/.test(s)) throw new Error("после правок пропал export const Scene");
  return s.endsWith("\n") ? s : s + "\n";
}
/** Блоки замены из ответа, применённые к коду (любому, не только Scene.tsx). */
export function applyBlocks(code, answer) {
  const edits = [...String(answer).replace(/\r/g, "").matchAll(/^<{7} ?FIND[^\n]*\n([\s\S]*?)\n?^={7}[^\n]*\n([\s\S]*?)\n?^>{7} ?REPLACE[^\n]*$/gm)].map((m) => ({ find: m[1], repl: m[2] }));
  if (!edits.length) throw new Error("в ответе нет ни блоков замены, ни кода Scene.tsx");
  let s = String(code).replace(/\r/g, "");
  for (const { find, repl } of edits) {
    const a = s.indexOf(find);
    if (find.trim() && a >= 0 && s.indexOf(find, a + 1) < 0) { s = s.slice(0, a) + repl + s.slice(a + find.length); continue; }
    // без учёта отступов: строки куска подряд, сравнение по trim
    const lines = s.split("\n"), want = find.split("\n").map((l) => l.trim());
    while (want.length && !want[0]) want.shift();
    while (want.length && !want[want.length - 1]) want.pop();
    const hits = [];
    if (want.length) for (let i = 0; i + want.length <= lines.length; i++) if (want.every((w, k) => lines[i + k].trim() === w)) hits.push(i);
    if (hits.length !== 1) throw new Error(`кусок ${hits.length ? "встречается " + hits.length + " раза" : "не найден"}: «${(want[0] ?? "").slice(0, 80)}»`);
    lines.splice(hits[0], want.length, ...repl.split("\n"));
    s = lines.join("\n");
  }
  return s;
}

/** Ответ на правку → только код Scene.tsx (текст озвучки при правках не меняется). */
export const parseCode = (answer) => codeBlock(fences(answer)).body + "\n";

/** Ответ ИИ → { text, code }: блок ```text — абзацы озвучки, блок с `export const Scene` — код. */
export function parseAnswer(answer) {
  const blocks = fences(answer);
  const code = codeBlock(blocks);
  let text = blocks.find((b) => b !== code && /^(text|txt|plain|)$/.test(b.lang) && !/export\s+const\s+Scene\b/.test(b.body))?.body;
  // без блока ```text — абзацы до кода, без заголовков вида «**Текст озвучки**» / «## 1.»
  if (!text) text = answer.slice(0, code.at).split("\n").filter((l) => !/^\s*(#{1,6}\s|\*\*[^*]+\*\*:?\s*$|\d+[.)]\s*\*\*)/.test(l)).join("\n").trim();
  text = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("В ответе Claude нет текста озвучки");
  return { text, code: code.body + "\n" };
}

export { killTree };
