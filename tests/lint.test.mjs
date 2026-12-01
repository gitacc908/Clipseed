// Проверки сцены «Бумаги» без рендера: раскладки кадра через производные переменные (slot(L0, …)).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lintScene } from "../server/lint.js";
import { lintTactical } from "../server/lint/tactical.js";
import { checkSceneTypes, typeNotes } from "../server/typecheck.js";

const scene = (decl, uses) => `/* РАСКАДРОВКА */\nexport const Scene = () => {\n${decl}\nreturn (<Stage theme="paper">\n` +
  uses.map((u, i) => `<Shot from={${i}} to={${i + 1}} punch={cue(s${i}, "x")}><CutOut x={${u}.x} y={${u}.y} /></Shot>`).join("\n") + "\n</Stage>);\n};\n";
const layoutNotes = (w) => w.filter((x) => /раскладк/i.test(x));

test("раскладки через L0.hero прямо в сцене — замечаний нет", () => {
  const code = scene(`const L0 = layout("thirds", u); const L1 = layout("frame", u); const L2 = layout("void", u); const L3 = layout("diagonal", u);`,
    ["L0.hero", "L1.hero", "L2.hero", "L3.hero"]);
  assert.deepEqual(layoutNotes(lintScene(code, 4, "paper")), []);
});

test("места раскладки вынесены заранее (const h0 = slot(L0, …)) — тоже считаются", () => {
  const code = scene(`const L0 = layout("thirds", u); const L1 = layout("frame", u); const L2 = layout("void", u); const L3 = layout("diagonal", u);
const h0 = slot(L0, "hero", { x: 1 }); const h1 = slot(L1, "hero", {}); const h2: Box = L2.hero; const h3 = slot(L3, "hero", {});
const lock = h0;`, ["lock", "h1", "h2", "h3"]);
  assert.deepEqual(layoutNotes(lintScene(code, 4, "paper")), []);
});

test("одна раскладка в соседних сценах — замечание остаётся", () => {
  const code = scene(`const L0 = layout("hero", u); const L1 = layout("hero", u); const L2 = layout("void", u); const L3 = layout("deck", u);
const a = slot(L0, "hero"); const b = slot(L1, "hero");`, ["a", "b", "L2.hero", "L3.hero"]);
  assert.ok(layoutNotes(lintScene(code, 4, "paper")).some((w) => /Сцены 1 и 2/.test(w)));
});

test("без раскладок — замечание «есть только в 0 из 4»", () => {
  const code = scene(`const p = { x: 1, y: 2 };`, ["p", "p", "p", "p"]);
  assert.ok(layoutNotes(lintScene(code, 4, "paper")).some((w) => /только в 0 из 4/.test(w)));
});

// ───────── «Плоский» стиль: lintFlat ─────────
const FLAT_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/flat.tsx", import.meta.url), "utf8");

test("плоский: пример из инструкции проходит проверку без замечаний", () => {
  assert.deepEqual(lintScene(FLAT_EXAMPLE, 4, "flat"), []);
});

test("плоский: чужой кит, камера без планов на абзац, мелкие надписи", () => {
  const bad = `/* РАСКАДРОВКА */ import { Stage, Shot } from "../src/kit";
export const Scene = () => <Stage><Shot from={0} to={4}><Pop text="x" at={1} size={30} y={900} /></Shot></Stage>;`;
  const w = lintScene(bad, 4, "flat");
  assert.ok(w.some((x) => /набор стиля/.test(x)), w.join(" | "));
  assert.ok(w.some((x) => /<Stage> и <Shot>/.test(x)));
  assert.ok(w.some((x) => /Нет <FlatStage/.test(x)));
  assert.ok(w.some((x) => /меняет план 0 раз на 4 абзацев/.test(x)));
  assert.ok(w.some((x) => /Мелкие надписи: Pop size=30/.test(x)));
  assert.ok(w.some((x) => /cue/.test(x)));
});

