import test from "node:test";
import assert from "node:assert/strict";
import { buildMontage, checkMoment, edit, handles, seconds, shots } from "../ui/beamng/episode.js";
import { montageCuts } from "../server/montage.js";

const recordings = () => shots.map((_, i) => ({ ref: `up:run-${i}.mkv`, mark: 15 + i, duration: 38 }));

test("The teaser cuts before the truck impact and the half-speed replay uses a second angle", () => {
  const takes = recordings();
  const { refs, cuts, trim } = buildMontage(takes);
  assert.equal(trim, false);
  assert.deepEqual(refs, [3, 0, 1, 2, 3, 4, 3].map(i => takes[i].ref));
  assert.deepEqual(cuts[0], { start: 12, end: 17, speed: 1 });
  assert.deepEqual(cuts[5], { start: 17.5, end: 21.5, speed: 0.5 });
  assert.equal(cuts[4].end, cuts[6].start);
  const segments = montageCuts(cuts, refs.map(() => ({ duration: 38 })));
  assert.deepEqual(segments.map(s => (s.b - s.a) / s.speed), [5, 22, 20, 20, 12, 8, 3]);
  assert.equal(edit.reduce((total, part) => total + seconds(part), 0), 90);
});

test("All shots need room on both sides of their marker, including the last shot after the replay", () => {
  assert.deepEqual(handles(3), { before: 10, after: 5 });
  assert.equal(checkMoment(3, 10, 15), "");
  assert.ok(checkMoment(3, 9.99, 15));
  assert.ok(checkMoment(3, 10.01, 15));
  assert.ok(checkMoment(3, null, 15));
  const takes = recordings();
  takes[3].duration = takes[3].mark + 4;
  assert.throws(() => buildMontage(takes), /Loaded truck/);
  assert.throws(() => buildMontage(recordings().slice(0, 4)), /Truck replay/);
});

test("Explicit cuts reject invalid times and speeds before rendering", () => {
  const info = [{ duration: 8 }];
  assert.deepEqual(montageCuts([{ start: 0, end: 8 }], info), [{ a: 0, b: 8, speed: 1 }]);
  for (const cuts of [[], null, [null], [{ start: -1, end: 2 }], [{ start: 1, end: 9 }],
    [{ start: 2, end: 2 }], [{ start: 0, end: "5" }], [{ start: 0, end: 2, speed: "0.5" }],
    [{ start: 0, end: 1, speed: 0 }], [{ start: 0, end: 1, speed: 2 }]]) {
    assert.throws(() => montageCuts(cuts, info), /clip/);
  }
});
