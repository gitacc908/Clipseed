import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fixture, sequences } from "./fixtures/whatif-ensemble.mjs";
import { skills } from "./fixtures/whatif-skills.mjs";
import { score, ensembleFiles } from "../shared/whatif-ensemble.ts";
import { foley } from "../shared/whatif-foley.ts";
import { framing } from "../src/whatif/ensemble/camera.ts";
import {
  prop,
  performanceAt,
  rehearsal,
  carPosition,
  badgePoint,
  actor,
} from "../src/whatif/ensemble/sampler.ts";
import { directRows } from "../server/board/whatif-direction.js";
import {
  ensembleStory,
  whatIfCode,
  validateWhatIf,
} from "../server/board/whatif.js";
import { estimates, recordedTracks } from "../server/board/whatif-ensemble.js";
import { inspectScreen } from "../server/board/whatif-screen.js";
import { filmEvidence } from "../server/pipeline/whatif-proof.js";
import {
  dialogue,
  directedSegments,
  readingFor,
  reviewTurns,
} from "../server/whatif-voice.js";
import { noteSfx, sfxPlan } from "../server/sfx.js";
import { parseVoiceTranslation, voicePrompt } from "../server/multilingual.js";
import { inspectScene } from "../server/motion-lab/moments.js";
import { whatIfAssets } from "../server/whatif-art.js";
import { releaseFile } from "../scripts/release-files.mjs";

const cue = (phrase, occurrence = 1) => ({ phrase, occurrence });
function makeBoard(kit, actions, partner = "sister") {
  const rows = actions.map((value) => {
    const { scene, ...event } =
      typeof value === "string" ? { action: value } : value;
    return {
      place: "hall",
      kit,
      partner,
      ...scene,
      events: [{ mood: "focused", at: "One", angle: "wide", ...event }],
    };
  });
  const lines = rows.map(() => "One step at a time.");
  const shots = directRows({ rows }, lines);
  const segments = estimates(shots, lines);
  const check = () => validateWhatIf(shots, lines);
  return { shots, segments, check, lines, tracks: score(shots, segments, 24) };
}
const sample = (t, i, p = 1) => {
  const e = t.events[i];
  return performanceAt(t, e.start + (e.end - e.start) * p);
};

test("the director selects the action rig from the premise, not a figurative use of float", () => {
  assert.ok(
    ensembleStory({ theme: "whatif", text: "A voice floats up to you." }),
  );
  assert.ok(
    ensembleStory({
      theme: "whatif",
      artTopic: "A lantern",
      text: "The case floats.",
    }),
  );
  for (const text of [
    "The refrigerator is shut",
    "You levitate a suitcase",
    "В комнате холодильник",
  ])
    assert.equal(ensembleStory({ theme: "whatif", text }), false);
  assert.equal(ensembleStory({ theme: "lesson", text: "An inn" }), false);
});
test("Studio, Motion Lab and all six benchmark segments use the same event IDs, faces and visible contacts", () => {
  for (const rows of [sequences, ...skills.map((item) => [item])]) {
    const { shots, segments, text } = fixture(rows);
    const board = inspectScene(whatIfCode(shots), "whatif").shots;
    validateWhatIf(board, text.split("\n\n"));
    assert.deepEqual(
      board.map((s) => s.events[0].id),
      shots.map((s) => s.events[0].id),
    );
    const t = recordedTracks(board, segments, 24);
    const result = inspectScreen(t);
    assert.deepEqual(result.issues, []);
    assert.ok(result.visibleFaces > 0 && result.minClearance >= 0);
    assert.ok(result.observations.every((r) => r.seen > 0));
    if (rows === sequences)
      assert.ok(result.grips > 200 && result.drift < 0.01);
  }
});
test("a camera cut and out-of-order seeks never restart a throw or a handoff", () => {
  const { tracks: t, check } = makeBoard("parcel", [
    "throw",
    { action: "give", subject: "partner" },
  ]);
  check();
  const alt = structuredClone(t);
  const e = t.events[0];
  alt.views.splice(1, 0, {
    ...alt.views[0],
    angle: "hands",
    frame: e.frame - 3,
  });
  const original = sample(t, 0, 0.49);
  for (const frame of [e.frame, e.start, e.frame + 1, e.end, e.start + 2]) {
    assert.deepEqual(performanceAt(t, frame).w, performanceAt(alt, frame).w);
  }
  assert.ok(original.w.parcelArc > 65);
  assert.equal(sample(t, 0).w.receiver, 1);
  assert.equal(sample(t, 1).w.receiver, 0);
  const both = sample(t, 1, 0.5);
  for (const side of ["hero", "partner"])
    assert.ok(
      actor(both, side).hands.some(
        (h) =>
          h.grip > 0.61 &&
          Math.hypot(...h.point.map((v, i) => v - prop(both)[i])) < 42,
      ),
    );
});
test("the winch rolls back after release, the latch takes the load and the cabin really closes the distance", () => {
  const { shots, segments } = fixture([sequences[0]]);
  const t = score(shots, segments, 24);
  const after = t.events[4].start;
  assert.ok(
    carPosition(performanceAt(t, after + 25), true).x >
      carPosition(performanceAt(t, after), true).x + 24,
  );
  const loaded = sample(t, 7);
  assert.ok(
    loaded.w.brake > 0.999 && loaded.w.bag.y < 448 && !loaded.w.hero.grip,
  );
  assert.ok(sample(t, 9).w.travel < sample(t, 11).w.travel);
  assert.equal(sample(t, 12).w.travel, 1);
  assert.equal(carPosition(sample(t, 12), true).sway, 0);
  assert.throws(makeBoard("winch", ["dock"]).check, /brake/);
});
test("the sticker reaches the ear on impact, stays put during recovery, and leaves with a peel", () => {
  const { shots, segments } = fixture([
    sequences.find(([name]) => name === "suitcase"),
  ]);
  const t = score(shots, segments, 24);
  for (const i of [2, 3, 4, 5]) {
    const s = sample(t, i),
      h = actor(s, "hero");
    const [x] = badgePoint(s.w.bag, h.head, h.scale);
    assert.equal(s.w.bag.sticker, 1);
    assert.ok(x > h.head[0] + 126 * h.scale);
  }
  assert.equal(sample(t, 6).w.bag.sticker, 0);
  assert.throws(makeBoard("case", ["peel"]).check, /sticker/);
  assert.throws(makeBoard("case", ["topple", "peel"]).check, /recover/i);
});
test("portable state, seated poses, clothing, weather and the unobserved past have separate lifetimes", () => {
  const { tracks: t, check } = makeBoard("lantern", [
    { action: "light", scene: { weather: "rain" } },
    { action: "give" },
    {
      action: "look",
      scene: { memory: true, place: "kitchen", weather: "sun", age: 6 },
    },
    { action: "put", subject: "partner", scene: { place: "terrace" } },
    { action: "look", scene: { place: "terrace" } },
    { action: "pick", scene: { place: "terrace" } },
    { action: "sit", scene: { place: "terrace" } },
    { action: "look", scene: { place: "terrace" } },
  ]);
  check();
  const worlds = rehearsal(t);
  assert.equal(worlds[2].glow, 0);
  assert.equal(worlds[3].glow, 1);
  assert.equal(worlds[3].receiver, 1);
  assert.equal(worlds[3].scene.weather, "rain");
  assert.equal(worlds[4].onTable, 1);
  assert.equal(worlds[6].onTable, 0);
  assert.equal(worlds[7].hero.seated, 1);
  assert.equal(worlds[7].partner.seated, 1);
  const spill = makeBoard("tray", [
    "spill",
    { action: "look", scene: { place: "terrace", kit: "open" } },
  ]);
  assert.equal(rehearsal(spill.tracks)[1].hero.wet, 1);
});
test("invalid owners, vanished luggage, parked lamps, abandoned paper and repeated changes are refused", () => {
  for (const [kit, actions, reason] of [
    ["case", ["carry"], /Lift first/],
    [
      "case",
      ["look", { action: "look", scene: { place: "lobby" } }],
      /still in/,
    ],
    ["lantern", ["give", "put"], /owner/],
    [
      "lantern",
      ["put", { action: "pick", scene: { place: "kitchen" } }],
      /table/,
    ],
    [
      "lantern",
      ["give", { action: "look", scene: { partner: "mom" } }],
      /partners/,
    ],
    [
      "lantern",
      ["look", { action: "look", scene: { kit: "open", place: "lobby" } }],
      /disappear/,
    ],
    ["lantern", ["hug"], /Free/],
    [
      "open",
      ["read", "leaveNote", { action: "read", scene: { place: "lobby" } }],
      /letter/,
    ],
    ["open", ["part"], /hug/],
    [
      "open",
      ["exit", { action: "speak", speaker: "partner", subject: "partner" }],
      /Enter/,
    ],
    [
      "open",
      [{ action: "look", remember: "later", payoff: "later" }],
      /earlier/,
    ],
    ["tray", ["spill", "serve"], /already left/],
  ])
    assert.throws(makeBoard(kit, actions).check, reason);
  const { check, tracks } = makeBoard("case", [
    "lift",
    { action: "carry", scene: { place: "lobby" } },
    "lower",
  ]);
  check();
  assert.equal(rehearsal(tracks)[1].hero.grip, 1);
  assert.equal(rehearsal(tracks)[1].bag.y, 371);
});

