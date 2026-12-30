import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseWhatIf, whatIfCode, writeWhatIf } from "../server/board/whatif.js";
import { chapterPlan, spokenLength, writerGuide, writeTopicNarration } from "../server/topic-narration.js";
import { normalize } from "../server/params.js";
import { whatIfAssets, stageWhatIf, whatIfArt } from "../server/whatif-art.js";
import { syncStudioPreview } from "../server/workspace.js";
import { inspectScene, isBoardReel } from "../server/board/inspect.js";
import { cutsFor } from "../src/whatif/timing.ts";
import { requestStyle, STYLES } from "../server/styles.js";

const line = "One more try. One more step.";
const lead = { word: 1, action: "lift", angle: "wide", emotion: "determined" };
const detail = { ...lead, word: 4, angle: "grip" };
const shot = { place: "kitchen", beats: [lead, detail] };
const answer = JSON.stringify({ shots: [shot] });
test("form membership is independent of duration and What If has its own fiction guide", () => {
  assert.deepEqual(
    STYLES.filter((s) => s.contentForm === "long")
      .map((s) => s.id)
      .sort(),
    ["chronicle", "ifyou", "inkstage", "kutzergast", "lifearc", "toontales", "whatif"],
  );
  assert.equal(requestStyle("whatif").format, "16:9");
  assert.match(writerGuide({ theme: "whatif" }), /second-person animated comedy/);
  assert.doesNotMatch(writerGuide({ theme: "whatif" }), /history video|throne/);
  assert.equal(spokenLength({ theme: "whatif" }).seconds, 90);
});
test("What If enforces action and prop matching, chronological cuts, and complete passage coverage", () => {
  assert.deepEqual(parseWhatIf(answer, [line]), [shot]);
  assert.throws(() => parseWhatIf(answer, [line, line]), /one shot/);
  for (const invalid of [{ word: 1 }, { word: 7 }, { action: "point" }, { angle: "fake" }, { emotion: null }])
    assert.throws(() =>
      parseWhatIf(
        JSON.stringify({ shots: [{ place: "kitchen", beats: [lead, { ...detail, ...invalid }] }] }),
        [line],
      ),
    );
  assert.throws(() => whatIfAssets([{ ...shot, place: "../file" }]), /Missing/);
});
test("The rig keeps its action clock across a cut on a repeated word", () => {
  const timeline = cutsFor(
    [shot],
    [
      {
        text: line,
        start: 0,
        end: 3,
        words: line.split(" ").map((w, i) => ({ w, start: i * 0.5, end: i * 0.5 + 0.3 })),
      },
    ],
    3,
  );
  assert.deepEqual(
    timeline.map((c) => [c.start, c.end, c.actionStart, c.actionEnd]),
    [
      [0, 1.5, 0, 3],
      [1.5, 3, 0, 3],
    ],
  );
});
test("Studio can stage a registered What If board for rendering and read it back", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-"));
  const previous = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = tmp;
  t.after(() => {
    if (previous === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = previous;
    fs.rmSync(tmp, { force: true, recursive: true });
  });
  let calls = 0;
  const board = await writeWhatIf(
    { text: line },
    {},
    () => {},
    async () => ({ text: ++calls === 1 ? "{}" : answer, model: "test" }),
    () => assert.fail("already registered"),
  );
  assert.equal(calls, 2);
  assert.equal(board.code, whatIfCode([shot]));
  assert.equal(inspectScene(board.code, "whatif").kind, "storyboard");
  assert.equal(isBoardReel("whatif"), true);
  const params = normalize({
    theme: "whatif",
    text: line,
    code: board.code,
    voiceMode: "silent",
    format: "9:16",
    fps: 60,
  });
  assert.equal(params.format, "16:9");
  assert.equal(params.fps, 24);
  stageWhatIf(params.whatIf, tmp);
  assert.ok(fs.statSync(path.join(tmp, "whatif", "kitchen.webp")).size > 1000);
  assert.throws(
    () => normalize({ theme: "whatif", text: line + "\n\n" + line, code: board.code, voiceMode: "silent" }),
    /passage/,
  );
});
test("Long fiction uses its own outline, chapter instructions and final callback check", async () => {
  const p = {
    theme: "whatif",
    text: "A clock that borrows time",
    durationMode: "manual",
    durationSeconds: 480,
    sourceLanguage: "en",
  };
  const plan = chapterPlan(spokenLength(p));
  const r = await writeTopicNarration(p, async (prompt, stage) => {
    assert.doesNotMatch(prompt, /history video|historical record|recap list|title card/);
    if (stage === "Chapter outline")
      return JSON.stringify({
        language: "en",
        question: "Who owns the time?",
        chapters: Array.from({ length: plan.chapters }, (_, i) => ({
          title: "Part " + i,
          covers: "events",
          ends: "a choice",
        })),
      });
    if (stage === "Script doctor") return JSON.stringify({ fixes: [] });
    return JSON.stringify({ beats: Array(Math.round(plan.words / 30)).fill("tick ".repeat(30).trim()) });
  });
  assert.equal(r.chapters.length, plan.chapters);
});

