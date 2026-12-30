import fs from "fs";
import path from "path";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";

// Studio displays this catalog in order and uses its first style for new drafts.
export const STYLES = [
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
    id: "tinycinema",
    // Directed by the director skill (prompts/director): miniature 3D sets, one directed scene per paragraph.
    label: "Tiny Cinema",
    name: "Маленькое кино",
    text: "Короткий фильм с диктором в миниатюрных 3D-декорациях: у каждой сцены свои движение, свет, камера и звук, поставленные по словам рассказа.",
    format: "9:16", fps: 30,
    // Always narrated by a Lumean voice (server/style-voices.js); an own recording or no voice also work.
    narrator: { provider: "lumean", name: "Jesse" },
  },
  {
    id: "atlastoons",
    // Bound to the atlas-toons skill (prompts/atlastoons).
    label: "Atlas Toons",
    name: "Атлас-мульт",
    text: "Вертикальный 3D-мультфильм с диктором: круглоголовые актёры, живая камера, монтаж по словам и крупные субтитры. Для истории, комедии и коротких объяснений.",
    format: "9:16", fps: 30, defaultSeconds: 48, minSeconds: 30,
    // Always narrated by a Lumean voice (server/style-voices.js); an own recording or no voice also work.
    narrator: { provider: "lumean", name: "Moses" },
  },
  {
    id: "flatscience",
    label: "Flat Science",
    name: "Наука в 2D",
    text: "Вертикальный научный ролик. Один вопрос, двухцветная анимация и крупные субтитры в ритме голоса.",
    format: "9:16", fps: 30, defaultSeconds: 24, minSeconds: 15,
    narrator: { provider: "lumean", name: "Jessica" },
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
    id: "inkstage",
    // Hand-inked puppet films: a film is data (cast, places, own props, views), drawn by src/inkstage frame by frame.
    label: "Ink Stage",
    name: "Чернильная сцена",
    text: "Рисованный фильм под гравюру: куклы с большими глазами играют на маленькой сцене с глубиной, светом и тенями. Для каждого сценария студия строит свой мир: дворец, море, космос, офис или пустыню.",
    format: "16:9",
    contentForm: "long", fps: 24, defaultSeconds: 90, minSeconds: 30,
    narrator: { provider: "lumean", name: "Brian Faulkner" },
  },
  {
    id: "kutzergast",
    // The style's name in Studio. Its id is the skill that directs it (prompts/kutzergast).
    label: "Deep Dive",
    name: "Глубокое погружение",
    text: "Научно-популярный фильм с диктором: камера ныряет внутрь явления, каждая сцена нарисована кодом под рассказ, а музыка написана под монтаж.",
    format: "16:9",
    contentForm: "long", fps: 30, defaultSeconds: 60, minSeconds: 30,
    // Always narrated by a Lumean voice (server/style-voices.js); an own recording or no voice also work.
    narrator: { provider: "lumean", name: "Frederick Surrey" },
  },
  {
    id: "toontales",
    // Narrated 3D cartoon stories: a film is data (cast, sets, acts, views), played by the engine in src/toontales.
    label: "Toon Tales",
    name: "Мультистории",
    text: "Рассказ в стиле 3D-мультфильма: герои ходят, передают вещи, спорят и говорят своими голосами, камера сама находит лица, а музыка написана под историю.",
    format: "16:9",
    contentForm: "long", fps: 24, defaultSeconds: 75, minSeconds: 60,
    // The narrator and every speaking character have Lumean voices (server/toontales-voice.js).
    narrator: { provider: "lumean", name: "Jesse" },
  },
  {
    id: "lifearc",
    label: "Life Arc",
    name: "Одна жизнь",
    text: "Жизнь от второго лица с неожиданным поворотом. Для каждой истории студия создаёт персонажей, декорации и движущиеся модели.",
    format: "16:9",
    contentForm: "long", fps: 24, defaultSeconds: 90, minSeconds: 30,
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
