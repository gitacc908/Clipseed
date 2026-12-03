import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseStickBoard, stickCode, stickPrompt, stickTones } from "../server/board/stickstory.js";
import { stickCharacter } from "../server/stickstory-art.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { lintScene } from "../server/lint.js";
import { requestStyle } from "../server/styles.js";
import { voiceApi } from "../server/voiceapi.js";
import { voiceParts } from "../server/muapi-voice.js";

const lines = [
  "You just found twenty million dollars beside an empty car.",
  "You open one bag. It is packed with hundred dollar bills.",
  "Then a phone buzzes inside the bag. Did you get both bags?",
  "Keep both, or bring one back? Comment A or B.",
];
const text = lines.join("\n\n");
const frame = (place, framing, cue) => ({ place, framing, scene: "Tally kneels by an open duffel bag at dusk.", move: "push", ...(cue ? { cue } : {}) });
const board = [
  { tone: "calm", frames: [frame("roadside-dusk", "wide"), frame("roadside-dusk", "close", "empty")], card: { kind: "stat", label: "You just found", value: "$20,000,000", cue: "million" } },
  { tone: "calm", frames: [frame("roadside-dusk", "pov")] },
  { tone: "tense", frames: [frame("living-room", "medium"), frame("living-room", "pov", "both")], card: { kind: "text", from: "Unknown", text: "Did you get both bags?", cue: "Did" } },
  { tone: "urgent", frames: [frame("living-room", "close")], choice: { ask: "Comment A or B", a: "Keep both", b: "Bring one back" } },
];
const answer = (shots) => "```json\n" + JSON.stringify({ shots }) + "\n```";

test("Stick Story is a public 9:16 style with its character sheet and guide", () => {
  assert.equal(requestStyle("stickstory").format, "9:16");
  const character = stickCharacter();
  assert.equal(character.name, "Tally");
  assert.ok(fs.existsSync(character.sheet));
  assert.ok(fs.existsSync(path.join("prompts", "styles", "stickstory.md")));
  const prompt = stickPrompt({ theme: "stickstory", text });
  for (const line of lines) assert.ok(prompt.includes(JSON.stringify(line).slice(1, -1)), line);
  assert.match(prompt, /choice \(required on the last passage only\)/);
});

test("the storyboard parser keeps valid boards and rejects broken cues, cards and choices", () => {
  const shots = parseStickBoard(answer(board), { text });
  assert.equal(shots.length, 4);
  assert.deepEqual(shots[0].frames.map((f) => f.cue), [undefined, "empty"]);
  assert.equal(shots[3].choice.a, "Keep both");
  const fails = (rows, pattern) => assert.throws(() => parseStickBoard(answer(rows), { text }), pattern);
  fails(board.slice(0, 3), /exactly 4 shots/);
  fails([{ ...board[0], frames: [frame("roadside-dusk", "wide"), frame("roadside-dusk", "close", "bananas")] }, ...board.slice(1)], /one exact word/);
  fails([{ ...board[0], frames: [frame("roadside-dusk", "wide"), frame("roadside-dusk", "close", "empty"), frame("roadside-dusk", "wide", "found")] }, ...board.slice(1)], /later in the passage/);
  fails([...board.slice(0, 3), { ...board[3], choice: undefined }], /A\/B choice/);
  fails([{ ...board[0], choice: board[3].choice }, ...board.slice(1)], /only the last passage/);
  fails([{ ...board[0], tone: "sad" }, ...board.slice(1)], /tone must be one of/);
  fails([{ ...board[0], card: { kind: "list", label: "Plan", items: ["one"] } }, ...board.slice(1)], /2–4 items/);
  fails([{ ...board[0], frames: [{ ...frame("Roadside Dusk", "wide") }] }, ...board.slice(1)], /kebab-case/);
});

test("built scenes are declarative storyboards with per-passage narration tones", () => {
  const shots = parseStickBoard(answer(board), { text }).map((s) => ({
    ...s, frames: s.frames.map(({ framing, move, cue }, k) => ({ art: String(k).repeat(32), framing, move, ...(cue ? { cue } : {}) })),
  }));
  const code = stickCode(shots);
  const scene = inspectScene(code, "stickstory");
  assert.equal(scene.kind, "storyboard");
  assert.equal(scene.shots.length, 4);
  assert.deepEqual(lintScene(code, 4, "stickstory"), []);
  assert.deepEqual(stickTones(code), ["calm", "calm", "tense", "urgent"]);
});

test("Stick Story narrates with its own MuAPI ElevenLabs narrator unless another provider is chosen", () => {
  const api = voiceApi({ theme: "stickstory", voiceMode: "chatterbox", chatterboxLanguage: "en" });
  assert.equal(api.name, "Daniel (MuAPI ElevenLabs)");
  assert.equal(api.v1, "daniel");
  assert.equal(voiceApi({ theme: "gymcomic", voiceMode: "chatterbox", chatterboxLanguage: "en" }).name, "Chatterbox");
  assert.equal(voiceApi({ theme: "stickstory", voiceMode: "tts" }), null);
  // Long scripts split only at paragraph breaks, within the model's limit.
  const paragraphs = Array.from({ length: 6 }, (_, i) => String(i).repeat(700));
  const parts = voiceParts(paragraphs.join("\n\n"));
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => p.length <= 1900));
  assert.equal(parts.join("\n\n"), paragraphs.join("\n\n"));
});

test("a performance markup may add tags, stress and pauses but never change the words", async () => {
  const { checkPerformance, spokenWords } = await import("../server/performance.js");
  const script = "3:12 a.m., last stop.\n\nYou tear it open. A thousand dollars.";
  const ok = "[low, tense] 3:12 a.m.... last stop.\n\n[sharp] You tear it open. A THOUSAND dollars.";
  assert.equal(checkPerformance(script, ok), ok);
  assert.deepEqual(spokenWords(ok), spokenWords(script));
  assert.throws(() => checkPerformance(script, ok.replace("A THOUSAND", "ONE THOUSAND")), /words changed/);
  assert.throws(() => checkPerformance(script, ok.replace("\n\n", " ")), /paragraph breaks/);
  assert.throws(() => checkPerformance(script, "[slowly, with rising dread and fear] " + ok), /too long/);
});
