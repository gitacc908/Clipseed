// Стиль «Хроника» (stock, src/stock): проверка кода сцены от ИИ регулярками — план кадров, запросы стоков, графика.
import { stripComments } from "../util.js";
import { placeNames, mentionsPlace, SCENERY } from "../place.js";

const CYR = /[А-Яа-яЁё]/;
// частые слова запросов — не имя места (подсказка «задай place»)
const COMMON_Q = new Set(["people", "person", "hands", "night", "dark", "closeup", "close", "view", "archive", "photo", "black", "white", "with", "from", "over", "under", "into", "walking", "running", "light", "slow", "motion", "footage", "historic", "historical", "vintage", "modern", "building", "buildings", "crowd", "workers", "construction", "documents", "money", "map", "film", "camera", "drone", "timelapse", "time", "lapse", "high", "level", "flowing", "rising", "waves", "boats", "boat", "ship", "ships", "houses"]);
// графика поверх кадров
const GRAPHICS = ["Big", "Donut", "Bars", "Line", "Versus", "Level", "Checklist", "Quote", "Fact", "Tag", "Year", "Lower", "WorldMap", "Portrait",
  "Dossier", "Verdict", "Headline", "Timeline", "Rate", "MiniMap"]; // последние — инфографика «Разбора» (src/stock/razbor.tsx)

// ниша «Мистика» (AGENT_MYSTIC.md): инфографика запрещена, темп медленнее
const MYSTIC_BANNED = ["Big", "Fact", "Donut", "Bars", "Line", "Versus", "Level", "Checklist"];

// ниша «Юмор-шортс» (AGENT_FUN.md): вертикальный мем-коллаж 40–80 с, кадр 2–3 с, никакой инфографики — вырезки, герой-мем, пометки
const FUN_ALLOWED = ["Cutout", "Mark", "Meme", "Sticker", "Censor"];

// как в cue() кита (src/kit/core/captions.tsx): слово находится по началу («Водолаз» — и «водолазы», и «Водолаз»)
const cueNorm = (s) => String(s).toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
/** cue(sN, "слово") без номера, а слово в абзаце не одно — cue возьмёт первое (2026-11-05: мем на «Водолаз думал…» встал
 *  на «водолазы спустились» и закрыл кульминацию с рукой). text — текст озвучки, абзацы через пустую строку. */