test("a physical action cannot be hidden by a cutaway to the sea", () => {
  const { tracks: t } = makeBoard("parcel", ["throw"]);
  t.views[0].angle = "vista";
  assert.match(inspectScreen(t).issues[0].reason, /outside frame/);
});
test("a light can strike twice and the afterglow is stable across camera cuts", () => {
  const { tracks: t } = makeBoard("lantern", [
    { action: "light", intensity: 1 },
    "look",
    "look",
    { action: "light", intensity: 0.3 },
  ]);
  assert.equal(sample(t, 0).w.glow, 1);
  assert.ok(sample(t, 3, 0).w.glow < 0.06);
  assert.ok(Math.abs(sample(t, 3, 0.9).w.glow - 0.3) < 0.001);
  const t2 = makeBoard("lantern", ["light", "look", "look", "dim"]).tracks;
  assert.equal(sample(t2, 3, 0).w.glow, 1);
  assert.equal(sample(t2, 3).w.glow, 0);
});
test("encoded-frame proof rejects a frozen hand even when the background moves, and detects a missed light change", () => {
  const { tracks: t } = makeBoard("lantern", ["light"]);
  const collect = (flash) => {
    const monitor = filmEvidence(t);
    for (let n = 0; n < t.length; n += 3) {
      const image = Buffer.alloc(
        160 * 90 * 3,
        n < t.events[0].frame ? 40 : flash ? 208 : 40,
      );
      image.fill(n % 2 ? 255 : 0, 0, 160 * 9 * 3);
      monitor.observe(n, image);
    }
    return monitor.report();
  };
  const frozen = collect(false);
  assert.ok(frozen.moving > 0 && frozen.events[0].changes === 0);
  assert.match(frozen.review[0].reason, /no change/);
  assert.match(frozen.review[1].reason, /light change/);
  assert.deepEqual(collect(true).review, []);
});
test("registration includes both views of the cable, the night rail and the illuminated cliff without pulling in the whole library", () => {
  const { shots } = fixture([
    sequences[0],
    skills.find((row) => row[0] === "lantern"),
  ]);
  const tracked = makeBoard("open", [
    { action: "walk", angle: "track", scene: { weather: "night" } },
  ]).shots;
  const files = ensembleFiles([...shots, ...tracked]);
  for (const name of [
    "line0",
    "coast0-night",
    "coastlit-night",
    "hallrail0-night",
    "hallrail32-night",
  ])
    assert.ok(files.includes("cliff/" + name + ".webp"), name);
  assert.ok(!files.includes("cliff/kitchen0.webp"));
  const staged = whatIfAssets([...shots, ...tracked]).files;
  for (const name of staged) {
    const asset = "public/whatif/" + name;
    assert.ok(fs.existsSync(asset), asset);
    assert.ok(releaseFile(asset), asset);
  }
  assert.ok(!releaseFile("public/whatif/v2/cliff/hallrail33.webp"));
});
test("a hard contact and a soft one have different sounds timed to the performed event, with a quieter continuous bed", () => {
  const { shots, segments } = fixture([
    sequences[0],
    sequences[1],
    sequences[2],
  ]);
  const t = score(shots, segments, 24);
  const fx = foley(t);
  assert.equal(fx.filter((v) => v.name === "if_bell").length, 3);
  assert.equal(fx.filter((v) => v.name === "if_alarm").length, 3);
  const hit = (action) =>
    fx.find((v) => v.frame === t.events.find((e) => e.action === action).frame);
  assert.equal(hit("hook").name, "if_lock");
  assert.equal(hit("hug").name, "if_sleeve");
  assert.ok(hit("hug").level < hit("hook").level);
  const job = {};
  for (let i = 0; i < 20; i++)
    noteSfx(job, "[AMB] " + i * 0.25 + "|if_sea|" + (i < 8 ? ".32" : ".17"));
  const plan = sfxPlan(job, 5, 1, 1, "", true);
  assert.equal(plan.labels.length, 1);
  assert.match(plan.filters.join(";"), /eval=frame/);
  assert.doesNotMatch(sfxPlan(job, 5, 1, 1).filters.join(";"), /eval=frame/);
});
test("the reader leaves supplied text unchanged, preserves replies, detects missing consonants and a repeated short line", () => {
  const line = "She tries. “I thought so.” “Changed my mind.”";
  const board = directRows(
    {
      rows: [
        {
          kit: "open",
          place: "hall",
          partner: "sister",
          events: [
            { at: "She", action: "look", mood: "uncertain" },
            { at: "I", action: "speak", speaker: "hero", mood: "tender" },
            {
              at: "Changed",
              action: "speak",
              subject: "partner",
              speaker: "partner",
              mood: "sad",
            },
          ],
        },
      ],
    },
    [line],
  );
  const turns = dialogue(board, [line]);
  assert.deepEqual(
    turns.map((t) => t.role),
    ["narrator", "hero", "sister"],
  );
  assert.ok(turns[1].pause > 0.45);
  assert.equal(
    turns
      .map((t) => readingFor(t.text, "en", t.role).replace(/^, /, ""))
      .join(" "),
    "She tries. I thought so. Changed my mind.",
  );
  assert.match(readingFor("I read it yesterday.", "en", "sister"), /red/);
  assert.match(
    readingFor("I have to read the letter.", "en", "hero"),
    /to read/,
  );
  assert.match(readingFor("Just read this.", "en", "hero"), /read/);
  assert.equal(readingFor("«Je te vois.»", "fr", "sister"), "Je te vois.");
  const review = reviewTurns(
    [{ start: 0, end: 2, text: "Changed my mind.", until: 2.4, passage: 0 }],
    [{ w: "anged my mind.", start: 0.2, end: 1.6 }],
  );
  assert.ok(review[0].retry);
  const repeated = reviewTurns(
    [{ start: 0, end: 2, text: "Right.", until: 2.4, passage: 0 }],
    [
      { w: "Right.", start: 0.2, end: 0.6 },
      { w: "Right.", start: 0.81, end: 1.3 },
    ],
  );
  assert.ok(repeated[0].overrun && repeated[0].retry);
  const parts = directedSegments(["Right."], repeated);
  assert.equal(parts[0].end, 2.4);
  assert.equal(parts[0].voices[0].end, 2);
  assert.equal(line, "She tries. “I thought so.” “Changed my mind.”");
});
test("multilingual Studio preserves speakers, action phase and the second use of a word in unspaced speech", () => {
  const text = "Go on. Go on.";
  const rows = [
    {
      kit: "open",
      place: "hall",
      partner: "sister",
      events: [
        {
          at: "Go",
          action: "speak",
          speaker: "hero",
          mood: "tender",
          angle: "two",
        },
        {
          at: "Go",
          occurrence: 2,
          action: "speak",
          subject: "partner",
          speaker: "partner",
          mood: "sad",
          angle: "face",
        },
      ],
    },
  ];
  const source = {
    theme: "whatif",
    voiceMode: "silent",
    text,
    code: whatIfCode(directRows({ rows }, [text])),
  };
  const translation = voicePrompt(source, { label: "Chinese", language: "zh" });
  assert.match(translation, /voice hero/);
  assert.match(translation, /voice sister/);
  const localized = parseVoiceTranslation(
    JSON.stringify({
      rows: [{ text: "走吧。走吧。", cues: [cue("走"), cue("走", 2)] }],
    }),
    source,
  );
  const board = inspectScene(localized.code, "whatif").shots;
  const turns = dialogue(board, [localized.text]);
  assert.deepEqual(
    turns.map((v) => [v.role, v.text]),
    [
      ["hero", "走吧。"],
      ["sister", "走吧。"],
    ],
  );
  const seg = directedSegments(
    [localized.text],
    turns.map((t, i) => ({
      text: t.text,
      passage: 0,
      match: 1,
      start: i * 2,
      end: i * 2 + 1,
      until: (i + 1) * 2,
      words: [{ w: i ? "走吧" : "走", start: i * 2 + 0.1, end: i * 2 + 0.9 }],
    })),
  );
  const t = score(board, [{ text: localized.text, ...seg[0] }], 24);
  assert.equal(performanceAt(t, 51).voice, "partner");
  assert.equal(t.events[1].words[0][0], 50);
});

