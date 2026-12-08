import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  artworkCheckpoint,
  checkShot,
  checkNewArtwork,
  planArtwork,
  qualifyGenerated,
  readChecks,
  reviewedFrames
} from "../server/artwork-review.js";
import { evidenceFrames } from "../server/pipeline/artwork.js";
import { parseAnimeBoard } from "../server/board/anime.js";
import { parseGymBoard } from "../server/board/chalkgym.js";
import { phaseMotion, returnToStart } from "../src/chalkgym/timeline.ts";
import { stillNotes } from "../server/notes.js";

// Any published Gym movement works here; the lateral raise was retired for colored cut-out fringes.
const lift = "asset:chalk-push-up",
  curl = "asset:standing-dumbbell-curl";
const catalog = {
  [lift]: { clear: true, marks: [] },
  [curl]: { clear: true, marks: [] },
  "pose:point": { clear: true, marks: [], regions: ["arm"] },
  "pose:pushup": { clear: true, marks: [], regions: ["thigh"] }
};
const quote = "Raise both dumbbells out to the sides.";
const picture = new URL("../public/anime/mira/host.webp", import.meta.url).pathname;
test("a continuous Gym demonstration moves into each hold and counts on the return frame", () => {
  const params = {theme:"chalkgym", text:"Start here.\n\nLift halfway.\n\nLower and finish."};
  const scenes = ["start","middle","start"].map((phase,i) => ({
    view:"rack", title:"Pause", exercise:"new-lift", phase, reps: i===2 ? [1,1] : [0,0]
  }));
  const assets = [{id:"new-lift", description:"Lift the dumbbells out to the sides."}];
  const {shots} = parseGymBoard(JSON.stringify({assets,scenes}), params, []);
  assert.deepEqual(shots.map(s=>s.fromPhase), [undefined,"start","middle"]);
  assert.ok(shots.every(s=>s.rackVisible===false));
  assert.deepEqual(shots[2].reps,[0,1]);
  assert.deepEqual(phaseMotion("middle","start",.499,.5,true,3), {depth:.5,completed:0});
  assert.deepEqual(phaseMotion("middle","start",.5,.5,true,3), {depth:0,completed:1});
  assert.deepEqual(phaseMotion("start","middle",.8,.5,false,3), {depth:.5,completed:0});
});
test("a verified hold can stay still while an unintended freeze in a different passage is flagged", () => {
  const fc = {motion:Array.from({length:24}, (_,i) => [i/2,0])};
  assert.deepEqual(stillNotes(fc,"chalkgym","",[{start:0,end:12}]),[]);
  const warnings = stillNotes(fc,"chalkgym","",[{start:0,end:6}]);
  assert.equal(warnings.length,1);
  assert.match(warnings[0],/0:06–0:12/);
});
const plan = {
  quote,
  need: "A neutral standing lateral raise",
  marks: [],
  requiredMarks: [],
  newArt: false,
  allowed: [lift]
};
const gym = { view: "rack", exercise: lift.slice(6) };
const cache = (t) => {
  const old = process.env.STUDIO_ARTWORK_CACHE,
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "rp-art-matching-"));
  process.env.STUDIO_ARTWORK_CACHE = folder;
  t.after(() => {
    fs.rmSync(folder, { recursive: true, force: true });
    if (old === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = old;
  });
  return folder;
};
test("a valid ID, approved variant or generic arm region cannot override shot eligibility", () => {
  assert.deepEqual(checkShot("chalkgym", gym, plan, catalog), [lift]);
  assert.throws(() => checkNewArtwork("chalkgym", gym, new Set([lift]), plan), /Reuse a verified candidate/);
  assert.doesNotThrow(() => checkNewArtwork("chalkgym", gym, new Set([lift]), { ...plan, newArt: true }));
  assert.throws(() => checkShot("chalkgym", { ...gym, exercise: curl.slice(6) }, plan, catalog), /Ineligible/);
  assert.throws(
    () => checkShot("chalkgym", gym, plan, { ...catalog, [lift]: { clear: true, marks: ["thigh"] } }),
    /Unrelated/
  );
  assert.throws(() => checkShot("chalkgym", { ...gym, effect: "anatomy" }, plan, catalog), /cannot draw/);
  const shoulder = { ...plan, allowed: ["pose:point"], marks: ["side-delt"], requiredMarks: ["side-delt"] };
  assert.throws(() => checkShot("anime", { pose: "point", highlight: "arm" }, shoulder, catalog), /Unrelated/);
  assert.throws(() => checkShot("anime", { pose: "point" }, shoulder, catalog), /Missing required/);
  assert.throws(
    () =>
      checkShot(
        "anime",
        { pose: "pushup", highlight: "thigh" },
        { ...plan, quote: "An echo returns", allowed: ["pose:point"] },
        catalog
      ),
    /Ineligible/
  );
});
test("same-ID conflicts and invisible overlay requests are caught by both parsers", () => {
  const params = { theme: "chalkgym", text: quote },
    g = { ...gym, title: "Raise" };
  assert.throws(
    () =>
      parseGymBoard(
        JSON.stringify({ scenes: [g], assets: [{ id: g.exercise, description: "Squat" }] }),
        params,
        []
      ),
    /Existing exercise ID/
  );
  assert.throws(
    () => parseGymBoard(JSON.stringify({ scenes: [{ ...g, effect: "anatomy" }] }), params, []),
    /teaching illustration/
  );
  const a = { pose: "movement", asset: "hands-on-hip-hinge", heading: "Echo" };
  assert.throws(
    () =>
      parseAnimeBoard(
        JSON.stringify({ scenes: [a], assets: [{ id: a.asset, kind: "illustration", description: "Canyon" }] }),
        { theme: "anime", text: "Echo." },
        []
      ),
    /Existing asset ID/
  );
  assert.throws(
    () =>
      parseAnimeBoard(
        JSON.stringify({ scenes: [{ ...a, highlight: "arm" }] }),
        { theme: "anime", text: "Hinge." },
        []
      ),
    /Scene 1: highlight works on the built-in poses only/
  );
});
test("topic, negation, exact spoken evidence and actual catalog versions scope a cached decision", async (t) => {
  cache(t);
  let calls = 0;
  const review = async (_, data) => {
    calls++;
    assert.equal(data.lines[0], quote);
    return { passages: [plan] };
  };
  const opts = { theme: "chalkgym", artTopic: "Lateral raise without muscle highlights" };
  for (let i = 0; i < 2; i++) await planArtwork(opts, [quote], catalog, [], {}, review);
  assert.equal(calls, 1);
  await planArtwork({ ...opts, artTopic: "Compare two lifts" }, [quote], catalog, [], {}, review);
  await planArtwork(
    opts,
    [quote],
    { ...catalog, [lift]: { ...catalog[lift], hash: "new bytes" } },
    [],
    {},
    review
  );
  assert.equal(calls, 3);
  await assert.rejects(
    planArtwork(opts, ["Keep the elbow soft"], catalog, [], {}, async () => ({ passages: [plan] })),
    /spoken evidence/
  );
});
test("a built-in pose can cover a passage but cannot be a new drawing's reference file", async (t) => {
  cache(t);
  const standing = { ...plan, allowed: ["pose:point"], references: [] };
  let calls = 0;
  const plans = await planArtwork({ theme: "anime" }, [quote, quote], catalog, [], {}, async prompt => {
    calls++;
    if (calls === 1) return { passages: [standing, { ...standing, references: ["pose:point"] }] };
    assert.match(prompt, /"passage":2,"key":"pose:point"/);
    return { passages: [standing, standing] };
  });
  assert.equal(calls, 2);
  assert.deepEqual(plans[1].allowed, ["pose:point"]);
  assert.deepEqual(plans[1].references, []);
});
test("uncertain, incomplete and incompatible generation verdicts cannot qualify a placement", async (t) => {
  cache(t);
  const candidate = [{ file: picture, text: quote, shotIndex: 0, plan: { ...plan, marks: ["side-delt"], requiredMarks: ["side-delt"] } }];
  const reply = (verdict, marks) => async () => ({
    checks: [{ index: 0, verdict, marks, reason: "Observed region" }]
  });
  for (const [v, m] of [
    ["uncertain", ["side-delt"]],
    ["pass", ["thigh"]],
    ["pass", []]
  ])
    await assert.rejects(qualifyGenerated(candidate, {}, reply(v, m)), /needs repair/);
  assert.equal((await qualifyGenerated(candidate, {}, reply("pass", ["side-delt"])))[0].verdict, "pass");
  candidate[0].text += " Again.";
  assert.equal((await qualifyGenerated(candidate, {}, reply("pass", ["lateral-deltoid"])))[0].verdict, "pass");
  assert.throws(() => readChecks({ checks: [] }, 1), /Incomplete/);
});
test("Anime strip reviews follow the renderer's pose order and sample a short action's middle pose", async t => {
  cache(t);
  const placements = ["down", "up"].map(playback => ({
    file: picture, text: quote, key: lift, shot: {pose:"movement", playback}, plan, observed:catalog[lift]
  }));
  await qualifyGenerated(placements, {}, async (_, rows) => {
    assert.match(rows[0].playbackOrder, /first, middle, last/);
    assert.match(rows[1].playbackOrder, /last, middle, first/);
    return {checks:rows.map(({index}) => ({index,verdict:"pass",marks:[],reason:"Visible in order."}))};
  });
  const seg = {start:28.88, end:37.44, text:"Reach back down.", words:[
    {w:"Reach",start:29.2,end:29.4}, {w:"back",start:29.6,end:29.9}, {w:"down.",start:30.28,end:30.5}
  ]};
  for (const playback of ["down", "up"]) {
    const frames = evidenceFrames(seg,{pose:"movement",playback,motionOn:"Reach",motionEnd:"down"},30,1200);
    assert.ok(frames.includes(Math.round((29.2+30.28)/2*30)));
  }
});

