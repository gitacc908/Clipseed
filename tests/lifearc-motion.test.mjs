import test from "node:test";
import assert from "node:assert/strict";
import { Group, Mesh, BoxGeometry, MeshBasicMaterial, Vector3 } from "three";
import { lifeEffects } from "../server/lifearc/design.js";
import { controls } from "../src/lifearc/photography.js";
import { liquidCues, broth, soupBowl, tableService, turnBowl } from "../src/lifearc/liquid.js";
import { swingPath, suspension, anchorPoint } from "../src/lifearc/suspension.js";
import { fabricCut, spreadOver, drapeAt, peggedCloth } from "../src/lifearc/textiles.js";
import { brakeTimes, brakeRig, fractureRig } from "../src/lifearc/railway.js";
import { railRig, baseLevel } from "../src/lifearc/miniatures.js";
import { stringKind } from "../src/lifearc/handheld.js";
import { openField, inWindow } from "../src/lifearc/windows.js";
import { coverCrossing, editViews, lensMove } from "../src/lifearc/edit.js";
import { rollCues, onTrays, rollPose } from "../src/lifearc/rolling.js";
import { practicalCues } from "../src/lifearc/practicals.js";
import { countOnSurface, groupAt, layoutGroup, placeGroup } from "../src/lifearc/multiples.js";
import { beats, inflection, reaction } from "../src/lifearc/reaction.js";
import { mattressMark, recline, tuckLegs } from "../src/lifearc/bed.js";
import { positionPage, underside } from "../src/lifearc/writing.js";
import { trackAction } from "../src/lifearc/tracking.js";
import { floorActions, enteringCostume } from "../shared/lifearc-floor.ts";
import { floorMark, floorMotion, shoeFlight, skidPose } from "../src/lifearc/floor.js";
import { gripPoint, reachCues } from "../src/lifearc/reach.js";
import { adjustCoverage, coverageCost } from "../src/lifearc/coverage.js";
import { adjacentMark, bedside, bedsidePose, exchangeAtBed, freeHands, localReach, performance, pocketPosition, stow, wristRotation,
  underTable, platformOf } from "../src/lifearc/blocking.js";
import { releaseDrawing } from "../src/toontales/resources.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
const film = { props: { bowl: { kit: "soup" }, page: { kit: "paper" } } };
test("two new actors can start beside one person or prop without a previous position", () => {
  const anchor = { x: 1, z: 2 };
  const first = adjacentMark(anchor, .9, () => true);
  const second = adjacentMark(anchor, .9, (x, z) => Math.hypot(x - first.x, z - first.z) > .8);
  near(first.x, 1.9);
  near(second.x, .1);
  near(second.z, 2);
  assert.equal(adjacentMark(anchor, .9, () => false), undefined);
});

test("a jump can use a wider angle when the standard cameras crop several frames", () => {
  const safe = { cropped: 0, covered: 0, missing: 0, detail: .05, shown: 1, depth: 1 };
  const hit = { ...safe, cropped: 1 };
  const hidden = { ...safe, covered: .62 };
  assert.ok(coverageCost([hit, hit, hit]) > coverageCost([hit, safe, safe]));
  assert.ok(coverageCost([hidden, hidden, hidden]) > coverageCost([hidden, safe, safe]));
  const other = adjustCoverage({ k: { act() {} }, v: { from: 1, to: 2 },
    make: (az0, el, dk) => ({ az0, el, dk }), ranked: [{ az0: .14, el: .22, dk: 1 }],
    measure: (c, t) => c.dk > 1.15 || t < 1.1 ? safe : hit, away: true });
  assert.ok(other.dk > 1.15);
});

test("a prop reaches another performer without stretching the arm past its reach", () => {
  const shoulder = new Vector3(1, .64, 0), palm = new Vector3(.91, .1, .45), target = new Vector3(0, .83, .18);
  for (const length of [.62, 1, 1.5]) {
    const p = gripPoint(shoulder, palm, target, length, .73);
    near(p.distanceTo(target), length);
    assert.ok(p.distanceTo(shoulder) <= .730001);
  }
  const far = gripPoint(shoulder, palm, new Vector3(-4, 1, 1), .6, .72);
  near(far.distanceTo(shoulder), .72);
  const items = { rod: { grip: "stick" } }, actors = { ria: {} };
  const s = { at: { bite: 2, go: 2.9 }, end: 6, acts: [{ who: "ria", do: "go", on: "go" }],
    views: [{ size: "close", on: "bite", of: ["ria", "rod"] }] };
  assert.deepEqual(reachCues([s], items, actors), []);
  s.poses = [{ who: "ria", on: "bite", open: .9 }];
  near(reachCues([s], items, actors)[0].end, 2.99);
  s.effects = [{ what: "rod", on: "bite", touch: "ria", to: "L", duration: .48 }];
  assert.deepEqual(reachCues([s], items, actors), [{ who: "ria", what: "rod", to: "L", start: 2, end: 2.48 }]);
});

