import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetPoses, chronicleCode, parseCasting, parseShots } from "../server/board/chronicle.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { STYLES, requestStyle } from "../server/styles.js";
import { SPEAKERS } from "../server/chatterbox.js";
import { voiceApi } from "../server/voiceapi.js";

const casting = {
  title: "Archimedes",
  cast: [{ key: "archimedes", name: "Archimedes", look: "older Greek scholar, grey curly beard, cream chiton, terracotta sash" },
    { key: "king", name: "King Hiero", look: "stout king, gold crown, purple robe" }],
  sets: [{ key: "workshop", look: "an inventor's workshop in Syracuse" }, { key: "harbor", look: "Syracuse harbour at dusk" }],
};
const lines = [
  "On an island in the sea there was a city called Syracuse, and in it lived a man named Archimedes.",
  "One day the king handed him a problem that nobody could solve.",
];
const shot = (beats) => ({ mood: "calm", beats });
const scene = (extra) => ({ type: "scene", set: "harbor", framing: "wide", cast: [], ...extra });

test("Chronicle is a 16:9 style narrated by its Chatterbox storyteller", () => {
  const style = STYLES.find((s) => s.id === "chronicle");
  assert.equal(style.format, "16:9");
  assert.equal(style.narrator, undefined);
  assert.equal(requestStyle("chronicle").id, "chronicle");
  assert.equal(SPEAKERS.chronicle.reference, null);
  assert.match(voiceApi({ theme: "chronicle", voiceMode: "chatterbox" }).name, /Chatterbox/i);
});

test("casting keys are unique kebab-case ids", () => {
  assert.equal(parseCasting(JSON.stringify(casting)).cast.length, 2);
  const twice = { ...casting, sets: [{ key: "archimedes", look: "a place" }] };
  assert.throws(() => parseCasting(JSON.stringify(twice)), /unique/);
});

test("beats cut on spoken words in order and use the cast", () => {
  const answer = JSON.stringify({ shots: [
    shot([scene({ light: "dusk", fx: ["glints", "bogus"] }),
      scene({ cue: "Archimedes", set: "workshop", framing: "medium", cast: [{ key: "archimedes", pose: "think", do: "enter" }],
        label: { text: "Archimedes", on: "archimedes" } })]),
    shot([{ type: "insert", insert: { kind: "note", title: "By order of the king", lines: ["Is my crown pure gold?"], stamp: "unsolved" } },
      scene({ cue: "nobody", set: "workshop", framing: "close", cast: [{ key: "archimedes", pose: "shocked", do: "hop" }] })]),
  ] });
  const shots = parseShots(answer, lines, 0, casting);
  assert.deepEqual(shots[0].beats[0].fx, ["glints"]);
  assert.equal(shots[0].beats[1].cue, "Archimedes");
  assert.deepEqual(shots[0].beats[1].label, { text: "archimedes", on: "archimedes" });
  assert.equal(shots[1].beats[0].insert.stamp, "unsolved");
});

test("a cue must be a later word of its own passage", () => {
  const wrong = JSON.stringify({ shots: [shot([scene({}), scene({ cue: "crown" })]), shot([scene({})])] });
  assert.throws(() => parseShots(wrong, lines, 0, casting), /exact word/);
  const backwards = JSON.stringify({ shots: [shot([scene({}), scene({ cue: "named" }), scene({ cue: "city" })]), shot([scene({})])] });
  assert.throws(() => parseShots(backwards, lines, 0, casting), /later/);
});

test("unknown cast or sets are rejected", () => {
  const stranger = JSON.stringify({ shots: [shot([scene({ cast: [{ key: "caesar", pose: "stand" }] })]), shot([scene({})])] });
  assert.throws(() => parseShots(stranger, lines, 0, casting), /not in the cast/);
  const nowhere = JSON.stringify({ shots: [shot([scene({ set: "rome" })]), shot([scene({})])] });
  assert.throws(() => parseShots(nowhere, lines, 0, casting), /not one of/);
});

test("the generated scene is a storyboard Motion Lab and params can read", () => {
  const shots = [{ mood: "calm", beats: [{ set: "a".repeat(24), framing: "wide", cast: [{ art: "b".repeat(24), pose: "stand" }], light: "day", move: "push" }] }];
  const scene = inspectScene(chronicleCode(shots), "chronicle");
  assert.equal(scene.kind, "storyboard");
  assert.deepEqual(scene.shots, shots);
});