test("Illustrations use the correct reference for the drawing", async () => {
  for (const [kind, scene, file] of [
    ["set", "An empty hallway", "kitchen"],
    ["insert", "The lead at the door", "lead"],
    ["insert", "Closeup of a suitcase wheel", "suitcase"],
  ]) {
    const probe = async (prompt, task, options) => {
      assert.equal(path.basename(options.imageReference), file + ".webp");
      if (file === "suitcase") assert.match(prompt.user, /mountain sticker/);
      throw Error("reference checked");
    };
    await assert.rejects(
      whatIfArt(kind, scene + " " + Date.now(), {}, () => {}, probe),
      /reference checked/,
    );
  }
});

test("The standalone preview stages the What If board and clears it on the next style", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-preview-"));
  const previous = process.env.STUDIO_PREVIEW_ROOT;
  process.env.STUDIO_PREVIEW_ROOT = tmp;
  t.after(() => {
    if (previous === undefined) delete process.env.STUDIO_PREVIEW_ROOT;
    else process.env.STUDIO_PREVIEW_ROOT = previous;
    fs.rmSync(tmp, { force: true, recursive: true });
  });
  const ctx = {
    P: { whatIf: [] },
    publicDir: path.join(tmp, "stage"),
    propsPath: path.join(tmp, "props.json"),
    voicePath: path.join(tmp, "voice.mp3"),
  };
  stageWhatIf([], ctx.publicDir);
  fs.writeFileSync(ctx.propsPath, '{"fps":24}');
  fs.writeFileSync(ctx.voicePath, "preview");
  syncStudioPreview(ctx);
  const saved = path.join(tmp, "public", "whatif-preview.json");
  assert.ok(fs.existsSync(path.join(tmp, "public", "whatif", "kitchen.webp")));
  assert.equal(fs.readFileSync(saved, "utf8"), '{"fps":24}');
  syncStudioPreview({ ...ctx, P: {} });
  assert.equal(fs.existsSync(saved), false);
});

import { ending, event, passage, view, cue } from "./fixtures/whatif-ending.mjs";
const endingLine =
  "The suitcase floats. The fridge swings open. You set it back in its cracked ring, and this time you don't blame the tiles.";
