// Раскадровка «Тактики» для локальной модели: модель не пишет Scene.tsx, а возвращает JSON — стороны конфликта
// и для каждого абзаца рецепт сцены (удар, клещи, отход, фронт…) с местами ПО НАЗВАНИЯМ. Координаты, карта, камера,
// фишки и стрелки — в src/kit/board-tactical.tsx. Здесь — инструкция для модели, разбор, проверка и сборка Scene.tsx.
// Рецепты меняешь в src/kit/board-tactical.tsx — обнови TACTICAL_RECIPES ниже.
import fs from "fs";
import path from "path";
import { ROOT } from "../config.js";
import { parseBoard as parseAny } from "./paper.js";

export const RECIPES = {
  chapter: "ГЛАВА — карточка на весь кадр: kicker (\"Move One\", \"Part 2\"), title (2–4 слова), subtitle (место и дата). Начало ролика или новой главы.",
  overview: "ОБЗОР — общий план: страны countries заливаются цветами своих сторон. Кто с кем воюет, «в 1940 году Германия напала на Францию».",
  place: "МЕСТО — камера летит к месту place, на словах words появляются города places. «У города…», «к реке…», где всё происходит.",
  deploy: "РАССТАНОВКА — войска стороны side выстраиваются: одно место place — масса войск, 2–4 места places — строй вдоль линии. «Собрали армию», «стояли у…».",
  attack: "УДАР — толстая стрелка стороны side от from к to (через places), на слове accent взрыв у цели. Наступление, прорыв, атака, штурм.",
  pincer: "КЛЕЩИ — две стрелки стороны side из двух мест from навстречу к to, враг в кольце, на accent2 котёл сжимается. Окружение, котёл.",
  retreat: "ОТХОД — войска стороны side уходят от from к to, белые стрелки-кометы. Отступление, бегство, эвакуация.",
  front: "ФРОНТ — линия фронта стороны side через places; если дан to (столько же мест) — на accent сдвигается туда. Оборона, рубеж, фронт сдвинулся.",
  occupy: "ЗАХВАТ — страна country заливается цветом стороны side, растекаясь из места from. Оккупация, «захватили всю страну».",
  commander: "КОМАНДИР — портрет name с подписью title у места place. Когда диктор называет полководца.",
  stat: "ЧИСЛО — плашка big (число из текста) с подписью caption у места place. Потери, численность, дни — только если число есть в абзаце.",
  quote: "ЦИТАТА — фраза say (3–12 слов ДОСЛОВНО из абзаца) на бумажной полоске у места place.",
  fact: "ФАКТ — карточка на весь кадр: огромное big (число или 1–2 слова из текста) и caption. Главная цифра главы.",
  versus: "ПРОТИВОСТОЯНИЕ — карточка: left и right (имена полководцев или стран), big (счёт, разница) и caption.",
};
const RECIPE_NAMES = Object.keys(RECIPES);
const CARDS = ["chapter", "fact", "versus"];

export const FLAGS = ["us", "uk", "de", "su", "jp", "it", "fr", "pl", "cn", "tw", "kr", "kp", "nl", "be", "gr", "in", "ru", "ua", "un", "vn", "svn", "fi", "hu", "ro", "tr", "il", "eg", "iq", "ir", "ca", "au"];
export const ANCIENT_FLAGS = ["rome", "carthage", "sparta", "athens", "macedon", "persia", "gaul"];
export const COLORS = ["red", "blue", "gray", "green", "black", "tan", "white"];
export const UNITS = ["infantry", "armor", "mech", "motorized", "artillery", "recon", "airborne", "engineer", "naval", "air"];
export const ANCIENT_UNITS = ["spearmen", "swordsmen", "archers", "cavalry", "elephants", "galley"];
// современный тип → древний (в битве до пороха)
const TO_ANCIENT = { infantry: "spearmen", armor: "cavalry", mech: "cavalry", motorized: "cavalry", recon: "cavalry", artillery: "archers", airborne: "swordsmen", engineer: "swordsmen", naval: "galley", air: "archers" };
const PALETTES = ["operational", "snow", "desert", "parchment", "satellite"];

