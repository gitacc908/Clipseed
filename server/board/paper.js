// Раскадровка «Бумаги» для локальной модели: модель не пишет Scene.tsx, а возвращает JSON — рецепт сцены
// (глагол движения из src/kit/board.tsx) и поля: иконки, подписи, слова-акценты. Здесь — инструкция для модели,
// разбор и проверка ответа и сборка Scene.tsx (крошечный файл: данные + <BoardScene>).
// Рецепты меняешь в src/kit/board.tsx — обнови RECIPES и их описания ниже.
import fs from "fs";
import path from "path";
import { ROOT } from "../config.js";

export const RECIPES = {
  impact: "УДАР — главный предмет падает на стол, на слове-акценте толчком вырастает; обводка маркером и пометка. Шок-факт, «главное», крюк.",
  grow: "РОСТ / ПОГЛОЩЕНИЕ — главный (hero) растёт на слове и вытесняет другой предмет (other), тот сжимается и отъезжает. «Больше чем», «вытеснил», рост.",
  path: "ПУТЬ — посыльный (traveler) едет по пунктиру от other к hero. Передача, отправка, «от … до …», маршрут данных.",
  swap: "ПРЕВРАЩЕНИЕ — hero переворачивается в other на слове-акценте, стикер с note. Было → стало, «заражён», «оказалось».",
  tear: "РАЗРЫВ — предмет-миф (hero) рвётся пополам на слове, сверху штамп note (вердикт). Опровержение, «но», «это неправда».",
  multiply: "РАЗМНОЖЕНИЕ — count копий hero вылетают сеткой, на слове hi из них перекрашиваются в other. Количество, доля, «каждый третий», «миллионы».",
  steps: "ЭТАПЫ — 2–4 предмета items в ряд, каждый появляется на своём слове из words, камера едет вдоль ряда. Шаги, хронология, список.",
  orbit: "ФОКУС — hero в центре, до 4 спутников items по кругу на своих словах words, на акценте прожектор на hero. Участники, «кто видит», «главное — вот это».",
  say: "ГОЛОС — фраза say (3–8 слов ДОСЛОВНО из абзаца) выскакивает с диктором, акцентное слово крупнее, маленький hero рядом. Короткая хлёсткая фраза, панч.",
  dive: "НЫРОК — крупный hero, на нём деталь other; на слове камера ныряет в деталь, следующая сцена вылетает из неё. «Внутри», «присмотримся».",
  evidence: "ДОКАЗАТЕЛЬСТВО — газетная вырезка с заголовком headline и картинкой hero, стикер note, обводка. «Как писали», новость, случай, исследование.",
  count: "ЧИСЛО — перекидное табло от from до to (prefix/suffix) на слове, hero рядом подпрыгивает. Только если число есть в абзаце.",
};
const RECIPE_NAMES = Object.keys(RECIPES);

// имена иконок и фигур кита — прямо из исходников (src/kit/icons/*.tsx, src/kit/shapes.tsx), чтобы список не расходился
let iconCache = null;
export function iconNames() {
  if (iconCache) return iconCache;
  const names = (file) => {
    try { return [...fs.readFileSync(file, "utf8").matchAll(/^export const ([A-Z]\w*)\s*[:=]/gm)].map((m) => m[1]); } catch { return []; }
  };
  const dir = path.join(ROOT, "src", "kit", "icons");
  const tech = [...names(path.join(dir, "tech.tsx")), ...names(path.join(dir, "tech2.tsx"))];
  const other = fs.readdirSync(dir).filter((f) => /\.tsx$/.test(f) && !/^(_base|tech2?)\.tsx$/.test(f)).flatMap((f) => names(path.join(dir, f)));
  const shapes = names(path.join(ROOT, "src", "kit", "shapes.tsx"));
  iconCache = { tech, other, shapes, all: new Set([...tech, ...other, ...shapes]) };
  return iconCache;
}