test("reviews of generated artwork keep their place among shots that reused library artwork", async (t) => {
  cache(t);
  const placements = [1, 5].map((shotIndex) => ({
    shotIndex, file: picture, text: quote, key: lift, shot: gym, plan, observed: catalog[lift]
  }));
  let calls = 0;
  const checks = await qualifyGenerated(placements, {}, async (_, inputs, task, images) => {
    assert.equal(images.length, 2);
    assert.ok(images.every(file => fs.readFileSync(file).subarray(1, 4).toString() === "PNG"));
    assert.ok(inputs.every(p => p.text === quote));
    assert.deepEqual(inputs.map((p) => p.index), [0, 1]);
    assert.ok(inputs.every((p) => !Object.hasOwn(p, "shotIndex")));
    const rows = inputs.map(({index}) => ({index, verdict: "pass", marks: [], reason: "Visible neutral lateral raise"}));
    return {checks: ++calls === 1 ? rows.slice(1) : rows.reverse()};
  });
  assert.equal(calls, 2);
  assert.deepEqual(checks.map((p) => p.index), [0, 1]);
  assert.throws(() => readChecks({checks: [checks[0], checks[0]]}, 2), /Incomplete/);
});
test("encoded evidence stays inside the passage and a cache hit requires the same pixels and timing", async (t) => {
  const dir = cache(t),
    file = path.join(dir, "sheet");
  fs.writeFileSync(file, "picture A");
  const times = evidenceFrames(
    { start: 0.5, end: 3, words: [{ w: "hold", start: 1.2 }] },
    { cue: "hold" },
    30,
    100
  );
  assert.ok(times.includes(41));
  assert.ok(times.every((f) => f >= 15 && f < 90));
  let calls = 0;
  const review = async () => {
    calls++;
    return { checks: [{ index: 0, verdict: "pass", reason: "The pictured athlete holds the midpoint." }] };
  };
  const check = (t) => reviewedFrames("review", "Gym", [{ need: "hold" }], [file], [{ t }], {}, review);
  await check(2);
  await check(2);
  assert.equal(calls, 1);
  fs.writeFileSync(file, "picture B");
  await check(2);
  await check(3);
  assert.equal(calls, 3);
});
test("Gym diagrams and Anime sequences keep their asset kinds and distinct draft designs", async () => {
  const { scopeDraftRequests } = await import("../server/anime-moves.js");
  const asset = {
    id: "test-canyon-path",
    kind: "sequence",
    description: "Listener left, wall right, pulse travels to the wall and reflects."
  };
  const board = {
    scenes: [{ pose: "movement", asset: asset.id, playback: "down", heading: "Reflection" }],
    assets: [asset]
  };
  const drafts = { [asset.id]: { kind: "sequence", description: "An earlier unrelated sequence." } };
  const scoped = scopeDraftRequests(JSON.stringify(board), drafts, "anime");
  assert.equal(scoped, scopeDraftRequests(JSON.stringify(board), drafts, "anime"));
  const a = parseAnimeBoard(scoped, { theme: "anime", text: "The sound returns." }, []);
  assert.notEqual(a.assets[0].id, asset.id);
  assert.equal(a.shots[0].asset, a.assets[0].id);
  assert.equal(a.assets[0].kind, "sequence");
  const shape = { view: "illustration", exercise: asset.id, title: "Gravity" };
  const g = (shot) =>
    parseGymBoard(
      JSON.stringify({ scenes: [shot], assets: [asset] }),
      { theme: "chalkgym", text: "Gravity pulls down." },
      []
    );
  assert.equal(g(shape).shots[0].view, "illustration");
  assert.throws(() => g({ ...shape, view: "rack" }), /illustration shot/);
});