// ───────── база мест (те же файлы, что читает карта в кадре) ─────────
let gaz = null;
/** Названия, которые карта найдёт: города Natural Earth, поля сражений PLACES, страны, синонимы стран, театры REGIONS. */
export function gazetteer() {
  if (gaz) return gaz;
  const read = (f) => { try { return fs.readFileSync(path.join(ROOT, "src", "kit", "maps", f), "utf8"); } catch { return ""; } };
  const idx = read("index.tsx");
  const block = (name) => { const m = idx.match(new RegExp(`export const ${name}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\};`)); return m ? m[1] : ""; };
  const keys = (src) => [...src.matchAll(/(?:"([^"]+)"|\b([A-Za-z][\w.]*))\s*:\s*[\["]/g)].map((m) => m[1] ?? m[2]);
  const cities = [...read("cities.ts").matchAll(/\["([^"]+)",-?\d/g)].map((m) => m[1]);
  const places = keys(block("PLACES"));
  const countries = [...read("countries.ts").matchAll(/"([^"]+)":\{"d"/g)].map((m) => m[1]);
  const aliases = keys(block("ALIASES"));
  const regions = keys(block("REGIONS"));
  const low = (a) => new Set(a.map((x) => x.toLowerCase()));
  // без диакритики и дефисов: модель пишет «Saint-Lô», «Liège», «Kraków» — в базе «Saint-Lo», «Liege»
  const canon = new Map();
  for (const x of [...places, ...cities, ...countries]) if (!canon.has(fold(x))) canon.set(fold(x), x);
  gaz = { canon, places, countries, regions, all: low([...cities, ...places, ...countries, ...aliases]), country: low([...countries, ...aliases]), region: new Set(regions) };
  return gaz;
}
const fold = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-–'’.]/g, " ").replace(/^st /, "saint ").replace(/\s+/g, " ").trim();
const COMPASS = { north: "n", south: "s", east: "e", west: "w", northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw",
  n: "n", s: "s", e: "e", w: "w", ne: "ne", nw: "nw", se: "se", sw: "sw",
  "север": "n", "юг": "s", "восток": "e", "запад": "w", "северо восток": "ne", "северо запад": "nw", "юго восток": "se", "юго запад": "sw" };
/** Сторона света из ответа модели («South», «south-east», «на юг») или undefined. */
export const compass = (v) => typeof v === "string" ? COMPASS[v.toLowerCase().replace(/^(to the|на)\s+/, "").replace(/[-_]/g, " ").replace(/^(north|south) (east|west)$/, "$1$2").trim()] : undefined;
const isCoord = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(Number(v))) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
/** Место годится: [долгота, широта] или название из базы; иначе null. Страна — по названию с префиксом (как findCountry). */
export function placeOk(p) {
  if (isCoord(p)) return [Number(p[0]), Number(p[1])];
  if (typeof p !== "string" || !p.trim()) return null;
  const g = gazetteer();
  const n = p.trim();
  if (g.all.has(n.toLowerCase())) return n;
  return g.canon.get(fold(n)) ?? null;
}
const countryOk = (c) => {
  if (typeof c !== "string" || !c.trim()) return null;
  const n = c.trim().toLowerCase();
  const g = gazetteer();
  if (g.country.has(n)) return c.trim();
  const hit = g.countries.find((k) => k.toLowerCase().startsWith(n));
  return hit ?? null;
};