/** Инструкция для модели: рецепты, поля, иконки, формат ответа. Короткая — локальная модель читает её за секунды. */
export function boardGuide(niche = "") {
  const ic = iconNames();
  const tech = niche === "tech";
  return "Ты — режиссёр моушн-ролика в стиле «бумажная аппликация». Код писать НЕ надо: для каждого абзаца текста выбери РЕЦЕПТ сцены " +
    "(готовую анимацию) и заполни его поля. Анимацию, раскладку кадра и переходы студия сделает сама.\n\n" +
    "## Рецепты (recipe)\n" + Object.entries(RECIPES).map(([k, v]) => `- ${k} — ${v}`).join("\n") + "\n\n" +
    "## Поля сцены\n" +
    "- recipe — имя рецепта из списка.\n" +
    "- hero, other, traveler — имена предметов ТОЛЬКО из списка иконок ниже (точное написание).\n" +
    "- items — ОБЯЗАТЕЛЬНО для steps и orbit: 3–4 имени разных иконок; words — для каждого предмета items слово из абзаца, на котором он появляется.\n" +
    "- label — ярлык-заголовок, 1–4 слова, ЗАГЛАВНЫМИ, на языке текста" + (tech ? " (в этой нише часто «FIG. 2  PHISHING» — номер рисунка, как в чертеже)" : "") + ".\n" +
    "- note — пометка от руки или вердикт штампа, 1–4 слова, на языке текста.\n" +
    "- accent — ОДНО слово ДОСЛОВНО из этого абзаца: на нём главный удар сцены. accent2 — второе слово (необязательно).\n" +
    "- say — только для recipe say: кусок фразы абзаца, 3–8 слов, дословно.\n" +
    "- headline — только для evidence: заголовок газеты, 2–6 слов.\n" +
    "- count, hi — для multiply: сколько копий (4–30) и сколько выделить. from, to, prefix, suffix — для count.\n\n" +
    "## Правила\n" +
    "- Одна сцена на каждый абзац, по порядку, столько же сцен, сколько абзацев.\n" +
    "- Каждая сцена показывает то, о чём говорит диктор в этом абзаце: выбирай предметы по смыслу (VPN — Lock, Shield, Router; письмо — Envelope; хакер — Hacker).\n" +
    "- Один и тот же рецепт — не в двух сценах подряд. На 10 сцен — не меньше 6 разных рецептов. impact — не чаще чем в каждой четвёртой сцене.\n" +
    "- Один и тот же hero — не больше чем в двух сценах.\n" +
    "- Цифры, имена, даты в label/note/headline/count — только из текста. Чего нет в тексте — не придумывай.\n" +
    "- Подписи короткие: зритель смотрит с телефона.\n\n" +
    "## Иконки (только эти имена)\n" +
    (tech ? "Технологии: " + ic.tech.join(", ") + "\n" : "") +
    "Общие: " + ic.other.join(", ") + "\n" +
    "Фигуры: " + ic.shapes.join(", ") + (tech ? "" : "\nТехнологии: " + ic.tech.join(", ")) + "\n\n" +
    "## Ответ\n" +
    "Верни ТОЛЬКО один блок ```json без пояснений:\n" +
    "```json\n{\"scenes\": [\n" +
    "  {\"recipe\": \"impact\", \"hero\": \"Lock\", \"label\": \"FIG. 1  VPN ON\", \"note\": \"invisible?\", \"accent\": \"ghost\"},\n" +
    "  {\"recipe\": \"swap\", \"hero\": \"Envelope\", \"other\": \"Fingerprint\", \"label\": \"WELCOME BACK\", \"note\": \"it knows me\", \"accent\": \"name\"}\n" +
    "]}\n```\n";
}