test("a replacement file under the same asset ID needs a new pixel observation", async t => {
  const dir = cache(t);
  const { PUBLIC } = await import("../server/config.js");
  const { observeArtwork } = await import("../server/artwork-review.js");
  const file = path.join(dir, "same-id.webp");
  const item = { id: "test-athlete", file };
  let calls = 0;
  const review = async (_, data, __, images) => {
    assert.equal(data.count, 1);
    assert.equal(images.length, 1);
    assert.ok(fs.statSync(images[0]).size > 0);
    calls++;
    return { images: [{ visible: "Fixture athlete", clear: true, marks: calls === 1 ? ["thigh"] : [] }] };
  };
  fs.copyFileSync(path.join(PUBLIC,"chalkgym","coach.webp"),file);
  const [first] = await observeArtwork([item],{},review);
  const [same] = await observeArtwork([item],{},review);
  assert.equal(same.hash,first.hash);
  assert.equal(calls,1);
  fs.copyFileSync(path.join(PUBLIC,"chalkgym","coach-neutral.webp"),file);
  const [newArt] = await observeArtwork([item],{},review);
  assert.notEqual(newArt.hash,first.hash);
  assert.deepEqual(newArt.observation.marks,[]);
  assert.equal(calls,2);
});

test("a repair replaces only failed passages and splits a shared asset when one use failed", async () => {
  const { mergeShotRepairs } = await import("../server/board/artwork-repair.js");
  const board = { scenes: [{asset:"rack"}, {asset:"rack"}, {asset:"mira"}], assets:[{id:"rack",description:"Rack and weights."}] };
  const issues = [{index:1, reason:"Handle hidden"}];
  const patch = {replacements:[{index:1,scene:{asset:"closer"}}],assets:[{id:"closer",description:"Handle visible."}]};
  const result = mergeShotRepairs(board,patch,issues,"anime");
  assert.equal(result.scenes[0],board.scenes[0]);
  assert.equal(result.scenes[2],board.scenes[2]);
  assert.deepEqual(result.scenes[1],{asset:"closer"});
  assert.deepEqual(result.assets.map(a=>a.id),["rack","closer"]);
  for (const replacements of [[],[...patch.replacements,...patch.replacements],[{index:0,scene:{}}]])
    assert.throws(()=>mergeShotRepairs(board,{...patch,replacements},issues,"anime"));
  assert.throws(() => mergeShotRepairs(board, patch, [...issues, {index:2}], "anime"), /Missing zero-based indices: 2/);
  // An unused request is dropped, and a revised design that kept a requested ID gets its own ID in the replaced shot.
  const unused = mergeShotRepairs(board, {...patch, assets:[...patch.assets, {id:"spare", description:"Not used."}]}, issues, "anime");
  assert.deepEqual(unused.assets.map(a=>a.id), ["rack","closer"]);
  const revised = mergeShotRepairs(board, {replacements:[{index:1,scene:{asset:"rack"}}], assets:[{id:"rack",description:"Rack, handle visible."}]}, issues, "anime");
  const fresh = revised.scenes[1].asset;
  assert.match(fresh, /^rack-[0-9a-f]{10}$/);
  assert.equal(revised.scenes[0].asset, "rack");
  assert.deepEqual(revised.assets, [{id:"rack",description:"Rack and weights."}, {id:fresh,description:"Rack, handle visible."}]);
  const only = mergeShotRepairs({scenes:[{exercise:"squat-a"}], assets:[{id:"squat-a",description:"Old."}]},
    {replacements:[{index:0,scene:{exercise:"squat-a"}}], assets:[{id:"squat-a",description:"New."}]}, [{index:0}], "chalkgym");
  assert.deepEqual(only.assets.map(a=>a.description), ["New."]);
  assert.equal(only.scenes[0].exercise, only.assets[0].id);
});