test("floor movement and contact keys have bounded values and need compatible props", () => {
  const f = { props: { ...film.props, boot: { kit: "shoe" }, rod: { held: "stick" } }, cast: { ria: {} } };
  const parse = (list, warnings) => lifeEffects(list.map((e) => ({ ...e, on: "start" })), f, new Set(["start"]), warnings);
  const issues = [];
  const keys = parse([{ what: "boot", lose: "ria" }, { what: "bowl", slide: -10 }, { what: "rod", touch: "ria", to: "L" }], issues);
  assert.deepEqual(issues, []);
  assert.equal(keys[0].foot, "R");
  assert.equal(keys[1].slide, -4);
  assert.equal(keys[2].touch, "ria");
  for (const e of [{ what: "boot", lose: "ria", foot: "bad" }, { what: "page", slide: 1 }, { what: "page", lose: "ria" },
    { what: "boot", recover: "missing" }, { what: "rod", touch: "ria", to: "eyes" }, { what: "page", touch: "ria", to: "chin" }]) {
    const bad = [];
    parse([e], bad);
    assert.ok(bad.length);
  }
});

test("skids settle, the flying shoe clears the next stride, and footwear survives seeking and scene changes", () => {
  const f = { props: { ...film.props, boot: { kit: "shoe" } } };
  const s = { i: 4, story: "The bowls roll in. Her shoe comes off.", at: { lose: 1, roll: .5 },
    props: [{ what: "boot", at: "right" }, { what: "bowl", at: "center" }], acts: [{ do: "run", who: "ria" }],
    views: [{ size: "insert", of: ["boot"], on: "lose" }, { size: "insert", of: ["bowl"], on: "roll" }] };
  const events = floorActions(f, [s]);
  assert.equal(events.length, 2);
  assert.deepEqual(enteringCostume(events, 4), []);
  assert.deepEqual(enteringCostume(events, 6), ["ria/R"]);
  const restore = { ...s, i: 7, effects: [{ what: "boot", on: "lose", recover: "ria", foot: "R" }], views: [], at: { lose: 5 } };
  assert.deepEqual(enteringCostume(floorActions(f, [s, restore]), 8), []);
  assert.deepEqual(floorActions(f, [{ ...s, story: "The bowls don't roll. The shoe stays on." }]), []);
  const shoe = events.at(-1), mark = { x: 2, y: 0, z: 0 };
  floorMark(mark, { r: .2 }, {}, { x: 0, z: 0 }, shoe);
  assert.ok(mark.z < -.5);
  assert.ok(shoeFlight(.15, .5).lift > .05);
  near(shoeFlight(.64, .5).lift, 0);
  near(shoeFlight(.64, .5).travel, 1);
  near(skidPose(1, .14, 2.2, true).remaining, 0);
  near(skidPose(1, .14, 2.2, false).tilt, 0);
  const leg = { d: 1, f: new Group(), boot: new Group() };
  leg.f.add(new Group());
  const item = { root: new Group(), inner: new Group(), low: .07, st: [{ type: "at", t: 0, ...mark }] };
  const k = { actors: { ria: { legs: [{}, leg], spec: {} } }, items: { boot: item }, T1: 3,
    cues: [], act() { item.root.visible = true; } };
  floorMotion(k, f, [shoe], [s]);
  k.act(2);
  assert.equal(leg.boot.visible, false);
  near(item.root.position.x, 2);
  k.act(.85);
  assert.equal(leg.boot.visible, true);
  assert.equal(item.root.visible, false);
  k.act(2);
  near(item.root.position.x, 2);
  assert.equal(leg.boot.visible, false);
  assert.equal(item.root.visible, true);
});
test("long props keep following a hand when a laugh replaces a keyed pose", () => {
  const rotate = (hand, left = false) => {
    const r = { x: .1, y: .4, z: 0 };
    wristRotation(r, "pole", { lean: .26, [left ? "L" : "R"]: hand }, null, left);
    assert.ok(Object.values(r).every(Number.isFinite));
    return r;
  };
  assert.deepEqual(rotate("belly"), rotate([.12, .2, .42]));
  assert.deepEqual(rotate("offer", true), rotate([.3, .5, .8], true));
  assert.notEqual(rotate("offer").x, rotate("belly").x);
  const oar = { root: new Group(), id: "oar", center: new Vector3(.2, 0, .1) };
  const k = { T0: 13.5, T1: 14, actors: {}, items: { oar }, quick: false,
    act(t) { if (t > 13.7) oar.root.position.x = NaN; } };
  assert.throws(() => trackAction(k), /oar at 13.71 s/);
  assert.equal(k.quick, false);
});
test("a chase gets short inserts and a quiet decision holds through the turn", () => {
  const s = { end: 4.45, acts: [], score: "quiet" };
  const views = [0, 1.1, 2.31, 3.05].map((from, i) => ({ s, from, of: ["jo"], move: "track", size: i ? "medium" : "full" }));
  assert.equal(editViews(views, s.end).length, 1);
  const reveal = { ...views[2], size: "insert", of: ["key"] };
  views[2] = reveal;
  s.score = "chase";
  const quick = editViews(views, s.end);
  assert.ok(quick.includes(reveal));
  assert.ok(quick.length > 2);
  assert.deepEqual(lensMove(reveal, .4, .35, 2.4, 1), [0, 0]);
  const a = lensMove(views[0], 0, 0, 3.1, 1), b = lensMove(views[0], 1, 1, 3.1, 1);
  assert.ok(a[0] < 0 && b[0] > 0 && a[1] > b[1]);
  s.keepViews = true;
  assert.deepEqual(lensMove(views[0], 0, 0, 3.1, 1), [0, 0]);
});
test("turning to kneel on a bunk lifts the heels over the edge and keeps the knees on the mattress", () => {
  for (const yaw of [0, .75, -2.8]) for (const side of [-1, 1]) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const bed = { x: 2, z: -3, y: .68, yaw };
    const seat = { x: bed.x + side * c * .5 + .92 * s, z: bed.z - side * s * .5 + .92 * c, y: .66 };
    const mark = mattressMark(seat, bed);
    near((mark.x - bed.x) * c - (mark.z - bed.z) * s, side * .11);
    near((mark.x - bed.x) * s + (mark.z - bed.z) * c, .92);
    for (const actor of [{ size: .72, leg: .62 }, { size: 1, leg: .88 }]) {
      near(tuckLegs(actor, seat, 0).hip, seat.y + .02);
      for (let i = 0; i <= 48; i++) {
        const { hip, feet } = tuckLegs(actor, seat, i / 48);
        assert.ok(hip > seat.y);
        for (const [, y, z] of feet) if (z < 0) assert.ok(y * actor.size >= seat.y + .1 * actor.size);
      }
      assert.deepEqual(tuckLegs(actor, seat, 4), tuckLegs(actor, seat, 1));
    }
  }
});