// ───────── примеры (этап 2): образцовые раскадровки в подсказку ─────────
// Встроенные — server/board/examples.json; свои удачные (отмеченные в окне) — .cache/board-examples/*.json, они важнее.
export const USER_EXAMPLES = process.env.STUDIO_BOARD_EXAMPLES || path.join(ROOT, ".cache", "board-examples");
export function loadExamples() {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
  const builtin = read(path.join(ROOT, "server", "board", "examples.json")) ?? [];
  let own = [];
  try { own = fs.readdirSync(USER_EXAMPLES).filter((f) => f.endsWith(".json")).map((f) => read(path.join(USER_EXAMPLES, f))).filter(Boolean).map((e) => ({ ...e, own: true })); } catch {}
  return [...own, ...builtin].filter((e) => Array.isArray(e?.paragraphs) && Array.isArray(e?.board?.scenes));
}

const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}]{4,}/gu) ?? []);
/** 2 самых подходящих примера: та же ниша и язык, больше общих слов; свои удачные — с прибавкой. */
export function pickExamples(paragraphs, niche = "", n = 2) {
  const text = paragraphs.join(" ");
  const cyr = /[а-яё]/i.test(text);
  const mine = words(text);
  return loadExamples().map((e) => {
    const t = e.paragraphs.join(" ");
    let score = 0;
    for (const w of words(t)) if (mine.has(w)) score += 1;
    if ((e.niche || "") === (niche || "")) score += 6;
    if (/[а-яё]/i.test(t) === cyr) score += 3;
    if (e.own) score += 4;
    return { e, score };
  }).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.e);
}

const exampleBlock = (e, k) =>
  `### Пример ${k + 1}\nТекст:\n` + e.paragraphs.map((p, i) => `[${i + 1}] ${p}`).join("\n") +
  "\nРаскадровка:\n```json\n" + JSON.stringify(e.board) + "\n```\n";

/** Задание для модели: инструкция + примеры + текст абзацами. */
export function boardPrompt({ niche, text, paragraphs }) {
  const paras = paragraphs ?? String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const ex = pickExamples(paras, niche);
  return boardGuide(niche) +
    (ex.length ? "\n## Примеры хороших раскадровок\n" +
      "Смотри, как в них: акцент — слово, на котором меняется картинка; у steps и orbit есть items и words; предметы — по смыслу абзаца; " +
      "соседние сцены — разные рецепты; подписи короткие и на языке текста. Предметы и слова бери из СВОЕГО текста, не из примеров.\n\n" +
      ex.map(exampleBlock).join("\n") : "") +
    "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n" +
    `Текст — ${paras.length} абзацев, значит ровно ${paras.length} сцен:\n\n` +
    paras.map((p, i) => `[${i + 1}] ${p}`).join("\n\n") + "\n";
}

/** JSON из ответа модели: блок ```json или первый {...}. */
export function parseBoard(answer) {
  const s = String(answer || "");
  const block = s.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1);
  let j;
  try { j = JSON.parse(block); } catch (e) { throw new Error("Модель вернула не JSON раскадровки: " + e.message + " — " + s.slice(0, 300)); }
  const scenes = Array.isArray(j) ? j : j?.scenes;
  if (!Array.isArray(scenes) || !scenes.length) throw new Error("В ответе модели нет списка scenes");
  return { scenes };
}