test("an Anime repair cuts incompatible camera links and preserves the surrounding shot sequence", async () => {
  const { mergeShotRepairs } = await import("../server/board/artwork-repair.js");
  const hold = {pose:"movement",asset:"wall-hold",playback:"start"};
  const linked = {...hold,continueShot:true};
  const board = {scenes:[hold,linked,linked,linked]};
  const patch = {replacements:[{index:1,scene:{...linked,asset:"wall-side-view"}}]};
  const result = mergeShotRepairs(board,patch,[{index:1}],"anime");
  assert.deepEqual(result.scenes,[hold,{...hold,asset:"wall-side-view"},hold,linked]);
  assert.equal(result.scenes[3],board.scenes[3]);
  assert.equal(board.scenes[2].continueShot,true);
  assert.equal(patch.replacements[0].scene.continueShot,true);
});

test("a failed candidate keeps passing pixel verdicts on retry, indexed by its original passage", async t => {
  cache(t);
  const items = [2,5].map(shotIndex=>({ shotIndex, file: picture, text: "Passage " + shotIndex, key: lift, shot: gym, plan, observed: catalog[lift] }));
  await assert.rejects(qualifyGenerated(items,{},async()=>({checks:[
    {index:0,verdict:"pass",marks:[],reason:"Clear start."},{index:1,verdict:"mismatch",marks:[],reason:"Handle hidden."}
  ]})),e=>e.issues.length===1 && e.issues[0].index===5);
  items[1].shot={...gym,phase:"end"};
  await qualifyGenerated(items,{},async(_,inputs,task,images)=>{
    assert.equal(inputs.length,1);assert.equal(images.length,1);assert.equal(inputs[0].text,"Passage 5");
    return {checks:[{index:0,verdict:"pass",marks:[],reason:"Visible in the held pose."}]};
  });
});