test("a seated actor swings both heels over the bed and puts their head on its pillow", () => {
  for (const yaw of [0, 1.2, -2.7]) {
    const actor = { size: .8, leg: 1, hip: .84, headY: 1.77 };
    const bed = { x: 1.5, z: -1, y: .68, yaw };
    const seat = { x: bed.x + .5 * Math.cos(yaw) + .92 * Math.sin(yaw),
      z: bed.z - .5 * Math.sin(yaw) + .92 * Math.cos(yaw), y: .66, yaw: yaw + Math.PI / 2 };
    const begin = recline(actor, seat, bed, 0), end = recline(actor, seat, bed, 1);
    near(begin.x, seat.x);
    near(begin.z, seat.z);
    near(begin.rest.lift, 0);
    near(begin.rest.feet[0][1], .1);
    near(end.x, bed.x);
    near(end.z, bed.z);
    near(end.rest.slide, actor.headY);
    near(end.rest.lift, bed.y + .3 * actor.size);
    near(end.rest.head, end.rest.lift);
    near(end.rest.feet[1][1], .1);
    for (let i = 0; i <= 48; i++) {
      const { rest } = recline(actor, seat, bed, i / 48);
      const angle = rest.amount * Math.PI / 2;
      for (const [, y, z] of rest.feet) {
        const h = rest.lift + actor.size * (Math.cos(angle) * y + Math.sin(angle) * z);
        assert.ok(h >= .078 && (i < 24 || h > bed.y));
        assert.ok(Math.hypot(y - rest.hip / actor.size, z) < actor.leg * 1.03);
      }
    }
  }
});
test("the eyes lead a reach and a repeated expression holds through the next cue", () => {
  const keys = beats([[0, "soft"], [1, "soft"], [2, "angry"], [2, "scared"], [3, "scared"], [4, "sad"]]);
  assert.deepEqual(keys, [[0, "soft"], [2, "scared"], [4, "sad"]]);
  assert.equal(reaction(keys, 1).blink, undefined);
  near(reaction(keys, 2.1).blink, 0);
  near(reaction(keys, 4).blink, 1);
  near(reaction(keys, 4.26).rise, 1);
  const post = performance([{ at: { take: 1 }, poses: [{ who: "jo", on: "take", after: 0,
    hold: .64, R: [.2, .3, .42], look: [.8, -.7], turn: .5 }] }]);
  assert.equal(post("jo", .73, {}).R, undefined);
  assert.ok(post("jo", .76, {}).look[0] > .6);
  assert.ok(post("jo", .76, {}).turn < .11);
  assert.deepEqual(post("jo", 1, {}).R, [.2, .3, .42]);
  assert.deepEqual(post("jo", 2.1, {}), {});
  const t = 3.72, pose = { ...reaction(keys, t), look: [.9, -.4] };
  const f = inflection(t, 209, pose, 0);
  assert.notDeepEqual(inflection(t, 145, pose, 0), f);
  assert.deepEqual(inflection(t, 209, pose, 0), f);
  const contact = inflection(t, 209, { ...pose, L: { w: [0, 0, 0] } }, .6);
  near(contact.shift, 0);
  near(contact.breath, 0);
});

