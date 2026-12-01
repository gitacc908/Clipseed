import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseStory, storyCode } from "../server/board/secondlook.js";
import { registeredArt, storyArtChoices, storyArtwork, stageStoryAssets } from "../server/secondlook-art.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { normalize } from "../server/params.js";
import { storyTiming, validateStoryShots } from "../shared/secondlook.ts";

const narration = ["I found my ticket.", "I looked at the ticket again. Home. Home!", "Board or stay here?"];
const board = {
  narration,
  scene: "A ferry counter.",
  target: "Empty destination box.",
  detail: "The word HOME on the ticket.",
  kind: "inscription",
  cue: "Home",
  occurrence: 2,
  inscription: "HOME",
  choices: ["Board", "Stay here"],
  language: "en",
};
const script = { theme: "secondlook", text: narration.join(" ") };
const fixture = storyArtChoices("ferry ticket destination").find((art) => art.kind === "inscription");
const shots = [
  { view: "opening", art: fixture.id },
  {
    view: "clue",
    art: fixture.id,
    kind: board.kind,
    cue: board.cue,
    occurrence: 2,
    inscription: board.inscription,
  },
  { view: "return", art: fixture.id, choices: board.choices },
];

test("Second Look preserves a supplied script and validates the exact reveal, choices and reuse", () => {
  const parse = (changes = {}) => parseStory(JSON.stringify({ ...board, ...changes }), script, [fixture]);
  assert.deepEqual(parse({ reuseOpening: fixture.id }).narration, narration);
  assert.throws(() => parse({ narration: ["I lost my ticket.", ...narration.slice(1)] }), /exact supplied script/);
  assert.throws(() => parse({ occurrence: 3 }), /occurrence/);
  assert.throws(() => parse({ cue: "ticket again" }), /exact word/);
  assert.throws(() => parse({ choices: ["Board", "board"] }), /different choices/);
  assert.throws(() => parse({ reuseOpening: "unregistered" }), /matching story artwork/);
  assert.throws(() => parse({ kind: "clock", reuseOpening: fixture.id }), /matching story artwork/);
});

test("The frame and the Lab use the recorded word occurrence and reserve a readable return", () => {
  const segs = [
    { text: narration[0], start: 0, end: 2 },
    {
      text: narration[1],
      start: 2,
      end: 8,
      words: [
        { w: "Home", start: 5.0, end: 5.4 },
        { w: "Home!", start: 7.5, end: 7.8 },
      ],
    },
    { text: narration[2], start: 8, end: 13 },
  ];
  assert.deepEqual(storyTiming(shots[1], segs), { reveal: 7.5, back: 9 });
  assert.throws(
    () => validateStoryShots([...shots.slice(0, 2), { ...shots[2], art: "a different room" }], narration),
    /opening artwork/,
  );
  assert.throws(() => validateStoryShots(shots, ["One short paragraph"]), /three passages/);
});

test("Reusing the lighthouse illustration also reuses its registered matched close-up", async () => {
  const opening = "7392196e198e0d834c976bdc8a06745f";
  const stages = [];
  const art = await storyArtwork({ reuseOpening: opening }, {}, (stage) => {
    assert.equal(stage, "Second Look · reusing the registered opening");
    stages.push(stage);
  });
  assert.equal(art.wide, opening);
  assert.notEqual(art.detail, art.wide);
  assert.equal(registeredArt(art.detail).parent, art.wide);
  assert.deepEqual(stages, ["Second Look · reusing the registered opening"]);
});

test("Studio and Motion Lab round-trip the story and snapshot only its registered art", (t) => {
  const code = storyCode(shots);
  const scene = inspectScene(code, "secondlook");
  assert.equal(scene.kind, "storyboard");
  assert.equal(scene.component, "SecondLook");
  assert.deepEqual(scene.shots, shots);
  const p = normalize({ ...script, text: narration.join("\n\n"), code });
  assert.equal(p.theme, "secondlook");
  assert.equal(p.format, "9:16");
  assert.equal(p.voiceMode, "chatterbox");
  assert.equal(p.artMode, "story");
  assert.equal(p.anime, undefined);
  assert.deepEqual(Object.keys(p.secondLook.art), [fixture.id]);
  assert.throws(() => registeredArt("../other"), /Invalid/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secondlook-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  stageStoryAssets(p.secondLook.art, dir);
  assert.deepEqual(fs.readdirSync(path.join(dir, "secondlook")), [fixture.id]);
  const bytes = fs.readFileSync(path.join(dir, p.secondLook.art[fixture.id].file));
  assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
});