test("both style planners preserve a gap and its visual reference across a writer restart", async t => {
  cache(t);
  const text = "Now show the other side of the weight.";
  const source = "asset:front-of-weight";
  const library = { [source]: { clear:true, visible:"Front view only.", marks:[] } };
  for (const theme of ["chalkgym", "anime"]) {
    const params = { theme, artTopic:"Which side holds the weight?", animeCharacter:"mira" };
    const review = async (_, data) => {
      assert.equal(data.character, theme === "chalkgym" ? "coach" : "mira");
      assert.equal(data.topic, params.artTopic);
      assert.deepEqual(data.lines, [text]);
      return { passages:[{quote:"the other side", need:"Show the reverse face.", coverage:"Front view only.",
        gap:"Missing reverse view.", references:[source], cues:["the other side"], marks:[], requiredMarks:[], newArt:true, allowed:[]}] };
    };
    const plans = await planArtwork(params, [text], library, [], {}, review);
    assert.deepEqual(plans[0].references,[source]);
    assert.equal(plans[0].newArt,true);
    const inputs = [theme, text, params.artTopic];
    artworkCheckpoint("storyboards",inputs).save({plans, issues:[{index:0}]});
    assert.deepEqual(artworkCheckpoint("storyboards",inputs).read(),{plans, issues:[{index:0}]});
    assert.equal(artworkCheckpoint("storyboards",[...inputs,"different direction"]).read(),null);
  }
});

test("skipping a rejected approval preserves the same approval on another passage", async () => {
  const { selectBoard } = await import("../server/motion-lab/rules.js");
  const lines = ["Complete one full rep", "Complete one full rep"];
  const rule = {phrase:lines[0], shot:{view:"rack",title:"Approved"}, revision:"full"};
  const data = {scenes:[{view:"rack",title:"Fixed crop"},{view:"rack",title:"Placeholder"}]};
  const selected = selectBoard(data,lines,[rule],new Set([0]));
  assert.equal(data.scenes[0].title,"Fixed crop");
  assert.equal(data.scenes[1].title,"Approved");
  assert.deepEqual(selected,[undefined,rule]);
});