/** Инструкция для модели: стороны, рецепты, поля, формат ответа. */
export function boardGuide() {
  const g = gazetteer();
  return "Ты — режиссёр ролика по военной истории на рельефной карте (стиль «Тактика», как Tactical Genius). Код писать НЕ надо: " +
    "опиши стороны конфликта и для каждого абзаца выбери РЕЦЕПТ сцены и места. Карту, камеру, фишки, стрелки и переходы студия сделает сама.\n\n" +
    "## Стороны (sides)\n" +
    "2–3 стороны: {\"id\": \"a\", \"name\": \"Germany\", \"flag\": \"de\", \"color\": \"gray\", \"unit\": \"armor\"}.\n" +
    "- flag — государство, за которое воюет армия, в историческом виде: " + FLAGS.join(" ") + " (su — СССР, de — Германия 1939–45, un — войска ООН).\n" +
    "- Битвы ДО ПОРОХА (Канны, Фермопилы, Гастингс…) — только знамёна " + ANCIENT_FLAGS.join(" ") + " и войска " + ANCIENT_UNITS.join(" ") + ".\n" +
    "- color — " + COLORS.join(" ") + "; одна армия — один цвет весь ролик (немцы gray, СССР red, союзники blue).\n" +
    "- unit — главный тип войск стороны: " + UNITS.join(" ") + " (или древние).\n\n" +
    "## Рецепты (recipe)\n" + Object.entries(RECIPES).map(([k, v]) => `- ${k} — ${v}`).join("\n") + "\n\n" +
    "## Места\n" +
    "- place, places, from, to — НАЗВАНИЯ ПО-АНГЛИЙСКИ, как на карте: города (Paris, Kyiv, Seoul), поля сражений (" + g.places.slice(0, 40).join(", ") + "…) или страны.\n" +
    "- Мелкое место, которого может не быть на карте (деревня, высота, брод), — координаты [долгота, широта], например [5.72, 50.0].\n" +
    "- countries / country — современные названия стран по-английски: Germany, France, Poland, Russia, Ukraine, United Kingdom…\n" +
    "- Все места ролика — в одном районе: карта одна на весь ролик, камера летает по ней.\n\n" +
    "## Поля сцены\n" +
    "- side — id стороны (\"a\", \"b\"): чьи войска, стрелка, фронт.\n" +
    "- accent — ОДНО слово ДОСЛОВНО из этого абзаца: на нём главное событие (удар, наезд камеры). accent2 — второе слово (необязательно).\n" +
    "- words — для place: слово абзаца для каждого места places.\n" +
    "- date — бирка с датой в углу (\"May 1940\"), только если дата есть в тексте.\n" +
    "- Подписи (title, kicker, subtitle, caption, name, title, left, right) — ПО-АНГЛИЙСКИ, коротко: 1–5 слов. big — число или 1–2 слова.\n\n" +
    "## Правила\n" +
    "- Одна сцена на каждый абзац, по порядку, ровно столько сцен, сколько абзацев.\n" +
    "- Карта — главное: карточек (chapter, fact, versus) не больше трети сцен, две карточки подряд — нельзя.\n" +
    "- Один и тот же рецепт — не в двух сценах подряд (кроме attack, если подряд два разных удара).\n" +
    "- Цифры, имена, даты — только из текста. Чего нет в тексте — не придумывай.\n\n" +
    "## Ответ\n" +
    "Верни ТОЛЬКО один блок ```json без пояснений:\n" +
    "```json\n{\"palette\": \"operational\", \"sides\": [\n" +
    "  {\"id\": \"a\", \"name\": \"Germany\", \"flag\": \"de\", \"color\": \"gray\", \"unit\": \"armor\"},\n" +
    "  {\"id\": \"b\", \"name\": \"France\", \"flag\": \"fr\", \"color\": \"blue\", \"unit\": \"infantry\"}\n" +
    "], \"scenes\": [\n" +
    "  {\"recipe\": \"chapter\", \"kicker\": \"Move One\", \"title\": \"The Sickle Cut\", \"subtitle\": \"Ardennes, May 1940\"},\n" +
    "  {\"recipe\": \"attack\", \"side\": \"a\", \"from\": \"Bastogne\", \"to\": \"Sedan\", \"accent\": \"Meuse\", \"date\": \"May 1940\"}\n" +
    "]}\n```\n" +
    "palette — вид карты на весь ролик: operational (основной), snow (зима), desert (пустыня), parchment (штабная схема).\n";
}

// ───────── примеры ─────────
export const USER_EXAMPLES = process.env.STUDIO_BOARD_EXAMPLES_TACTICAL || path.join(ROOT, ".cache", "board-examples-tactical");
export function loadExamples() {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
  const builtin = read(path.join(ROOT, "server", "board", "examples-tactical.json")) ?? [];
  let own = [];
  try { own = fs.readdirSync(USER_EXAMPLES).filter((f) => f.endsWith(".json")).map((f) => read(path.join(USER_EXAMPLES, f))).filter(Boolean).map((e) => ({ ...e, own: true })); } catch {}
  return [...own, ...builtin].filter((e) => Array.isArray(e?.paragraphs) && Array.isArray(e?.board?.scenes));
}
const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}]{4,}/gu) ?? []);
export function pickExamples(paragraphs, n = 1) {
  const text = paragraphs.join(" ");
  const cyr = /[а-яё]/i.test(text);
  const mine = words(text);
  return loadExamples().map((e) => {
    const t = e.paragraphs.join(" ");
    let score = 0;
    for (const w of words(t)) if (mine.has(w)) score += 1;
    if (/[а-яё]/i.test(t) === cyr) score += 3;
    if (e.own) score += 4;
    return { e, score };
  }).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.e);
}

