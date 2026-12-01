// Раскадровка для локальной модели (server/board/paper.js + src/kit/board.tsx): примеры, подбор, проверка, сборка кода.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { RECIPES, checkBoard, boardCode, boardOfCode, pickExamples, loadExamples, parseBoard, boardPrompt } from "../server/board/paper.js";

test("раскадровка: список рецептов сервера совпадает с RECIPES в src/kit/board.tsx", () => {
  const src = fs.readFileSync("src/kit/board.tsx", "utf8");
  const kit = JSON.parse(src.match(/export const RECIPES = (\[[^\]]+\])/)[1]);
  assert.deepEqual(Object.keys(RECIPES).sort(), [...kit].sort());
});

test("раскадровка: встроенные примеры проходят свою же проверку без замечаний", () => {
  const ex = loadExamples().filter((e) => !e.own);
  assert.ok(ex.length >= 3);
  for (const e of ex) assert.deepEqual(checkBoard(e.board, e.paragraphs).warnings, [], e.id);
});

test("раскадровка: подбор примеров — та же ниша и язык впереди", () => {
  const ru = pickExamples(["Цены растут, а рубль дешевеет каждый год."], "finance");
  assert.equal(ru[0].niche, "finance");
  const tech = pickExamples(["Your password travels to a server you never see."], "tech");
  assert.ok(tech.every((e) => e.niche === "tech"));
  assert.match(boardPrompt({ niche: "tech", paragraphs: ["A VPN hides your address."] }), /Примеры хороших раскадровок/);
});

test("раскадровка: проверка чинит чужие иконки, слова не из абзаца и лишние сцены", () => {
  const paras = ["You turn on your VPN.", "The site still knows your name."];
  const { board, warnings } = checkBoard({ scenes: [
    { recipe: "impact", hero: "Shield", accent: "VPN" },
    { recipe: "flyover", hero: "Unicorn", accent: "banana", label: "a very long label that will not fit on a phone screen at all" },
    { recipe: "say" },
  ] }, paras);
  assert.equal(board.scenes.length, 2);
  // неизвестный рецепт → impact, а второй impact подряд студия сама разбавляет другим рецептом
  assert.ok(Object.keys(RECIPES).includes(board.scenes[1].recipe));
  assert.notEqual(board.scenes[1].recipe, board.scenes[0].recipe);
  assert.equal(board.scenes[1].hero, undefined);
  assert.equal(board.scenes[1].accent, undefined);
  assert.ok(board.scenes[1].label.length <= 32);
  assert.ok(warnings.length >= 3);
});

test("раскадровка: повторы рецептов разбавляются, «FIG.» — раз в три сцены и по порядку", () => {
  const paras = Array.from({ length: 10 }, (_, i) => `Paragraph number ${i} about a courier and a letter.`);
  const scenes = paras.map((_, i) => ({ recipe: "say", hero: "Truck", other: i % 2 ? "Envelope" : undefined, label: `FIG. ${i + 1} COURIER` }));
  const { board, warnings } = checkBoard({ scenes }, paras);
  const count = (r) => board.scenes.filter((s) => s.recipe === r).length;
  assert.ok(count("say") <= 2, `say: ${count("say")}`);
  for (let i = 1; i < 10; i++) assert.notEqual(board.scenes[i].recipe, board.scenes[i - 1].recipe, `сцены ${i} и ${i + 1}`);
  const figs = board.scenes.map((s) => s.label).filter((l) => /^FIG\./.test(l ?? ""));
  assert.deepEqual(figs, ["FIG. 1  COURIER", "FIG. 2  COURIER", "FIG. 3  COURIER", "FIG. 4  COURIER"]);
  assert.ok(warnings.some((w) => /заменён/.test(w)));
});

test("раскадровка: JSON из ответа модели и обратно из Scene.tsx", () => {
  const b = parseBoard('Вот:\n```json\n{"scenes":[{"recipe":"impact","hero":"Lock"}]}\n```');
  const code = boardCode(b, ["Lock it."]);
  assert.match(code, /РАСКАДРОВКА/);
  assert.match(code, /<BoardScene board=\{BOARD\}/);
  assert.deepEqual(boardOfCode(code), b);
});

// ───────── «Тактика»: server/board/tactical.js + src/kit/board-tactical.tsx ─────────
const T = await import("../server/board/tactical.js");
const { lintScene } = await import("../server/lint.js");

