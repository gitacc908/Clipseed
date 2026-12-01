// Запуск сервера: проверка окружения (Python, edge-tts, ffmpeg) и чистка кэша сборки проекта.
import fs from "fs";
import path from "path";
import { ROOT, PYTHON, CLI_JS, RENDERER } from "./config.js";
import { chromeReady, ensureChrome } from "./pult/chrome.js";
import { capture } from "./proc.js";

export async function preflight() {
  const checks = [
    ["Python", PYTHON, ["--version"], `не найден "${PYTHON}"`],
    [
      "edge-tts",
      PYTHON,
      ["-c", "import edge_tts"],
      "выполните: pip install edge-tts",
    ],
    ["ffmpeg", "ffmpeg", ["-version"], "установите ffmpeg и добавьте в PATH"],
    ["ffprobe", "ffprobe", ["-version"], "идёт вместе с ffmpeg"],
  ];
  for (const [name, cmd, args, hint] of checks) {
    try {
      await capture(cmd, args);
      console.log(`   ✅ ${name}`);
    } catch {
      console.log(`   ⚠️  ${name}: ${hint}`);
    }
  }
  if (RENDERER === "remotion") {
    if (!fs.existsSync(CLI_JS)) console.log("   ⚠️  Remotion CLI не найден: выполните npm install");
    else console.log("   ✅ рендер: Remotion (RENDERER=remotion)");
  } else if (chromeReady()) console.log("   ✅ рендер: пульт, Chrome на месте");
  else {
    // качаем сразу в фоне, чтобы первый ролик не ждал загрузки (~100 МБ)
    console.log("   ⏬ рендер: пульт — скачиваю Chrome (~100 МБ, один раз)…");
    ensureChrome().then(() => console.log("   ✅ Chrome для рендера скачан"), (e) => console.log("   ⚠️  " + e.message));
  }
}

// Кэш сборки проекта (node_modules/.cache/webpack) ускоряет «Сборку проекта», но растёт с каждой версией кода
// и не чистится сам. Больше 300 МБ — удаляем при запуске: первая сборка после этого чуть дольше, дальше кэш растёт заново.
const BUNDLE_CACHE = path.join(ROOT, "node_modules", ".cache", "webpack");
const BUNDLE_CACHE_MAX_MB = Number(process.env.BUNDLE_CACHE_MAX_MB) || 300;
function dirSize(dir) {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    try { total += e.isDirectory() ? dirSize(f) : fs.statSync(f).size; } catch {}
  }
  return total;
}
export function trimBundleCache() {
  try {
    if (!fs.existsSync(BUNDLE_CACHE)) return;
    const mb = dirSize(BUNDLE_CACHE) / 1048576;
    if (mb <= BUNDLE_CACHE_MAX_MB) return;
    fs.rmSync(BUNDLE_CACHE, { recursive: true, force: true });
    console.log(`   🧹 кэш сборки ${Math.round(mb)} МБ удалён (больше ${BUNDLE_CACHE_MAX_MB} МБ) — первая сборка будет чуть дольше`);
  } catch (e) {
    console.log("   ⚠ кэш сборки не удалён: " + e.message);
  }
}

// ───────────────────────── СТРАХОВКА ОТ НЕОЖИДАННЫХ ОШИБОК ─────────────────────────
// Ошибки маршрутов и задач студия ловит сама; если где-то всё же вылетит непойманная ошибка или отклонённый
// промис, Node по умолчанию завершает процесс — и обрывает идущую сборку. Вместо этого: запись в
// .cache/errors.log (время, ошибка, стек) и в консоль, сервер работает дальше. Повторы одной и той же
// ошибки в журнал не пишутся чаще раза в минуту.
export const ERRORS_LOG = path.join(ROOT, ".cache", "errors.log");
const lastSeen = new Map();
export function logUnexpected(kind, e) {
  const msg = e?.stack || e?.message || String(e);
  const key = kind + (e?.message || String(e)).slice(0, 200), now = Date.now();
  if (now - (lastSeen.get(key) ?? 0) < 60e3) return;
  lastSeen.set(key, now);
  const line = `[${new Date().toISOString()}] ${kind}: ${msg}\n`;
  console.error(`⚠ Неожиданная ошибка (${kind}) — сервер работает дальше, подробности в .cache/errors.log:\n${msg}`);
  try {
    fs.mkdirSync(path.dirname(ERRORS_LOG), { recursive: true });
    // журнал не растёт без конца: больше 2 МБ — начинается заново
    if (fs.existsSync(ERRORS_LOG) && fs.statSync(ERRORS_LOG).size > 2 << 20) fs.rmSync(ERRORS_LOG, { force: true });
    fs.appendFileSync(ERRORS_LOG, line, "utf8");
  } catch { /* журнал недоступен — хватит консоли */ }
}
export function installSafetyNet() {
  process.on("unhandledRejection", (e) => logUnexpected("unhandledRejection", e));
  process.on("uncaughtException", (e) => {
    // порт занят — работать дальше нельзя: выходим с понятным сообщением (ярлык покажет хвост лога)
    if (e?.code === "EADDRINUSE") { console.error(`❌ Порт ${e.port ?? ""} занят другой программой — студия не запущена.`); process.exit(1); }
    logUnexpected("uncaughtException", e);
  });
}