test("плоский: сцена только на поверхности без Space — без замечания про мир; космос + поверхность без Flash — замечание", () => {
  const land = FLAT_EXAMPLE.replace(/<Space>/g, "<Land>").replace(/<\/Space>/g, "</Land>");
  assert.ok(!lintScene(land, 4, "flat").some((w) => /Нет <Space>/.test(w)));
  const both = FLAT_EXAMPLE.replace("</Space>", "</Space><Land sky=\"day\"></Land>");
  assert.ok(lintScene(both, 4, "flat").some((w) => /нет <Flash>/.test(w)));
  assert.ok(!lintScene(both.replace("<Land", "<Flash at={3} /><Land"), 4, "flat").some((w) => /нет <Flash>/.test(w)));
});

// ───────── «Стикманы»: крест отдельным клипартом ─────────
test("стикманы: крест отдельным <Clip name=\"cross\"> — замечание, cross у надписи — нет", () => {
  const scene = (inner) => `/* РАСКАДРОВКА */\nimport { Stage } from "../src/kit";\nexport const Scene = ({ segments }) => (<Stage theme="stickman"><Shot from={0} to={2}>${inner}<Stickman who="modern" x={1} y={1} /></Shot><Captions /></Stage>);`;
  const bad = lintScene(scene(`<HandText x={1} y={1} text="LUCK" at={cue(s, "luck")} /><Clip name="cross" x={1} y={1} at={2} />`), 1, "stickman");
  assert.ok(bad.some((w) => /Крест отдельным <Clip name="cross">/.test(w)), bad.join(" | "));
  const good = lintScene(scene(`<HandText x={1} y={1} text="LUCK" at={cue(s, "luck")} cross={cue(s, "not")} />`), 1, "stickman");
  assert.ok(!good.some((w) => /Крест отдельным/.test(w)), good.join(" | "));
});

// ───────── «Тактика»: lintTactical ─────────
test("тактика: без карты, бумажные элементы, ручная камера, фишки без флага — замечания", () => {
  const code = `/* РАСКАДРОВКА */\nexport const Scene = ({ segments }) => (<Stage theme="tactical"><Shot from={0} to={2}>` +
    `<CamPath keys={[{ t: 0, x: 1, y: 1, zoom: 1.5 }]}><Words x={1} y={1} text="WAR" /><Unit x={1} y={1} side="red" type="armor" /></CamPath>` +
    `</Shot><Captions /></Stage>);`;
  const w = lintScene(code, 1, "tactical");
  assert.ok(w.some((x) => /нет ни одной рельефной карты/.test(x)), w.join(" | "));

  const withMap = code.replace("<CamPath", "<TerrainMap map={map} /><CamPath");
  const w2 = lintScene(withMap, 1, "tactical");
  assert.ok(w2.some((x) => /бумажные элементы: Words/.test(x)), w2.join(" | "));
  assert.ok(w2.some((x) => /задана вручную/.test(x)), w2.join(" | "));
  assert.ok(w2.some((x) => /нет флага/.test(x)), w2.join(" | "));
});

test("тактика: правильная сцена — без замечаний; карта в бумаге — замечание", () => {
  const good = `/* РАСКАДРОВКА */\nexport const Scene = ({ segments }) => { const s = segments[0]; return (<Stage theme="tactical"><Shot from={0} to={2} transition="none">` +
    `<CamPath keys={[{ t: 0, ...map.fit() }, { t: cue(s, "Sedan"), ...map.focus("Sedan", 140) }]}><TerrainMap map={map} /><Unit x={1} y={1} side="gray" type="armor" flag="de" /></CamPath>` +
    `</Shot><Captions segments={segments} /></Stage>); };`;
  assert.deepEqual(lintScene(good, 1, "tactical"), []);
  assert.ok(lintScene(good, 1, "paper").some((x) => /TerrainMap \(стиль «Тактика»\)/.test(x)));
});

