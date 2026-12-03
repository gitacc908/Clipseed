// Модульные тесты: своя озвучка — чтение таймингов и поиск абзацев в общей озвучке (voicefile.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTimingWords, alignParagraphs } from "../server/voicefile.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vf-"));
const writeJson = (name, obj) => { const f = path.join(tmp, name); fs.writeFileSync(f, JSON.stringify(obj)); return f; };

// «озвучка»: слова подряд по 0.4 с, между абзацами пауза 1 с
function fakeWords(paras) {
  const out = [];
  let t = 0;
  for (const p of paras) {
    for (const w of p.split(/\s+/)) { out.push({ word: w, start: +t.toFixed(3), end: +(t + 0.3).toFixed(3) }); t += 0.4; }
    t += 1;
  }
  return out;
}
const PARAS = [
  "You woke up and ate breakfast. Around noon, you ate lunch.",
  "Egypt gives us one of the earliest records of a structured day.",
  "The Greeks got closer to what you'd recognize: a small morning bite.",
  "Then there's Rome, and Rome is the twist nobody expects.",
];

test("readTimingWords: формат el-timestamps (words[])", () => {
  const f = writeJson("a.json", { schema: "el-timestamps/v1", words: fakeWords(PARAS) });
  const w = readTimingWords(f);
  assert.equal(w.length, PARAS.join(" ").split(/\s+/).length);
  assert.deepEqual(Object.keys(w[0]).sort(), ["end", "start", "w"]);
});

test("readTimingWords: посимвольный формат ElevenLabs (alignment.characters)", () => {
  const text = "Hi there you";
  const chars = [...text];
  const f = writeJson("b.json", { alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 0.1), character_end_times_seconds: chars.map((_, i) => i * 0.1 + 0.08) } });
  const w = readTimingWords(f);
  assert.deepEqual(w.map((x) => x.w), ["Hi", "there", "you"]);
  assert.ok(Math.abs(w[1].start - 0.3) < 1e-9);
  assert.ok(Math.abs(w[1].end - 0.78) < 1e-9);
});

test("readTimingWords: голый список слов", () => {
  const f = writeJson("c.json", [{ word: "one", start: 0, end: 0.2 }, { word: "two", start: 0.3, end: 0.5 }]);
  assert.equal(readTimingWords(f).length, 2);
});

test("readTimingWords: файл без слов — понятная ошибка", () => {
  const f = writeJson("d.json", { hello: 1 });
  assert.throws(() => readTimingWords(f), /нет слов/);
});

test("alignParagraphs: весь текст — абзацы по порядку, времена совпадают со словами", () => {
  const words = readTimingWords(writeJson("e.json", { words: fakeWords(PARAS) }));
  const r = alignParagraphs(PARAS, words);
  assert.equal(r.length, PARAS.length);
  assert.equal(r[0].start, 0);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].start > r[i - 1].end, "абзацы не налезают");
  r.forEach((p, i) => {
    assert.equal(p.match, 1);
    assert.equal(p.words.length, PARAS[i].split(/\s+/).length, "по слову на каждое слово текста");
  });
});

test("alignParagraphs: часть из середины находится сама", () => {
  const words = readTimingWords(writeJson("f.json", { words: fakeWords(PARAS) }));
  const r = alignParagraphs(PARAS.slice(1, 3), words);
  const egyptStart = words.find((w) => w.w === "Egypt").start;
  assert.equal(r[0].start, egyptStart);
  assert.ok(r[1].end < words.find((w) => w.w === "Rome,").start);
});

test("alignParagraphs: неозвученный короткий заголовок пропускается, длинный абзац — ошибка", () => {
  const words = readTimingWords(writeJson("g.json", { words: fakeWords(PARAS) }));
  const r = alignParagraphs([PARAS[0], "EVERY CIVILIZATION TRIED SOMETHING DIFFERENT", PARAS[1]], words);
  assert.equal(r[1].skipped, true);
  assert.equal(r[1].start, r[1].end, "сцена нулевой длины");
  assert.throws(() => alignParagraphs([PARAS[0], "This long paragraph with many many words was never recorded in the audio at all, not even once."], words), /абзац 2 не найден/);
});