test("the evidence check samples a multiword cue with a repeated first word at its aligned time", () => {
  const seg = {text:"The handle meets the base.",start:0,end:2,words:[
    {w:"The",start:.1},{w:"handle",start:.3},{w:"meets",start:.65},{w:"the",start:1.1},{w:"base.",start:1.4}
  ]};
  const frames = evidenceFrames(seg,{},30,60,["the base"]);
  assert.ok([32,33,39].every(frame => frames.includes(frame)));
});

test("Gym can finish a counted movement from the prior hold with the same registered strip", () => {
  const shot = {view:"rack",title:"Finish the rep",exercise:"standing-dumbbell-curl",fromPhase:"middle",reps:[0,1]};
  const parse = row => parseGymBoard(JSON.stringify({scenes:[row]}), {theme:"chalkgym",text:"Finish the rep."}, []);
  assert.equal(parse(shot).shots[0].fromPhase,"middle");
  assert.throws(()=>parse({...shot,reps:[0,2]}),/one repetition/);
  assert.deepEqual(returnToStart(0,.8,3,"middle"),{depth:.5,completed:0});
  assert.deepEqual(returnToStart(.4,.8,3,"middle"),{depth:1,completed:0});
  assert.deepEqual(returnToStart(.799,.8,3,"middle"),{depth:.5,completed:0});
  assert.deepEqual(returnToStart(.8,.8,3,"middle"),{depth:0,completed:1});
});
test("a Gym storyboard keeps the studio scenes: no illustration opener and at most two illustration cards", () => {
  const params = {theme:"chalkgym", text:"One.\n\nTwo.\n\nThree.\n\nFour."};
  const assets = ["a","b","c"].map(id => ({id:`card-${id}`, kind:"illustration", description:"A teaching diagram."}));
  const card = (id) => ({view:"illustration", title:"Card", exercise:`card-${id}`});
  const log = {view:"log", title:"Log", values:[6,7,8], exercise:"chalk-push-up"};
  assert.throws(() => parseGymBoard(JSON.stringify({assets, scenes:[card("a"), log, log, log]}), params, []), /Open with a studio scene/);
  // A full reel keeps the coach lifting in at least two scenes, not only standing beside the board.
  const still = {view:"log", title:"Log", values:[6,7,8]};
  assert.throws(() => parseGymBoard(JSON.stringify({scenes:[still, still, still, log]}), params, []), /coach doing the exercise in at least 2 scenes \(found 1\)/);
  assert.doesNotThrow(() => parseGymBoard(JSON.stringify({scenes:[still, log, still, log]}), params, []));
  assert.throws(() => parseGymBoard(JSON.stringify({assets, scenes:[log, card("a"), card("b"), card("c")]}), params, []), /at most 2 illustration/);
  assert.doesNotThrow(() => parseGymBoard(JSON.stringify({assets:assets.slice(0,2), scenes:[log, card("a"), log, card("b")]}), params, []));
});

test("a long check reason is kept, an incomplete check is still refused, and overlong board text is named", async () => {
  const { readChecks } = await import("../server/artwork-review.js");
  const rows = readChecks({ checks: [{ index: 0, verdict: "mismatch", reason: "x".repeat(1500) }] }, 1);
  assert.equal(rows[0].reason.length, 1200);
  assert.throws(() => readChecks({ checks: [{ index: 0, verdict: "maybe", reason: "?" }] }, 1), /Incomplete/);
  const params = { theme: "chalkgym", text: "One." };
  assert.throws(() => parseGymBoard(JSON.stringify({ scenes: [{ view: "log", title: "T".repeat(400), values: [1] }] }), params, []),
    /Chalkboard text over \d+ characters \(400\): “TTTT/);
});