test("a place setting keeps the count, fits within the table and survives a reverse seek", () => {
  const bowl = film.props.bowl, shot = { story: "She sets three matching bowls of soup down." };
  assert.equal(countOnSurface({}, shot, bowl), 3);
  assert.equal(countOnSurface({ copies: 1 }, shot, bowl), 1);
  assert.equal(countOnSurface({ copies: 3 }, shot, film.props.page), 1);
  const top = { w: 1.66, d: .97, x: 3, z: -2, y: .81, yaw: Math.PI / 2 };
  const extent = { x: .33, y: .16, z: .33 };
  assert.equal(layoutGroup({ ...top, w: .63 }, extent, 5), undefined);
  for (let n = 1; n <= 6; n++) {
    const spots = layoutGroup(top, extent, n);
    assert.equal(spots.length, n);
    spots.forEach((p, i) => {
      assert.ok(Math.abs(p.x - top.x) < (top.d - extent.x) / 2);
      assert.ok(Math.abs(p.z - top.z) < (top.w - extent.z) / 2);
      assert.ok(spots.slice(i + 1).every((s) => Math.hypot(p.x - s.x, p.z - s.z) > extent.x));
    });
  }
  const g = new Group(), it = { inner: new Group(), extent, low: 0 };
  const spot = placeGroup(g, it, { kit: "cup" }, { copies: 3 }, shot, top, [], 1.5);
  assert.equal(g.children.length, 2);
  const group = groupAt(it, 2);
  assert.equal(group.rest.length, 2);
  assert.ok(!group.rest.includes(spot));
  group.end = 5;
  for (const t of [0, 2, 6, 4, 1.4]) {
    group.pose(t);
    assert.ok(g.children.every((child) => child.visible === !!groupAt(it, t)));
  }
});
test("a crossing gives way to an insert when the carried sheet catches fire", () => {
  const s = { start: 0, end: 5, at: { start: 0, stove: 1.71, drop: 3.31 },
    story: "Jo feeds the paper into the stove and it turns to ash.",
    acts: [{ who: "jo", do: "throw", on: "drop", what: "page" }] };
  const { events, fires } = practicalCues({ ...film, cast: {} }, [s]);
  assert.ok(fires.has(s.acts[0]));
  assert.equal(events[0].time, 1.71);
  assert.ok(controls([s], events)("page", 3).burn > .77);
  const v = { size: "two", s, from: 0, move: "track", of: ["jo", "kim"] };
  const detail = { s, size: "insert", of: ["jo", "page"], from: 1.25 };
  const head = (id, t) => id === "jo" ? [2 * t - 1, 1.6, 0] : [0, 1.3, 0];
  s.keepViews = true;
  coverCrossing(v, detail, head);
  near(detail.from, 1.25);
  delete s.keepViews;
  coverCrossing(v, detail, head);
  near(detail.from, .77);
});

