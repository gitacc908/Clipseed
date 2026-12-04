import { test } from "node:test";
import assert from "node:assert/strict";
import { chapters, description, subtitles } from "../server/youtube.js";

const words = (text, start, step = 0.3) => text.split(" ").map((w, i) => ({ w, start: start + i * step, end: start + i * step + step * 0.9 }));
const seg = (text, start) => { const w = words(text, start); return { text, start, end: w.at(-1).end, words: w }; };

test("subtitles break at sentences, stay short and do not overlap", () => {
  const srt = subtitles([seg("A man rides the last elephant in Italy through a flooded marsh. He can see out of only one eye.", 0)], 0.3);
  const cues = srt.trim().split(/\n\n/).map((c) => c.split("\n"));
  assert.ok(cues.length >= 3);
  assert.equal(cues[0][1].slice(0, 12), "00:00:00,300");
  for (const c of cues) assert.ok(c[2].length <= 42, c[2]);
  assert.ok(cues.some((c) => c[2].endsWith("marsh.")));
  const times = cues.map((c) => c[1].split(" --> "));
  for (let i = 1; i < times.length; i++) assert.ok(times[i - 1][1] <= times[i][0]);
});

test("chapters start at 0:00, come from title cards (years when titles are few) and are 10 s apart", () => {
  const segments = Array.from({ length: 7 }, (_, i) => seg(`Passage ${i} tells one part of the story in some words.`, i * 30));
  const shots = segments.map(() => ({ mood: "calm", beats: [{ set: "a" }] }));
  shots[1].beats.push({ cue: "tells", insert: { kind: "year", value: "218 BC", label: "the Alps" } });
  shots[3].beats.unshift({ title: "THE LONG WAR" });
  shots[5].beats.unshift({ title: "EXILE" });
  const list = chapters(shots, segments, 0, "Hannibal");
  assert.deepEqual(list.map((c) => c.name), ["Hannibal", "218 BC · The Alps", "THE LONG WAR", "EXILE"]);
  assert.equal(list[1].at, segments[1].words[2].start);
  assert.match(description({ title: "Hannibal", segments, chapterList: list }), /\n0:00 Hannibal\n0:30 218 BC · The Alps\n1:30 The Long War\n2:30 Exile\n/);
});

test("too few chapters give none (YouTube needs three)", () => {
  const segments = [seg("One short passage.", 0), seg("Another one.", 30)];
  assert.deepEqual(chapters(segments.map(() => ({ beats: [{}] })), segments), []);
});

test("a hyphen inside a word does not cut the title", async () => {
  const { youtubeExtras } = await import("../server/youtube.js");
  const segments = [0, 20, 40, 60].map((t, i) => ({ start: t, end: t + 19, text: `Passage ${i}.`, words: [{ w: `Passage`, start: t, end: t + 1 }] }));
  const shots = segments.map((_, i) => ({ beats: i ? [{ title: `Part ${i}` }] : [{}] }));
  const r = await youtubeExtras({ props: { title: "The Flower-Boat Girl Who Commanded 17,000 Pirates", segments }, shots, publicDir: ".", workDir: "." });
  assert.equal(r.chapters[0].name, "The Flower-Boat Girl Who Commanded 17,000 Pirates");
});