test("the artwork plan is made with the style's learned rules, and a new rule replaces a saved plan", async (t) => {
  cache(t);
  const old = process.env.STUDIO_LESSONS_DIR, folder = fs.mkdtempSync(path.join(os.tmpdir(), "rp-plan-lessons-"));
  process.env.STUDIO_LESSONS_DIR = folder;
  t.after(() => { fs.rmSync(folder, { recursive: true, force: true }); if (old === undefined) delete process.env.STUDIO_LESSONS_DIR; else process.env.STUDIO_LESSONS_DIR = old; });
  const seen = [];
  const review = async (prompt, data) => { seen.push([prompt, data.knownMistakes]); return { passages: [{ ...plan }] }; };
  const opts = { theme: "chalkgym", artTopic: "A rotating split" };
  await planArtwork(opts, [quote], catalog, [], {}, review);
  assert.equal(seen[0][1], undefined, "no rules yet");
  assert.match(seen[0][0], /knownMistakes, when given, are rules learned from finished reels .* Never allow a scene type a rule says cannot show the passage; allow the one the rule names instead\./);
  const rule = "Calendar labels repeat identically every week. When a split's days shift from week to week, use a log instead.";
  fs.writeFileSync(path.join(folder, "chalkgym.json"), JSON.stringify({ lessons: [
    { rule, stage: "storyboard", count: 3 }, { rule: "Don't script racking the bar.", stage: "narration", count: 9 }] }));
  for (let i = 0; i < 2; i++) await planArtwork(opts, [quote], catalog, [], {}, review);
  assert.equal(seen.length, 2, "planned again once with the new rule, then saved");
  assert.deepEqual(seen[1][1], [rule], "storyboard rules only: the script is already written");
});

test("a Gym plan requires only muscles its muscle map can light", async (t) => {
  cache(t);
  const named = () => ({ ...plan, marks: ["lats", "teres-major", "rear-delts"], requiredMarks: ["lats", "teres-major", "rear-delts"] });
  let prompt;
  const [row] = await planArtwork({ theme: "chalkgym", artTopic: "pulldown" }, [quote], catalog, [], {}, async (text) => { prompt = text; return { passages: [named()] }; });
  assert.deepEqual(row.requiredMarks, ["lats", "rear-delts"]);
  assert.deepEqual(row.marks, ["lats", "teres-major", "rear-delts"], "it stays an allowed emphasis");
  assert.match(prompt, /requiredMarks for the muscles the passage names that the map has: chest, front-delt, .*lats.*calves; a muscle outside that list stays in marks only/);
  // A saved plan is filtered the same way, and other styles keep what the planner required.
  const [again] = await planArtwork({ theme: "chalkgym", artTopic: "pulldown" }, [quote], catalog, [], {}, async () => { throw Error("planned twice"); });
  assert.deepEqual(again.requiredMarks, ["lats", "rear-delts"]);
  const [anime] = await planArtwork({ theme: "anime", artTopic: "pulldown" }, [quote], catalog, [], {}, async () => ({ passages: [named()] }));
  assert.deepEqual(anime.requiredMarks, ["lats", "teres-major", "rear-delts"]);
});

test("a plan never offers artwork whose drawn markings its passage does not ask for", async (t) => {
  cache(t);
  const marked = "asset:back-line-card";
  const withMark = { ...catalog, [marked]: { ...catalog[lift], hash: "back card", marks: ["back"] } };
  const review = async () => ({ passages: [{ ...plan, allowed: [lift, marked] }] });
  const [row] = await planArtwork({ theme: "chalkgym" }, [quote], withMark, [], {}, review);
  assert.deepEqual(row.allowed, [lift]);
  // Asked for, the marking stays available; a passage left with nothing eligible asks for a new drawing.
  const [asked] = await planArtwork({ theme: "chalkgym", artTopic: "back" }, [quote], withMark, [], {},
    async () => ({ passages: [{ ...plan, marks: ["back"], allowed: [marked] }] }));
  assert.deepEqual(asked.allowed, [marked]);
  const [none] = await planArtwork({ theme: "chalkgym", artTopic: "none" }, [quote], withMark, [], {},
    async () => ({ passages: [{ ...plan, allowed: [marked] }] }));
  assert.deepEqual([none.allowed, none.newArt], [[], true]);
  // The check names the artwork carrying the marking.
  assert.throws(() => checkShot("chalkgym", { view: "rack", exercise: "back-line-card" }, { ...plan, allowed: [marked, lift] }, withMark),
    /asset:back-line-card has back drawn on it: choose other artwork\. Eligible choices: asset:back-line-card, asset:chalk-push-up/);
});