test("a ball rolls and spins in tray space, reverses, sinks and can be scrubbed backwards", () => {
  const film = { props: { bead: { kit: "gem" }, dish: { kit: "plate" } } };
  const views = [{ of: ["dish", "bead"], size: "insert" }];
  const shots = [
    { views, story: "A bead rolls all the way across.", start: 0, end: 2, at: { rolls: .4 } },
    { views, story: "It rolls back to the middle. It sinks.", start: 2, end: 5,
      at: { rolls: 2.1, stops: 2.8, sinks: 3.6 } },
  ];
  const keys = rollCues(film, shots), value = controls(shots, keys);
  const stub = () => ({ root: new Group(), inner: new Group(), st: [{ t: 0, type: "at" }] });
  const bead = { ...stub(), id: "bead", radius: .053 };
  const dish = { ...stub(), id: "dish", dish: true, fill: true };
  dish.root.rotation.y = Math.PI / 2;
  dish.root.position.set(1, 1.1, 2);
  const pose = onTrays(keys, { bead, dish }, value);
  pose(.4);
  near(bead.root.position.z, 2.12);
  pose(1.4);
  near(bead.root.position.z, 1.88);
  const spin = bead.root.quaternion.clone();
  const q = rollPose(.053, 1, true, value("bead", 1.4));
  near(-q.angle * .053, .12);
  pose(3);
  near(bead.root.position.z, 2);
  near(bead.root.position.y, 1.231);
  pose(4.9);
  assert.equal(bead.root.visible, false);
  pose(1.4);
  near(bead.root.quaternion.angleTo(spin), 0);
  near(bead.root.position.z, 1.88);
  assert.ok(bead.root.visible);
  const issues = [];
  shots[0].effects = lifeEffects([{ what: "bead", on: "rolls", surface: "dish", roll: .35 }],
    film, new Set(["rolls"]), issues);
  assert.deepEqual(issues, []);
  const written = rollCues(film, shots);
  assert.equal(written.length, 1);
  assert.equal(written[0].roll, .35);
  lifeEffects([{ what: "bead", on: "rolls", surface: "bead", sink: 1 }], film, new Set(["rolls"]), issues);
  assert.match(issues.join(" "), /set surface to a plate/);
});

test("the underside of a desk carries the page with the writing facing down", () => {
  const top = { x: .9, z: 1.6, y: .83, w: 1.2, d: .83, yaw: 1.23 };
  const mount = underside({ side: -.27, top }, { extent: { x: .3, y: .36 } }, { left: true, t: 0 }, Infinity);
  const page = new Group();
  positionPage(mount, 2, page.position, page.quaternion);
  near(page.position.y, top.y - .107);
  near(new Vector3(0, 0, 1).applyQuaternion(page.quaternion).y, -1);
  assert.ok(mount.grip.y < page.position.y);
});
test("a tilted liquid fits its vessel, spills on cue and stays level after a stop", () => {
  const lines = [
    { story: "The soup stands higher on the screen-left side. It slips over. He taps without missing a beat.",
      start: 0, end: 4, at: { start: 0, slips: 1.4 } },
    { story: "The last ripple on the soup dies. It is perfectly flat.", start: 4, end: 9, at: { start: 4, level: 5 } },
  ];
  const moments = liquidCues(film, lines);
  const control = controls(lines, moments);
  assert.ok(control("bowl", 1.9).spill > .45);
  assert.equal(control("bowl", 1).spill, undefined);
  const a = broth(.8, control("bowl", .8));
  assert.ok(a(-1, 0)[1] > a(1, 0)[1] + .045);
  const b = broth(7, control("bowl", 7));
  near(b(-1, 0)[1], b(1, 0)[1]);
  for (const t of [.8, 1.5, 2.7, 4.5, 7]) {
    const sample = broth(t, control("bowl", t));
    for (let i = 0; i < 32; i++) {
      const [x, y, z] = sample(Math.sin(i), Math.cos(i));
      assert.ok(Math.hypot(x, z) <= .132 + .5 * y);
      assert.ok(y > -.027 && y < .073);
    }
  }
  const safe = { ...lines[0], story: "The soup never spills over." };
  assert.deepEqual(liquidCues(film, [safe]), []);
  const issues = [];
  lines[0].effects = lifeEffects([{ what: "bowl", on: "start", slope: 1.4, spill: 0 }], film, new Set(["start"]), issues);
  assert.deepEqual(issues, []);
  assert.deepEqual(liquidCues(film, lines), []);
  assert.equal(controls(lines)("bowl", 7).slope, 1);
  lifeEffects([{ what: "page", on: "start", slope: 1 }], film, new Set(["start"]), issues);
  assert.match(issues[0], /bowl/);
});

test("the liquid keeps its bearing through a half-turn and seeks without memory", () => {
  const root = new Group(), p = new Group();
  root.add(p);
  const animate = soupBowl(p, film.props.bowl, []);
  const surface = p.children.flatMap((g) => g.children).find((o) => o.userData.noInk);
  const frame = (t, angle) => {
    root.rotation.y = angle;
    animate(0, t, { slope: -.9, spill: t / 2 });
    surface.updateWorldMatrix(true, false);
    const matrix = surface.matrixWorld.elements;
    near(matrix[0], 1);
    near(matrix[8], 0);
    return new Float32Array(surface.geometry.attributes.position.array);
  };
  const first = frame(.85, .614);
  frame(1.62, Math.PI);
  frame(.4, -.4);
  assert.deepEqual(frame(.85, .614), first);
  releaseDrawing(root);
});

