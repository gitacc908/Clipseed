// Ролик целиком без рендера: деление сценария на части по таймингам и правило фонов между частями.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { splitScript, headingOf, backdropSeq, backdropRule, backdropNotes, tacticalRule, tacticalNotes } from "../server/batch.js";

// сценарий пользователя (есть только на его компьютере — иначе тест пропускается)
const REAL = "C:/Users/Marat/Documents/survival/002/ice_age_siberia_script_EN_final.txt";

// синтетическая озвучка: каждое слово 0.5 с, заголовки (строки с «#») не озвучены
const voice = (paras) => {
  const words = [];
  let t = 0;
  for (const p of paras) {
    if (p.startsWith("#")) continue;
    for (const w of p.split(/\s+/)) { words.push({ w, start: t, end: t + 0.4 }); t += 0.5; }
    t += 0.6; // пауза между абзацами
  }
  return words;
};
const para = (k, n = 40) => Array.from({ length: n }, (_, i) => `word${k}x${i}`).join(" "); // 40 слов ≈ 20 с

test("сценарий ~3.5 мин → 2 части ~2 мин по границам абзацев, весь текст на месте", () => {
  const paras = Array.from({ length: 10 }, (_, k) => para(k)); // 10 × ~20 с
  const parts = splitScript(paras.join("\n\n"), voice(paras));
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.map((p) => p.index), [1, 2]);
  assert.ok(parts.every((p) => p.total === 2));
  assert.ok(parts[0].seconds >= 115 && parts[0].seconds <= 145, `часть 1: ${parts[0].seconds} с`);
  assert.equal(parts.map((p) => p.text).join("\n\n"), paras.join("\n\n"));
});

test("короткий хвост не отделяется в отдельную часть", () => {
  const paras = Array.from({ length: 7 }, (_, k) => para(k)); // ~140 с: хвост после 120 с слишком короткий
  assert.equal(splitScript(paras.join("\n\n"), voice(paras)).length, 1);
});

test("заголовок раздела всегда начинает часть и уходит в её заставку, а не в текст", () => {
  const paras = [para(1), para(2), "# Chapter two", ...Array.from({ length: 3 }, (_, k) => para(k + 10))];
  const parts = splitScript(paras.join("\n\n"), voice(paras));
  assert.equal(parts.length, 2); // первая часть всего ~40 с — всё равно режется по заголовку
  assert.equal(parts[0].heading, "");
  assert.equal(parts[1].heading, "Chapter two");
  assert.doesNotMatch(parts[1].text, /Chapter/);
});

test("заголовки: ЗАГЛАВНЫЕ строки и «#»; обычные строки и фразы с точкой — нет", () => {
  assert.equal(headingOf("FIRE THAT NEVER GETS A NIGHT OFF"), "FIRE THAT NEVER GETS A NIGHT OFF");
  assert.equal(headingOf("# Chapter two"), "Chapter two");
  assert.equal(headingOf("ОГОНЬ, КОТОРЫЙ НЕ ГАСНЕТ"), "ОГОНЬ, КОТОРЫЙ НЕ ГАСНЕТ");
  assert.equal(headingOf("Fire. Shelter. Clothing. Food."), "");
  assert.equal(headingOf("STOP."), "");
  assert.equal(headingOf("You've used a lighter"), "");
});

test("строка TITLE: — название ролика, пропускается; длинный раздел режется внутри, продолжение без заголовка", () => {
  const body = [para(1), "SECTION ONE", ...Array.from({ length: 9 }, (_, k) => para(k + 10)), "SECTION TWO", para(30)];
  const script = "TITLE: Minus Sixty Degrees Kills in Minutes. They Built a Civilization Here Anyway.\n\n" + body.join("\n\n");
  const parts = splitScript(script, voice(body.filter((p) => !/^[A-Z ]+$/.test(p))));
  assert.deepEqual(parts.map((p) => p.heading), ["", "SECTION ONE", "", "SECTION TWO"]);
  assert.doesNotMatch(parts.map((p) => p.text).join(" "), /TITLE|Minus Sixty/);
});