test("ниши: надписи на языке озвучки — русский текст разрешает русские надписи", () => {
  const code = `<Shot from={0} to={3}><Dymo x={1} y={1} text="ДЕЛО 001" at={0} /></Shot>`;
  const ru = (text) => lintScene(code, 1, "paper", "crime", text).some((w) => /по-английски/.test(w));
  assert.ok(ru("The case was never solved."));
  assert.ok(!ru("Дело так и не раскрыли."));
});

test("«Плоский»: свои цвета мимо палитры FLAT — замечание, цвета палитры — нет", () => {
  const pal = (c) => lintScene(c, 1, "flat").some((w) => /мимо палитры/.test(w));
  assert.ok(pal(`"#123456" "#234567" "#345678" "#456789"`));
  assert.ok(!pal(`"#FFC94A" "#2EC4B6" "#FFFFFF" "#123456"`));
});

// ───────── «Хроника», ниша «Мистика» ─────────
const MYSTIC_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/mystic.tsx", import.meta.url), "utf8");
test("мистика: пример из инструкции проходит проверку; инфографика и суета — замечания", () => {
  const words = "слово ".repeat(150); // ~65 с озвучки на 9 кадров — ~7 с на кадр
  assert.deepEqual(lintScene(MYSTIC_EXAMPLE, 3, "stock", "mystic", words), []);
  const big = MYSTIC_EXAMPLE.replace("</StockStage>", '<Big count={26} sub="лет" at={s2.start} until={s2.end} />\n</StockStage>');
  assert.ok(lintScene(big, 3, "stock", "mystic", words).some((x) => /нет инфографики.*<Big>/.test(x)));
  assert.ok(lintScene(MYSTIC_EXAMPLE, 3, "stock", "mystic", "слово ".repeat(60)).some((x) => /суета/.test(x)));
  // без ниши тот же код — обычная «Хроника»: графики мало
  assert.ok(lintScene(MYSTIC_EXAMPLE, 3, "stock", "", "слово ".repeat(400)).some((x) => /Графики мало/.test(x)));
});
test("archived batch scenes keep their format and narration pace", async () => {
  const { normalize } = await import("../server/params.js");
  const request = { theme: "stock", niche: "fun", text: "One.", code: FUN_EXAMPLE, voiceMode: "tts", format: "16:9", title: "Example" };
  assert.throws(() => normalize(request), /стиль/);
  const saved = normalize(request, { savedScene: true });
  assert.equal(saved.format, "9:16");
  assert.equal(saved.rate, 15);
  assert.equal(saved.intro, 0);
  assert.equal(saved.niche, "fun");
  assert.equal(saved.artMode, undefined);
});