test("alignParagraphs: оговорка диктора (лишнее/пропущенное слово) не ломает поиск", () => {
  const spoken = [PARAS[0], PARAS[1].replace("one of", "one, uh, of"), PARAS[2].replace(" small", "")];
  const words = readTimingWords(writeJson("h.json", { words: fakeWords(spoken) }));
  const r = alignParagraphs(PARAS.slice(0, 3), words);
  assert.ok(r.every((p) => p.match >= 0.9));
});

test("alignParagraphs: текст от другого ролика — ошибка, а не тихая ерунда", () => {
  const words = readTimingWords(writeJson("i.json", { words: fakeWords(PARAS) }));
  assert.throws(() => alignParagraphs(["Completely different words about volcanoes and oceans and stars in the sky."], words), /не найдено|не найден/);
});

test("timings match English rep counts in words and digits and preserve the original captions", () => {
  const text = "Three by eight means twenty-four reps.";
  const timings = readTimingWords(writeJson("counts.json", { words: fakeWords(["3 by 8 means 24 reps."]) }));
  const [passage] = alignParagraphs([text], timings);
  assert.equal(passage.match, 1);
  assert.deepEqual(passage.words.map(word => word.w), text.split(" "));
  assert.equal(passage.words[4].start, timings[4].start);
  assert.ok(alignParagraphs(["Three by eight means twenty-five reps."], timings)[0].match < 1);
});

test("alignParagraphs: регистр, кавычки и апострофы не мешают", () => {
  const words = readTimingWords(writeJson("j.json", { words: fakeWords(["THE GREEKS GOT CLOSER TO WHAT YOU’D RECOGNIZE"]) }));
  const r = alignParagraphs(["The Greeks got closer to what you'd recognize"], words);
  assert.equal(r[0].match, 1);
});

test("alignParagraphs: часть, начинающаяся с частого слова («The»), не цепляет хвост прошлого абзаца", () => {
  const paras = ["First we talk about breakfast in the morning.", "The day was hot and long.", "At night he finally slept."];
  const words = readTimingWords(writeJson("k.json", { words: fakeWords(paras) }));
  const r = alignParagraphs(paras.slice(1), words);
  const realThe = words.find((w) => w.w === "The").start;
  assert.equal(r[0].start, realThe, "начало — настоящее «The», а не «the» из «in the morning»");
});

test("alignParagraphs: первое слово части пропущено диктором — часть всё равно находится", () => {
  const words = readTimingWords(writeJson("l.json", { words: fakeWords([PARAS[0], PARAS[1].replace("Egypt ", "")]) }));
  const r = alignParagraphs([PARAS[1]], words);
  assert.ok(r[0].match > 0.85);
});

test("alignParagraphs: неозвученный заголовок не «съедает» первое слово следующего абзаца", () => {
  const spoken = ["So where did it come from?", "The British Royal Navy offers one of the clearest early examples."];
  const words = readTimingWords(writeJson("m.json", { words: fakeWords(spoken) }));
  const r = alignParagraphs([spoken[0], "WHERE THE SCHEDULE ACTUALLY CAME FROM", spoken[1]], words);
  assert.equal(r[1].skipped, true);
  assert.equal(r[2].start, words.find((w) => w.w === "The").start, "абзац начинается с настоящего «The»");
  assert.equal(r[2].match, 1);
});

test("озвучка сценария голосом студии: тайминги абзацев сдвигаются на начало каждого (пауза между абзацами)", async () => {
  const { joinTimings } = await import("../server/ttsscript.js");
  const { ttsCacheFile } = await import("../server/tts.js");
  const words = joinTimings([
    { words: [{ w: "Hello", s: 0.1, e: 0.4 }, { w: "world.", s: 0.5, e: 0.9 }], dur: 1.2 },
    { words: [{ w: "Second", s: 0.05, e: 0.3 }], dur: 0.8 },
    { words: [{ w: "Third", s: 0, e: 0.2 }], dur: 0.5 },
  ], 0.25);
  assert.deepEqual(words.map((w) => w.word), ["Hello", "world.", "Second", "Third"]);
  assert.equal(words[2].start, 1.5); // 1.2 + пауза 0.25 + 0.05
  assert.equal(words[3].start, 2.5); // 1.2 + 0.25 + 0.8 + 0.25
  // тайминги в формате своей озвучки: студия читает их тем же readTimingWords
  assert.deepEqual(readTimingWords(writeJson("tts.json", { words })).map((w) => w.w), ["Hello", "world.", "Second", "Third"]);
  // кэш абзаца: тот же текст и голос — тот же файл, другая скорость — другой
  const o = { voice: "en-US-AndrewNeural", rate: 0, pitch: 0 };
  assert.equal(ttsCacheFile("Hi.", o), ttsCacheFile("Hi.", { ...o }));
  assert.notEqual(ttsCacheFile("Hi.", o), ttsCacheFile("Hi.", { ...o, rate: 10 }));
});