export function ambiguousCues(body, text) {
  const paras = String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out = [], seen = new Set();
  for (const m of body.matchAll(/\bcue\(\s*s(\d+)\s*,\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
    const [k, w] = [Number(m[1]), m[2]];
    if (!paras[k] || seen.has(k + "|" + w)) continue;
    seen.add(k + "|" + w);
    const q = cueNorm(w);
    if (!q) continue;
    const hits = paras[k].split(/\s+/).filter((t) => { const n = cueNorm(t); return n && (n.startsWith(q) || (q.length >= 5 && n.startsWith(q.slice(0, -2)))); });
    if (hits.length > 1)
      out.push(`cue(s${k}, "${w}") — в абзаце ${k} это слово ${hits.length} раза (${hits.slice(0, 3).join(", ")}): cue берёт первое. Нужно другое — номер: cue(s${k}, "${w}", 1), или слово, которое встречается один раз.`);
  }
  return out;
}

/** Замечания к сцене «Хроники» (paragraphs — число абзацев, text — текст озвучки: по нему — примерная длина; niche — ниша канала). */
export function lintStock(code, paragraphs, text = "", niche = "") {
  const mystic = niche === "mystic", fun = niche === "fun", razbor = niche === "razbor";
  const warn = [];
  const body = stripComments(code);
  if (!/РАСКАДРОВКА/i.test(code)) warn.push("Нет комментария-раскадровки в начале кода (абзац → какие кадры → какая графика на каком слове).");
  if (!/from\s+["']\.\.\/src\/stock["']/.test(body)) warn.push('Импортируй набор стиля: import { … } from "../src/stock" — у «Хроники» свой набор, не src/kit.');
  if (/<(Stage|Shot|FlatStage)\b/.test(body)) warn.push("<Stage>, <Shot>, <FlatStage> — из других стилей: в «Хронике» сцена — <StockStage plan={PLAN} segments={segments}>.");
  if (!/<StockStage\b/.test(body)) warn.push("Нет <StockStage plan={PLAN} segments={segments}> — вся сцена «Хроники» внутри него.");
  else if (!/<StockStage\b[^>]*\bsegments=/.test(body)) warn.push("<StockStage> без segments={segments} — не будет субтитров и проверки кадров по словам диктора.");
  if (!/\bcue\(/.test(body)) warn.push('Нет ни одного cue(s, "слово") — склейки и графика стоят «на глаз», а не на словах диктора.');
  if (/<Audio\b/.test(body)) warn.push("<Audio> не нужен — голос и музыку добавляет студия.");

  // план кадров: запросы
  const qs = [...body.matchAll(/\bq:\s*["'`]([^"'`]*)["'`]/g)].map((m) => m[1].trim());
  if (!qs.length) warn.push("В плане кадров нет ни одного q — студии нечего искать в стоках: { at: cue(s0, \"слово\"), q: \"venice canal aerial\" }.");
  const ruQ = qs.filter((q) => CYR.test(q));
  if (ruQ.length) warn.push(`Запросы кадров по-русски: ${ruQ.slice(0, 4).map((q) => `«${q}»`).join(", ")} — стоки ищут по-английски (архив — можно на языке страны события).`);
  const dup = [...new Set(qs.filter((q, i) => qs.indexOf(q) !== i))];
  if (dup.length) warn.push(`Одинаковые запросы кадров: ${dup.slice(0, 4).map((q) => `«${q}»`).join(", ")} — каждый кадр свой (другой ракурс, деталь, место).`);
  const short = qs.filter((q) => !CYR.test(q) && q.split(/\s+/).length < 2);
  if (short.length) warn.push(`Слишком общие запросы: ${short.slice(0, 4).map((q) => `«${q}»`).join(", ")} — пиши 2–6 слов: что в кадре + действие + место.`);
  // место ролика: вода, город, улицы, погода без названия места — сток отдаёт любое море (ролик про Неву, в кадре — океан)
  if (!fun) {
    const place = body.match(/<StockStage\b[^>]*\bplace=["']([^"']+)["']/)?.[1] ?? "";
    const names = placeNames(place);
    const scenery = qs.filter((q) => !CYR.test(q) && SCENERY.test(q));
    if (names.length) {
      const bare = scenery.filter((q) => !mentionsPlace(q, names));
      if (bare.length >= 2) warn.push(`Ролик о «${place}», но в запросах с пейзажем места нет: ${bare.slice(0, 4).map((q) => `«${q}»`).join(", ")} — сток подставит любое море и чужой город. Добавь место: "${names[0].name.toLowerCase()} ${bare[0].split(/\s+/).slice(0, 3).join(" ")}".`);
    } else if (!mystic && scenery.length >= 4) {
      // одно и то же имя в нескольких запросах с пейзажем — ролик про место, а place не задан
      const cnt = new Map();
      for (const q of scenery) for (const w of new Set(q.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !SCENERY.test(w) && !COMMON_Q.has(w)))) cnt.set(w, (cnt.get(w) ?? 0) + 1);
      const top = [...cnt].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (top) warn.push(`Похоже, ролик о месте («${top}» в нескольких запросах), а <StockStage place="…"> не задан — напиши место по-английски через запятую (город и его заметные места), тогда пейзажи будут оттуда, а не из другой страны.`);
    }
  }
  // reveal (ч/б → цвет) на архиве не работает: старый снимок и так ч/б
  if (/\bkind:\s*["']archive["'][^}]*\blook:\s*["']reveal["']|\blook:\s*["']reveal["'][^}]*\bkind:\s*["']archive["']/.test(body))
    warn.push('look: "reveal" у kind: "archive" — старый ч/б снимок цветом не зальётся. reveal — только для цветных стоков (video / photo).');
  const nReveal = (body.match(/\blook:\s*["']reveal["']/g) || []).length;
  if (nReveal > 3) warn.push(`look: "reveal" у ${nReveal} кадров — приём теряет силу; оставь 1–2 на самые важные «тогда → сейчас».`);
  if ((body.match(/<Year\b/g) || []).length > 1) warn.push("<Year> один на весь рассказ: новые даты — шагами в steps, а не вторым счётчиком.");
  // темп: кадр в среднем 3–6 с; длина ролика — по тексту озвучки (~2.3 слова в секунду)
  const words = String(text).split(/\s+/).filter(Boolean).length;
  const secs = words / (mystic ? 2.1 : fun ? 2.6 : 2.3); // в «Мистике» голос на 10 % медленнее (MYSTIC_SLOWER), в шортсе на 15 % быстрее (FUN_FASTER)
  warn.push(...ambiguousCues(body, text));
  if (fun) return warn.concat(lintFun(body, qs, words, secs));
  if (razbor) return warn.concat(lintRazbor(body, qs, words, secs));
  // мистика: кадр 5–9 с (замечание — в среднем дольше 11 с или чаще 4 с)
  const [lo, hi, pace] = mystic ? [4, 11, "5–9"] : [0, 8, "3–6"];
  if (secs > 20 && qs.length && secs / qs.length > hi)
    warn.push(`Кадров ${qs.length} на ~${Math.round(secs)} с озвучки — в среднем ${Math.round(secs / qs.length)} с на кадр, это долго. Новый кадр — каждые ${pace} с (нужно ~${Math.ceil(secs / (mystic ? 7 : 5))}).`);
  if (mystic && secs > 20 && qs.length && secs / qs.length < lo)
    warn.push(`Кадров ${qs.length} на ~${Math.round(secs)} с озвучки — в среднем ${(secs / qs.length).toFixed(1)} с на кадр, для «Мистики» это суета. Новый кадр — каждые 5–9 с (нужно ~${Math.ceil(secs / 7)}).`);
  if (paragraphs && qs.length && qs.length < paragraphs) warn.push(`Кадров ${qs.length} на ${paragraphs} абзацев — на каждый абзац нужно несколько кадров (каждые ${pace} с).`);

  // графика
  if (mystic) {
    const banned = [...new Set([...body.matchAll(new RegExp(`<(${MYSTIC_BANNED.join("|")})\\b`, "g"))].map((m) => m[1]))];
    if (banned.length) warn.push(`В «Мистике» нет инфографики: убери ${banned.map((b) => `<${b}>`).join(", ")} — число скажет диктор и покажут субтитры. Можно только Tag (место и год), Quote (дословное пророчество), Portrait, Lower, один WorldMap.`);
    const nQuote = (body.match(/<Quote\b/g) || []).length;
    if (nQuote > 2) warn.push(`Цитат Quote ${nQuote} — в «Мистике» не больше 2 за часть, иначе они теряют вес.`);
    if (/<StockStage\b[^>]*\bcut=/.test(body)) warn.push("cut у <StockStage> не задавай — в «Мистике» студия сама ставит растворение 0.8 с.");
    return warn;
  }
  const nGfx = (body.match(new RegExp(`<(${GRAPHICS.join("|")})\\b`, "g")) || []).length;
  if (secs > 30 && nGfx < Math.floor(secs / 40))
    warn.push(`Графики мало (${nGfx} на ~${Math.round(secs)} с): цифры, даты, сравнения из текста показывай крупно — Big, Versus, Bars, Line, Level, Donut; места — Tag, люди — Lower.`);
  if (/<Fact\b[^>]*\bvalue=["'][^"']{11,}/.test(body)) warn.push("Fact: value — коротко (до 10 знаков: «40 ЛЕТ», «€6 МЛРД»), пояснение — в text.");
  if (/<Big\b[^>]*\btext=["'][^"']{18,}/.test(body)) warn.push("Big — для одной цифры или короткого слова; длинную фразу не пиши в Big (её покажут субтитры).");
  return warn;
}

/** «Разбор» (AGENT_RAZBOR.md): шортс ~1 мин, кадр 3–5 с (не короче 3), инфографика поверх каждые 6–10 с. */
function lintRazbor(body, qs, words, secs) {
  const warn = [];
  if (secs > 80) warn.push(`Текст на ~${Math.round(secs)} с (${words} слов) — для шортса-разбора длинно. Нужно 45–75 с: 110–170 слов.`);
  if (words > 20 && secs < 35) warn.push(`Текст на ~${Math.round(secs)} с (${words} слов) — коротко для разбора: нужно 45–75 с (110–170 слов) — крючок, 2–3 факта с цифрами или датами, поворот, вывод.`);
  if (qs.length && secs > 15 && secs / qs.length > 6)
    warn.push(`Кадров ${qs.length} на ~${Math.round(secs)} с — в среднем ${(secs / qs.length).toFixed(1)} с на кадр, для шортса это медленно. Новый кадр — каждые 3–5 с (нужно ~${Math.ceil(secs / 4)}).`);
  if (qs.length && secs > 15 && secs / qs.length < 3)
    warn.push(`Кадров ${qs.length} на ~${Math.round(secs)} с — в среднем ${(secs / qs.length).toFixed(1)} с на кадр: кадры мелькают. Кадр — не короче 3 с (нужно не больше ~${Math.floor(secs / 3.5)}).`);
  const nGfx = (body.match(new RegExp(`<(${GRAPHICS.join("|")})\\b`, "g")) || []).length;
  if (secs > 20 && nGfx < Math.floor(secs / 10))
    warn.push(`Графики мало (${nGfx} на ~${Math.round(secs)} с) — в «Разборе» инфографика поверх каждые 6–10 с: цифра, дата, цитата, человек, карта, сравнение (нужно ~${Math.ceil(secs / 8)}).`);
  if ((body.match(/<WorldMap\b/g) || []).length > 1) warn.push("WorldMap больше одного — карта закрывает кадр целиком; в шортсе — одна карта, остальные места — MiniMap или Tag.");
  if (/<StockStage\b[^>]*\bcut=/.test(body)) warn.push("cut у <StockStage> не задавай — студия сама ставит склейку.");
  // свои элементы ниши: есть, чередуются, заполнены
  const n = (c) => (body.match(new RegExp(`<${c}\\b`, "g")) || []).length;
  const own = ["Dossier", "Verdict", "Headline", "Timeline", "Rate", "MiniMap", "Mark"].filter((c) => n(c));
  if (secs > 30 && !own.length) warn.push("Нет своих элементов «Разбора» — без них ролик как у всех: человек — Dossier, слова и что вышло — Verdict, статья — Headline, даты — Timeline, курс и цены — Rate, место — MiniMap, «смотрите сюда» — Mark.");
  const many = GRAPHICS.filter((c) => n(c) > 3);
  if (many.length) warn.push(`Один и тот же элемент слишком часто: ${many.map((c) => `<${c}> ×${n(c)}`).join(", ")} — чередуй виды графики (не больше 2–3 одного вида за ролик).`);
  if (n("Timeline") > 1) warn.push("<Timeline> больше одного — лента одна на ролик, новые даты — точками в её items.");
  if (/<Mark\b(?![^>]*\buntil=)/.test(body)) warn.push("<Mark> без until — пометка останется до конца ролика; ставь until на слове, где кадр меняется.");
  if (/<Verdict\b(?![^>]*\bverdict=)/.test(body)) warn.push('<Verdict> без verdict — штамп: "yes" (сбылось), "no" (не сбылось), "half" (натяжка) — тот, что звучит в тексте.');
  if (/<Headline\b[^>]*\btitle=["'][^"']{90,}["']/.test(body)) warn.push("Заголовок в <Headline> длиннее 90 знаков — на карточке не уместится: оставь суть заголовка из текста.");
  return warn;
}

/** «Юмор-шортс» (мем-коллаж): длина, частота склеек, главный предмет, вырезки и шутки поверх кадров. */
function lintFun(body, qs, words, secs) {
  const warn = [];
  if (secs > 90) warn.push(`Текст на ~${Math.round(secs)} с (${words} слов) — для шортса длинно. Нужно 40–80 с: 120–200 слов, 4–6 фактов.`);
  // кадры — все планы (и белые под коллаж), а не только запросы q
  const shots = (body.match(/\{\s*at:/g) || []).length;
  if (shots && secs > 15 && secs / shots > 4)
    warn.push(`Кадров ${shots} на ~${Math.round(secs)} с — в среднем ${(secs / shots).toFixed(1)} с на кадр, для шортса это медленно. Новый кадр — каждые 2–4 с (нужно ~${Math.ceil(secs / 3)}).`);
  if (shots && secs > 10 && secs / shots < 2.2)
    warn.push(`Кадров ${shots} на ~${Math.round(secs)} с — в среднем ${(secs / shots).toFixed(1)} с на кадр: кадры мелькают, а план короче 2 с студия выкинет. Кадр — 2–4 с (нужно не больше ~${Math.floor(secs / 2.5)}).`);
  const used = [...new Set([...body.matchAll(/<([A-Z]\w*)\b/g)].map((m) => m[1]))];
  const banned = used.filter((n) => GRAPHICS.includes(n));
  if (banned.length) warn.push(`В «Юмор-шортсе» нет инфографики и плашек: убери ${banned.map((b) => `<${b}>`).join(", ")} — число скажет диктор и покажут субтитры. Поверх кадров — только ${FUN_ALLOWED.map((b) => `<${b}>`).join(", ")}.`);
  if (/<StockStage\b[^>]*\bcut=/.test(body)) warn.push("cut у <StockStage> не задавай — в шортсе студия сама склеивает встык.");
  if (/\blook:\s*["']archive["']/.test(body)) warn.push('look: "archive" (снимок в рамке) в шортсе не нужен — кадр и так стоит картинкой сверху; для старого фото — look: "bw".');
  // вырезки: запрос по-английски, один предмет
  const cq = [...body.matchAll(/<Cutout\b[^>]*\bq=["']([^"']*)["']/g)].map((m) => m[1].trim());
  if (/<Cutout\b(?![^>]*\bq=)/.test(body)) warn.push('<Cutout> без q — пиши, что вырезать, по-английски: <Cutout q="panda" … />.');
  const ruC = cq.filter((q) => CYR.test(q));
  if (ruC.length) warn.push(`Запросы вырезок по-русски: ${ruC.slice(0, 4).map((q) => `«${q}»`).join(", ")} — пиши по-английски, 1–2 слова: "panda", "grim reaper".`);
  const longC = cq.filter((q) => !CYR.test(q) && q.split(/\s+/).length > 3);
  if (longC.length) warn.push(`Слишком длинные запросы вырезок: ${longC.slice(0, 3).map((q) => `«${q}»`).join(", ")} — вырезка — один предмет в 1–3 словах ("baby panda"); сцену («кот в больнице») собирай из фото и вырезки.`);
  // фоны (bg: true) — место без предмета: в долю предмета не считаются; белый фон — дёшево
  const bgq = [...body.matchAll(/\{[^{}]*\bbg:\s*true[^{}]*\}/g)].map((m) => m[0].match(/\bq:\s*["']([^"']*)["']/)?.[1]?.trim()).filter(Boolean);
  const whites = (body.match(/\bwhite:\s*true/g) || []).length;
  if (whites) warn.push(`Белых кадров ${whites} — белый фон смотрится дёшево. Ставь фон места, где живёт предмет: { at: …, q: "cozy living room interior", bg: true } (кошки — комнаты, панды — бамбуковый лес) и вырезки поверх.`);
  if (secs > 15 && !bgq.length && !whites) warn.push('Нет фонов под вырезки — коллаж: план { at: …, q: "bamboo forest", bg: true } (место без предмета и людей) и <Cutout> предмета поверх.');
  const twice = bgq.filter((q, i) => i && q === bgq[i - 1]);
  if (twice.length) warn.push(`Один и тот же фон подряд («${twice[0]}») — меняй место: кошки — гостиная, кухня, спальня, ванная; панды — бамбуковый лес, вольер заповедника, горы в тумане.`);
  // главный предмет: задан в StockStage и есть хотя бы в половине запросов фото и вырезок (фоны не в счёт)
  const subject = body.match(/<StockStage\b[^>]*\bsubject=["']([^"']+)["']/)?.[1]?.trim().toLowerCase() ?? "";
  if (!subject) warn.push('Нет главного предмета: <StockStage plan={PLAN} segments={segments} subject="panda"> — тема ролика по-английски, вокруг неё строятся кадры.');
  else {
    const all = [...qs.filter((q) => !bgq.includes(q.trim())), ...cq];
    const sw = subject.split(/\s+/).filter((w) => w.length >= 3).map((w) => w.slice(0, 5));
    const n = all.filter((q) => q.toLowerCase().split(/\s+/).some((w) => sw.includes(w.slice(0, 5)))).length;
    // порог — треть (было половина: ИИ вписывал предмет и во фразы о другом — в ролике про корабль корабль стоял и на поваре)
    if (all.length >= 4 && n < all.length * 0.3) warn.push(`Главный предмет «${subject}» только в ${n} запросах из ${all.length} (фото и вырезки) — ролик расползается в случайные картинки. Пусть он будет хотя бы в трети — там, где фраза о нём: "${subject} sleeping", <Cutout q="${subject}" />. Фразы о другом (люди, другие предметы) показывают то, о чём они.`);  }
  // коллаж: белые кадры — с вырезками; шутки поверх — есть, но не на каждом кадре
  const n = (c) => (body.match(new RegExp(`<${c}\\b`, "g")) || []).length;
  if (bgq.length && !n("Cutout") && !n("Meme")) warn.push("Фоны (bg: true) пустые: поставь на них вырезки <Cutout q=… /> или героя <Meme mode=\"cut\" />.");
  if (secs > 15 && !n("Cutout") && !n("Meme")) warn.push("Нет ни вырезок, ни мем-героя — это не коллаж: поставь <Cutout> предмета на фонах места и героя <Meme> на крючке, поворотах и в концовке.");
  const jokes = n("Sticker") + n("Censor");
  if (jokes > Math.max(3, Math.round(secs / 15))) warn.push(`Стикеров и мозаик ${jokes} — шутка теряет силу; оставь 1–3 на самые смешные места.`);
  if (/<Meme\b(?![^>]*\bname=)/.test(body)) warn.push("<Meme> без name — пиши имя мема точно из списка «Мемы в студии».");
  return warn;
}