const segment = {
  text: endingLine,
  start: 21.37,
  end: 27.93,
  words: [
    21.68, 21.86, 22.14, 22.9, 22.98, 23.18, 23.4, 23.98, 24.04, 24.16, 24.24, 24.4, 24.54, 24.66, 24.84,
    25.32, 25.34, 25.5, 25.72, 25.86, 26.16, 26.3, 26.46,
  ].map((start, i) => ({ w: endingLine.split(" ")[i], start, end: start + 0.12 })),
};
const parse = (shots, lines = [endingLine]) => parseWhatIf(JSON.stringify({ shots }), lines);
test("v2 holds the same raised case off camera, seeks directly and lands once", async () => {
  const board = parse([ending]);
  const { compileTracks, sample } = await import("../shared/whatif.ts");
  const tracks = compileTracks(board, [segment], 24);
  assert.deepEqual(
    tracks.views.map((v) => v.frame),
    [513, 550, 576, 586, 608],
  );
  const seek = sample(tracks, 576);
  const frames = Array.from({ length: 157 }, (_, i) => sample(tracks, 513 + i));
  assert.deepEqual(frames[63], seek);
  assert.ok(frames.slice(37, 64).every((f) => f.lift === 1 && f.owner === "hero"));
  assert.equal(seek.door, 1);
  assert.ok(frames.slice(64, 83).every((f, i) => f.lift < frames[63 + i].lift));
  assert.equal(frames[83].lift, 0);
  assert.equal(frames[83].owner, "hero");
  assert.ok(frames.slice(95).every((f) => f.lift === 0 && !f.owner && f.door === 1));
});
test("writer and direct submissions reject impossible transitions, unknown or mixed versions", () => {
  for (const events of [
    ending.events.slice(2),
    [ending.events[4]],
    [ending.events[3]],
    [ending.events[0], ending.events[2]],
    [...ending.events, ending.events[5]],
    [{ ...ending.events[0], cue: cue("fridge", 2) }],
  ]) {
    const bad = passage(events, [view(events[0].id, "wide")]);
    assert.throws(() => parse([bad]));
    assert.throws(() =>
      normalize({ theme: "whatif", text: endingLine, code: whatIfCode([bad]), voiceMode: "silent" }),
    );
  }
  assert.throws(() => parse([shot, ending], [line, endingLine]));
  assert.throws(() => parse([{ ...shot, version: 3 }]));
  assert.deepEqual(parse([shot], [line]), [shot]);
});
test("a repeated look and an eight-passage boundary preserve the case and callback", async (t) => {
  const parts = [
    passage(ending.events.slice(0, 2), [view("rise", "wide")]),
    ...Array.from({ length: 7 }, (_, i) =>
      passage(
        [event("look" + i, "look", "The", "looking", { remember: "ring" })],
        [view("look" + i, "face")],
      ),
    ),
    passage(ending.events.slice(2), ending.views.slice(1)),
  ];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-batch-"));
  const prev = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = tmp;
  t.after(() => {
    if (prev === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  let calls = 0;
  const result = await writeWhatIf(
    { text: parts.map(() => endingLine).join("\n\n") },
    {},
    () => {},
    async (prompt) => {
      if (calls) {
        assert.match(prompt, /"raised":true/);
        assert.match(prompt, /"owner":"hero"/);
        assert.match(prompt, /"callbacks":\["ring"\]/);
      }
      return { text: JSON.stringify({ shots: ++calls === 1 ? parts.slice(0, 8) : parts.slice(8) }) };
    },
    () => assert.fail("no inserts"),
  );
  assert.equal(calls, 2);
  assert.deepEqual(inspectScene(result.code, "whatif").shots, parts);
});

test("camera parallax changes foreground occlusion while preserving the lift", async () => {
  const { projector, layout } = await import("../src/whatif/world.ts");
  const { compileTracks, sample } = await import("../shared/whatif.ts");
  const move = passage(ending.events.slice(0, 2), [view("rise", "track")]);
  const { assets } = whatIfAssets([move]);
  const { frames } = assets.cameras.track;
  assert.equal(frames.length, 32);
  const travel = (p) => projector(frames.at(-1))(p)[0] - projector(frames[0])(p)[0];
  assert.ok(travel([-0.47, -1.68, 0.76]) < -190);
  assert.ok(travel([-0.45, 0.23, 1.1]) > 40);
  const tracks = compileTracks([move], [segment], 24);
  for (let i = 0; i < 32; i++) {
    const state = sample(tracks, 513 + i);
    const pose = layout(assets, state);
    assert.equal(pose.step, i);
    assert.ok(pose.face[0] - pose.unit * 0.32 > 500);
    pose.hands.forEach((h, j) => {
      const grip = assets.marks.case.grips[j].map((v, k) => v + pose.origin[k]);
      assert.deepEqual(h.wrist, projector(frames[i])(grip).slice(0, 2));
    });
  }
});

import { exchange } from "./fixtures/whatif-ending.mjs";
test("the hall transfer changes custody exactly once each way and keeps a grip", async () => {
  const { compileTracks, sample } = await import("../shared/whatif.ts");
  const tracks = compileTracks(parse([exchange]), [segment], 24);
  for (let f = 546; f <= 668; f++) {
    const { owner, sisterGrip, heroGrip } = sample(tracks, f);
    assert.equal(owner, f < 576 || f >= 608 ? "hero" : "sister");
    assert.equal(Math.max(sisterGrip, heroGrip), 1);
  }
  const invalid = structuredClone(exchange);
  invalid.events[2].to = "hero";
  assert.throws(() => parse([invalid]), /Pass the raised/);
});

test("the actual door sweep clears the held case and projected faces stay clear", async () => {
  const { inspectPerformance } = await import("../server/board/whatif-check.js");
  const { compileTracks } = await import("../shared/whatif.ts");
  for (const s of [ending, exchange, passage(ending.events.slice(0, 2), [view("rise", "track")])]) {
    const { assets } = whatIfAssets([s]);
    const { raised, hinge } = assets.marks;
    const closest = Math.hypot(raised[0] - 0.27 - hinge[0], raised[1] + 0.14 - hinge[1]);
    assert.ok(closest > Math.hypot(1.16, 0.17));
    const tracks = compileTracks([s], [segment], 24);
    const result = inspectPerformance({ assets, tracks }, 670);
    assert.ok(result.visibleFaces && result.grips);
    assert.deepEqual(result.issues, []);
  }
});

test("an offstage listener leaves the kitchen grip intact, and both can release a hovering case", async () => {
  const { compileTracks, sample } = await import("../shared/whatif.ts");
  const solo = {
    ...passage(
      [event("hear", "look", "The", "looking", { subject: "sister", target: "floor" })],
      [view("hear", "sister")],
    ),
    place: "hall",
  };
  const team = {
    ...passage(
      [
        event("help", "join", "The", "together", { subject: "sister" }),
        event("down", "lower", "set", "landed", { endCue: cue("ring") }),
        event("free", "release", "and", "free"),
        event("inch", "hover", "this", "hovering"),
      ],
      [view("help", "hall")],
    ),
    place: "hall",
  };
  const shots = parse(
    [
      passage([ending.events[0]], [view("grab", "wide")]),
      solo,
      passage([ending.events[1]], [view("rise", "wide")]),
      team,
    ],
    Array(4).fill(endingLine),
  );
  const segments = shots.map((s, i) => ({ text: endingLine, start: i * 8, end: (i + 1) * 8 }));
  const tracks = compileTracks(shots, segments, 24);
  assert.equal(sample(tracks, 240).owner, "hero");
  assert.equal(sample(tracks, 240).caseVisible, false);
  assert.equal(sample(tracks, 600).together, 1);
  const last = sample(tracks, 767);
  assert.ok(last.hover > 0 && !last.owner && last.sisterGrip === 0 && last.heroGrip === 0);
});

test("recorded props snapshot the hybrid cameras for the job and standalone player", async (t) => {
  const { propsStage } = await import("../server/pipeline/props.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-record-"));
  const old = process.env.STUDIO_PREVIEW_ROOT;
  process.env.STUDIO_PREVIEW_ROOT = path.join(dir, "preview");
  t.after(() => {
    if (old) process.env.STUDIO_PREVIEW_ROOT = old;
    else delete process.env.STUDIO_PREVIEW_ROOT;
    fs.rmSync(dir, { force: true, recursive: true });
  });
  const P = normalize({ theme: "whatif", voiceMode: "silent", text: endingLine, code: whatIfCode([ending]) });
  const voicePath = path.join(dir, "voiceover.mp3");
  fs.writeFileSync(voicePath, "test");
  const words = segment.words.map(({ w, start, end }) => ({ w, s: start - 21.37, e: end - 21.37 }));
  const ctx = {
    dir,
    P,
    voicePath,
    job: { id: "test", log: [] },
    chunks: [endingLine],
    durs: [6],
    voiceDur: 6,
    words: [words],
  };
  await propsStage(ctx);
  syncStudioPreview(ctx);
  const preview = path.join(dir, "preview", "public");
  const data = JSON.parse(fs.readFileSync(path.join(preview, "whatif-preview.json")));
  assert.deepEqual(
    data.whatIf.tracks.events.map((e) => e.id),
    ending.events.map((e) => e.id),
  );
  assert.equal(data.whatIf.assets.marks.case.id, "case-v2");
  assert.ok(fs.existsSync(path.join(preview, "whatif/v2/door-19.webp")));
  assert.ok(!fs.existsSync(path.join(preview, "whatif/v2/hall-0.webp")));
});

test("translated cues preserve IDs, repeated words and shots even without spaces", async () => {
  const { parseTranslation, parseVoiceTranslation, voicePrompt } = await import("../server/multilingual.js");
  const { compileTracks } = await import("../shared/whatif.ts");
  const shot = passage(
    [event("one", "look", "One", "looking"), event("two", "look", "One", "looking", { cue: cue("One", 2) })],
    [view("one", "wide"), view("two", "face")],
  );
  const source = { theme: "whatif", voiceMode: "silent", text: line, code: whatIfCode([shot]) };
  const response = { rows: [{ text: "再试，再来。", cues: [cue("再"), cue("再", 2)] }] };
  assert.match(voicePrompt(source, { language: "zh", label: "Chinese" }), /occurrence/);
  for (const parse of [parseVoiceTranslation, parseTranslation]) {
    const result = parse(JSON.stringify(response), source);
    const board = inspectScene(result.code, "whatif").shots;
    assert.deepEqual(board[0].views, shot.views);
    assert.deepEqual(
      board[0].events.map((e) => e.id),
      ["one", "two"],
    );
    const tracks = compileTracks(
      board,
      [
        {
          text: result.text,
          start: 0,
          end: 3,
          words: [
            { w: "再试", start: 0.1, end: 0.6 },
            { w: "再来", start: 1.5, end: 2 },
          ],
        },
      ],
      24,
    );
    assert.equal(tracks.views[1].frame, 36);
    assert.throws(() => parse(JSON.stringify(response).replace('"occurrence":2', '"occurrence":1'), source));
  }
});

test("the release carries complete v2 cameras, old references and no personal artwork", async () => {
  const { releaseFile, styleAsset } = await import("../scripts/release-files.mjs");
  const { angles, hallAngles } = await import("../shared/whatif.ts");
  const plan = whatIfAssets([
    passage(
      [event("rise", "hover", "The", "hovering")],
      [...angles, ...hallAngles].map((angle) => view("rise", angle)),
    ),
  ]);
  assert.equal(new Set(plan.files).size, 112);
  for (const file of ["kitchen.webp", "suitcase.webp", "lead.webp", ...plan.files]) {
    const asset = "public/whatif/" + file;
    assert.ok(fs.existsSync(asset) && releaseFile(asset) && styleAsset(asset), asset);
  }
  for (const asset of [
    "public/whatif/v2/wide-1.webp",
    "public/whatif/v2/track-32.webp",
    "public/whatif/v2/door-21.webp",
    "public/whatif/v2/notes.json",
    "public/whatif/" + "a".repeat(32) + ".webp",
    "assets/whatif/library/scene.webp",
    ".jobs/pilot/Scene.tsx",
    "public/whatif-preview.json",
  ]) {
    assert.ok(!releaseFile(asset), asset);
  }
});

test("only intact render parts replay their effect and cut markers for the identical performance", async (t) => {
  const { frameCheckpoint, runCheckpointed } = await import("../server/pipeline/whatif-resume.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-retry-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const context = {
    propsPath: path.join(dir, "props.json"),
    publicDir: dir,
    P: { whatIf: { files: ["plate.webp"] } },
  };
  const cache = path.join(dir, "cache");
  const piece = { a: 0, b: 11, file: path.join(dir, "test.mp4") };
  const write = (key, value) => fs.writeFileSync(path.join(dir, key), value);
  fs.mkdirSync(path.join(dir, "whatif"));
  write("app.js", "player");
  write("whatif/plate.webp", "kitchen");
  write("props.json", JSON.stringify({ fps: 24, width: 1280, height: 720, whatIf: { light: "afternoon" } }));
  const checkpoint = () => frameCheckpoint(context, dir, cache);
  const markers = ["[SHOT] 0", "[SFX] click", "[AMB] room"];
  const run = async (saved, shouldRender) => {
    let rendered = false;
    const received = [];
    await Promise.all(
      runCheckpointed(
        { log: [], id: "test" },
        [piece],
        1,
        saved,
        async (pc, line) => {
          rendered = true;
          write("test.mp4", "frames");
          markers.forEach(line);
          line("Рендер 12/12");
        },
        (pc, line) => received.push(line),
      ),
    );
    assert.equal(rendered, shouldRender);
    assert.deepEqual(received, [...markers, "Рендер 12/12"]);
  };
  const saved = checkpoint();
  await run(saved, true);
  write("test.mp4", "cancelled");
  await run(checkpoint(), false);
  assert.equal(fs.readFileSync(piece.file, "utf8"), "frames");
  write("cache/" + fs.readdirSync(cache)[0] + "/0-11.mp4", "partial");
  await run(checkpoint(), true);
  write("whatif/plate.webp", "different kitchen");
  assert.equal(checkpoint().read(piece), undefined);
  write("whatif/plate.webp", "kitchen");
  write("props.json", JSON.stringify({ fps: 24, width: 1280, height: 720, whatIf: { light: "night" } }));
  assert.equal(checkpoint().read(piece), undefined);
  saved.clear();
  assert.equal(saved.read(piece), undefined);
});

test("the writer sees the next passage before it chooses a landing or exit pose", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "whatif-lookahead-"));
  const before = process.env.STUDIO_ARTWORK_CACHE;
  process.env.STUDIO_ARTWORK_CACHE = tmp;
  t.after(() => {
    if (before === undefined) delete process.env.STUDIO_ARTWORK_CACHE;
    else process.env.STUDIO_ARTWORK_CACHE = before;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const next = "Home again. We lower it here.";
  const taking = Array.from({ length: 7 }, (_, i) =>
    passage([event("see" + i, "look", "The", "looking")], [view("see" + i, "face")]),
  );
  const last = {
    ...passage([event("rest", "lower", "lower", "landed", { endCue: cue("here") })], [view("rest", "hall")]),
    place: "hall",
  };
  const parts = [...taking, passage(ending.events.slice(0, 2), [view("rise", "wide")]), last];
  let calls = 0;
  const board = await writeWhatIf(
    { text: [...Array(8).fill(endingLine), next].join("\n\n") },
    {},
    () => {},
    async (prompt) => {
      if (!calls) assert.match(prompt, /Next passage for continuity only.*Home again/);
      else assert.match(prompt, /"raised":true/);
      return { text: JSON.stringify({ shots: ++calls === 1 ? parts.slice(0, 8) : [last] }) };
    },
  );
  assert.equal(board.shots.length, 9);
});

test("short translated landings anticipate the cue without moving the contact frame", async () => {
  const { compileTracks, sample } = await import("../shared/whatif.ts");
  const translated = structuredClone(ending);
  translated.events.find((e) => e.action === "lower").cue = cue("cracked");
  const tracks = compileTracks([translated], [segment], 24);
  const down = tracks.events.find((e) => e.action === "lower");
  assert.equal(down.end, 596);
  assert.equal(down.end - down.start, 10);
  assert.ok(sample(tracks, 595).lift > 0);
  assert.equal(sample(tracks, 596).lift, 0);
  assert.equal(sample(tracks, 596).owner, "hero");
});