test("alignParagraphs: часть начинается с числа, которое edge-tts склеил со словами («4 ноября 1966 года»)", () => {
  const words = [
    { w: "город", start: 0, end: 0.4 }, { w: "не", start: 0.4, end: 0.5 }, { w: "залило", start: 0.5, end: 1 },
    { w: "4 ноября 1966 года", start: 2, end: 4 }, { w: "уровень", start: 4, end: 4.4 }, { w: "воды", start: 4.4, end: 4.8 },
    { w: "достиг", start: 4.8, end: 5.2 }, { w: "194 сантиметров", start: 5.2, end: 6 },
  ];
  const [p] = alignParagraphs(["4 ноября 1966 года уровень воды достиг 194 сантиметров."], words);
  assert.equal(p.start, 2);
  assert.ok(Math.abs(p.end - 6) < 1e-9);
  assert.equal(p.words[1].w, "ноября");
  assert.ok(p.words[1].start > 2 && p.words[1].start < 4);
});

test("alignParagraphs: распознавание разбило название на обрывки («NHESS» → «н h e s e») — дальше текст находится", () => {
  const said = "чем выше море тем чаще нужно закрывать лагуну по пересказу ильфату квотидиана и следовании н h e s e закрытий будет на от двух до трёх недель в году " +
    "при подъёме на 30 сантиметров это уже не защита от наводнений а почти постоянный шлюз";
  const words = said.split(" ").map((w, i) => ({ w, start: i, end: i + 0.9 }));
  const al = alignParagraphs([
    "Чем выше море, тем чаще нужно закрывать лагуну. По пересказу Il Fatto Quotidiano исследований NHESS, закрытий будет на 2–3 недели в году при подъёме на 30 сантиметров.",
    "Это уже не защита от наводнений, а почти постоянный шлюз.",
  ], words);
  assert.ok(al[0].match >= 0.6);
  assert.equal(al[1].start, said.split(" ").indexOf("это"));
});

test("alignParagraphs: начало части с иностранными названиями, распознанными обрывками, находится; окончания слов не мешают", () => {
  const said = ("прошлая часть закончилась здесь многолетние глава консорции ума консорция в венеция новое джавание мотсокурати было арестован " +
    "в 2013 году начал сотрудничать со следствием и умер в сентябре 2019 года").split(" ");
  const words = said.map((w, i) => ({ w, start: i, end: i + 0.9 }));
  const [p] = alignParagraphs(["Многолетний глава консорциума Consorzio Venezia Nuova Джованни Мацакурати был арестован в 2013 году, " +
    "начал сотрудничать со следствием и умер в сентябре 2019 года."], words);
  assert.equal(p.start, said.indexOf("многолетние"));
  assert.ok(p.match >= 0.6);
});

test("alignParagraphs: похожая фраза дальше по тексту («сделок со следствием») не уводит поиск вперёд", () => {
  const said = ("он получил 2 года по сделке позделки со следствием и заплатил штраф около миллиона евро ради чего продали виллу " +
    "это значит что строитель в ликвидации всего было около двух десятков приговоров и сделок со следствием но не все они суровые").split(" ");
  said.splice(4, 1); // диктор сказал «позделки» вместо «по сделке»
  const words = said.map((w, i) => ({ w, start: i, end: i + 0.9 }));
  const al = alignParagraphs([
    "Он получил 2 года по сделке со следствием и заплатил штраф около миллиона евро, ради чего продали виллу.",
    "Это значит, что строитель в ликвидации. Всего было около двух десятков приговоров и сделок со следствием, но не все они суровые.",
  ], words);
  assert.ok(al[0].match >= 0.6 && al[1].match >= 0.6);
  assert.equal(al[1].start, said.indexOf("это"));
});