/** Задание для модели: инструкция + пример + текст абзацами. */
export function boardPrompt({ text, paragraphs }) {
  const paras = paragraphs ?? String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const ex = pickExamples(paras);
  return boardGuide() +
    (ex.length ? "\n## Пример хорошей раскадровки\nМеста и слова бери из СВОЕГО текста, не из примера.\n\n" +
      ex.map((e) => "Текст:\n" + e.paragraphs.map((p, i) => `[${i + 1}] ${p}`).join("\n") + "\nРаскадровка:\n```json\n" + JSON.stringify(e.board) + "\n```\n").join("\n") : "") +
    "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n" +
    `Текст — ${paras.length} абзацев, значит ровно ${paras.length} сцен:\n\n` +
    paras.map((p, i) => `[${i + 1}] ${p}`).join("\n\n") + "\n";
}

/** JSON из ответа модели (sides, palette, region — сверху, scenes — список). */
export function parseBoard(answer) {
  const { scenes } = parseAny(answer);
  const s = String(answer || "");
  const block = s.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1);
  let j = {};
  try { j = JSON.parse(block); } catch {}
  const out = { sides: Array.isArray(j?.sides) ? j.sides : [], scenes };
  if (j?.palette) out.palette = j.palette;
  if (j?.region) out.region = j.region;
  return out;
}

