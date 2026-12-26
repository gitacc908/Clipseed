import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  directRows,
  ensemblePrompt,
} from "../server/board/whatif-direction.js";
import {
  validateEnsemble,
  estimates,
} from "../server/board/whatif-ensemble.js";
import {
  register,
  checkDrawing,
  library,
  prepareSets,
  drawingItems,
} from "../server/board/whatif-design.js";
import { inspectScreen } from "../server/board/whatif-screen.js";
import {
  moments,
  repairPicture,
  visualReview,
} from "../server/board/whatif-visual.js";
import { score } from "../shared/whatif-ensemble.ts";
import { foley, soundtrack } from "../shared/whatif-foley.ts";
import { framing, rehearsalPlates } from "../src/whatif/ensemble/camera.ts";
import { actor, performanceAt } from "../src/whatif/ensemble/sampler.ts";
import { dialogue } from "../server/whatif-voice.js";
import { musicDips } from "../server/whatif-sound.js";
import { whatIfCode } from "../server/board/whatif.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { whatIfAssets } from "../server/whatif-art.js";
import { releaseFile } from "../scripts/release-files.mjs";

const drawing = {
  name: "blue dial",
  parts: [
    ["#2896ad", "M-47 -35 H47 V42 H-47 Z"],
    ["#ffeebb", "M-28 -21 H28 V20 H-28 Z"],
    ["#243456", "M-2 0 V-15 H2 V0 Z", "tick"],
  ],
};
const row = (action, event = {}, scene = {}) => ({
  place: "gym",
  kit: "open",
  partner: "friend",
  ...scene,
  events: [{ at: "One", action, mood: "focused", angle: "wide", ...event }],
});
function board(rows, catalog) {
  const lines = rows.map(() => "One step at a time.");
  const shots = directRows({ rows }, lines, 0, catalog);
  validateEnsemble(shots, lines);
  const segments = estimates(shots, lines);
  return { shots, lines, segments, t: score(shots, segments, 24) };
}
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-tests-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  return dir;
}
test("the director loads craft, animation and delivery guidance without leaking other styles", () => {
  const p = ensemblePrompt({ text: "One." }, ["One."], {}, new Map());
  assert.match(p, /ink contours/);
  assert.match(p, /hand gesture|gesture/i);
  assert.match(p, /hushed/);
  assert.match(p, /dressing/);
  const voice = "assets/whatif/voice-en-f1.flac";
  assert.ok(releaseFile(voice));
  assert.equal(fs.readFileSync(voice).subarray(0, 4).toString(), "fLaC");
  assert.ok(!releaseFile("assets/whatif/library/drawings/story.json"));
  for (const name of [
    "SKILL",
    "performance",
    "story",
    "direction",
    "animation",
    "review",
  ])
    assert.ok(releaseFile("prompts/whatif/" + name + ".md"));
});
test("picture review includes the airborne pose and the first dial close-up even after many impacts", () => {
  const { t } = board([
    ...Array.from({ length: 7 }, () =>
      row("jump", {}, { kit: "parcel", holder: "partner", object: drawing }),
    ),
    row("look", { angle: "prop" }, { kit: "parcel" }),
    row("look", {}, { kit: "parcel" }),
  ]);
  const samples = moments(t);
  assert.equal(samples.length, 6);
  assert.ok(performanceAt(t, samples[0].frames[0]).w.hero.hop > 98);
  const detail = samples.find((s) => s.n === 8);
  assert.ok(framing(t, detail.frames[1]).zoom > 3);
  assert.equal(samples.at(-1).n, 9);
});
test("a new handheld design survives a transfer, a seek, a serialized board and another episode", (t) => {
  const dir = temp(t);
  const {
    shots,
    lines,
    t: tracks,
  } = board([
    row("spin", {}, { kit: "parcel", holder: "partner", object: drawing }),
    row("give", { subject: "partner" }, { kit: "parcel" }),
    row("look", {}, { kit: "parcel" }),
  ]);
  assert.deepEqual(inspectScreen(tracks).issues, []);
  const last = performanceAt(tracks, tracks.length - 1).w;
  assert.equal(last.receiver, 0);
  assert.equal(last.scene.design.object.name, "blue dial");
  assert.equal(performanceAt(tracks, 0).w.receiver, 1);
  const saved = inspectScene(whatIfCode(shots), "whatif").shots;
  validateEnsemble(saved, lines);
  assert.deepEqual(saved[0].design.object, drawing);
  assert.deepEqual(register(saved, dir), { added: 1, reused: 0 });
  assert.deepEqual(register(saved, dir), { added: 0, reused: 1 });
  const replay = board(
    [row("look", {}, { kit: "parcel", object: "blue dial" })],
    library(dir),
  );
  assert.deepEqual(replay.shots[0].design.object, drawing);
  assert.throws(
    () => board([row("look", {}, { kit: "parcel", object: "missing" })]),
    /missing object/,
  );
});
test("art, camera, gesture and voice controls are constrained on both direct and saved boards", () => {
  const { shots, lines } = board([row("look")]);
  for (const part of [
    ["#334455", "M1 0L44 222Z"],
    ["url(foo)", "M0 0Z"],
    ["#334455", "<svg/>"],
    ["#334455", "M1Z"],
    ["#334455", "M0 0L2 3", "script"],
  ]) {
    assert.equal(
      checkDrawing({ ...drawing, parts: [...drawing.parts, part] }),
      false,
    );
  }
  for (const patch of [
    { delivery: "unknown" },
    { linger: 1 },
    {
      gesture: [
        [0.3, 99, 48, 1],
        [0.2, 84, 79, 0],
      ],
    },
    {
      gesture: [
        [0.3, 145, 150, 1],
        [0.4, 44, 62, 0],
      ],
    },
  ]) {
    const bad = structuredClone(shots);
    Object.assign(bad[0].events[0], patch);
    assert.throws(() => validateEnsemble(bad, lines));
  }
  shots[0].views[0].move = "float";
  assert.throws(() => validateEnsemble(shots, lines));
  assert.throws(() => board([row("look", {}, { object: drawing })]));
  assert.throws(() => board([row("look", {}, { location: "unknown" })]));
  assert.throws(() =>
    board([
      row("look", {}, { kit: "parcel", holder: "partner", partner: "solo" }),
    ]),
  );
});
test("a drawing can be referenced within a batch, and damaged thumbnails never enter Style assets", (t) => {
  const dir = temp(t);
  const {
    shots,
    lines,
    t: tracks,
  } = board([
    row("flinch", {}, { kit: "parcel", object: drawing }),
    row("squeeze", {}, { kit: "parcel", object: "blue dial" }),
  ]);
  assert.equal(inspectScreen(tracks).issues.length, 0);
  assert.equal(shots[1].design.object, drawing);
  register(shots, dir);
  const [preview] = drawingItems(dir);
  assert.equal(preview.title, drawing.name);
  assert.equal(preview.paths.length, 2);
  assert.match(fs.readFileSync(preview.image, "utf8"), /^<svg /);
  fs.writeFileSync(preview.image, "<svg><script/></svg>");
  assert.deepEqual(drawingItems(dir), []);
  assert.equal(library(dir).size, 1);
  shots[0].design = null;
  assert.throws(() => validateEnsemble(shots, lines));
});
test("holding one camera through a change of subject keeps the slide moving in one direction", () => {
  const { t } = board([
    row("look", { move: "slide" }),
    row("look", { subject: "partner" }),
  ]);
  const cut = t.views[1];
  assert.equal(cut.travel, t.views[0].travel);
  const rail = (frame) => Number(framing(t, frame).plate.match(/rail(\d+)/)[1]);
  assert.ok(Math.abs(rail(cut.frame) - rail(cut.frame - 1)) <= 1);
  const { t: locked } = board([row("slip", { move: "still" })]);
  assert.ok(!locked.views[0].crane);
});
test("the timer reaches zero with the sound burst, including after a seek", () => {
  const first = row(
    "jump",
    { sound: "hold" },
    { kit: "parcel", object: drawing, holder: "partner" },
  );
  const last = row("look", { sound: "release" }, { kit: "parcel" });
  const { shots, lines, t } = board([first, last]);
  const stop = t.events[1].frame;
  assert.equal(performanceAt(t, stop).tick, 0);
  assert.equal(performanceAt(t, stop - 1).tick, -1);
  assert.ok(performanceAt(t, 0).tick < -1);
  assert.equal(performanceAt(t, t.length - 1).tick, 0);
  assert.throws(() => board([first]), /Release/);
  assert.throws(() => board([last]), /Pair/);
  assert.throws(() => board([first, first, last]), /Pair/);
  validateEnsemble(shots.slice(0, 1), lines.slice(0, 1), { partial: true });
});
test("a picture correction applies to the reviewed angle without disturbing the opening", () => {
  const scene = row("look", { angle: "face" });
  scene.events.push({
    at: "step",
    mood: "focused",
    action: "stamp",
    angle: "wide",
  });
  const { shots, lines, t } = board([scene]);
  const rows = moments(t);
  assert.equal(rows[0].action, "stamp");
  const fixed = repairPicture(shots, lines, rows, {
    n: 1,
    angle: "low",
    why: "check the feet",
  });
  assert.deepEqual(
    fixed[0].views.map((v) => v.angle),
    ["face", "low"],
  );
});
test("a custom gesture uses eased absolute time and yields both ends to the live pose", () => {
  const { t } = board([
    row("look", {
      gesture: [
        [0.28, 72, 45, 0.15],
        [0.6, 103, 32, 0.78],
      ],
    }),
  ]);
  const baseline = structuredClone(t);
  delete baseline.events[0].gesture;
  const hand = (s, f) => actor(performanceAt(s, f), "hero").hands[1].point;
  assert.deepEqual(hand(t, 0), hand(baseline, 0));
  const middle = t.events[0].frame;
  const pose = hand(t, middle);
  assert.notDeepEqual(pose, hand(baseline, middle));
  assert.deepEqual(hand(t, t.length - 1), hand(baseline, t.length - 1));
  assert.deepEqual(hand(t, middle), pose);
  assert.deepEqual(inspectScreen(t).issues, []);
});
test("a slide stages calibrated views, a reaction pushes in and impacts settle across cuts", () => {
  const { shots, t } = board([
    row("look", { move: "slide" }),
    row("look", { angle: "face", move: "push" }),
    row("stamp", {}, { dressing: "ball" }),
  ]);
  const plate = framing(t, 0).plate;
  assert.ok(plate.includes("rail"));
  assert.notEqual(plate, framing(t, t.views[1].frame - 1).plate);
  const end = t.views[2].frame - 1;
  assert.ok(framing(t, end).zoom > framing(t, t.views[1].frame).zoom);
  const assets = whatIfAssets(
    shots,
    rehearsalPlates(t, [{ start: 0, end: t.length }]),
  );
  assert.ok(assets.files.includes(plate));
  assert.deepEqual(inspectScreen(t).issues, []);
  const strike = t.events[2].frame;
  assert.equal(performanceAt(t, strike - 1).lift, 0);
  assert.ok(performanceAt(t, strike + 2).lift > 0.15);
  assert.equal(
    foley(t).some((c) => c.frame === strike + 4 && c.name === "thump"),
    true,
  );
  const legacy = structuredClone(shots);
  legacy.forEach((s) => delete s.design);
  const old = score(
    legacy,
    estimates(
      legacy,
      legacy.map(() => "One step."),
    ),
    24,
  );
  assert.equal(performanceAt(old, old.events[2].frame + 2).lift, 0);
});
test("voice, pauses, room response, deferred sound and music follow the recorded performance", () => {
  const { shots, lines, t } = board([
    row("jump", { sound: "hold", delivery: "dry" }, { friendVoice: "mira" }),
    row("look", {
      speaker: "partner",
      subject: "partner",
      delivery: "hushed",
      linger: true,
    }),
    row("look", { sound: "release" }),
  ]);
  const turns = dialogue(shots, lines);
  assert.equal(turns[1].friendVoice, "mira");
  assert.equal(turns[1].delivery, "hushed");
  assert.ok(turns[1].pause > 0.5);
  const sounds = [...soundtrack(t).values()].flat();
  assert.ok(!sounds.some((c) => c.frame < t.events[2].start));
  assert.ok(
    sounds.some((c) => c.frame >= t.events[2].frame && c.name === "if_stomp"),
  );
  assert.match(musicDips(t), /volume=.*clip/);
  assert.equal(musicDips({ ...t, events: [] }), "");
});
test("illustrated sets reuse a fixed camera and load their saved background without a fresh image call", async () => {
  const room = { place: "hall", location: "Empty library" };
  const { shots, segments } = board([
    row("look", {}, room),
    row("speak", { angle: "two" }, room),
  ]);
  let calls = 0;
  await prepareSets(
    shots,
    {},
    () => {},
    async (kind) => {
      assert.equal(kind, "set");
      calls++;
      return "a".repeat(32);
    },
  );
  assert.equal(calls, 1);
  const t = score(shots, segments, 24);
  assert.equal(framing(t, t.length - 1).plate, "a".repeat(32) + ".webp");
  assert.throws(() => whatIfAssets(shots), /Missing illustrated/);
  assert.throws(() => board([row("look", { move: "slide" }, room)]));
});
test("visual edits are bounded, cached and rejected on loss of evidence", async (t) => {
  const dir = temp(t),
    old = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = dir;
  t.after(() => {
    if (old === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = old;
  });
  const { shots, lines, t: tracks } = board([row("look"), row("stamp")]);
  const selection = moments(tracks);
  assert.throws(
    () =>
      repairPicture(shots, lines, selection, {
        n: 2,
        angle: "face",
        why: "zoom",
      }),
    /readable/,
  );
  let seen = 0;
  const review = () =>
    visualReview(
      shots,
      lines,
      {},
      () => {},
      async (prompt, images) => {
        seen++;
        assert.equal(images.length, 2);
        assert.match(prompt, /phone size/);
        return JSON.stringify({
          fixes: [
            { n: 1, why: "read listener", angle: "two", move: "push" },
            { n: 2, why: "bad", angle: "face" },
          ],
        });
      },
      async () => "/fixture.jpg",
    );
  const { shots: fixed, edits, notes } = await review();
  assert.equal(fixed[0].views[0].angle, "two");
  assert.equal(edits.length, 1);
  assert.equal(notes.length, 1);
  assert.equal(fixed[1].views[0].angle, "wide");
  assert.equal(shots[0].views[0].angle, "wide");
  await review();
  assert.equal(seen, 1);
});
