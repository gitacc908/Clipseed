import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { styleAsset } from "../scripts/release-files.mjs";
import { normalize } from "../server/params.js";
import { whatIfCode, validateWhatIf } from "../server/board/whatif.js";
import { whatIfAssets } from "../server/whatif-art.js";
import { inspectPerformance } from "../server/board/whatif-check.js";
import { compileTracks } from "../shared/whatif.ts";
import { rooms } from "../shared/whatif-hotel.ts";
import { hotelPose } from "../src/whatif/hotel-pose.ts";

function scene(id, set, move, angle, actor = "kid", partner = "solo") {
  const hotel = { age: 18, weather: "rain", set, actor, partner, move, mood: "determined", line: "Now." };
  return {
    production: "clifftop",
    version: 2,
    place: set,
    events: [
      {
        id,
        subject: actor,
        action: move,
        target: partner === "solo" ? set : partner,
        complete: "staged",
        cue: { phrase: "Now", occurrence: 1 },
      },
    ],
    views: [{ event: id, angle, hotel }],
  };
}

test("Clifftop boards use the same Studio path, voice cues and checked contacts", () => {
  const board = [
    scene("a", "lobby", "strain", "low"),
    scene("b", "kitchen", "churn", "detail"),
    scene("c", "station", "wind", "wide", "kid", "bram"),
    scene("d", "station", "rescue", "detail"),
    scene("e", "bay", "swing", "travel", "mom"),
  ];
  const segments = board.map((s, i) => ({
    text: "Now.",
    start: i * 2,
    end: (i + 1) * 2,
    words: [{ w: "Now.", start: i * 2, end: i * 2 + 1 }],
  }));
  // The approach and pull share one sentence, with a cut on the second "Now".
  const [close] = board.splice(3, 1);
  close.events[0].cue.occurrence = 2;
  board[2].events.push(close.events[0]);
  board[2].views.push(close.views[0]);
  const [second] = segments.splice(3, 1);
  segments[2].end = second.end;
  segments[2].text += " Now.";
  segments[2].words.push(...second.words);
  const plan = normalize({
    theme: "whatif",
    format: "16:9",
    text: segments.map((v) => v.text).join("\n\n"),
    code: whatIfCode(board),
  }).whatIf;
  assert.deepEqual(plan.assets.cast, ["kid", "bram", "mom"]);
  assert.deepEqual(plan.files, ["v2/cliff/lobby1.webp", "v2/cliff/kitchen0.webp", "v2/cliff/station0.webp"]);
  const tracks = compileTracks(plan.board, segments, 24);
  const result = inspectPerformance({ tracks, assets: plan.assets }, 240);
  assert.deepEqual(result.issues, []);
  assert.ok(result.visibleFaces > 200 && result.grips > 170 && result.drift < 0.01);
  const start = hotelPose(tracks, 144, 240);
  assert.ok(start.rotation > 270);
  assert.deepEqual(hotelPose(tracks, 144, 240), start);
});

test("Only registered hotel plates are staged and released", () => {
  const board = rooms.flatMap((set) =>
    ["wide", "low", "over"].map((lens) => scene(set + lens, set, "talk", lens)),
  );
  const { files } = whatIfAssets(board);
  assert.equal(files.length, 18);
  for (const f of files) {
    const path = "public/whatif/" + f;
    assert.ok(fs.existsSync(path) && styleAsset(path), path);
  }
  assert.equal(styleAsset("public/whatif/v2/cliff/private0.webp"), false);
  assert.equal(styleAsset("public/whatif/v2/cliff/cabin3.webp"), false);
  assert.throws(() => whatIfAssets([scene("a", "../bedroom", "talk", "wide")]), /location/);
});
test("Reject unknown roles, mixed productions and mismatched voice and camera cues", () => {
  const make = () => scene("a", "kitchen", "jam", "wide", "kid", "mom");
  for (const change of [
    (s) => (s.views[0].hotel.actor = "ghost"),
    (s) => (s.views[0].hotel.partner = "kid"),
    (s) => (s.views[0].angle = "unregistered"),
    (s) => (s.views[0].event = "b"),
    (s) => (s.events[0].cue.phrase = "missing"),
    (s) => (s.events[0].action = "wind"),
  ]) {
    const shot = make();
    change(shot);
    assert.throws(() => validateWhatIf([shot], ["Now."]));
  }
  assert.throws(() => validateWhatIf([make(), { version: 2, place: "kitchen" }], ["Now.", "Now."]));
});