test("subtitleWords / readTimingWords: субтитры srt и vtt, сегменты Whisper без слов — слова с временем по длине", async () => {
  const { subtitleWords } = await import("../server/voicefile.js");
  const w = subtitleWords("1\r\n00:00:01,000 --> 00:00:03,000\r\nВенецию спасла <i>дамба</i>.\r\n\r\n2\r\n00:00:03,500 --> 00:00:05,000\r\nMagistrato alle Acque\r\n");
  assert.deepEqual(w.map((x) => x.w), ["Венецию", "спасла", "дамба.", "Magistrato", "alle", "Acque"]);
  assert.equal(w[0].start, 1);
  assert.ok(Math.abs(w[2].end - 3) < 1e-9 && w[3].start === 3.5);
  assert.equal(subtitleWords("WEBVTT\n\n00:01.000 --> 00:02.500 align:start\nHello world\n")[1].end, 2.5);
  const f = path.join(os.tmpdir(), "seg-test.json");
  fs.writeFileSync(f, JSON.stringify({ segments: [{ start: 0, end: 2, text: " один два три" }] }));
  assert.deepEqual(readTimingWords(f).map((x) => x.w), ["один", "два", "три"]);
});

test("alignParagraphs: не найденные слова (иностранные названия) получают время между соседями, а не нулевое — субтитры их покажут", () => {
  const said = "глава консорции ума консорция в венеция новое был арестован в 2013 году".split(" ");
  const words = said.map((w, i) => ({ w, start: i, end: i + 0.9 }));
  const [p] = alignParagraphs(["Глава консорциума Consorzio Venezia Nuova был арестован в 2013 году."], words);
  const names = p.words.filter((w) => ["Consorzio", "Venezia", "Nuova"].includes(w.w));
  assert.equal(names.length, 3);
  for (const w of names) assert.ok(w.end - w.start > 0.3, `${w.w}: ${w.start}–${w.end}`);
  for (let k = 1; k < p.words.length; k++) assert.ok(p.words[k].start >= p.words[k - 1].start);
});

test("Lumean: паузы в тексте заказа — после абзаца 0.2 с, после вопроса 0.5 с (и внутри абзаца, и в конце)", async () => {
  const { lumeanText } = await import("../server/lumean.js");
  assert.equal(lumeanText(["Why does it matter? Because it saves time.", "Is it \"smart?\" Let's see.", "What about you?"]),
    "Why does it matter? {{pause=0.5}} Because it saves time. {{pause=0.2}}\n\nIs it \"smart?\" {{pause=0.5}} Let's see. {{pause=0.2}}\n\nWhat about you? {{pause=0.5}}");
});

test("Распознавание своей озвучки: подсказка — словарь (имена, числа), не сам текст — иначе whisper пропускает начало озвучки", async () => {
  const { promptOf } = await import("../server/voicetiming.js");
  const text = "Представь: ты плывёшь на каяке… и вдруг тебя проглатывает кит.\n\nВ феврале 2025 года Адриан катался на каяке вместе с папой в Чили.\n\n"
    + "Адриан всплывает. Живой. Целый.\n\nПарень пережил встречу с 40-тонным животным, а SpaceX тут ни при чём.";
  const p = promptOf(text);
  assert.equal(p, "2025, Адриан, Чили, 40-тонным, SpaceX");
  assert.ok(!/каяке|проглатывает|Представь|Живой/.test(p), p);
  assert.equal(promptOf(""), "");
  assert.ok(promptOf(Array.from({ length: 200 }, (_, i) => `слово Имя${i}`).join(" ")).length <= 300);
});

test("spelled-out amounts and misheard short words keep a paragraph aligned", async () => {
  const { alignParagraphs, spellNumber } = await import("../server/voicefile.js");
  assert.equal(spellNumber(48000).join(" "), "forty-eight thousand");
  assert.equal(spellNumber(20000000).join(" "), "twenty million");
  const heard = "So which do you keep? $1000 in a walk home or the key and lock a 14 before 4? Tell me in the comments.".split(" ");
  const words = heard.map((w, i) => ({ w, start: i * 0.4, end: i * 0.4 + 0.35 }));
  const [p] = alignParagraphs(["So which do you keep? The thousand dollars and a walk home, or the key and locker fourteen before four?"], words);
  assert.ok(p.match >= 0.8, String(p.match));
  // An amount the script writes in digits still matches the recognized digits.
  const [q] = alignParagraphs(["You found $1000 today."], "You found $1000 today.".split(" ").map((w, i) => ({ w, start: i, end: i + 0.5 })));
  assert.equal(q.match, 1);
});