test("a repeated gesture becomes a rescue cue and the same load moves from the cabin to the wheel", async () => {
  const { hotelStory } = await import("./fixtures/whatif-hotel-story.mjs");
  const { shots, segments, sections } = hotelStory();
  const t = score(
    validateWhatIf(
      shots,
      segments.map((s) => s.text),
    ),
    segments,
    24,
  );
  const proof = inspectScreen(t);
  assert.deepEqual(proof.issues, []);
  assert.deepEqual(proof.review, []);
  assert.ok(proof.wheelSamples > 115 && proof.wheelSlip < 0.001);
  const bay = sections.gear.start,
    previous = sample(t, bay - 1, 1);
  const entry = sample(t, bay, 0);
  assert.equal(entry.w.bag.y, previous.w.bag.y);
  assert.equal(entry.w.hero.grip, 1);
  assert.equal(entry.w.bag.sticker, 0);
  assert.equal(sample(t, bay).w.bag.y, 448);
  assert.equal(sample(t, bay).w.hero.grip, 0);
  const taps = foley(t).filter((c) => c.name === "if_board");
  assert.equal(taps.length, 6);
  for (const [start, end] of [
    [0, 2],
    [3, 5],
  ])
    assert.ok(
      taps[start + 1].frame - taps[start].frame <
        taps[end].frame - taps[start + 1].frame,
    );
  assert.equal(foley(t).filter((c) => c.name === "if_bell").length, 6);
  assert.equal(foley(t).filter((c) => c.name === "if_motor").length, 1);
  assert.equal(sample(t, sections.return.start, 0).w.spill, 0);
  for (const [kit, events, message] of [
    ["case", ["unzip", "lift"], /Close/],
    ["case", ["zip"], /closed/],
    ["winch", ["setDown"], /carry/],
    ["tray", [{ action: "tip", subject: "partner" }], /glass/],
    ["tray", ["serve", { action: "tap", subject: "partner" }], /before/],
  ])
    assert.throws(makeBoard(kit, events).check, message);
});

test("a delayed fall, sore elbow and change of mind remain separate from the person who stumbled", () => {
  for (const age of [6, 10, 14, 18])
    for (const timing of ["quick", "late"]) {
      const { tracks: t, check } = makeBoard(
        "open",
        [
          { action: "relayFall", scene: { age, place: "gym" }, timing },
          ...["nurse", "offerHand", "floorFive", "recover"].map((action) => ({
            action,
            subject: "partner",
            scene: { place: "gym" },
          })),
        ],
        "friend",
      );
      check();
      assert.equal(
        sample(t, 0, 0.55).w.partner.fall,
        timing === "quick" ? 1 : 0,
      );
      assert.equal(sample(t, 0).w.hero.fall, 0);
      assert.equal(sample(t, 1).w.partner.fall, 1);
      assert.ok(sample(t, 2).w.partner.palm > 0.99);
      assert.equal(sample(t, 3).w.partner.fall, 1);
      assert.equal(sample(t, 4).w.partner.fall, 0);
      const effects = foley(t);
      assert.ok(
        effects.some(
          (c) =>
            c.name === "if_stomp" &&
            c.frame === t.events[0].frame &&
            c.side === "partner",
        ),
      );
      assert.ok(
        effects.some(
          (c) => c.name === "if_palm" && c.frame === t.events[3].frame,
        ),
      );
      assert.deepEqual(inspectScreen(t).issues, []);
    }
  assert.throws(makeBoard("open", ["floorFive"]).check, /floor/);
  assert.throws(makeBoard("open", ["helpUp"]).check, /down/);
});

test("a new passage can hold the camera, a flashback or time jump breaks the hold", () => {
  const { tracks: t } = makeBoard("open", [
    "look",
    { action: "look", subject: "partner" },
    { action: "look", scene: { memory: true } },
    { action: "look", scene: { later: true } },
  ]);
  assert.equal(t.views[1].holdFrom, 0);
  assert.equal(t.views[2].holdFrom, undefined);
  assert.equal(t.views[3].holdFrom, undefined);
  assert.equal(framing(t, t.views[1].frame).s.e.id, t.events[1].id);
});

test("reading pickups require a clearer, complete and usable recording", async () => {
  const { pickupPlan, choosePickups } =
    await import("../server/pipeline/whatif-dialogue.js");
  const bad = { retry: true, match: 0.42, text: "I know." },
    good = { retry: false, match: 1, text: "I know." };
  const source = [bad, good, bad],
    plan = pickupPlan(source);
  assert.equal(plan.length, 8);
  assert.deepEqual(
    plan.slice(0, 2).map((p) => p.index),
    [0, 2],
  );
  const takes = plan.map(({ index, variant }) =>
    index === 2
      ? { ...good, usable: false }
      : variant === 1
        ? { ...good, overrun: true }
        : variant === 3
          ? { ...good, usable: false }
          : good,
  );
  assert.deepEqual(choosePickups(source, plan, takes), [
    { index: 0, variant: 2 },
  ]);
  assert.ok(pickupPlan(Array(100).fill(bad)).length <= 64);
});

test("audible gestures distinguish an on-screen hum from a quotation about a sound", () => {
  const board = makeBoard("open", [
    "look",
    "look",
    { action: "speak", speaker: "hero" },
    { action: "look", sound: "hum" },
  ]);
  const words = [
    "He is humming.",
    "He was humming.",
    "He is humming.",
    "Il fredonne.",
  ];
  board.shots.forEach((s, i) => (s.events[0].cue = cue(words[i])));
  const t = score(board.shots, estimates(board.shots, words), 24);
  const hummed = foley(t).filter((c) => c.name === "if_hum");
  assert.equal(hummed.length, 2);
  assert.ok(
    hummed[0].frame < t.events[1].start && hummed[1].frame >= t.events[3].start,
  );
});