const FUN_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/fun.tsx", import.meta.url), "utf8");
test("юмор-шортс: пример из инструкции проходит проверку; графика, долгие кадры, длинный текст, пустой коллаж — замечания", () => {
  const words = "слово ".repeat(80); // ~31 с на 8 кадров — ~3.8 с на кадр
  assert.deepEqual(lintScene(FUN_EXAMPLE, 4, "stock", "fun", words), []);
  const big = FUN_EXAMPLE.replace("</StockStage>", "<Big count={10} at={s1.start} />\n</StockStage>");
  assert.ok(lintScene(big, 4, "stock", "fun", words).some((x) => /нет инфографики.*<Big>/.test(x)));
  // без вырезок и героя — не коллаж, фоны пустые
  const plain = FUN_EXAMPLE.replace(/ *<(Cutout|Meme|Mark)[^\n]*\n/g, "");
  assert.ok(lintScene(plain, 4, "stock", "fun", words).some((x) => /не коллаж/.test(x)));
  assert.ok(lintScene(plain, 4, "stock", "fun", words).some((x) => /Фоны \(bg: true\) пустые/.test(x)));
  // белый фон — дёшево; одинаковые фоны подряд; фонов нет вовсе
  assert.ok(lintScene(FUN_EXAMPLE.replace('q: "bamboo forest", bg: true', "white: true"), 4, "stock", "fun", words).some((x) => /белый фон смотрится дёшево/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE.replace('q: "misty mountains china forest", bg: true', 'q: "bamboo forest", bg: true'), 4, "stock", "fun", words).some((x) => /Один и тот же фон подряд/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE.replace(/, bg: true/g, ""), 4, "stock", "fun", words).some((x) => /Нет фонов под вырезки/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE.replace('<Meme name="crazy-guy-licking-finger-wink" mode="cut"', '<Meme mode="cut"'), 4, "stock", "fun", words).some((x) => /<Meme> без name/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE.replace('q="panda" x={0.75}', 'q="панда" x={0.75}'), 4, "stock", "fun", words).some((x) => /вырезок по-русски/.test(x)));
  // главный предмет: нет subject — замечание; предмета мало в запросах фото и вырезок — замечание
  assert.ok(lintScene(FUN_EXAMPLE.replace(' subject="panda">', ">"), 4, "stock", "fun", words).some((x) => /Нет главного предмета/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE.replace('segments={segments} subject="panda"', 'segments={segments} subject="sponge"'), 4, "stock", "fun", words).some((x) => /только в 0 запросах/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE, 4, "stock", "fun", "слово ".repeat(100)).some((x) => /медленно/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE, 4, "stock", "fun", "слово ".repeat(260)).some((x) => /длинно/.test(x)));
  assert.ok(lintScene(FUN_EXAMPLE, 4, "stock", "fun", "слово ".repeat(35)).some((x) => /кадры мелькают/.test(x)));
});

// ───────── «Хроника», ниша «Разбор» ─────────
const RAZBOR_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/razbor.tsx", import.meta.url), "utf8");
test("разбор: пример из инструкции проходит проверку; мало графики, медленные и мелькающие кадры, длина — замечания", () => {
  const words = "слово ".repeat(90); // ~39 с на 8 кадров — ~4.9 с на кадр, графики 6
  assert.deepEqual(lintScene(RAZBOR_EXAMPLE, 4, "stock", "razbor", words), []);
  const bare = RAZBOR_EXAMPLE.replace(/ *<(Big|Level|Versus|Year)\b[^\n]*\n/g, "");
  assert.ok(lintScene(bare, 4, "stock", "razbor", words).some((x) => /Графики мало/.test(x)));
  assert.ok(lintScene(RAZBOR_EXAMPLE, 4, "stock", "razbor", "слово ".repeat(130)).some((x) => /медленно/.test(x)));
  assert.ok(lintScene(RAZBOR_EXAMPLE, 4, "stock", "razbor", "слово ".repeat(220)).some((x) => /длинно/.test(x)));
  assert.ok(lintScene(RAZBOR_EXAMPLE, 4, "stock", "razbor", "слово ".repeat(50)).some((x) => /мелькают/.test(x)));
  assert.ok(lintScene(RAZBOR_EXAMPLE, 4, "stock", "razbor", "слово ".repeat(50)).some((x) => /коротко/.test(x)));
  // свои элементы ниши: нет ни одного — замечание; пометка без until, вердикт без штампа, два таймлайна — замечания
  const noOwn = RAZBOR_EXAMPLE.replace(/ *<(MiniMap|Timeline)\b[^\n]*\n/g, "");
  assert.ok(lintScene(noOwn, 4, "stock", "razbor", words).some((x) => /Нет своих элементов/.test(x)));
  const add = (s) => RAZBOR_EXAMPLE.replace("</StockStage>", s + "\n</StockStage>");
  assert.ok(lintScene(add('<Mark kind="circle" at={s1.start} />'), 4, "stock", "razbor", words).some((x) => /<Mark> без until/.test(x)));
  assert.ok(lintScene(add('<Verdict claim="а" fact="б" at={s1.start} until={s2.start} />'), 4, "stock", "razbor", words).some((x) => /<Verdict> без verdict/.test(x)));
  assert.ok(lintScene(add('<Timeline items={[]} until={s3.start} />'), 4, "stock", "razbor", words).some((x) => /Timeline> больше одного/.test(x)));
});

