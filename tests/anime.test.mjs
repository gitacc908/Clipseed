import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { PUBLIC, PYTHON } from "../server/config.js";
import { animePack, listAnimePacks } from "../server/anime.js";
import { animePrompt, parseAnimeBoard } from "../server/board/anime.js";
import { normalize } from "../server/params.js";
import { agentGuide } from "../server/guide.js";
import { lintScene } from "../server/lint.js";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const params = { theme: "anime", text: "Bend to lower. Press up." };
const row = { pose: "pushup", cue: "lower", heading: "Lower", highlight: "chest", lowerOn: "lower" };
const json = (scenes) => JSON.stringify({ scenes });

test("a topic yields narrated beats and safe data inside the standard scene wrapper", () => {
  const topic = { ...params, animeTopic: true };
  const plan = parseAnimeBoard(json([{ ...row, narration: "Bend to lower.", diagram: ["Bend", "Lower"] }]), topic);
  assert.equal(plan.text, "Bend to lower.");
  assert.match(plan.code, /<AnimeExplainer \{\.\.\.props\}/);
  assert.match(plan.code, /"lowerOn": "lower"/);
  assert.match(animePrompt(topic), /Write 4–7 concise beats/);
  assert.match(agentGuide("anime"), /AnimeExplainer/);
  assert.deepEqual(lintScene(plan.code, 1, "anime"), []);
  assert.throws(() => animePrompt({ ...topic, voiceMode: "file" }), /transcript/);
  assert.throws(() => parseAnimeBoard(json([row]), topic), /narration/);
});

test("script mode preserves supplied words and aligns each board row to one segment", () => {
  const answer = json([{ ...row, narration: "Discard invented narration." }, { pose: "point", heading: "Push", cue: "missing", diagram: ["Up", "Down"], diagramType: "compare" }]);
  const plan = parseAnimeBoard("```json\n" + answer + "\n```", params);
  assert.equal(plan.text, "Bend to lower.\n\nPress up.");
  assert.match(plan.code, /"diagramType": "compare"/);
  assert.doesNotMatch(plan.code, /Discard|missing/);
  assert.throws(() => parseAnimeBoard(json([row]), params), /Expected 2/);
  assert.throws(() => parseAnimeBoard(json([row, { ...row, pose: "unknown" }]), params), /supported pose/);
  assert.throws(() => parseAnimeBoard(json([row, { ...row, diagram: "bad" }]), params), /diagram/);
  assert.throws(() => parseAnimeBoard(json([{ ...row, heading: "x".repeat(43) }, row]), params), /Shorten/);
});

test("render settings select a complete local identity and preserve the other styles' defaults", () => {
  const plan = parseAnimeBoard(json([row, row]), params);
  assert.deepEqual(listAnimePacks().filter(p => ["ren", "mira"].includes(p.id)).map(p => p.id), ["ren", "mira"]);
  for (const id of ["ren", "mira"]) {
    const rig = animePack(id);
    for (const [cel, { size }] of Object.entries(rig.cels)) {
      const file = fs.readFileSync(path.join(PUBLIC, "anime", id, cel + ".webp"));
      assert.equal(file.toString("ascii", 8, 12), "WEBP");
      assert.ok(size[0] > 200 && size[1] > 180);
    }
  }
  const p = normalize({ ...params, ...plan, animeCharacter: "mira", animePalette: "blue", animeMotion: "calm" });
  assert.equal(p.format, "9:16");
  assert.deepEqual([p.anime.character.id, p.anime.palette, p.anime.motion], ["mira", "blue", "calm"]);
  assert.throws(() => normalize({ ...params, ...plan, animeCharacter: "../outside" }), /character ID/);
  assert.equal(normalize({ ...params, ...plan, format: "16:9" }).format, "16:9");
  assert.equal(normalize({ ...plan, theme: "chalkgym" }).anime, undefined);
});