test("poses stay within budget and animals keep animal poses", () => {
  const cast = { cast: [{ key: "lead", kind: "person" }, { key: "extra", kind: "person" }, { key: "elephant", kind: "animal" }] };
  const all = ["talk", "point", "think", "shocked", "happy", "sad", "angry", "proud"];
  const beats = [...all, ...all].flatMap((pose) => [{ cast: [{ key: "lead", pose }, { key: "extra", pose }, { key: "elephant", pose }] }]);
  const out = budgetPoses(cast, [{ mood: "calm", beats }]);
  const used = (k) => new Set(out[0].beats.map((b) => b.cast.find((c) => c.key === k).pose));
  assert.ok(used("lead").size <= 7);
  assert.ok(used("extra").size <= 4);
  for (const p of used("elephant")) assert.ok(["stand", "walk", "happy", "sad", "angry"].includes(p), p);
});

test("fixed chapters put their title card first and allow no others", async () => {
  const { parseShots: parse } = await import("../server/board/chronicle.js");
  const chapters = new Map([[2, "The King's Crown"]]);
  const good = JSON.stringify({ shots: [shot([scene()]), shot([{ type: "title", text: "The King's Crown" }, scene({ cue: "king" })])] });
  assert.equal(parse(good, lines, 0, casting, chapters)[1].beats[0].title, "The King's Crown");
  const missing = JSON.stringify({ shots: [shot([scene()]), shot([scene()])] });
  assert.throws(() => parse(missing, lines, 0, casting, chapters), /title card/);
  const extra = JSON.stringify({ shots: [shot([scene()]), shot([{ type: "title", text: "The King's Crown" }, { type: "title", text: "Another", cue: "king" }])] });
  assert.throws(() => parse(extra, lines, 0, casting, chapters), /fixed chapter/);
});

test("long Chronicle narration is planned in chapters and written per chapter", async () => {
  const { writeTopicNarration, spokenLength, chapterPlan } = await import("../server/topic-narration.js");
  const params = { theme: "chronicle", fromTopic: true, text: "Hannibal", durationMode: "manual", durationSeconds: 900, sourceLanguage: "en" };
  const length = spokenLength(params), plan = chapterPlan(length);
  assert.equal(length.seconds, 900);
  assert.equal(plan.chapters, 9);
  const passage = (n) => Array.from({ length: 30 }, (_, k) => `word${n}x${k}`).join(" ") + ".";
  const per = Math.round(plan.words / 30);
  const asks = [];
  const result = await writeTopicNarration(params, async (prompt, stage) => {
    asks.push(stage);
    if (stage === "Chapter outline") return JSON.stringify({ language: "en", question: "Why did he lose?",
      chapters: Array.from({ length: plan.chapters }, (_, i) => ({ title: `Chapter ${i + 1}`, covers: "events", ends: "a hook" })) });
    if (stage === "Script doctor") return JSON.stringify({ verdict: "The second chapter repeated the first.", fixes: [{ n: 2, text: passage(999) }] });
    const i = Number(stage.match(/Chapter (\d+)/)[1]);
    return JSON.stringify({ beats: Array.from({ length: per }, (_, k) => passage(i * 100 + k)) });
  });
  assert.equal(asks.length, 2 + plan.chapters);
  assert.equal(result.text.split("\n\n")[1], passage(999));
  assert.match(result.scriptNotes, /^1 passages rewritten/);
  assert.equal(result.text.split("\n\n").length, per * plan.chapters);
  assert.deepEqual(result.chapters.slice(0, 3), [{ title: "Chapter 1", at: 0 }, { title: "Chapter 2", at: per }, { title: "Chapter 3", at: per * 2 }]);
  assert.ok(result.text.startsWith(passage(100)));
});

test("Chronicle's 20-minute limit is independent of Deep Dive and GainScan", async () => {
  const { maxSeconds } = await import("../server/config.js");
  assert.equal(maxSeconds("chronicle"), 1200);
  assert.equal(maxSeconds("kutzergast"), 600);
  assert.equal(maxSeconds("gainscan"), 90);
});

test("on the last attempt a beat with a bad cut word is dropped, not fatal", () => {
  const answer = JSON.stringify({ shots: [shot([scene(), scene({ cue: "Archimedes" }), scene({ cue: "city" })]), shot([scene()])] });
  assert.throws(() => parseShots(answer, lines, 0, casting), /later in the passage/);
  assert.equal(parseShots(answer, lines, 0, casting, null, true)[0].beats.length, 2);
});
