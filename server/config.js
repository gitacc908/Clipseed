// Настройки студии и папки. Папки создаются при загрузке модуля (как раньше при запуске server.js).
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { runtimeEnvironment } from "../scripts/python-runtime.mjs";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";

// ───────────────────────── НАСТРОЙКИ ─────────────────────────
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pythonRuntime = runtimeEnvironment(ROOT);
process.env.STUDIO_BASE_PYTHONPATH = pythonRuntime.STUDIO_BASE_PYTHONPATH;
process.env.PYTHONPATH = pythonRuntime.PYTHONPATH;
export const PORT = Number(process.env.PORT) || Number(process.env.CLIPSEED_PORT) || 3210;
export const HOST = process.env.HOST || "127.0.0.1"; // 0.0.0.0 — если нужен доступ из сети
const projectPython = path.join(ROOT, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
export const PYTHON = process.env.PYTHON || (fs.existsSync(projectPython) ? projectPython : "python");
// Python в Windows пишет ошибки в кодировке консоли (cp1251) — для всех скриптов студии вывод в UTF-8, иначе в окне кракозябры
process.env.PYTHONIOENCODING ??= "utf-8";
// Рендер кусками в нескольких браузерах, в каждом — по одному потоку: замер 2026-10-21 (i5-11400F, 6 ядер): «Бумага» 62 с —
// 4 браузера × 3 потока 479 с кадров, 6 × 1 — 128 с, 8 × 1 — 121 с; «Тактика» 61 с — 162 → 61 с. Потоки внутри одного
// браузера мешают друг другу, браузеров больше, чем ядер, — тоже. По умолчанию — по числу физических ядер (2–8).
export const RENDER_PARTS = Number(process.env.RENDER_PARTS) || Math.min(8, Math.max(2, Math.round(os.cpus().length / 2)));
export const PART_CONCURRENCY = process.env.RENDER_CONCURRENCY || "1"; // потоков на один браузер
export const X264_PRESET = process.env.X264_PRESET || "veryfast"; // скорость кодирования (качество картинки то же)
// Чем рисовать кадры: «pult» — свой пульт (Chrome + ffmpeg, server/pult/; без лицензии Remotion, в 1,3–1,6 раза
// быстрее, кадры совпадают с Remotion покадрово — проверено 2026-10-31 на всех стилях); «remotion» — запасной, пока
// Remotion не убран из проекта. RENDERER=remotion npm start — вернуть Remotion.
export const RENDERER = process.env.RENDERER === "remotion" ? "remotion" : "pult";
// Chrome пульта: headless shell той же версии, что у Remotion 4 (Chrome for Testing) — иначе кадры могут чуть отличаться.
// Качается сам при первом рендере в .cache/chrome; PULT_CHROME — путь к своему chrome-headless-shell.
export const PULT_CHROME_BUILD = "157.0.8080.0";
export const MAX_SECONDS = 600; // максимум длительности одного видео
// Long-form styles may run longer (Chronicle: up to 20 minutes for YouTube).
export const MAX_SECONDS_BY_THEME = { flatscience: 60, whatif: 1800, ifyou: 1800, inkstage: 1200, toontales: 1200, lifearc: 1200, chronicle: 1200, ...Object.fromEntries(GAINSCAN_LOOKS.map(({ id }) => [id, 90])) };
export const maxSeconds = (theme) => MAX_SECONDS_BY_THEME[theme] ?? MAX_SECONDS;
export const MAX_RENDER_MIN = 90; // таймаут рендера
// How many productions (AI writing, batches, language editions) may run at once. Renders still take turns in the render
// queue and GPU voices in their own queue, so extra productions write their scenes while an earlier video renders.
export const MAX_PARALLEL_TASKS = Math.max(1, Math.floor(Number(process.env.CLIPSEED_PARALLEL_TASKS)) || 3);
export const LEAD = 0.3; // пауза перед голосом, сек
export const INTRO_DEFAULT = 3; // заставка с заголовком (режим ИИ), сек
export const TAIL = 0.7; // пауза после голоса, сек
export const GAP = 0.25; // пауза между сценами, сек
// The optional Blender workout library can be enabled per installation.
export const privateNiches = () => {
  try {
    const { niches } = JSON.parse(fs.readFileSync(path.join(ROOT, "studio-private.json"), "utf8"));
    return Array.isArray(niches) && niches.includes("fitness") ? ["fitness"] : [];
  } catch { return []; }
};
export const DEFAULT_VOICE = "ru-RU-DmitryNeural";
export const SILENT_SLOWER = 15; // «Без голоса»: озвучка для времени сцен на столько % медленнее — зритель успевает читать

// Список голосов в интерфейсе. Полный список: edge-tts --list-voices
export const VOICES = [
  ["ru-RU-DmitryNeural", "Русский — Дмитрий (муж.)"],
  ["ru-RU-SvetlanaNeural", "Русский — Светлана (жен.)"],
  ["ru-RU-DariyaNeural", "Русский — Дария (жен.)"],
  ["en-US-AndrewNeural", "English US — Andrew (муж.)"],
  ["en-US-BrianNeural", "English US — Brian (муж.)"],
  ["en-US-GuyNeural", "English US — Guy (муж.)"],
  ["en-US-AriaNeural", "English US — Aria (жен.)"],
  ["en-US-AvaMultilingualNeural", "Multilingual — Ava (жен.)"],
  ["en-US-AndrewMultilingualNeural", "Multilingual — Andrew (муж.)"],
  ["en-GB-RyanNeural", "English UK — Ryan (муж.)"],
  ["es-ES-AlvaroNeural", "Español ES — Álvaro (муж.)"],
  ["es-ES-ElviraNeural", "Español ES — Elvira (жен.)"],
  ["es-MX-JorgeNeural", "Español MX — Jorge (муж.)"],
  ["es-MX-DaliaNeural", "Español MX — Dalia (жен.)"],
];

// ───────────────────────── ПАПКИ ─────────────────────────
export const mk = (...p) => {
  const d = path.join(ROOT, ...p);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
export const PUBLIC = mk("public");
// результаты; тесты (npm test) подставляют свои временные папки, чтобы не трогать ролики пользователя
const outDir = (env, name) => (process.env[env] ? (fs.mkdirSync(process.env[env], { recursive: true }), process.env[env]) : mk(name));
// демо-студия (demo.json кладёт демо-установщик): ролики гостей — в папку на рабочем столе гостя ("renders" в demo.json)
const demoRenders = (() => { try { const d = JSON.parse(fs.readFileSync(path.join(ROOT, "demo.json"), "utf8")).renders; return typeof d === "string" && d.trim() ? d.trim() : ""; } catch { return ""; } })();
export const RENDERS = process.env.STUDIO_RENDERS || !demoRenders ? outDir("STUDIO_RENDERS", "renders") : (fs.mkdirSync(demoRenders, { recursive: true }), demoRenders);
export const SHOTS = outDir("STUDIO_SHOTS", "screenshots");
export const MUSIC = mk("music");
// Each GainScan variation has its own soundtrack, made to its vibe ("GainScan <n> - <CHARACTER>.mp3" in music/);
// a variation without one falls back to the shared gym track.
function gainscanTrack(id, character) {
  const own = `GainScan ${id.replace("gainscan", "") || "0"} - ${character.toUpperCase()}.mp3`;
  return fs.existsSync(path.join(MUSIC, own)) ? own : "Rep Pocket - Drums and Bass.mp3";
}
// Not a file: the render composes a score for the video's own cuts (server/score.mjs).
export const SCORE_TRACK = "Original score (made for each video)";
export const DEFAULT_MUSIC_BY_THEME = { atlastoons: SCORE_TRACK, tinycinema: SCORE_TRACK, flatscience: SCORE_TRACK, kutzergast: SCORE_TRACK, inkstage: SCORE_TRACK, toontales: SCORE_TRACK, lifearc: SCORE_TRACK, chronicle: "Chronicle - storybook journey.mp3", ifyou: "Chronicle - storybook journey.mp3", ...Object.fromEntries(GAINSCAN_LOOKS.map(({ id, character }) => [id, gainscanTrack(id, character)])) };
export const JOBS = outDir("STUDIO_JOBS", ".jobs");
export const PREVIEW = path.join(JOBS, "preview");
fs.mkdirSync(PREVIEW, { recursive: true });
// фото людей: пользователь кладёт сюда снимки (имя файла = фамилия или полное имя), студия сама режет «по грудь»
export const PEOPLE = mk("people");
export const FOOTAGE = mk("footage"); // «Хроника»: свои видео и фото (купленные, снятые) — подбираются по словам в имени файла
export const PEOPLE_CACHE = mk(".cache", "people");
export const TTS_CACHE = mk(".cache", "tts"); // озвучка абзацев: повторный рендер без изменений текста не озвучивает заново
export const VOICE_UPLOADS = mk(".cache", "voice_uploads"); // своя озвучка: mp3 и тайминги, загруженные в окне (по хэшу содержимого)
export const PHOTO_EXT = /\.(jpe?g|png|webp|bmp|tiff?)$/i;
export const listPeople = () => fs.readdirSync(PEOPLE).filter((f) => PHOTO_EXT.test(f)).sort();
// стикманы: картинка персонажа на зелёном фоне (имя файла = имя персонажа); студия вырезает голову и костюм
export const CHARACTERS = mk("characters");
export const CHAR_CACHE = mk(".cache", "characters");
export const listCharacters = () => fs.readdirSync(CHARACTERS).filter((f) => PHOTO_EXT.test(f)).sort();
// свои клипарты (стиль «стикманы»): картинка предмета на зелёном/белом фоне, имя файла = имя предмета
export const CLIPART = mk("clipart");
export const CLIP_CACHE = mk(".cache", "clipart");
export const listClipart = () => fs.readdirSync(CLIPART).filter((f) => PHOTO_EXT.test(f)).sort();
// мемы ниши «Юмор-шортс»: картинки-реакции (имя файла = о чём мем: «гарольд-палец», «кот-в-шоке»); студия вырезает фигуру без фона
export const MEMES = mk("memes");
export const MEME_CACHE = mk(".cache", "memes");
export const listMemes = () => fs.readdirSync(MEMES).filter((f) => PHOTO_EXT.test(f)).sort();
// свои фоны сцен (стиль «стикманы»): готовые картинки, имя файла = имя фона
export const BACKGROUNDS = mk("backgrounds");
export const SFX_USER = mk("sfx"); // свои звуки: имя как у встроенного (pop.mp3, whoosh.wav…) — заменяет встроенный
export const SFX_BUILTIN = path.join(ROOT, "assets", "sfx");
export const listBackgrounds = () => fs.readdirSync(BACKGROUNDS).filter((f) => PHOTO_EXT.test(f)).sort();
// встроенные клипарты — из исходника ядра (для инструкции ИИ и проверки сценария)
export const builtinClips = () => {
  try {
    const src = fs.readFileSync(path.join(ROOT, "src", "kit", "clipart.tsx"), "utf8");
    const a = src.indexOf("const ART"), b = src.indexOf("export const CLIP_NAMES");
    return [...src.slice(a, b).matchAll(/^  (\w+): \{/gm)].map((m) => m[1]);
  } catch { return []; }
};
/** Животные кита (ANIMAL_NAMES в src/kit/clipart.tsx): свой клипарт животного стоит ногами на низ картинки. */
export const animalNames = () => {
  try {
    const src = fs.readFileSync(path.join(ROOT, "src", "kit", "clipart.tsx"), "utf8");
    const m = src.match(/const ANIMAL_NAMES = new Set\(\[([^\]]*)\]\)/);
    return new Set(m ? [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]) : []);
  } catch { return new Set(); }
};
/** Свой клипарт — животное? По имени или последнему слову имени (polar_bear — да, mammoth_bone_hut — нет). */
export const isAnimalName = (stem, names = animalNames()) => {
  const s = String(stem).toLowerCase();
  return names.has(s) || names.has(s.split(/[_-]/).pop());
};
export const SCENE_KINDS = ["white", "desert", "savanna", "sunset", "night", "cave", "snow", "forest", "field", "beach", "room"];
mk("agent-workspace");
export const UI = path.join(ROOT, "ui");
export const CLI_JS = path.join(ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js");
export const ERROR_LOG = path.join(ROOT, "last_error.log");

/** Полный адрес для ответа ИИ-агенту (/api/update-code). */
export const abs = (u) => `http://localhost:${PORT}${u}`;