test("storyboards request missing artwork even with a legacy library-only preference and reuse cached movements", () => {
  const design = { id: "cable-row-seated", kind: "movement", description: "Start with arms extended, draw the elbows back, and finish with the handle at the ribs." };
  const movement = { pose: "movement", asset: design.id, playback: "down", heading: "Draw back", motionOn: "Bend", motionEnd: "lower" };
  const board = { assets: [design], scenes: [movement, { ...movement, playback: "up" }] };
  const plan = parseAnimeBoard(JSON.stringify(board), params);
  assert.deepEqual(plan.assets, [design]);
  assert.match(plan.code, /"motionOn": "Bend"/);
  assert.doesNotMatch(plan.code, /handle at the ribs/);
  const legacy = { ...params, animeArt: "library" };
  assert.deepEqual(parseAnimeBoard(JSON.stringify(board), legacy).assets, [design]);
  assert.equal(animePrompt(legacy), animePrompt(params));
  assert.equal(normalize({ ...legacy, code:parseAnimeBoard(json([row,row]), params).code }).artMode,"auto");
  assert.throws(() => parseAnimeBoard(JSON.stringify({ ...board, assets: [] }), params), /Select or request/);
  assert.throws(() => parseAnimeBoard(JSON.stringify({ ...board, assets: [design, design] }), params), /duplicated/);
  assert.throws(() => parseAnimeBoard(JSON.stringify({ ...board, assets: [design, {...design,id:"other-row"}] }), params), /unused/);
  assert.throws(() => parseAnimeBoard(JSON.stringify({ ...board, assets: [{...design,id:"../other"}] }), params), /Invalid/);
  assert.throws(() => normalize({ ...params, ...plan }), /Missing anime illustration/);
  const cached = { pose: "movement", asset: "dumbbell-romanian-deadlift", playback: "loop", heading: "Hip path", study: "hips" };
  const reusable = parseAnimeBoard(json([cached, cached]), {...params, animeArt:"library"});
  assert.deepEqual(reusable.assets, []);
  assert.deepEqual(Object.keys(normalize({...params, ...reusable}).anime.character.moves), [cached.asset]);
});

test("Gym and Anime movement sheets keep planted shoes aligned as the arms change pose", () => {
  execFileSync(PYTHON, [fileURLToPath(new URL("./helpers/sprite_stance.py", import.meta.url))]);
});

test("Codex art cache atomically registers sheets, shares concurrent requests and recovers after failed generation", async t => {
  const { ensureAnimeMove, animeMoves, publishLabMove } = await import("../server/anime-moves.js");
  const { randomUUID } = await import("node:crypto");
  const id = "test-" + randomUUID();
  const dir = path.join(PUBLIC, "anime", id);
  fs.mkdirSync(dir);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.copyFileSync(path.join(PUBLIC, "anime", "ren", "point.webp"),path.join(dir,"point.webp"));
  const png = path.join(dir,"sheet.png");
  execFileSync(PYTHON, ["-c", "from PIL import Image, ImageDraw; import sys; im=Image.new('RGBA',(540,180)); d=ImageDraw.Draw(im); [d.rectangle((x+32,10,x+110,172), fill='#ef5533') for x in [0,180,360]]; im.save(sys.argv[1])", png]);
  let calls = 0;
  const generate = async ({user},task,{imageReference}) => {
    assert.ok(fs.existsSync(imageReference)); assert.match(user,/built-in image generation/i);
    calls++;
    return { image: png };
  };
  const build = (name, provider = generate, task = {}, kind = "movement") => ensureAnimeMove(id, { id: name, description: "test design", kind }, task, () => {}, provider);
  await Promise.all([build("new-movement"),build("new-movement")]);
  await build("new-movement");
  assert.equal(calls,1);
  assert.equal(animeMoves(id)["new-movement"].frames,3);
  await ensureAnimeMove(id,{id:"pending-action",description:"Test pending strip"}, {},()=>{},generate,"anime","pending");
  assert.equal(animeMoves(id)["pending-action"],undefined);
  assert.equal(animeMoves(id,"anime",true)["pending-action"],undefined);
  const pending=animeMoves(id,"anime","pending")["pending-action"];
  assert.match(pending.file,/_pending/);
  publishLabMove(id,"anime","pending-action",pending.file,"pending");
  assert.doesNotMatch(animeMoves(id)["pending-action"].file,/_pending/);
  await build("single-illustration", generate, {}, "illustration");
  assert.equal(animeMoves(id)["single-illustration"].frames,1);
  const task={};
  await assert.rejects(build("other-movement",async () => {task.cancelled=true;return {image:png};},task),/Отменено/);
  await assert.rejects(build("other-movement",async () => ({image:path.join(dir,"missing.png")})));
  assert.equal(animeMoves(id)["other-movement"],undefined);
  await build("other-movement");
  assert.equal(animeMoves(id)["other-movement"].frames,3);
});