test("a walking shoe stays planted, running has flight and the sound follows the landing", () => {
  for (const action of ["walk", "run"]) {
    const { tracks: t } = makeBoard(
      "open",
      [{ action, angle: "track" }],
      "solo",
    );
    const e = t.events[0];
    const feet = (n) =>
      actor(performanceAt(t, n), "hero").feet.map((f) => f.point);
    let supports = 0,
      flight = 0;
    for (let frame = e.start + 1; frame < e.end; frame++) {
      const prev = feet(frame - 1),
        current = feet(frame);
      if (current.every(([, y]) => y < 619)) flight++;
      for (let i = 0; i < 2; i++) {
        if (current[i][1] === 620 && prev[i][1] === 620) {
          supports++;
          assert.ok(
            Math.abs(prev[i][0] - current[i][0]) < 0.001,
            "stance shoe slid",
          );
        }
      }
    }
    assert.ok(supports >= 5);
    assert.equal(flight > 0, action === "run");
    const fx = foley(t).filter((c) => /^step/.test(c.name));
    assert.ok(fx.length >= 2);
    for (const cue of fx) {
      assert.ok(
        feet(cue.frame).some(
          ([, y], i) => y > 616 && feet(cue.frame - 1)[i][1] < y,
        ),
      );
    }
  }
});

test("separate steps in one direction reserve enough floor and do not reverse in between", () => {
  const { tracks: t } = makeBoard(
    "open",
    Array(2).fill({ action: "walk", subject: "partner", path: "away" }),
    "friend",
  );
  const ends = t.events.map((_, i) => sample(t, i).w.partner);
  assert.ok(ends[0].x > ends[1].x + 95);
  assert.ok(Math.cos(ends[0].turn) < -0.999);
  assert.ok(Math.abs(ends[1].turn) < 0.001);
  for (const move of inspectScreen(t).observations) assert.ok(move.change > 90);
  // Parking a load leaves the actors free to move. No shuffling in place.
  const { tracks: atDesk } = makeBoard("lantern", ["put", "walk", "walk"]);
  assert.deepEqual(inspectScreen(atDesk).issues, []);
  const frozen = makeBoard("open", [{ action: "walk", path: "toward" }]).tracks;
  // A malformed external clock cuts the entire stride between two frames.
  frozen.events[0].end = frozen.events[0].start + 1;
  frozen.events[0].frame = frozen.events[0].start;
  frozen.events[0].remainingSteps = 1000;
  assert.match(
    inspectScreen(frozen)
      .issues.map((x) => x.reason)
      .join(),
    /no readable displacement/,
  );
});

test("a reaction insert sees the catch and the same trip continues across a paragraph break", () => {
  const lines = ["You trip.", "He catches you. You look at his hand."];
  const shots = directRows(
    {
      rows: [
        {
          place: "court",
          kit: "open",
          partner: "friend",
          events: [
            { at: "You", mood: "afraid", action: "stumble", angle: "wide" },
          ],
        },
        {
          place: "court",
          kit: "open",
          partner: "friend",
          events: [
            { at: "He", mood: "surprised", action: "steady", angle: "wide" },
            { at: "You", mood: "relieved", action: "look", angle: "hands" },
          ],
        },
      ],
    },
    lines,
  );
  const t = score(shots, estimates(shots, lines), 24);
  const trip = sample(t, 0),
    catchStart = sample(t, 1, 0);
  assert.ok(trip.w.hero.bend > 20);
  assert.equal(trip.w.hero.lean, catchStart.w.hero.lean);
  const contact = t.events[1].frame;
  assert.equal(framing(t, contact).angle, "hands");
  assert.equal(framing(t, t.events[1].start).angle, "wide");
  assert.equal(framing(t, contact).s.e.id, shots[1].events[0].id);
  assert.deepEqual(inspectScreen(t).issues, []);
});

test("the classroom route and both heads fit even with a fall near the edge", () => {
  const { shots, tracks: t } = makeBoard(
    "open",
    [
      { action: "together", angle: "track" },
      { action: "relayFall" },
      { action: "look", angle: "two" },
      {
        action: "look",
        subject: "partner",
        scene: { place: "gym", later: true },
      },
    ],
    "friend",
  );
  assert.ok(ensembleFiles(shots).includes("cliff/corridorrail32.webp"));
  assert.ok(
    !ensembleFiles(shots).some((name) => name.startsWith("cliff/hall")),
  );
  const cut = t.views.find((v) => v.angle === "two");
  const f = framing(t, cut.frame);
  assert.equal(f.heads.length, 2);
  for (const h of f.heads) {
    assert.ok(h.left * f.zoom + f.dx > 0 && h.right * f.zoom + f.dx < 1280);
    assert.ok(h.top * f.zoom + f.dy > 0 && h.bottom * f.zoom + f.dy < 720);
  }
});

test("isolated auditions keep multilingual marks and second-round retakes are bounded", async () => {
  const { finalPickups } =
    await import("../server/pipeline/whatif-dialogue.js");
  const { isolatedReading } = await import("../server/whatif-voice.js");
  const take = (text, word) =>
    isolatedReading({ text }, [{ word, confidence: 0.9 }]);
  assert.equal(take("soufflé", "souffle").match, 1);
  assert.ok(take("は", "ば").match < 1);
  assert.ok(take("कला", "कली").match < 1);
  assert.ok(take("Идёт", "Идет").match < 1);
  assert.ok(
    take("You walk. He walks.", "You walk. He walks. He walks.").overrun,
  );
  const bad = { text: "A pick up.", match: 0.64, retry: true };
  const plan = finalPickups([
    bad,
    { ...bad, text: "Oh." },
    { ...bad, retry: false },
  ]);
  assert.deepEqual(
    plan.map((x) => x.variant),
    [5, 6, 7],
  );
  assert.ok(plan.every((x) => x.index === 0));
  assert.equal(finalPickups(Array(100).fill(bad)).length, 15);
});

test("a last look at the hands gives way to the person feeling the catch", () => {
  const line = "He stumbles. You catch him and look away.";
  const rows = [
    {
      place: "gym",
      partner: "friend",
      kit: "open",
      events: [
        {
          at: "He",
          subject: "partner",
          action: "steady",
          mood: "afraid",
          angle: "wide",
        },
        {
          at: "look",
          action: "look",
          aim: "away",
          mood: "uncertain",
          angle: "hands",
        },
      ],
    },
  ];
  const shots = directRows({ rows }, [line]);
  const cut = (end) => score(shots, [{ text: line, start: 0, end }], 24);
  const t = cut(6);
  assert.deepEqual(
    t.views.map((x) => x.angle),
    ["wide", "hands", "face"],
  );
  assert.ok(t.views[1].frame < t.events[0].frame);
  assert.ok(t.views[2].frame >= t.events[0].end);
  assert.equal(t.views[2].event, t.events[1].id);
  assert.ok(cut(2.5).views.length <= 2);
});

test("balance survives the friend's double take and ends at impact", () => {
  const line = "You trip. He looks down, looks up, then falls.";
  const rows = [
    {
      place: "court",
      partner: "friend",
      kit: "open",
      events: [
        { at: "You", action: "stumble", mood: "afraid", angle: "wide" },
        {
          at: "He",
          subject: "partner",
          action: "look",
          aim: "floor",
          mood: "focused",
        },
        {
          at: "looks up",
          subject: "partner",
          action: "look",
          aim: "other",
          mood: "uncertain",
        },
        { at: "then", subject: "partner", action: "slip", mood: "focused" },
      ],
    },
  ];
  const shots = directRows({ rows }, [line]);
  const tracks = score(shots, [{ text: line, start: 0, end: 7.5 }], 24);
  assert.deepEqual(
    tracks.views.map((x) => x.angle),
    ["wide", "face", "wide"],
  );
  assert.ok(ensembleFiles(shots).includes("cliff/court2.webp"));
  const at = (i) => performanceAt(tracks, tracks.events[i].end);
  assert.ok(at(1).w.hero.stamp > 0.2);
  assert.ok(at(2).w.hero.stamp > 0.2);
  assert.equal(at(3).w.hero.stamp, 0);
  assert.ok(actor(at(1), "partner").tilt - actor(at(2), "partner").tilt > 0.12);
  assert.deepEqual(inspectScreen(tracks).issues, []);
  const separate = makeBoard("open", [
    "stumble",
    { action: "slip", scene: { later: true } },
  ]);
  assert.equal(separate.tracks.events[0].balancing, undefined);
});