const norm = (w) => String(w || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const inText = (word, text) => {
  const w = norm(String(word || "").split(/\s+/)[0]);
  if (w.length < 2) return false;
  const stem = w.slice(0, Math.max(3, w.length - 2));
  return String(text).split(/\s+/).some((x) => norm(x).startsWith(stem));
};
const short = (s, max = 32) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") : t; };

/**
 * Проверка и починка раскадровки под абзацы: неизвестные рецепты и иконки, слова не из абзаца, длинные подписи.
 * Возвращает { board, warnings } — board уже безопасен для рендера (сломанное поле убрано, рецепт сохранён).
 */
export function checkBoard(board, paragraphs) {
  const ic = iconNames();
  const warn = [];
  const scenes = [];
  const n = paragraphs.length;
  if (board.scenes.length !== n) warn.push(`Сцен в раскадровке ${board.scenes.length}, а абзацев ${n} — лишние отброшены, недостающие — «impact».`);
  const heroUse = new Map();
  for (let i = 0; i < n; i++) {
    const raw = board.scenes[i] ?? { recipe: "impact" };
    const p = paragraphs[i];
    const sc = {};
    sc.recipe = RECIPE_NAMES.includes(raw.recipe) ? raw.recipe : "impact";
    if (raw.recipe && sc.recipe !== raw.recipe) warn.push(`Сцена ${i + 1}: рецепта «${raw.recipe}» нет — взят impact.`);
    for (const k of ["hero", "other", "traveler"]) {
      if (raw[k] == null) continue;
      if (ic.all.has(raw[k])) sc[k] = raw[k];
      else warn.push(`Сцена ${i + 1}: иконки «${raw[k]}» нет в ките — подставлена запасная.`);
    }
    if (Array.isArray(raw.items)) {
      const items = raw.items.filter((x) => ic.all.has(x)).slice(0, 4);
      if (items.length < raw.items.length) warn.push(`Сцена ${i + 1}: часть items не из списка иконок — убраны.`);
      if (items.length) sc.items = items;
    }
    if (Array.isArray(raw.words)) sc.words = raw.words.map((w) => (inText(w, p) ? String(w) : ""));
    for (const k of ["accent", "accent2"]) {
      if (!raw[k]) continue;
      if (inText(raw[k], p)) sc[k] = String(raw[k]).split(/\s+/)[0];
      else warn.push(`Сцена ${i + 1}: слова «${raw[k]}» нет в абзаце — акцент поставлен по времени.`);
    }
    if (raw.label) sc.label = short(raw.label).toUpperCase();
    if (raw.note) sc.note = short(raw.note, 28);
    if (raw.headline) sc.headline = short(raw.headline, 44);
    if (raw.say) {
      const s = String(raw.say).trim();
      if (norm(p).includes(norm(s)) && s.split(/\s+/).length <= 9) sc.say = s;
      else warn.push(`Сцена ${i + 1}: фраза say не взята дословно из абзаца — вместо неё ярлык.`);
    }
    for (const k of ["count", "hi", "from", "to"]) if (Number.isFinite(Number(raw[k])) && raw[k] !== "") sc[k] = Number(raw[k]);
    for (const k of ["prefix", "suffix"]) if (raw[k]) sc[k] = short(raw[k], 8);
    if (["steps", "orbit"].includes(sc.recipe) && (sc.items?.length ?? 0) < 2)
      warn.push(`Сцена ${i + 1}: у ${sc.recipe} меньше двух items — студия добавила запасные предметы.`);
    if (sc.recipe === "count" && sc.to != null && !String(p).includes(String(sc.to)))
      warn.push(`Сцена ${i + 1}: числа ${sc.to} нет в абзаце цифрами — проверьте, что оно из текста.`);
    if (i > 0 && scenes[i - 1].recipe === sc.recipe) warn.push(`Сцены ${i} и ${i + 1}: один и тот же рецепт «${sc.recipe}» подряд.`);
    if (sc.hero) heroUse.set(sc.hero, (heroUse.get(sc.hero) ?? 0) + 1);
    scenes.push(sc);
  }
  rebalance(scenes, warn);
  figLabels(scenes);
  for (const [h, k] of heroUse) if (k > 2) warn.push(`Иконка «${h}» главная в ${k} сценах — однообразно.`);
  const kinds = new Set(scenes.map((s) => s.recipe)).size;
  if (n >= 6 && kinds < Math.min(6, Math.ceil(n * 0.5))) warn.push(`Рецептов всего ${kinds} разных на ${n} сцен — ролик однообразный.`);
  return { board: { scenes }, warnings: warn };
}

// какие рецепты сцена «потянет» по своим заполненным полям (для замены лишнего повтора)
const fits = (s) => {
  const out = ["impact"];
  if (s.hero) out.push("tear", "dive");
  if (s.other) out.push("swap", "grow", "path");
  if ((s.items?.length ?? 0) >= 2) out.push("orbit", "steps");
  if (s.headline || s.label) out.push("evidence");
  return out;
};
/**
 * Лишние повторы рецепта (больше max(2, n/5) за ролик или подряд) — в другой рецепт, который сцена потянет по полям:
 * реже всего встречавшийся и не такой, как у соседей. Маленькая модель любит один-два рецепта — ролик выходит однообразным.
 */
function rebalance(scenes, warn) {
  const n = scenes.length;
  const max = Math.max(2, Math.ceil(n / 5));
  const used = new Map();
  for (const s of scenes) used.set(s.recipe, (used.get(s.recipe) ?? 0) + 1);
  const seen = new Map();
  scenes.forEach((s, i) => {
    const k = (seen.get(s.recipe) ?? 0) + 1;
    seen.set(s.recipe, k);
    const twin = i > 0 && scenes[i - 1].recipe === s.recipe;
    if (k <= max && !twin) return;
    const near = new Set([scenes[i - 1]?.recipe, scenes[i + 1]?.recipe]);
    const alt = fits(s).filter((r) => r !== s.recipe && !near.has(r) && (used.get(r) ?? 0) < max)
      .sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
    if (!alt) return;
    warn.push(`Сцена ${i + 1}: рецепт «${s.recipe}» ${twin ? "подряд" : `уже ${k - 1} раз`} — заменён на «${alt}».`);
    used.set(s.recipe, used.get(s.recipe) - 1);
    used.set(alt, (used.get(alt) ?? 0) + 1);
    seen.set(s.recipe, k - 1);
    s.recipe = alt;
  });
}
/** «FIG. N» — фирменный номер рисунка: не чаще раза в три сцены и по порядку; у остальных номер снимается. */
function figLabels(scenes) {
  let fig = 0, last = -9;
  scenes.forEach((s, i) => {
    const m = s.label?.match(/^FIG\.?\s*\d*\s*[.:—-]?\s*(.*)$/i);
    if (!m) return;
    const rest = m[1].trim();
    if (i - last >= 3 && rest) { fig += 1; last = i; s.label = `FIG. ${fig}  ${rest}`; }
    else s.label = rest || undefined;
    if (!s.label) delete s.label;
  });
}

/** Scene.tsx по раскадровке: комментарий-РАСКАДРОВКА + данные + <BoardScene>. */
export function boardCode(board, paragraphs = []) {
  const lines = board.scenes.map((s, i) =>
    `${i + 1}. ${s.recipe}${s.hero ? ` — ${s.hero}` : ""}${s.other ? ` → ${s.other}` : ""}${s.accent ? `, акцент «${s.accent}»` : ""}${s.label ? `, ярлык «${s.label}»` : ""}` +
    (paragraphs[i] ? `  // ${short(paragraphs[i], 60)}…` : ""));
  return "/*\nРАСКАДРОВКА (рецепты src/kit/board.tsx; анимация, раскладки и переходы — студия)\n" + lines.join("\n").replace(/\*\//g, "* /") + "\n*/\n" +
    'import React from "react";\nimport type { BaseProps } from "../src/types";\nimport { BoardScene, type Board } from "../src/kit/board";\n\n' +
    "const BOARD: Board = " + JSON.stringify(board, null, 1) + ";\n\n" +
    "export const Scene: React.FC<BaseProps> = (p) => <BoardScene board={BOARD} {...p} />;\n";
}

/** Раскадровка из готового Scene.tsx (для проверки кода): null — это не сцена по раскадровке. */
export function boardOfCode(code) {
  const m = String(code || "").match(/const BOARD: Board = (\{[\s\S]*?\});\n/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