test("диктор прочёл заголовок — он всё равно не в тексте части, а время части — с первого абзаца", () => {
  const paras = [para(1), "THE SECOND PART", para(2)];
  const words = voice(paras); // озвучено всё, включая заголовок
  const parts = splitScript(paras.join("\n\n"), words);
  assert.equal(parts[1].heading, "THE SECOND PART");
  assert.equal(parts[1].text, para(2));
  assert.equal(parts[1].start, +words.find((w) => w.w === "word2x0").start.toFixed(2));
});

test("настоящий сценарий: без TITLE, 5 разделов с заголовками, части не длиннее 3 мин", { skip: !fs.existsSync(REAL) && "нет файла сценария" }, () => {
  const script = fs.readFileSync(REAL, "utf8");
  const paras = script.replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !/^TITLE:/.test(p) && !headingOf(p));
  const parts = splitScript(script, voice(paras.map((p) => p.replace(/[^\w\s'-]/g, " ").replace(/\s+/g, " ").trim())));
  const heads = parts.map((p) => p.heading).filter(Boolean);
  assert.equal(heads.length, 5, heads.join(" | "));
  assert.equal(heads[0], "WHAT THE COLD ACTUALLY DOES TO A BODY");
  assert.ok(parts[0].text.startsWith("You've complained"), parts[0].text.slice(0, 40));
  assert.ok(parts.every((p) => p.seconds <= 180), parts.map((p) => p.seconds).join(" + "));
});

test("сценарий не от этой озвучки — понятная ошибка", () => {
  const paras = [para(1), para(2)];
  assert.throws(() => splitScript("совсем другой текст тут написан", voice(paras)), /не найдено в озвучке/);
});

const shot = (bg) => `<Shot from={0} to={1}>${bg ? `<Backdrop name="${bg}" />` : "<InkScene kind=\"white\" />"}</Shot>`;
const part = (...bgs) => ({ code: "export const Scene = () => (<Stage>" + bgs.map(shot).join("") + "</Stage>);" });

test("фоны частей: по сцене, без комментариев", () => {
  assert.deepEqual(backdropSeq(`/* <Backdrop name="x" /> */` + part("cave", "", "savanna").code), ["cave", "", "savanna"]);
});

test("правило фонов для следующей части: сколько раз уже были и чем кончилась прошлая", () => {
  const parts = [part("cave", "savanna", "cave"), part("river")];
  const r = backdropRule(parts, 1);
  assert.match(r, /не больше 2 раз за ВЕСЬ ролик/);
  assert.match(r, /cave ×2 \(больше нельзя\)/);
  assert.match(r, /savanna ×1 \(можно ещё один раз\)/);
  assert.match(r, /закончилась фоном cave/);
});

test("нарушения фонов: третий раз за ролик и подряд через границу частей", () => {
  const parts = [part("cave", "savanna", "cave"), part("cave", "river", "river")];
  const n = backdropNotes(parts, 1);
  assert.ok(n.some((x) => /cave в сцене 1 — уже 3-й раз/.test(x)), n.join(" | "));
  assert.ok(n.some((x) => /cave в сценах 1 и в последней сцене прошлой части подряд/.test(x)), n.join(" | "));
  assert.ok(n.some((x) => /river в сценах 2 и 3 подряд/.test(x)), n.join(" | "));
  assert.deepEqual(backdropNotes([part("a", "b", "a")], 0), []);
});

// «Тактика»: части одного ролика — одна подложка и те же цвета армий (ролик MacArthur: три подложки, Корея в разных цветах)
test("«Тактика»: правило и замечания единого вида между частями", () => {
  const p1 = { code: `<TerrainMap palette="satellite" /><TerrainMap palette="operational" /><Unit side="red" flag="kp" /><Unit side="blue" flag="us" />` };
  const p2 = { code: `<TerrainMap palette="satellite" /><TerrainMap palette="parchment" /><Atlas /><Unit side="blue" flag="kp" />` };
  const rule = tacticalRule([p1, p2], 1);
  assert.match(rule, /palette="operational"/);
  assert.match(rule, /flag="kp" — side="red"/);
  const n = tacticalNotes([p1, p2], 1).join(" | ");
  assert.match(n, /palette="parchment", а в прошлых частях ролика — palette="operational"/);
  assert.match(n, /Спутник/);
  assert.match(n, /Atlas/);
  assert.match(n, /flag="kp" — в прошлых частях side="red"/);
  assert.deepEqual(tacticalNotes([p1], 0), []);
  // зимой operational и snow можно чередовать
  assert.deepEqual(tacticalNotes([p1, { code: `<TerrainMap palette="snow" />` }], 1), []);
});

// абзац заданной длины: n слов × 0.5 с
const long = (k, sec) => para(k, Math.round(sec / 0.5));

test("два абзаца вместе длиннее 2.5 мин — разные части, хотя первый короче 2 мин", () => {
  const paras = [long(1, 80), long(2, 80)];
  const parts = splitScript(paras.join("\n\n"), voice(paras));
  assert.equal(parts.length, 2, parts.map((p) => p.seconds).join(" + "));
  assert.ok(parts.every((p) => p.seconds < 90));
});

test("абзацы не режутся: один абзац на 3.5 мин — одна часть", () => {
  const paras = [long(1, 210)];
  const parts = splitScript(paras.join("\n\n"), voice(paras));
  assert.equal(parts.length, 1);
  assert.ok(parts[0].seconds > 200);
});

test("часть ~2 мин: закрывается, как только набрала 2 мин, и не длиннее 2.5 мин", () => {
  const paras = Array.from({ length: 30 }, (_, k) => para(k, 50)); // 30 × ~25 с ≈ 12.7 мин
  const parts = splitScript(paras.join("\n\n"), voice(paras));
  for (const p of parts.slice(0, -1)) assert.ok(p.seconds >= 100 && p.seconds <= 150, `часть ${p.index}: ${p.seconds} с`);
  assert.ok(parts[parts.length - 1].seconds <= 180, `последняя: ${parts[parts.length - 1].seconds} с`);
});

test("общий список картинок пакета: каждое имя один раз (первое описание), фоны и предметы отдельными блоками; следующая часть видит заказанное", async () => {
  const { mergeShots } = await import("../server/lint.js");
  const part = (bgs, clips, notes) => bgs.map((b) => `<Backdrop name="${b}" />`).join("") + clips.map((c) => `<Clip name="${c}" fallback="rock" />`).join("") +
    `\n/* ШОТЫ ДЛЯ ГЕНЕРАЦИИ\n${notes.map(([n, p]) => `${n} |\n${p}`).join("\n\n")}\n*/`;
  const a = part(["zz_coast_day"], ["zz_soap"], [["zz_coast_day", "first coast"], ["zz_soap", "first soap"]]);
  const b = part(["zz_bath_day", "zz_coast_day"], ["zz_comb", "zz_soap"], [["zz_coast_day", "second coast"], ["zz_soap", "second soap"], ["zz_bath_day", "bath"], ["zz_comb", "comb"]]);
  const m = mergeShots([a, b]);
  assert.deepEqual(m.names, ["zz_coast_day", "zz_bath_day", "zz_soap", "zz_comb"]);
  assert.equal((m.text.match(/^ФОНЫ/gm) || []).length, 1);
  assert.equal((m.text.match(/^ПРЕДМЕТЫ/gm) || []).length, 1);
  assert.ok(m.text.includes("first coast") && !m.text.includes("second coast") && !m.text.includes("second soap"));
  const rule = backdropRule([{ code: a }, { code: b }], 1);
  assert.match(rule, /УЖЕ ЗАКАЗАННЫЕ[^]*zz_coast_day[^]*zz_soap/);
});
