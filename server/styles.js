import fs from "fs";
import path from "path";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";

// Studio displays this catalog in order and uses its first style for new drafts.
export const STYLES = [
  {
    id: "chalkgym",
    label: "Chalkboard Gym",
    name: "Зал с мелом",
    text: "Миниатюрный спортзал: шарнирный атлет, счетчики повторов, журнал на доске и сравнение результатов.",
    format: "9:16",
  },
  {
    id: "anime",
    label: "Anime/Cartoon Explainer",
    name: "Аниме-эксплейнер",
    text: "Короткое объяснение с постоянным рисованным ведущим, анимированными позами, акцентами манги и схемами по словам диктора.",
    format: "9:16",
  },
  {
    id: "secondlook",
    label: "Clue & Choice",
    name: "Улика и выбор",
    text: "Иллюстрированная загадка в трёх кадрах: присмотритесь к детали и сделайте выбор.",
    format: "9:16",
  },
  {
    id: "gymmotion",
    label: "Gym Motion",
    name: "Гим-моушн",
    text: "Плоская моушн-графика: тренер Дэкс, крупные постерные заголовки, счётчики, мышцы, питание и планы, синхронные с голосом.",
    format: "9:16",
  },
  {
    id: "gymcomic",
    label: "Gym Comic",
    name: "Гим-комикс",
    text: "Чёрно-белая манга с красным акцентом: тренер Горо в панелях, реплики, звуковые надписи и цифры по словам диктора.",
    format: "9:16",
  },
  {
    id: "stickstory",
    label: "Stick Story",
    name: "Стик-история",
    text: "Интерактивная история «а что бы сделал ты?»: чернильный стикмен Тэлли в живописных сценах, бумажные карточки и выбор A/B в конце.",
    format: "9:16",
    // The style's own narrator: ElevenLabs v4 "Daniel" read directly through MuAPI (server/muapi-voice.js).
    // perform: Claude marks each script up with delivery cues (server/performance.js) in this direction.
    narrator: { provider: "muapi", voice: "daniel", name: "Daniel",
      perform: "Tell it like a late-night thriller: low and close at the start, tension building beat by beat, whispers for secrets and messages, a sharp hit on each reveal, and an intense, deliberate final question." },
  },
  {
    id: "whatif",
    label: "What If",
    name: "Что, если",
    text: "Анимационная история от второго лица с выразительным героем, объёмными локациями и комедийными сценами.",
    format: "16:9",
    contentForm: "long", fps: 24, defaultSeconds: 90, minSeconds: 30,
  },
  {
    id: "ifyou",
    label: "If You Were",
    name: "Если бы ты был",
    text: "Длинная история от второго лица: шарнирные куклы с большими глазами, рисованные декорации, быстрый монтаж под каждое слово, сухой юмор и тёплый финал.",
    format: "16:9",
    contentForm: "long", fps: 30, defaultSeconds: 90, minSeconds: 30,
  },
  {
    id: "chronicle",
    contentForm: "long", fps: 24, defaultSeconds: 180, minSeconds: 30,
    label: "Chronicle",
    name: "Хроника",
    text: "Длинное 16:9 видео для YouTube: история в стиле сказочной диорамы — кукольные персонажи из глины и бумаги, живая камера, бумажные вставки и главы.",
    format: "16:9",
    // Narrated by the local Chatterbox storyteller (server/chatterbox.js SPEAKERS.chronicle).
  },
  // The GainScan family (server/gainscan-looks.js): one workout-reel pipeline, a recurring character and look per variation.
  // Stills are drawn by Codex and animated by Wan 2.2 (server/gainscan-art.js, server/video-provider.js).
  ...GAINSCAN_LOOKS.map(({ id, label, text }) => ({ id, label, name: label, text, format: "9:16" })),
];

// Existing Blender scripts use this theme/niche pair for anatomical shots and GainScan workouts.
export const isFitness = ({ theme, niche }) => theme === "stock" && niche === "fitness";
const blenderStyle = { id: "stock", format: "9:16" };

// These IDs can still occur in local batch files with already-authored scene code.
export const isArchivedStyle = params => !isFitness(params) &&
  ["paper", "stickman", "flat", "tactical", "stock", "lesson"].includes(params.theme);

export function requestStyle(theme, niche) {
  if (isFitness({ theme, niche })) return blenderStyle;
  const style = theme == null || theme === "" ? STYLES[0] : STYLES.find(s => s.id === theme);
  if (!style || niche) throw new Error("Выберите доступный стиль на шаге 1.");
  return style;
}

// Studio lists styles by how many renders each started in the last week; ties keep catalog order.
export function stylesByWeeklyUse(dir, now = Date.now()) {
  const since = now - 7 * 864e5, uses = {};
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith(".json")); } catch { return STYLES; }
  for (const file of files) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (m.kind === "render" && Date.parse(m.startedAt || m.createdAt) >= since && m.context?.theme)
        uses[m.context.theme] = (uses[m.context.theme] || 0) + 1;
    } catch { /* An interrupted record does not count. */ }
  }
  return STYLES.map((style, i) => ({ style, i, n: uses[style.id] || 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i).map(e => e.style);
}