test("тактика: список рецептов сервера совпадает с TACTICAL_RECIPES в src/kit/board-tactical.tsx", () => {
  const src = fs.readFileSync("src/kit/board-tactical.tsx", "utf8");
  const kit = JSON.parse(src.match(/export const TACTICAL_RECIPES = (\[[^\]]+\])/)[1]);
  assert.deepEqual(Object.keys(T.RECIPES).sort(), [...kit].sort());
});

test("тактика: встроенные примеры проходят свою же проверку, места есть в базе карты", () => {
  const ex = T.loadExamples().filter((e) => !e.own);
  assert.ok(ex.length >= 2);
  for (const e of ex) assert.deepEqual(T.checkBoard(e.board, e.paragraphs).warnings, [], e.id);
  for (const p of ["Sedan", "Antwerp", "Kyiv", "Normandy", "Chosin Reservoir", [5.72, 50]]) assert.ok(T.placeOk(p), String(p));
  assert.equal(T.placeOk("Atlantis City"), null);
});

test("тактика: проверка чинит места, стороны, эпоху, числа не из текста и карточки подряд", () => {
  const paras = ["Hannibal crosses the Alps with elephants.", "At Cannae the Romans are surrounded.", "It is a total disaster.", "Rome never forgets."];
  const { board, warnings } = T.checkBoard({
    sides: [{ id: "a", name: "Carthage", flag: "carthage", color: "tan", unit: "armor" }, { id: "b", name: "Rome", flag: "it", color: "tan" }],
    scenes: [
      { recipe: "attack", side: "a", from: "Atlantis City", to: "Cannae", accent: "Alps" },
      { recipe: "pincer", side: "zz", from: ["Cannae", "Cannae"], to: "Cannae", accent: "banana" },
      { recipe: "fact", big: "50000", caption: "dead" },
      { recipe: "versus", left: "Hannibal", right: "Varro", big: "1:0" },
    ],
  }, paras);
  assert.equal(board.sides[0].unit, "cavalry");          // танк в битве до пороха → конница
  assert.equal(board.sides[1].flag, undefined);           // флаг Италии у Рима убран
  assert.notEqual(board.sides[0].color, board.sides[1].color);
  assert.equal(board.scenes[0].from, undefined);          // места нет на карте
  assert.equal(board.scenes[0].to, "Cannae");
  assert.equal(board.scenes[1].side, "a");                // неизвестная сторона → первая
  assert.equal(board.scenes[1].accent, undefined);
  assert.notEqual(board.scenes[2].recipe, "fact");        // числа нет в тексте → без big карточка не держится
  assert.ok(!["fact", "versus", "chapter"].includes(board.scenes[3].recipe) || !["fact", "versus", "chapter"].includes(board.scenes[2].recipe));
  assert.ok(warnings.length >= 5);
});

test("тактика: Scene.tsx по раскадровке, проверка кода и выбор модуля по стилю", () => {
  const e = T.loadExamples().find((x) => x.id === "sickle-cut-1940");
  const raw = T.parseBoard("Готово:\n```json\n" + JSON.stringify(e.board) + "\n```");
  assert.equal(raw.sides.length, 2);
  const code = T.boardCode(raw, e.paragraphs);
  assert.match(code, /<TacticalBoardScene board=\{BOARD\}/);
  assert.deepEqual(T.boardOfCode(code), raw);
  // проверка кода «Тактики» смотрит раскадровку, а не ищет TerrainMap в коде
  assert.deepEqual(lintScene(code, e.paragraphs.length, "tactical", "", e.paragraphs.join("\n\n")), []);
});

test("тактика: направление вместо места назначения («South», «на юго-запад») — удар от from в эту сторону", () => {
  for (const [w, d] of [["South", "s"], ["south-east", "se"], ["North East", "ne"], ["на юго-запад", "sw"], ["Paris", undefined]]) assert.equal(T.compass(w), d, w);
  const { board, warnings } = T.checkBoard({ sides: [{ id: "a", name: "USA", flag: "us" }, { id: "b", name: "Germany", flag: "de" }],
    scenes: [{ recipe: "attack", side: "a", from: "Saint-Lô", to: "South", accent: "прорывают" }] }, ["Американцы прорывают фронт у Сен-Ло и идут на юг."]);
  assert.equal(board.scenes[0].recipe, "attack");
  assert.equal(board.scenes[0].dir, "s");
  assert.equal(board.scenes[0].from, "Saint-Lo");
  assert.deepEqual(warnings, []);
});
