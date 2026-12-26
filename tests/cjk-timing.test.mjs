import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { alignParagraphs } from "../server/voicefile.js";
const result = await build({ entryPoints: [new URL("../src/text-tokens.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", write: false });
const { textTokens, alignCjkWords, cjkCueTime } = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));

test("a pause inside an unspaced question keeps the answer in the same scene", () => {
  for (const [question, answer] of [["なぜ30?", "30を4食です。"], ["能练六天?", "那就循环两遍。"], ["又憋气了?", "换成跪姿俯卧撑。"]]) {
    const paras = ["One.", question + answer, "Three.", "Four."];
    const timings = [
      { w: "One.", start: 0, end: 1 },
      { w: question, start: 1.2, end: 2.5 },
      { w: answer, start: 3, end: 7 },
      { w: "Three.", start: 7.2, end: 8 },
      { w: "Four.", start: 8, end: 9 },
    ];
    const aligned = alignParagraphs(paras, timings);
    assert.deepEqual(aligned.map(p => [p.start, p.end]), [[0, 1], [1.2, 7], [7.2, 8], [8, 9]]);
    assert.deepEqual(aligned[1].words, timings.slice(1, 3));
    assert.equal(cjkCueTime({ ...aligned[1], text: paras[1] }, answer, 0), 3);
  }
});

test("a genuinely absent Chinese heading still uses the partial-recording matcher", () => {
  const paras = ["One.", "未读标题", "Three.", "Four."];
  const spoken = ["Intro.", "One.", "Three.", "Four.", "Outro."];
  const aligned = alignParagraphs(paras, spoken.map((w, i) => ({ w, start: i, end: i + 0.8 })));
  assert.ok(aligned[1].skipped);
  assert.equal(aligned[0].start, 1);
  assert.equal(aligned[2].start, 2);
});

test("Chinese and Japanese captions are split into readable words, with punctuation retained", () => {
  for (const text of ["每一组都很重要。", "すべてのセットが大切です。", "用GainScan记录每一组。"] ) {
    const words = textTokens(text);
    assert.ok(words.length > 2, text);
    assert.equal(words.join(""), text);
    assert.ok(words.at(-1).endsWith("。"));
  }
});
test("English, Russian, Spanish, Portuguese and Korean keep their original spacing and tokens", () => {
  for (const text of ["Every set counts.", "Каждый подход важен.", "Cada serie cuenta.", "Cada série conta.", "모든 세트가 중요해요."])
    assert.deepEqual(textTokens(text), text.split(" "));
});
test("CJK cues find inner and repeated phrases across speech boundaries", () => {
  const seg = { text: "每一组都重要。每一组都记录。", start: 0, end: 8, words: [
    { w: "每一组", start: .3, end: 1.5 }, { w: "都", start: 1.5, end: 2 }, { w: "重要", start: 2, end: 3 },
    { w: "每一组", start: 4, end: 5 }, { w: "都", start: 5, end: 5.5 }, { w: "记录", start: 5.5, end: 7 },
  ] };
  assert.equal(cjkCueTime(seg, "重要", 0), 2);
  assert.equal(cjkCueTime(seg, "每一组", 1), 4);
  assert.equal(cjkCueTime(seg, "都记录", 0), 5);
  assert.equal(cjkCueTime(seg, "missing", 0), null);
  const aligned = alignCjkWords(seg);
  assert.equal(aligned.map((w) => w.w).join(""), seg.text);
  const at = aligned.find((w) => w.w.startsWith("记录"));
  assert.equal(at.start, 5.5); assert.equal(at.end, 7);
});
test("Japanese timing tolerates TTS splitting words differently from the dictionary", () => {
  const seg = { text: "セットを記録する。", start: 0, end: 4, words: [
    { w: "セットを", start: .3, end: 1.5 }, { w: "記録", start: 1.7, end: 2.7 }, { w: "する", start: 2.8, end: 3.5 },
  ] };
  assert.equal(cjkCueTime(seg, "記録する", 0), 1.7);
  assert.equal(alignCjkWords(seg).find((w) => w.w.startsWith("記録")).start, 1.7);
  assert.ok(cjkCueTime({ ...seg, words: undefined }, "記録", 0) > 0);
});