// ───────── «Хроника» (стоки): lintStock ─────────
const STOCK_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/stock.tsx", import.meta.url), "utf8");
test("хроника: пример из инструкции проходит проверку без замечаний", () => {
  assert.deepEqual(lintScene(STOCK_EXAMPLE, 4, "stock", "", "слово ".repeat(150)), []);
});
test("хроника: русские и одинаковые запросы, мало кадров, чужие компоненты — замечания", () => {
  const bad = STOCK_EXAMPLE.replace('q: "venice lagoon aerial"', 'q: "лагуна с воздуха"').replace('q: "venice grand canal boats"', 'q: "st marks square venice"');
  const w = lintScene(bad, 4, "stock", "", "слово ".repeat(150));
  assert.ok(w.some((x) => /по-русски/.test(x)) && w.some((x) => /Одинаковые/.test(x)));
  assert.ok(lintScene(STOCK_EXAMPLE, 4, "stock", "", "слово ".repeat(800)).some((x) => /долго/.test(x)));
  assert.ok(lintScene(STOCK_EXAMPLE.replace(/<StockStage [^>]*>/, "<Stage>").replace("</StockStage>", "</Stage>"), 4, "stock").some((x) => /<Stage>/.test(x)));
});

// ───────── «Урок»: lintLesson ─────────
const LESSON_EXAMPLE = fs.readFileSync(new URL("./fixtures/scenes/lesson.tsx", import.meta.url), "utf8");
const LESSON_TEXT = "Все слова делятся на {ar: اِسْمٌ} исм и {ar: فِعْلٌ} фиъль.\n\nВ арабском всего три падежа: {ar: رَفْعٌ} — раф, {ar: نَصْبٌ} — насб и {ar: جَرٌّ} — джарр.\n\nТот, кто совершает действие: {ar: ضَرَبَ مُحَمَّدٌ زَيْدًا} — Мухаммад ударил Зейда.";
test("урок: пример из инструкции и текст с метками проходят проверку без замечаний", () => {
  assert.deepEqual(lintScene(LESSON_EXAMPLE, 3, "lesson", "", LESSON_TEXT, "ar"), []);
});
test("урок: нет меток, вязь вне метки, без огласовок, чужой язык, перевод в метке — замечания", () => {
  const w = (text) => lintScene(LESSON_EXAMPLE, 3, "lesson", "", text, "ar");
  assert.ok(w("Просто текст без вставок.").some((x) => /нет ни одной метки/.test(x)));
  assert.ok(w("Слово كتاب и {ar: كِتَابٌ} книга.").some((x) => /не в метке/.test(x)));
  assert.ok(w("Книга {ar: كتاب}.").some((x) => /огласовок/.test(x)));
  assert.ok(w("Книга {zh: 书} и {ar: كِتَابٌ}.").some((x) => /изучаемый — ar/.test(x)));
  assert.ok(w("Книга {ar: كِتَابٌ книга}.").some((x) => /русские буквы/.test(x)));
});
test("урок: французское / английское слово без метки при объяснении на кириллице — замечание; аббревиатуры и объяснение латиницей — нет", () => {
  const w = (text, target, native) => lintScene(LESSON_EXAMPLE, 3, "lesson", "", text, target);
  assert.ok(w("Книга по-французски livre, а {fr: J'ai un livre} — у меня есть книга.", "fr").some((x) => /«livre»/.test(x)));
  assert.ok(!w("Книга — {fr: le livre}. Это слово мужского рода, как и {fr: le stylo} — ручка.", "fr").some((x) => /не в метке/.test(x)));
  assert.ok(!w("Смотрите по TV: {en: I have a book} — у меня есть книга.", "en").some((x) => /не в метке/.test(x)));
  assert.ok(!w("The word for book is {fr: le livre}. Remember it.", "fr").some((x) => /не в метке/.test(x)));
  assert.ok(w("The word книга means book: {ru: книга}, and {ru: стол} is table.", "ru").some((x) => /«книга»/.test(x)));
  assert.ok(!w("The word means book: {ru: книга} — book.", "ru").some((x) => /русские буквы/.test(x)));
});