test("two hands turn a seated diner's bowl without losing tabletop contact", () => {
  const top = { x: 0, y: .8, z: 0, w: 1.6, d: .86, yaw: Math.PI / 2 };
  const dish = { bowl: true, low: .05, extent: { x: .34 } };
  const person = { x: 0, z: 1.03 };
  const shot = { story: "The bowl sits flat. She turns her bowl.", at: { turn: 1, around: 1.7 } };
  const served = tableService({ tops: { top } }, person, dish, shot);
  near(served.x, 0);
  near(served.y, .8);
  assert.ok(served.z < .8 && served.z > .5);
  near(served.yaw(.1), 0);
  near(served.yaw(2.3), Math.PI);
  const a = turnBowl({ ...person }, served, dish, 1.31, false);
  assert.ok(a.L.w[0] > 0 && a.R.w[0] < 0);
  near((a.R.w[2] + a.L.w[2]) * .5, served.z);
  assert.equal(turnBowl({ ...person }, served, dish, 1.31, true).L, undefined);
  assert.equal(tableService({ tops: { top } }, { x: 3, z: 0 }, dish, shot), undefined);
});

test("a thrown sheet follows its arc to the actual table surface and lies on its mark", () => {
  const blanket = { kit: "blanket", scale: 1.25 };
  assert.equal(fabricCut("linen", blanket, [{ story: "A long bundle wrapped in linen" }]), "bundle");
  assert.equal(fabricCut("sheet", blanket, []), "sheet");
  assert.equal(fabricCut("towels", blanket, []), "stack");
  assert.equal(fabricCut("cloth", { ...blanket, scale: .65 }, []), "rag");
  const top = { x: 1.1, z: 0, y: .81, yaw: 1.2 }, item = { st: [], by: "kim" };
  spreadOver(item, "kim", top, 1, .8);
  const [arc, rest] = item.st;
  const place = { x: 0, y: 0, z: 1.1, yaw: 0 }, actor = { headY: 1.55, size: .85 };
  const at = (t) => drapeAt(arc, t, place, actor);
  assert.ok(at(1.4)[0].y > at(1)[0].y);
  near(at(1.8)[0].distanceTo(drapeAt(rest, 10)[0]), 0);
  near(at(1.8)[1].angleTo(drapeAt(rest, 10)[1]), 0);
  assert.equal(item.where.y, top.y);
  assert.equal(item.by, null);
  assert.equal(stringKind("silverhair", { kit: "rope", scale: .7 }), "strand");
  assert.equal(stringKind("wristtie", { kit: "rope", scale: .7 }), "cord");
});

test("hardware gets two free hands without ever putting a loose page on a face", () => {
  const sheet = { document: true, st: [{ type: "hand", who: "kim" }], by: "kim" };
  const items = { note: sheet, wheel: { mounted: true } };
  const shot = { story: "He clamps the paper between his teeth to free both hands.",
    at: { teeth: 1, spin: 2 }, start: 0, cast: [{ who: "kim", holds: "note" }],
    acts: [{ on: "spin", do: "use", what: "wheel", who: "kim" }] };
  const [put] = freeHands(shot, items);
  assert.equal(put.after, 1);
  assert.equal(put.to, put.who);
  const actor = { id: "kim", torso: new Group(), hold: [] };
  stow(sheet, actor, 1, put.collar);
  assert.equal(sheet.pocket, "kim");
  assert.equal(actor.hold[0].what, null);
  assert.equal(sheet.by, null);
  const anchor = () => pocketPosition(actor, sheet.st.at(-1))[0];
  assert.ok(anchor().y < .55);
  actor.torso.position.x = 1;
  near(anchor().x, .908);
  shot.acts.push({ on: "teeth", do: "give", what: "note", who: "kim" });
  assert.deepEqual(freeHands(shot, items), []);
});

test("a bedside exchange matches palms on both sides of a rotated bed and the editor keeps the insert", () => {
  const bed = { x: .71, z: -.63, y: .48, yaw: .75 };
  const visitor = { id: "kim" }, patient = { id: "jo" };
  const nearBed = bedside(bed, (x) => x > bed.x);
  exchangeAtBed(patient, visitor, bed, nearBed, 2, { who: "jo" }, { who: "kim", left: true });
  const grantee = bedsidePose(visitor, { ...nearBed, crouch: 1.4 }, 2, false);
  const giver = bedsidePose(patient, {}, 2, true);
  near(grantee.L.w[0], giver.R.w[0]);
  near(grantee.L.w[2], giver.R.w[2]);
  near(giver.R.w[1] - grantee.L.w[1], .07);
  assert.ok(grantee.L.w[1] > bed.y + .65);
  assert.ok(grantee.crouch < 1);
  const origin = { x: 0, z: 0, yaw: 0, R: { w: [0, .7, .8] } };
  const q = localReach(origin, 1, .45, 1);
  near(q.R.w[1], .2);
  near(q.R.w[2], .25);
  const s = { at: { key: .84 }, acts: [{ do: "take", what: "key", on: "key", after: .25 }] };
  const views = [{ s, size: "two", of: ["kim", "jo"], from: 0 },
    { s, size: "insert", of: ["key"], from: .79 }, { s, size: "close", of: ["jo"], from: 2.43 }];
  assert.ok(editViews(views, 4.93).includes(views[1]));
});

