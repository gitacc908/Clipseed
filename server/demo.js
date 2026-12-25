// Режим демо (киоск) для офисного ПК: STUDIO_DEMO=1. Гости по очереди пробуют студию и оставляют отзыв.
// Что меняется: модель — всегда Gemini (бесплатный ключ Google, server/gemini.js); ролик собирается только «написать
// и собрать» через модель (свой код гость не вставляет — так требует и лицензия Remotion для сервиса); текст — до
// DEMO_MAX_CHARS (~1 мин); на ролике — водяной знак DEMO (src/AiWrapper.tsx); служебные маршруты закрыты (DEMO_BLOCKED).
// Окно узнаёт о режиме из /api/options (demo, demoMaxChars) и прячет служебное (ui: body.demo).

import fs from "fs";
import path from "path";
import { ROOT } from "./config.js";

// включается переменной STUDIO_DEMO=1 или файлом demo.json в папке студии (его кладёт демо-установщик:
// installer\build.ps1 -Demo); в файле можно задать { "maxChars": 900 }
const DEMO_FILE = path.join(ROOT, "demo.json");
const demoCfg = (() => { try { return JSON.parse(fs.readFileSync(DEMO_FILE, "utf8")); } catch { return fs.existsSync(DEMO_FILE) ? {} : null; } })();
const envDemo = String(process.env.STUDIO_DEMO || "").trim();
export const DEMO = envDemo ? /^(1|true|yes|on)$/i.test(envDemo) : !!demoCfg;
/** ~1 минута голоса: 900 знаков — около 130 слов (русский ~120–130 слов/мин, английский студии ~170). */
export const DEMO_MAX_CHARS = Number(process.env.STUDIO_DEMO_MAX_CHARS) || Number(demoCfg?.maxChars) || 900;

// закрыто в демо: вход и ключи моделей, выбор модели, обновление программы, ручная сборка своим кодом, фабрика вариантов,
// «Ролик целиком», монтаж, удаление и выгрузка, ключи стоков, Lumean и ElevenLabs, открытие папок на этом ПК
const DEMO_BLOCKED = [
  ["POST", /^\/api\/(languages|plot)(\/|$)/],
  ["POST", /^\/api\/claude\/(model|login|key|deepseek-key|gemini-key|logout)(\/|$)/],
  ["POST", /^\/api\/claude\/write$/],
  ["POST", /^\/api\/render$/],
  ["POST", /^\/api\/(board|batch)(\/|$)/],
  ["POST", /^\/api\/update(-code)?(\/|$)/],
  ["POST", /^\/api\/(delete-render|open-dir|montage|montage-upload|materials-export|materials-import|materials-recover|upload-voice)(\/|$)/],
  ["POST", /^\/api\/(stock\/keys|lumean\/key|lumean\/template|eleven\/key|eleven\/add)$/],
  ["POST", /^\/api\/materials\/[^/]+\/[^/]+\/rename$/],
  ["DELETE", /^\/api\/materials\//],
  ["POST", /^\/api\/style-assets\//],
  ["DELETE", /^\/api\/style-assets\//],
];
export const demoBlocked = (method, url) => DEMO_BLOCKED.some(([m, re]) => m === method && re.test(String(url).split("?")[0]));

/** Проверка задания на сборку в демо: только через модель (write или правка готовой сборки) и текст не длиннее лимита. Ошибка — текст для окна. */
export function demoTaskError(body = {}) {
  if (!body.write && !body.fromJob) return "В демо-версии ролик собирается только кнопкой «Написать и собрать» — свой код вставлять нельзя.";
  const n = String(body.text || "").trim().length;
  if (n > DEMO_MAX_CHARS) return `В демо-версии текст — до ${DEMO_MAX_CHARS} знаков (около минуты), сейчас ${n}. Сократите текст.`;
  return "";
}

/** express-мидлварь: в демо закрывает служебные маршруты и проверяет задания на сборку. Вне демо ничего не делает. */
export function demoGuard(req, res, next) {
  if (!DEMO) return next();
  if (demoBlocked(req.method, req.url)) return res.status(403).json({ status: "error", message: "Недоступно в демо-версии" });
  if (req.method === "POST" && /^\/api\/claude\/auto$/.test(req.path)) {
    if (req.body?.voiceMode === "chatterbox") return res.sendStatus(403);
    const err = demoTaskError(req.body);
    if (err) return res.status(400).json({ status: "error", message: err });
  }
  next();
}