// «Тактика», единый вид (ролик MacArthur 2026-10-31): подложки скачут, спутник посреди, один флаг в двух цветах, цвет вручную, зона по морю
test("«Тактика»: замечания о разнобое вида и о зоне без карты", () => {
  const w = (c) => lintTactical(c, 9).join(" | ");
  const bad = w(`<TerrainMap palette="operational" /><TerrainMap palette="parchment" /><TerrainMap palette="operational" /><TerrainMap palette="satellite" />` +
    `<Unit side="red" flag="kp" /><Front side="blue" flag="kp" /><Zone points={pts.map((p) => P(p))} color="#0A4856" /><Atlas /><Atlas />`);
  for (const re of [/Подложки карт скачут/, /Спутник \(palette="satellite"\) не в первой карте/, /Atlas — 2 раза/, /kp — red и blue/, /вручную \(color\) у Zone/, /нет map=\{map\}/])
    assert.match(bad, re);
  const good = w(`<TerrainMap palette="satellite" /><TerrainMap palette="operational" /><TerrainMap palette="snow" /><TerrainMap palette="operational" />` +
    `<Unit side="red" flag="kp" /><Zone map={map} points={pts.map((p) => P(p))} side="red" /><Atlas />`);
  assert.doesNotMatch(good, /Подложки|Спутник|Atlas —|разных цветах|вручную|нет map/);
});

// ИИ пишет свойства, которых у компонента нет (HandNote until, Move free) — сборка проверяет типы сцены (ролик Ever Given, 2026-11-01)
test("Проверка типов сцены: чужие свойства, не тот тип, необъявленное имя", { timeout: 60000 }, async () => {
  const code = `import React from "react";
import { Stage, Shot, Item } from "../src/kit";
import { HandNote } from "../src/kit/paper";
import { Move } from "../src/kit/motion";
export const Scene: React.FC = () => (
  <Stage theme="paper">
    <Shot from={0} to={5}>
      <HandNote x={1} y={2} text="hi" at={1} untill={3} />
      <Move keys={[]} w={10} h={10} free><div /></Move>
      <Item x={1} y={2} at="soon" />
      <Missing />
    </Shot>
  </Stage>
);`;
  const n = typeNotes(await checkSceneTypes(code, "test")).join(" ");
  for (const re of [/строка 8: у HandNote нет свойства untill/, /строка 9: у Move нет свойства free/, /строка 10: у Item свойство at — не тот тип \(нужно number\)/, /строка 11: имя Missing не объявлено/])
    assert.match(n, re);
  assert.deepEqual(typeNotes(await checkSceneTypes(`import React from "react";\nexport const Scene: React.FC = () => <div />;`, "test2")), []);
  assert.ok(!fs.readdirSync("agent-workspace").some((f) => f.startsWith(".typecheck")), "временные файлы убраны");
});

test("«Хроника»: слово-метка, которое в абзаце не одно, — подсказка указать номер", async () => {
  const { ambiguousCues } = await import("../server/lint/stock.js");
  const text = "Начало.\n\nЕщё абзац.\n\nТретий абзац.\n\nКогда водолазы спустились, один увидел руку. Водолаз думал, что нашёл труп.";
  const code = 'const a = cue(s3, "Водолаз"); const b = cue(s3, "Водолаз", 1); const c = cue(s3, "руку");';
  const w = ambiguousCues(code, text);
  assert.equal(w.length, 1, w.join("\n"));
  assert.match(w[0], /cue\(s3, "Водолаз"\) — в абзаце 3 это слово 2 раза \(водолазы, Водолаз\)/);
});