test("two actors fit below a surface, the cut on standing up survives editing", () => {
  const cast = ["kim", "jo"].map((who) => ({ who, at: "table", pose: "lie" }));
  const top = { x: 0, z: 0, d: .98, yaw: -.23, y: .86 };
  const shot = { story: "Both lie under the table.", cast };
  const mark = (c) => underTable(shot, c, top, { headR: .22, headY: 1.58 });
  const [a, b] = cast.map(mark);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .5);
  const views = [{ size: "two", of: ["kim", "jo"], from: 0 }, { size: "full", rise: true, of: ["kim"], from: 1 }];
  assert.equal(editViews(views, 1.52).length, 2);
  top.y = .45;
  assert.equal(mark(cast[0]), undefined);
});

test("a bright unobstructed pane admits a moving model without a shadow on the painted sky", () => {
  const bytes = new Uint8ClampedArray(96 * 54 * 4);
  assert.equal(openField(bytes, 96, 54), undefined);
  for (let y = 6; y < 37; y++) for (let x = 17; x < 85; x++) {
    if (x === 63 || x === 64) continue;
    bytes.fill(239, (96 * y + x) * 4, (96 * y + x + 1) * 4);
    bytes[(96 * y + x) * 4 + 3] = 255;
  }
  const field = openField(bytes, 96, 54);
  assert.ok(field.cx < .6 && field.w > .4 && field.h > .5);
  const place = { size: [8, 3, 5], window: { x: 1, y: 1.7, w: 3, h: 1.7 } };
  const inner = new Group(), root = new Group();
  const mesh = new Mesh(new BoxGeometry(1, 1, .35), new MeshBasicMaterial());
  mesh.castShadow = true;
  root.add(inner);
  inner.add(mesh);
  const item = { id: "ship", st: [], inner, root, anim() {} };
  const shot = { start: 0, end: 4, story: "Through the window, a ship comes into view.",
    effects: [{ what: "ship", on: "arrives" }], at: { arrives: 1.5 } };
  assert.ok(inWindow(place, item, "behind desk", shot, () => ({})));
  item.mounted(3.5);
  const end = root.position.clone();
  item.mounted(0);
  assert.equal(root.visible, false);
  item.mounted(3.5);
  assert.ok(root.visible && !mesh.castShadow && end.equals(root.position));
  releaseDrawing(root);
});

test("a rotating rail model carries a separate moving carriage until the change", () => {
  const rig = { model: "A locomotive diorama on a circular track.",
    joints: { drive: { channel: "work", origin: [0, 0, 0], turn: [0, 180, 0] },
      cart: { channel: "change", origin: [0, .4, 1], shift: [0, -.3, 0] },
      switch: { channel: "change", origin: [0, 0, 0], shift: [.1, 0, 0] } },
    parts: [{ shape: "cylinder", at: [0, -.14, 0], size: [1.5, .44] },
      { shape: "box", at: [0, .3, 1], size: [.55, .28, .245], joint: "drive" },
      ...[-.16, .16].map((x) => ({ shape: "ring", at: [x, .18, 1], size: [.088, .016], joint: "drive", motion: "spin" })),
      { shape: "ring", at: [.2, .2, 1], size: [.088, .016], joint: "cart" }] };
  const rail = railRig(rig);
  assert.ok(rail.wheelTurns > 5);
  assert.deepEqual([...rail.coupled], ["cart"]);
  near(baseLevel(rig), .08);
  const root = new Group(), inner = new Group();
  root.add(inner);
  inner.add(new Mesh(new BoxGeometry(2, .4, 1.8), new MeshBasicMaterial()));
  const car = { root, inner, anim: Object.assign(() => {}, { ground: .15 }) };
  const location = platformOf({ props: [{ what: "car", at: "center", platform: 2 }] },
    { spots: { center: { x: 0, z: 0 } } }, { car }, () => ({}));
  location.pose(.05);
  const start = root.position.clone();
  location.pose(1.07);
  near(start.distanceTo(root.position), 0);
  near(root.rotation.z, 0);
  assert.ok(inner.getWorldPosition(new Vector3()).y < 0);
  releaseDrawing(root);
});