test("a hesitant helper closes their fingers, then lets go without lifting", () => {
  const line = "You slap. She waits and decides to let go.";
  const { shots } = makeBoard("open", ["slip", "offerHand"]);
  shots.push(
    ...directRows(
      {
        rows: [
          {
            place: "hall",
            partner: "sister",
            kit: "open",
            events: [
              { at: "You", action: "floorFive", mood: "proud", angle: "wide" },
              {
                at: "She",
                subject: "partner",
                action: "look",
                aim: "floor",
                mood: "tender",
                angle: "hands",
              },
              {
                at: "decides",
                subject: "partner",
                action: "hesitate",
                aim: "floor",
                mood: "uncertain",
                angle: "low",
              },
            ],
          },
        ],
      },
      [line],
      2,
    ),
  );
  const lines = ["One moment", "One hand", line];
  const t = score(shots, estimates(shots, lines), 24);
  const gap = (s) => {
    const [a, b] = ["hero", "partner"].map(
      (side) => actor(s, side).hands[1].point,
    );
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  assert.ok(gap(sample(t, 3, 0.66)) < 20);
  assert.ok(actor(sample(t, 3, 0.66), "partner").hands[1].grip > 0.7);
  assert.ok(gap(sample(t, 4)) > 110);
  assert.equal(sample(t, 4).w.hero.fall, 1);
  assert.equal(sample(t, 4).w.hero.palm, 0);
  assert.deepEqual(inspectScreen(t).issues, []);
});

test("action edits require narrated anchors and replay downstream ownership", async () => {
  const { repairActing } =
    await import("../server/board/whatif-readthrough.js");
  const { shots, lines } = makeBoard("open", [
    "look",
    { action: "look", speaker: "hero" },
  ]);
  lines[0] = "Tu hésites, puis tu sautes.";
  shots[0].events[0].cue = cue("Tu");
  const fix = {
    n: 1,
    at: "tu sautes",
    action: "jump",
    subject: "hero",
    why: "Tu sautes",
  };
  const patch = (f) => repairActing(shots, lines, [{ ...fix, ...f }]);
  const repaired = patch({});
  assert.deepEqual(
    repaired[0].events.map((e) => e.action),
    ["look", "jump"],
  );
  assert.equal(repaired[0].events[0].id, shots[0].events[0].id);
  assert.deepEqual(repaired[1], shots[1]);
  assert.equal(shots[0].events.length, 1);
  assert.throws(() => patch({ at: "Unspoken words" }));
  assert.throws(() => patch({ n: 2, at: "One" }), /narrated cue/);
  assert.throws(() => patch({ action: "launchRocket" }));
  const gift = makeBoard("parcel", ["look", "give"]);
  assert.throws(
    () =>
      repairActing(gift.shots, gift.lines, [
        { ...fix, at: "One", action: "give" },
      ]),
    /owner|hold|give/,
  );
});
test("reviewing new boards retries impossible changes once, caches corrections and respects cancellation", async () => {
  const { readthrough } = await import("../server/board/whatif-readthrough.js");
  const { default: path } = await import("node:path");
  const { default: os } = await import("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "readthrough-"));
  const old = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = dir;
  try {
    const { shots } = makeBoard("open", ["look"]);
    const lines = ["One giant jump."];
    const task = { log: [] };
    let calls = 0;
    const request = async (prompt) => {
      calls++;
      assert.match(prompt, /One giant jump/);
      return JSON.stringify({
        fixes: [
          {
            n: 1,
            at: calls === 1 ? "missing" : "One",
            subject: "hero",
            action: "jump",
            why: "A jump.",
          },
        ],
      });
    };
    const run = () => readthrough(shots, lines, task, () => {}, request);
    assert.equal((await run()).shots[0].events[0].action, "jump");
    assert.equal((await run()).shots[0].events[0].action, "jump");
    assert.equal(calls, 2);
    task.cancelled = true;
    await assert.rejects(run());
  } finally {
    if (old == null) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = old;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("the stage pronunciation of bow depends on the action and only changes speech", () => {
  const line = "You bow. She bows. A bow tie.";
  const { shots } = makeBoard("open", ["bow"]);
  const [t] = dialogue(shots, [line]);
  assert.ok(t.takingABow);
  assert.equal(t.text, line);
  assert.equal(
    readingFor(line, "en", "narrator", false, t.takingABow),
    "You bough. She boughs. A bow tie.",
  );
  assert.equal(
    readingFor("This bow is for a violin.", "en", "narrator"),
    "This bow is for a violin.",
  );
  assert.equal(readingFor(line, "fr", "hero", false, true), line);
});
test("a shifted ASR boundary only recovers words for identical PCM of the same speaker and passage", async () => {
  const { recoverWordTimes } =
    await import("../server/pipeline/whatif-dialogue.js");
  const source = {
    text: "Her letter.",
    heard: "Her letter.",
    match: 1,
    start: 2,
    end: 4,
    role: "sister",
    passage: 2,
    words: [
      { w: "Her", start: 2.21, end: 2.42 },
      { w: "letter", start: 2.44, end: 3.82 },
    ],
  };
  const prev = { turns: [source], result: { audio: "earlier" } };
  const make = (extra) => ({
    turns: [
      {
        ...source,
        match: 0.1,
        heard: "",
        words: [],
        start: 6,
        end: 8,
        retry: true,
        ...extra,
      },
    ],
    result: { audio: "new" },
  });
  const current = make();
  const read = () => Buffer.from([4, 3, 2, 1]);
  assert.deepEqual(recoverWordTimes(current, [prev], read), [1]);
  assert.ok(Math.abs(current.turns[0].words[0].start - 6.21) < 1e-8);
  assert.equal(current.turns[0].alignment, "identical-take");
  assert.deepEqual(
    recoverWordTimes(make(), [prev], (audio) => Buffer.from(audio)),
    [],
  );
  for (const different of [
    { passage: 3 },
    { role: "hero" },
    { text: "His letter." },
    { end: 7.92 },
  ])
    assert.deepEqual(recoverWordTimes(make(different), [prev], read), []);
});
test("wind recedes in the courtyard and a silence cue leaves only the storm behind", async () => {
  const { soundtrack } = await import("../shared/whatif-foley.ts");
  const bed = (place, weather = "sun", sound = undefined) => {
    const { tracks } = makeBoard("open", [
      { action: "look", scene: { place, weather }, sound },
    ]);
    return (
      soundtrack(tracks)
        .get(0)
        ?.filter((x) => x.bed) ?? []
    );
  };
  const wind = (place) => bed(place).find((e) => e.name === "amb_wind").level;
  assert.ok(wind("court") < wind("terrace"));
  assert.deepEqual(bed("stage", "sun", "hush"), []);
  assert.deepEqual(
    bed("station", "rain", "hush").map((x) => x.name),
    ["amb_rain"],
  );
  const job = {};
  noteSfx(job, "[SFX] 1.500|if_palm|0.5|-0.21");
  const filters = (performance) =>
    sfxPlan(job, 5, 1, 1, "", performance).filters.join(" ");
  assert.match(filters(true), /aecho=/);
  assert.match(filters(true), /pan=stereo/);
  assert.doesNotMatch(filters(false), /aecho=|asetrate=|pan=stereo/);
});

test("a deposited present and the desk stay put over an ellipsis and a change of owner", () => {
  const { tracks: t, check } = makeBoard("parcel", [
    "give",
    { action: "put", subject: "partner" },
    { action: "look", scene: { later: true } },
    "pick",
    "squeeze",
    "give",
    { action: "look", sound: "horn" },
  ]);
  check();
  const down = sample(t, 1),
    later = sample(t, 2);
  assert.equal(later.w.onTable, 1);
  assert.deepEqual(prop(down), prop(later));
  assert.equal(later.w.desk, 1);
  assert.equal(sample(t, 3).w.receiver, 0);
  assert.ok(sample(t, 4, 0.46).w.press > 0.9);
  assert.ok(Math.abs(sample(t, 5, 0.53).w.parcelRoll) < 9);
  assert.equal(sample(t, 6).w.receiver, 1);
  assert.equal(foley(t).filter((x) => x.name === "if_horn").length, 1);
  for (const [seq, reason] of [
    [
      ["put", { action: "look", scene: { later: true, place: "lobby" } }],
      /table in hall/,
    ],
    [["put", "scramble"], /parked/],
    [["give", "squeeze"], /owner/],
    [["give", { action: "slip", subject: "partner" }], /Free the performers/],
  ])
    assert.throws(makeBoard("parcel", seq).check, reason);
});
test("the falling performer may have free hands while their partner keeps the parcel", () => {
  for (const seq of [
    ["put", "stumble", "steady", "pick"],
    ["give", "stumble", "slip", { action: "present", subject: "partner" }],
  ]) {
    const { check, tracks } = makeBoard("parcel", seq);
    check();
    assert.deepEqual(inspectScreen(tracks).issues, []);
  }
});
test("the follower finishes a chase in the original direction after the bounce", () => {
  const { check, tracks: t } = makeBoard("parcel", [
    { action: "scramble", scene: { rug: true } },
    { action: "run", subject: "partner", path: "toward" },
  ]);
  check();
  assert.equal(sample(t, 0, 0.5).w.dropped, 1);
  assert.ok(prop(sample(t, 0, 0.368))[1] > 570);
  const at = sample(t, 0),
    mid = sample(t, 1, 0.5),
    end = sample(t, 1);
  assert.equal(at.w.hero.x, end.w.hero.x);
  assert.ok(
    at.w.partner.x < mid.w.partner.x && mid.w.partner.x < end.w.partner.x,
  );
  assert.ok(mid.w.partner.hop > 0);
  assert.equal(end.w.receiver, 0);
  assert.deepEqual(inspectScreen(t).issues, []);
});
test("a shoe insert shows the fixed rug edge before cutting back to the catch", () => {
  const lines = [
    "One more step. Then you trip over a loose corner of the carpet.",
    "She catches you.",
  ];
  const shots = directRows(
    {
      rows: [
        {
          place: "lobby",
          kit: "open",
          partner: "sister",
          rug: true,
          events: [
            { at: "One", action: "walk", mood: "focused", angle: "wide" },
            { at: "Then", action: "stumble", mood: "afraid", angle: "low" },
          ],
        },
        {
          place: "lobby",
          kit: "open",
          partner: "sister",
          events: [
            { at: "She", action: "steady", mood: "relieved", angle: "wide" },
          ],
        },
      ],
    },
    lines,
  );
  const t = score(shots, estimates(shots, lines), 24);
  assert.equal(t.events.at(-1).scene.rug, true);
  assert.deepEqual(
    t.views.map((x) => x.angle),
    ["wide", "feet", "low", "hands", "wide"],
  );
  const detail = t.views.find((v) => v.angle === "hands");
  const support = t.events.at(-1);
  assert.ok(detail.frame > support.frame);
  assert.ok(t.views.at(-1).frame <= support.support.recover);
  for (let at = detail.frame; at < t.views.at(-1).frame; at++) {
    const hold = performanceAt(t, at);
    assert.ok(hold.w.hero.joining > 0.99 && hold.w.partner.joining > 0.99);
  }
  const checked = inspectScreen(t);
  assert.deepEqual(checked.issues, []);
  assert.equal(
    checked.observations.find((x) => x.action === "stumble").caughtEdge,
    true,
  );
  const hidden = structuredClone(t);
  for (const shot of hidden.views) shot.angle = "face";
  assert.ok(
    inspectScreen(hidden).issues.some((x) => /rug edge/.test(x.reason)),
  );
});

test("added words can score a perfect subsequence match and still require an isolated audition", async () => {
  const { extraPickups, pickupPlan } =
    await import("../server/pipeline/whatif-dialogue.js");
  const name = { retry: true, text: "Jann said.", match: 0.91 };
  const extra = { retry: true, text: "I see.", match: 1, overrun: true };
  const turns = [...Array(16).fill(name), extra, extra];
  assert.equal(pickupPlan(turns)[0].index, 16);
  assert.deepEqual(
    extraPickups(turns, [{ turn: 17 }]),
    [0, 1, 2, 4].map((variant) => ({ index: 17, variant })),
  );
  assert.equal(extraPickups(Array(1000).fill(extra), []).length, 16);
  assert.deepEqual(extraPickups([name], []), []);
});

test("an action with a long hold gets space before the next sentence in the same passage", async () => {
  const lines = ["She hugs you until it stops. You give it back."];
  const shots = directRows(
    {
      rows: [
        {
          place: "lobby",
          kit: "parcel",
          partner: "sister",
          events: [
            {
              at: "She",
              action: "hug",
              subject: "partner",
              mood: "tender",
              sound: "horn",
              angle: "two",
            },
            { at: "stops", action: "part", subject: "partner", mood: "sad" },
            { at: "You give", action: "give", mood: "sad", angle: "wide" },
          ],
        },
      ],
    },
    lines,
  );
  const takes = dialogue(shots, lines);
  assert.deepEqual(
    takes.map((t) => t.index),
    [0, 0],
  );
  assert.equal(takes.map((t) => t.text).join(" "), lines[0]);
  assert.ok(takes[0].minimum > 4.6 && takes[1].minimum < 2.5);
  const tracks = score(shots, estimates(shots, lines), 24);
  const horn = foley(tracks).filter((x) => x.name === "if_horn");
  assert.equal(horn.length, 2);
  assert.ok(
    horn[1].level < horn[0].level && horn[1].frame < tracks.events[1].start,
  );
  const flowing = "She hugs you until it stops and you give it back.";
  const uninterrupted = structuredClone(shots);
  uninterrupted[0].events[2].cue = cue("you give");
  assert.equal(dialogue(uninterrupted, [flowing]).length, 1);
  const { shortReadings } =
    await import("../server/pipeline/whatif-dialogue.js");
  const source = [
    { start: 0, end: 1, text: "Lovely." },
    { start: 1.3, end: 2.91, text: "She says." },
  ];
  const timing = [
    { w: "Lovely", start: 0.05, end: 0.88 },
    { w: "says", start: 1.14, end: 1.53 },
    { w: "She", start: 1.64, end: 1.91 },
    { w: "says", start: 2, end: 2.46 },
  ];
  const readings = reviewTurns(source, timing);
  assert.equal(readings[0].retry, false);
  assert.ok(readings[1].retry && readings[1].overrun);
  assert.deepEqual(shortReadings(readings), [{ index: 0, variant: 0 }]);
});
test("reverse singles leave a carried prop with the actor behind the camera", () => {
  const { tracks: t, shots } = makeBoard("parcel", [
    { action: "look", angle: "listener" },
    { action: "speak", angle: "face" },
  ]);
  const reverse = framing(t, t.events[0].frame),
    forward = framing(t, t.events[1].frame);
  assert.deepEqual(
    reverse.actors.map((a) => a.side),
    ["partner"],
  );
  assert.equal(reverse.loadInFrame, false);
  assert.equal(forward.loadInFrame, true);
  assert.ok(ensembleFiles(shots).includes(reverse.plate.replace(/^v2\//, "")));
  assert.ok(ensembleFiles(shots).includes(forward.plate.replace(/^v2\//, "")));
  assert.notEqual(reverse.plate, forward.plate);
  assert.deepEqual(prop(reverse.s), prop(forward.s));
});
test("an unbroken view keeps its surf and a private laugh does not play a crowd", () => {
  const { tracks: t } = makeBoard("parcel", [
    { action: "look", angle: "vista" },
    { action: "look", angle: "vista" },
    { action: "laugh", subject: "partner" },
    { action: "laugh", subject: "partner" },
  ]);
  const cues = foley(t);
  assert.equal(cues.filter((c) => c.name === "if_wash").length, 1);
  assert.equal(cues.filter((c) => c.name === "if_giggle").length, 1);
  assert.equal(cues.filter((c) => c.name === "if_laugh").length, 0);
});

test("multiplexing keeps the final reordered frames when AAC ends on a partial packet", async (t) => {
  const { execFileSync } = await import("node:child_process");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { audioStage, verifyFrameCount } =
    await import("../server/pipeline/audio.js");
  const dir = fs.mkdtempSync(join(tmpdir(), "ensemble-tail-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const voicePath = join(dir, "voice.wav"),
    out = join(dir, "film.mp4");
  const job = { log: [], progress: 0 },
    fps = 24;
  const write = (source, args, filename) =>
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-nostdin",
      "-f",
      "lavfi",
      "-i",
      source,
      ...args,
      filename,
    ]);
  write("anullsrc=r=48000:cl=stereo:d=1", [], voicePath);
  const pieces = [
    { a: 0, b: 23, file: join(dir, "first.mp4") },
    { a: 24, b: 43, file: join(dir, "last.mp4") },
  ];
  for (const { a, b, file } of pieces)
    write(
      "testsrc2=size=80x40:rate=24",
      ["-frames:v", String(b - a + 1), "-c:v", "libx264", "-bf", "3"],
      file,
    );
  await audioStage({
    P: { fps, whatIf: { assets: { production: "ensemble" } } },
    job,
    voicePath,
    dir,
    out,
    lead: 0,
    pieces,
    totalFrames: 44,
    duration: 44 / fps,
    bundleDir: join(dir, "unused"),
  });
  assert.equal(await verifyFrameCount(job, out, 44), 44);
  await assert.rejects(
    verifyFrameCount(job, out, 45),
    /expected 45 video frames.*44/,
  );
});

test("a translated sentence can outlast the trip but never delays a supporting hand", () => {
  const lines = ["Al bajar, tropiezas.", "Te sostiene."];
  const shots = directRows(
    {
      rows: ["stumble", "steady"].map((action, i) => ({
        place: "court",
        kit: "open",
        partner: "friend",
        events: [
          {
            at: i ? "Te" : "Al",
            action,
            angle: i ? "two" : "wide",
            mood: i ? "relieved" : "afraid",
          },
        ],
      })),
    },
    lines,
  );
  for (const fps of [24, 30, 60]) {
    const t = score(
      shots,
      [
        { text: lines[0], start: 0, end: 4.01 },
        { text: lines[1], start: 4.01, end: 6.48 },
      ],
      fps,
    );
    const [trip, catcher] = t.events;
    assert.equal(trip.end, catcher.start);
    assert.ok(catcher.frame - trip.frame <= fps * 0.54);
    const at = performanceAt(t, catcher.frame);
    assert.equal(at.view.passage, 0);
    assert.equal(at.e.passage, 1);
    assert.ok(at.w.hero.joining > 0.99 && at.w.partner.joining > 0.99);
    const cut = t.views[1].frame;
    assert.equal(performanceAt(t, cut).view.passage, 1);
    const before = performanceAt(t, cut - 1),
      after = performanceAt(t, cut);
    assert.ok(before.w.hero.joining > 0.99 && after.w.partner.joining > 0.99);
    assert.ok(Math.abs(before.w.hero.x - after.w.hero.x) < 2);
    assert.ok(after.w.partner.effort < 0.1);
    assert.equal(performanceAt(t, catcher.end).w.hero.joining, 0);
    const fx = foley(t);
    assert.ok(
      fx.some((x) => x.name === "if_sleeve" && x.frame === catcher.frame),
    );
    assert.ok(
      fx.some((x) => x.name === "step2" && x.frame === catcher.support.yield),
    );
    assert.deepEqual(inspectScreen(t).issues, []);
    const delayed = structuredClone(t);
    delayed.events[1].frame += fps;
    assert.ok(
      inspectScreen(delayed).issues.some((e) =>
        e.reason.includes("catch arrives after the fall"),
      ),
    );
  }
});

test("translated dialogue retries a missing clause and leaves ambiguous accents alone", async () => {
  const { choosePickups } =
    await import("../server/pipeline/whatif-dialogue.js");
  const { isolatedReading } = await import("../server/whatif-voice.js");
  const hear = (text, word, lang = "es") =>
    isolatedReading({ text }, [{ word, confidence: 0.9 }], lang);
  assert.equal(hear("A las once y media", "A las 11 y media").match, 1);
  assert.equal(hear("Tiene treinta y dos.", "Tiene 32.").match, 1);
  assert.ok(hear("Fourteen", "14", "de").match < 1);
  assert.equal(
    readingFor("I read yesterday", "es", "hero", true),
    ", I read yesterday",
  );
  const original = hear(
    "Dices. Sin el menor problema.",
    "Sin el menor problema.",
  );
  const clean = hear(
    "Dices. Sin el menor problema.",
    "Dices, sin el menor problema.",
  );
  assert.ok(original.retry);
  const plan = [{ index: 0, variant: 1 }];
  assert.deepEqual(choosePickups([original], plan, [clean], "es"), plan);
  assert.deepEqual(
    choosePickups(
      [{ ...original, match: 0.92 }],
      plan,
      [{ ...clean, match: 0.94 }],
      "es",
    ),
    [],
  );
});

test("a landing absorbs the impact, followed by the heels, the witness and a settled pose", () => {
  for (const fps of [24, 30, 60])
    for (const timing of ["quick", undefined, "late"]) {
      const { shots, segments } = makeBoard(
        "open",
        [
          {
            scene: { place: "gym" },
            action: "relayFall",
            timing,
            aim: "floor",
          },
          { scene: { place: "gym" }, action: "look" },
        ],
        "friend",
      );
      const t = score(shots, segments, fps),
        e = t.events[0];
      const phase = (p) => sample(t, 0, p);
      const contact =
        timing === "quick" ? 0.55 : timing === "late" ? 0.84 : 0.71;
      const at = phase(contact),
        after = phase(contact + 0.035),
        end = phase(1);
      assert.equal(at.w.partner.fall, 1);
      assert.ok(at.w.partner.impact > 0.6);
      assert.ok(after.w.hero.save > 0.55);
      const feet = (s) => actor(s, "partner").feet.map((f) => f.point[1]);
      assert.ok(feet(after).some((y) => y < 540));
      assert.ok(feet(end).every((y) => y >= 610));
      assert.equal(end.w.partner.fall, 1);
      assert.equal(end.w.partner.impact, 0);
      assert.equal(end.w.hero.save, 0);
      assert.equal(end.w.hero.aim, "other");
      assert.equal(foley(t).find((s) => s.name === "if_stomp").frame, e.frame);
      assert.ok(t.views[0].crane);
      assert.deepEqual(t.views[1].crane, t.views[0].crane);
      assert.equal(framing(t, e.end).plate, framing(t, t.views[1].frame).plate);
    }
});

test("moving down to the floor preserves both faces, lighting and stage geography", async () => {
  const { rehearsalPlates } = await import("../src/whatif/ensemble/camera.ts");
  const { shots, tracks: t } = makeBoard(
    "open",
    [
      {
        scene: { place: "gym", weather: "night" },
        action: "together",
        angle: "track",
      },
      { scene: { place: "gym" }, action: "relayFall", angle: "wide" },
      { scene: { place: "gym" }, action: "look", angle: "two" },
    ],
    "friend",
  );
  const cut = t.views.find((v) => v.crane);
  const { start, end } = cut.crane;
  const trajectory = [];
  for (let i = start; i <= end; i++) {
    const f = framing(t, i);
    trajectory.push(Number(f.name.slice(5)));
    assert.equal(f.dark, 0.97);
    for (const h of f.heads)
      assert.ok(
        h.left >= 0 && h.right <= 1280 && h.top >= 0 && h.bottom <= 720,
      );
  }
  assert.deepEqual(
    trajectory,
    trajectory.slice().sort((a, b) => a - b),
  );
  assert.ok(new Set(trajectory).size > 10);
  const plates = rehearsalPlates(t, [{ start, end: end + 1 }]);
  const allowed = new Set(ensembleFiles(shots).map((s) => "v2/" + s));
  for (const plate of plates) {
    assert.ok(allowed.has(plate));
    assert.ok(releaseFile("public/whatif/" + plate));
    assert.ok(plate.includes("gymcrane"));
  }
  assert.ok(plates.size < allowed.size);
  assert.ok([...plates].some((s) => s.endsWith("-night.webp")));
  assert.throws(
    () => whatIfAssets(shots, new Set(["v2/cliff/gymcrane35.webp"])),
    /Unregistered/,
  );
  assert.equal(releaseFile("public/whatif/v2/cliff/gymcrane33.webp"), false);
  assert.equal(
    releaseFile("public/whatif/v2/cliff/kitchencrane12.webp"),
    false,
  );
  const quiet = makeBoard("open", [
    { scene: { place: "gym" }, action: "look" },
  ]);
  assert.equal(quiet.tracks.views[0].crane, undefined);
  assert.ok(!ensembleFiles(quiet.shots).some((s) => s.includes("crane")));
  const still = makeBoard(
    "open",
    ["slip", "recover"].map((action) => ({ scene: { place: "gym" }, action })),
  );
  assert.ok(still.tracks.views.every((c) => !c.crane));
});

test("multilingual questions, a private admission and a listener's delayed response play differently", () => {
  for (const [first, second] of [
    ["¿Vienes?", "Siento miedo."],
    ["来る？", "怖い。"],
    ["Coming?", "I'm afraid."],
  ]) {
    const text = first + " " + second;
    const events = [
      {
        at: first,
        action: "speak",
        speaker: "hero",
        mood: "uncertain",
        reaction: "surprised",
        angle: "two",
      },
      {
        at: second,
        action: "speak",
        speaker: "partner",
        subject: "partner",
        mood: "ashamed",
        reaction: "tender",
      },
    ];
    const shots = directRows(
      { rows: [{ place: "lobby", kit: "open", partner: "sister", events }] },
      [text],
    );
    const t = score(
      shots,
      [
        {
          start: 0,
          end: 4,
          text,
          words: [
            { w: first, start: 0.26, end: 1.29 },
            { w: second, start: 2.1, end: 3.5 },
          ],
        },
      ],
      24,
    );
    const [ask, answer] = t.events;
    assert.equal(ask.line.gesture, "ask");
    assert.equal(answer.line.gesture, "withdraw");
    assert.ok(!answer.question);
    const spread = (s, side) => {
      const [a, b] = actor(s, side).hands;
      return Math.abs(a.point[0] - b.point[0]);
    };
    assert.ok(spread(performanceAt(t, ask.line.accent), "hero") > 204);
    assert.ok(spread(performanceAt(t, answer.line.accent), "partner") < 42);
    assert.equal(performanceAt(t, ask.line.listen - 1).w.partner.notice, 0);
    assert.ok(performanceAt(t, ask.line.listen + 3).w.partner.notice > 0.55);
    assert.equal(performanceAt(t, ask.line.answer).w.partner.notice, 0);
    assert.deepEqual(inspectScreen(t).issues, []);
  }
});

test("Motion Lab only rehearses bounded saved passages with the current cast", async () => {
  const { labSpan, renderRehearsal } =
    await import("../server/motion-lab/whatif-rehearsal.js");
  const { shots } = makeBoard("open", ["look", "speak", "look"]);
  const props = {
    fps: 24,
    whatIf: { assets: { production: "ensemble" } },
    segments: [
      { start: 0, end: 4 },
      { start: 4, end: 60 },
      { start: 60, end: 64.01 },
    ],
  };
  const source = { style: "whatif", shots, props };
  assert.equal(labSpan(source, 1, 2), "1-2");
  for (const [a, b] of [
    [1, 3],
    [2, 3],
    [0, 1],
    [1, 4],
    [2, 1],
    ["1", 1],
    [1.5, 2],
  ])
    assert.throws(() => labSpan(source, a, b), /range|minute/);
  for (const variation of [
    { style: "gainscan" },
    { shots: [{ production: "clifftop" }] },
    { shots: [] },
    { props: {} },
  ])
    assert.throws(
      () => labSpan({ ...source, ...variation }, 1, 1),
      /regular cast/,
    );
  await assert.rejects(
    renderRehearsal({ job: "../folder", shots, props, spans: ["1"] }),
    /saved/,
  );
  await assert.rejects(
    renderRehearsal({
      job: "one",
      shots,
      props,
      spans: ["1"],
      task: { cancelled: true },
    }),
    /Отменено/,
  );
});

test("a late rehearsal uses the voice delay and cuts the mix at exact frame boundaries", async () => {
  const { rehearsalSound } =
    await import("../server/motion-lab/whatif-sound.js");
  const { execFileSync } = await import("node:child_process");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = fs.mkdtempSync(join(tmpdir(), "whatif-listening-"));
  try {
    const voice = join(dir, "voiceover.mp3");
    const tracks = { fps: 24, length: 192 };
    const windows = [
      { start: 120, end: 138 },
      { start: 72, end: 96 },
    ];
    const props = { voiceDelay: 0.25 };
    assert.throws(
      () => rehearsalSound(dir, tracks, windows, props),
      /no saved voice/,
    );
    // One burst of test noise well after the start of the source.
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "anoisesrc=d=0.25:r=24000:a=.55",
      "-af",
      "adelay=5000:all=1,apad=whole_dur=8",
      voice,
    ]);
    const { inputs, filter } = rehearsalSound(dir, tracks, windows, props);
    const pcm = execFileSync("ffmpeg", [
      "-v",
      "error",
      ...inputs,
      "-filter_complex",
      filter,
      "-map",
      "[rehearsal]",
      "-f",
      "f32le",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-",
    ]);
    const samples = new Float32Array(
      pcm.buffer,
      pcm.byteOffset,
      pcm.byteLength / 4,
    );
    const peak = (a, b) =>
      samples
        .subarray(a * 48000, b * 48000)
        .reduce((amp, x) => Math.max(Math.abs(x), amp), 0);
    assert.equal(samples.length, 1.75 * 48000);
    assert.ok(peak(0, 0.21) < 0.001);
    assert.ok(peak(0.26, 0.47) > 0.1);
    assert.ok(peak(0.54, 1.75) < 0.001);
    assert.deepEqual(fs.readdirSync(dir), ["voiceover.mp3"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
