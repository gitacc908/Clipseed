import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({ entryPoints: [new URL("../src/text-tokens.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", write: false });
const { textTokens, alignCjkWords, cjkCueTime } = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));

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