test("an accelerating support drives a pendulum and the cloth pins never move", () => {
  const at = (t) => new Vector3(.44 * Math.sin(3.4 * t), 2, .1);
  const swing = swingPath(at, 1, 4, .29, 0, 0);
  const early = swing(1.57);
  assert.ok(Math.abs(early) > .025);
  assert.notEqual(swing(3.973), early);
  assert.equal(swing(1.57), early);
  const left = peggedCloth(-1, 0, 1, 1);
  for (let t = 0; t < 4; t += 1 / 24) {
    assert.equal(peggedCloth(-1, 0, t, 1).distanceTo(left), 0);
    near(peggedCloth(1, 0, t, 1).x, .435);
    near(peggedCloth(1, 0, t, 1).z, 0);
  }
  assert.ok(peggedCloth(.3, 1, 1, 1).distanceTo(peggedCloth(.3, 1, 1.6, 1)) > .2);
});

test("suspended props follow the correct arm and leave ordinary table settings alone", () => {
  const rotor = { parts: [
    { shape: "box", at: [0, 1, 0], size: [1.5, .09, .1], joint: "axle" },
    { shape: "bar", at: [0, .25, 0], end: [0, 1.35, 0], joint: "axle" },
  ], joints: { axle: { channel: "work", turn: [0, 0, 360], origin: [0, 1, 0] } } };
  const world = { cast: { mary: {} }, props: { wheel: rotor, pail: { kit: "bucket" }, cloth: { kit: "blanket" } } };
  const p = { what: "pail", at: "wheel" }, s = { story: "A bucket hangs from the short arm." };
  assert.equal(suspension(p, s, world), "axle");
  assert.equal(suspension({ ...p, at: "mary" }, s, world), undefined);
  assert.equal(suspension(p, { story: "A pot on the ground." }, world), undefined);
  assert.equal(suspension({ what: "cloth", at: "fence" }, { story: "Sheets pegged to a line." }, world), "line");
  assert.ok(anchorPoint(rotor, "axle", true).y > 1.25);
  assert.ok(anchorPoint(rotor, "axle", false).distanceTo(new Vector3(0, 1, 0)) > .7);
});

test("a model stops on its recorded word, rocks on its axles and leaves a branching fault at ground level", () => {
  const marks = [{ story: "The wheels lock.", at: { rolls: 0, locks: 3 },
    effects: [{ what: "tram", on: "rolls", work: .8, duration: 2 },
      { what: "tram", on: "locks", work: 1, duration: .3 }] }];
  const elapsed = brakeTimes(marks);
  assert.equal(elapsed("tram", .25), undefined);
  assert.equal(elapsed("tram", 4.5), undefined);
  near(controls(marks)("tram", 3.383).braking, .2);
  const train = new Group(), body = new Group();
  const pose = brakeRig(train, [{ at: [0, .1, 1], size: [.1] }], [body]);
  pose(undefined);
  assert.ok(train.children[0].children.every((p) => p.userData.off));
  pose(.2);
  const angle = body.rotation.z;
  assert.ok(angle < 0);
  assert.ok(train.children[0].children.some((p) => p.visible));
  pose(1.2);
  near(body.rotation.z, 0);
  pose(.2);
  near(body.rotation.z, angle);
  const part = { shape: "bar", joint: "fracture", at: [-.1, .19, 1.04], end: [.3, .19, .62],
    size: [.014], color: "#413127" };
  const spec = { parts: [part], joints: { fracture: { channel: "change", window: [.1, .4] } } };
  const deck = new Group();
  const crack = fractureRig(deck, spec, .21, new Map([[part, new Group()]]));
  const visible = () => deck.children.filter((p) => p.visible).length;
  crack.pose(.2);
  const middle = visible();
  assert.ok(middle > 0 && middle < deck.children.length);
  near(crack.center().y, .213);
  crack.pose(.95);
  assert.ok(visible() > middle);
  crack.pose(.2);
  assert.equal(visible(), middle);
  crack.pose(0);
  assert.equal(visible(), 0);
});

test("the edit holds on the carried object during a crossing and drops duplicate angles during a pause", () => {
  const s = { acts: [{ who: "jo", do: "go" }, { who: "kim", do: "go" }] };
  const moving = { s, from: 0, of: ["jo", "kim", "letter"], size: "two", move: "track" };
  const prop = { s, from: 1.14, of: ["letter"], size: "insert", move: "push", light: "day" };
  const detail = { ...prop, from: 2.2, light: "night" };
  const reaction = { s, from: 3.09, of: ["jo"], size: "close" };
  const angles = editViews([moving, prop, detail, reaction], 4.1);
  assert.equal(angles[1], prop);
  const pause = { acts: [], score: "quiet" };
  const options = [0, 1.92].map((from) => ({ s: pause, from, of: ["jo"], size: "medium" }));
  assert.equal(editViews(options, 3.99).length, 1);
  assert.equal(editViews(options, 3.99, true).length, 2);
});