const norm = (w) => String(w || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const inText = (word, text) => {
  const w = norm(String(word || "").split(/\s+/)[0]);
  if (w.length < 2) return false;
  const stem = w.slice(0, Math.max(3, w.length - 2));
  return String(text).split(/\s+/).some((x) => norm(x).startsWith(stem));
};
const short = (s, max = 32) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") : t; };
const digits = (s) => String(s ?? "").match(/\d+/g) ?? [];

/**
 * Проверка и починка раскадровки под абзацы: стороны и флаги, места из базы карт, эпоха войск, слова из абзаца,
 * длина подписей, числа из текста, повторы рецептов. Возвращает { board, warnings } — board безопасен для рендера.
 */
export function checkBoard(raw, paragraphs) {
  const warn = [];
  const n = paragraphs.length;
  const whole = paragraphs.join(" ");
  // стороны
  const sides = [];
  for (const s of (raw.sides ?? []).slice(0, 4)) {
    const id = String(s?.id ?? String.fromCharCode(97 + sides.length)).slice(0, 8);
    if (sides.some((x) => x.id === id)) continue;
    const side = { id, name: short(s?.name, 24) || id };
    const f = String(s?.flag ?? "").toLowerCase();
    if (FLAGS.includes(f) || ANCIENT_FLAGS.includes(f)) side.flag = f;
    else if (/^#[0-9a-f]{6}$/i.test(f)) side.flag = f;
    else if (f) warn.push(`Сторона «${side.name}»: флага «${f}» нет — фишки без флага.`);
    const c = String(s?.color ?? "").toLowerCase();
    if (COLORS.includes(c)) side.color = c;
    const u = String(s?.unit ?? "");
    if (UNITS.includes(u) || ANCIENT_UNITS.includes(u)) side.unit = u;
    sides.push(side);
  }
  if (sides.length < 2) {
    warn.push("Сторон конфликта меньше двух — студия добавила вторую сторону без флага.");
    while (sides.length < 2) sides.push({ id: String.fromCharCode(97 + sides.length), name: sides.length ? "Enemy" : "Army" });
  }
  // цвета сторон не совпадают
  const usedC = new Set();
  for (const s of sides) {
    if (!s.color || usedC.has(s.color)) s.color = COLORS.find((c) => !usedC.has(c));
    usedC.add(s.color);
  }
  const ancient = sides.some((s) => ANCIENT_FLAGS.includes(s.flag) || ANCIENT_UNITS.includes(s.unit));
  const unitOk = (u) => {
    if (!u) return undefined;
    if (ancient) return ANCIENT_UNITS.includes(u) ? u : TO_ANCIENT[u];
    return UNITS.includes(u) ? u : undefined;
  };
  for (const s of sides) {
    if (ancient && s.flag && FLAGS.includes(s.flag)) { warn.push(`Битва до пороха, а у стороны «${s.name}» флаг современной страны — флаг убран.`); delete s.flag; }
    const u = unitOk(s.unit);
    if (u) s.unit = u; else delete s.unit;
    if (ancient && !s.unit) s.unit = "spearmen";
  }
  const ids = new Set(sides.map((s) => s.id));
  if (raw.scenes.length !== n) warn.push(`Сцен в раскадровке ${raw.scenes.length}, а абзацев ${n} — лишние отброшены, недостающие — «place».`);

  const place = (v, i, k) => {
    if (v == null) return undefined;
    const ok = placeOk(v);
    if (!ok) warn.push(`Сцена ${i + 1}: места «${Array.isArray(v) ? v.join(", ") : v}» (${k}) нет на карте — укажите английское название или [долгота, широта].`);
    return ok ?? undefined;
  };
  const places = (v, i, k) => {
    const arr = v == null ? [] : Array.isArray(v) && !isCoord(v) ? v : [v];
    return arr.map((x) => place(x, i, k)).filter((x) => x != null).slice(0, 5);
  };
  const scenes = [];
  for (let i = 0; i < n; i++) {
    let r = raw.scenes[i] ?? { recipe: "place" };
    const p = paragraphs[i];
    const sc = {};
    sc.recipe = RECIPE_NAMES.includes(r.recipe) ? r.recipe : "place";
    if (r.recipe && sc.recipe !== r.recipe) warn.push(`Сцена ${i + 1}: рецепта «${r.recipe}» нет — взят place.`);
    // обзор с одной страной: модель пишет country вместо countries
    if (sc.recipe === "overview" && !Array.isArray(r.countries) && r.country != null) r = { ...r, countries: [r.country] };
    if (r.side != null) {
      if (ids.has(String(r.side))) sc.side = String(r.side);
      else warn.push(`Сцена ${i + 1}: стороны «${r.side}» нет в sides — взята первая.`);
    }
    if (r.place != null) { const v = place(r.place, i, "place"); if (v != null) sc.place = v; }
    const ps = places(r.places, i, "places");
    if (ps.length) sc.places = ps;
    const fr = places(r.from, i, "from");
    if (fr.length) sc.from = sc.recipe === "pincer" ? fr.slice(0, 2) : fr[0];
    // «South», «на юг» вместо места назначения — направление от from (удар, отход)
    const dir = compass(r.to) ?? compass(r.dir);
    if (dir) { sc.dir = dir; r = { ...r, to: undefined }; }
    const to = places(r.to, i, "to");
    if (to.length) sc.to = sc.recipe === "front" ? to : to[0];
    if (Array.isArray(r.words) && sc.places) sc.words = r.words.slice(0, sc.places.length).map((w) => (inText(w, p) ? String(w).split(/\s+/)[0] : ""));
    if (Array.isArray(r.countries)) {
      const cs = r.countries.map((c) => {
        const name = countryOk(typeof c === "string" ? c : c?.name);
        if (!name) { warn.push(`Сцена ${i + 1}: страны «${typeof c === "string" ? c : c?.name}» нет на карте — убрана.`); return null; }
        const side = typeof c === "object" && ids.has(String(c?.side)) ? String(c.side) : undefined;
        return side ? { name, side } : { name };
      }).filter(Boolean).slice(0, 6);
      if (cs.length) sc.countries = cs;
    }
    if (r.country != null) {
      const c = countryOk(r.country);
      if (c) sc.country = c; else warn.push(`Сцена ${i + 1}: страны «${r.country}» нет на карте.`);
    }
    const u = unitOk(r.unit);
    if (u) sc.unit = u;
    for (const k of ["accent", "accent2"]) {
      if (!r[k]) continue;
      if (inText(r[k], p)) sc[k] = String(r[k]).split(/\s+/)[0];
      else warn.push(`Сцена ${i + 1}: слова «${r[k]}» нет в абзаце — событие поставлено по времени.`);
    }
    for (const [k, max] of [["kicker", 20], ["title", 28], ["subtitle", 36], ["caption", 40], ["source", 36], ["name", 32], ["left", 24], ["right", 24], ["big", 14]]) {
      if (r[k] != null && String(r[k]).trim()) sc[k] = short(r[k], max);
    }
    if (r.date != null && String(r.date).trim()) {
      const d = short(r.date, 20);
      if (digits(d).every((x) => whole.includes(x))) sc.date = d;
      else warn.push(`Сцена ${i + 1}: даты «${d}» нет в тексте — бирка убрана.`);
    }
    if (r.say) {
      const s = String(r.say).trim();
      if (norm(p).includes(norm(s)) && s.split(/\s+/).length <= 12) sc.say = s;
      else warn.push(`Сцена ${i + 1}: цитата say не взята дословно из абзаца — убрана.`);
    }
    // числа в карточках и плашках — только из текста
    if (sc.big && digits(sc.big).some((x) => !whole.includes(x))) {
      warn.push(`Сцена ${i + 1}: числа «${sc.big}» нет в тексте — убрано.`);
      delete sc.big;
    }
    // рецепт без нужных полей — в тот, что сцена потянет
    const need = {
      chapter: () => sc.title, fact: () => sc.big, versus: () => sc.left && sc.right, quote: () => sc.say, stat: () => sc.big,
      commander: () => sc.name, occupy: () => sc.country, overview: () => sc.countries?.length,
      attack: () => sc.to ?? sc.place ?? (sc.dir && sc.from), pincer: () => sc.to ?? sc.place, retreat: () => sc.from ?? sc.place,
    }[sc.recipe];
    if (need && !need()) {
      const alt = sc.places?.length >= 2 ? "deploy" : (sc.place ?? sc.to ?? sc.from) ? "place" : sc.title ? "chapter" : "place";
      warn.push(`Сцена ${i + 1}: у рецепта «${sc.recipe}» не хватает полей — взят «${alt}».`);
      sc.recipe = alt;
    }
    if (["attack", "pincer", "retreat", "deploy", "front", "occupy"].includes(sc.recipe) && !sc.side) sc.side = sides[0].id;
    if (i > 0 && scenes[i - 1].recipe === sc.recipe && sc.recipe !== "attack") warn.push(`Сцены ${i} и ${i + 1}: один и тот же рецепт «${sc.recipe}» подряд.`);
    scenes.push(sc);
  }
  // две карточки подряд — вторую на карту
  for (let i = 1; i < scenes.length; i++) {
    if (CARDS.includes(scenes[i].recipe) && CARDS.includes(scenes[i - 1].recipe)) {
      const s = scenes[i];
      const alt = s.big && (s.place ?? s.to) ? "stat" : "place";
      warn.push(`Сцены ${i} и ${i + 1}: две карточки подряд — сцена ${i + 1} перенесена на карту («${alt}»).`);
      s.recipe = alt;
    }
  }
  const cards = scenes.filter((s) => CARDS.includes(s.recipe)).length;
  if (n >= 4 && cards > Math.ceil(n / 3)) warn.push(`Карточек ${cards} из ${n} сцен — карта должна быть главной (не больше трети).`);
  const hasPlace = scenes.some((s) => s.place ?? s.places ?? s.from ?? s.to ?? s.countries ?? s.country);
  if (!hasPlace) warn.push("Ни одного места на карте — студия покажет Европу целиком.");
  const board = { sides, scenes };
  if (PALETTES.includes(raw.palette)) board.palette = raw.palette;
  if (typeof raw.region === "string" && gazetteer().region.has(raw.region)) board.region = raw.region;
  else if (Array.isArray(raw.region) && raw.region.length === 4 && raw.region.every((v) => Number.isFinite(Number(v)))) board.region = raw.region.map(Number);
  return { board, warnings: warn };
}

/** Scene.tsx по раскадровке: комментарий-РАСКАДРОВКА + данные + <TacticalBoardScene>. */
export function boardCode(board, paragraphs = []) {
  const where = (s) => [s.place, ...(s.places ?? []), s.from, s.to].flat().filter((x) => typeof x === "string").slice(0, 3).join(" → ");
  const lines = board.scenes.map((s, i) =>
    `${i + 1}. ${s.recipe}${s.side ? ` (${s.side})` : ""}${where(s) ? ` — ${where(s)}` : ""}${s.title ? ` «${s.title}»` : ""}${s.big ? ` «${s.big}»` : ""}${s.accent ? `, акцент «${s.accent}»` : ""}` +
    (paragraphs[i] ? `  // ${short(paragraphs[i], 60)}…` : ""));
  return "/*\nРАСКАДРОВКА (рецепты src/kit/board-tactical.tsx; карта, камера и переходы — студия)\n" +
    `Стороны: ${board.sides.map((s) => `${s.id} = ${s.name}${s.flag ? ` [${s.flag}]` : ""}`).join(", ")}\n` +
    lines.join("\n").replace(/\*\//g, "* /") + "\n*/\n" +
    'import React from "react";\nimport type { BaseProps } from "../src/types";\nimport { TacticalBoardScene, type TacticalBoard } from "../src/kit/board-tactical";\n\n' +
    "const BOARD: TacticalBoard = " + JSON.stringify(board, null, 1) + ";\n\n" +
    "export const Scene: React.FC<BaseProps> = (p) => <TacticalBoardScene board={BOARD} {...p} />;\n";
}

/** Раскадровка из готового Scene.tsx: null — это не сцена по раскадровке «Тактики». */
export function boardOfCode(code) {
  const m = String(code || "").match(/const BOARD: TacticalBoard = (\{[\s\S]*?\});\n/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