test("a new movement strip that fails its drawing check is redrawn with the reasons, and gives up after three tries", async t => {
  const { ensureAnimeMove, animeMoves } = await import("../server/anime-moves.js");
  const { randomUUID } = await import("node:crypto");
  const id = "test-" + randomUUID();
  const dir = path.join(PUBLIC, "anime", id);
  fs.mkdirSync(dir);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.copyFileSync(path.join(PUBLIC, "anime", "ren", "point.webp"), path.join(dir, "point.webp"));
  const png = path.join(dir, "sheet.png");
  execFileSync(PYTHON, ["-c", "from PIL import Image, ImageDraw; import sys; im=Image.new('RGBA',(540,180)); d=ImageDraw.Draw(im); [d.rectangle((x+32,10,x+110,172), fill='#ef5533') for x in [0,180,360]]; im.save(sys.argv[1])", png]);
  const prompts = [];
  const generate = async ({ user }) => { prompts.push(user); return { image: png }; };
  let verdicts = [["faces away from the rack behind him"], []];
  const reviewStrip = async ({ strip, reference }) => { assert.ok(fs.existsSync(strip) && fs.existsSync(reference)); return verdicts.shift(); };
  await ensureAnimeMove(id, { id: "rest-at-rack", description: "Rests at the rack" }, {}, () => {}, generate, "anime", false, { reviewStrip });
  assert.equal(prompts.length, 2);
  assert.doesNotMatch(prompts[0], /rejected/);
  assert.match(prompts[1], /rejected.*faces away from the rack/);
  assert.equal(animeMoves(id)["rest-at-rack"].frames, 3);
  verdicts = [["bad"], ["bad"], ["bad"], ["bad"], ["still facing away"]];
  await assert.rejects(ensureAnimeMove(id, { id: "never-right", description: "Never right" }, {}, () => {}, generate, "anime", false, { reviewStrip }),
    /failed its drawing check 5 times: still facing away/);
  assert.equal(animeMoves(id)["never-right"], undefined);
});

test("a diagram sequence is cut in the gaps between its panels, never through a wider panel", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-seq-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sheet = fileURLToPath(new URL("../scripts/anime-sheet.py", import.meta.url));
  // Panel 1 holds one figure; panels 2 and 3 hold two and run past the exact thirds (at 300 and 600).
  execFileSync(PYTHON, ["-c", "from PIL import Image, ImageDraw; import sys; im=Image.new('RGBA',(900,300)); d=ImageDraw.Draw(im); " +
    "[d.rectangle(b, fill='#ef5533') for b in [(40,40,200,280),(240,40,320,280),(360,40,500,280),(570,40,640,280),(680,40,860,280)]]; im.save(sys.argv[1])",
    path.join(dir, "sheet.png")]);
  const size = JSON.parse(execFileSync(PYTHON, [sheet, "sequence", path.join(dir, "sheet.png"), dir], { encoding: "utf8" }));
  const [w, h] = size.size;
  assert.equal(h, 300);
  // Each cell's art stays inside it, with clear edges on both sides.
  const edges = JSON.parse(execFileSync(PYTHON, ["-c", "import json, sys, numpy as np; from PIL import Image; " +
    "a = np.asarray(Image.open(sys.argv[1]).getchannel('A')) > 55; w = int(sys.argv[2]); " +
    "print(json.dumps([[int(a[:, i*w:i*w+2].sum()), int(a[:, (i+1)*w-2:(i+1)*w].sum()), int(a[:, i*w:(i+1)*w].any(0).sum())] for i in range(3)]))",
    path.join(dir, "strip.webp"), String(w)], { encoding: "utf8" }));
  for (const [left, right, filled] of edges) { assert.equal(left, 0); assert.equal(right, 0); assert.ok(filled > 100); }
  // With no gap near a third, the drawing is refused so it can be redrawn.
  execFileSync(PYTHON, ["-c", "from PIL import Image, ImageDraw; import sys; im=Image.new('RGBA',(900,300)); d=ImageDraw.Draw(im); d.rectangle((20,40,880,280), fill='#ef5533'); im.save(sys.argv[1])",
    path.join(dir, "joined.png")]);
  assert.throws(() => execFileSync(PYTHON, [sheet, "sequence", path.join(dir, "joined.png"), dir], { stdio: "pipe" }), /crosses a panel border/);
});
