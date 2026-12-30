import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gainscanCode, gainscanPrompt, parseGainScanBoard, writeGainScanBoard } from "../server/board/gainscan.js";
import { gainscanAssets, gainscanBoardAssets, gainscanCharacter, gainscanMovements, loopCut, loopMode, motionPrompt, negativePrompt, peakFrame, screenTrack, targetKey, unionBox } from "../server/gainscan-art.js";
import { artworkCheckpoint } from "../server/artwork-review.js";
import { fillWorkflow, videoModel, videoProvider, videoStatus } from "../server/video-provider.js";
import { NEEDS } from "../server/requirements.js";
import { STYLES } from "../server/styles.js";
import os from "node:os";
import { inspectScene } from "../server/board/inspect.js";
import { lintScene } from "../server/lint.js";
import { requestStyle } from "../server/styles.js";

const lines = [
  "Weak hips quietly cap every squat you do.",
  "Start with banded glute bridges. Push the knees out and do three sets of fifteen.",
  "Then banded hip extensions at the box, three sets of 10 per side.",
  "Log every set in GainScan and scan your progress next month.",
];
const text = lines.join("\n\n");
const answer = (data) => "```json\n" + JSON.stringify(data) + "\n```";
const shot = (extra) => ({ view: "side", pose: "SCAN stands beside a plyo box.", motion: "He drives his hips forward and returns.", ...extra });
const board = {
  title: "Strong hips, stronger lifts",
  shots: [
    { kind: "hook", from: 2, muscle: "Glutes" },
    shot({ kind: "exercise", exercise: "Banded glute bridge", dose: "3x15", cue: "fifteen" }),
    shot({ kind: "exercise", exercise: "Banded hip extension", dose: "3x10/side" }),
    shot({ kind: "end", view: "front", headline: "Scan your progress", cta: "Try GainScan free" }),
  ],
};

test("GainScan Variation 0 is a public 9:16 style with SCAN's sheet, gym reference and guide", () => {
  assert.equal(requestStyle("gainscan").format, "9:16");
  const character = gainscanCharacter();
  assert.equal(character.name, "SCAN");
  assert.ok(fs.existsSync(character.sheet) && fs.existsSync(character.hero));
  assert.ok(fs.readFileSync(path.join("prompts", "styles", "gainscan.md"), "utf8").length > 3000);
  const prompt = gainscanPrompt({ theme: "gainscan", text });
  for (const line of lines) assert.ok(prompt.includes(JSON.stringify(line).slice(1, -1)), line);
  assert.match(prompt, /end shot \(the LAST passage only, always\)/);
});

test("the storyboard parser keeps valid boards and rejects invented doses, wrong kinds and bad cues", () => {
  const { title, shots } = parseGainScanBoard(answer(board), { text });
  assert.equal(title, "Strong hips, stronger lifts");
  assert.equal(shots[0].title, title);
  assert.deepEqual(shots.map((s) => s.kind), ["hook", "exercise", "exercise", "end"]);
  // The hook borrows exercise shot 2's design, so the clip library hands it the same clip.
  for (const k of ["exercise", "view", "pose", "motion"]) assert.equal(shots[0][k], shots[1][k], k);
  assert.equal(shots[0].muscle, "Glutes");
  assert.equal(shots[1].dose, "3x15");
  assert.equal(shots[2].dose, "3x10/side");
  const fails = (rows, pattern, t = board.title) => assert.throws(() => parseGainScanBoard(answer({ title: t, shots: rows }), { text }), pattern);
  fails(board.shots.slice(0, 3), /exactly 4 shots/);
  fails([...board.shots.slice(0, 3), shot({ kind: "exercise", exercise: "Plank" })], /must be the "end" shot/);
  fails([shot({ kind: "end", headline: "x", cta: "y" }), ...board.shots.slice(1)], /first passage must be the hook shot/);
  fails([shot({ kind: "coach", label: "Hips first" }), ...board.shots.slice(1)], /first passage must be the hook shot/);
  fails([{ kind: "hook", from: 4, muscle: "Glutes" }, ...board.shots.slice(1)], /"from" 4 must be the passage number of an exercise shot/);
  fails([{ kind: "hook", from: 1, muscle: "Glutes" }, ...board.shots.slice(1)], /"from" 1 must be/);
  fails([{ kind: "hook", from: 2 }, ...board.shots.slice(1)], /add muscle/);
  fails([board.shots[0], { ...board.shots[1], kind: "hook", from: 3, muscle: "Glutes" }, ...board.shots.slice(2)], /kind must be "exercise" or "coach"/);
  // A first passage that is itself an exercise opens the same way when it names the muscle.
  const own = parseGainScanBoard(answer({ ...board, shots: [shot({ kind: "exercise", exercise: "Squat", muscle: "Quads" }), ...board.shots.slice(1)] }), { text }).shots[0];
  assert.equal(own.kind, "exercise");
  assert.equal(own.muscle, "Quads");
  fails([board.shots[0], { ...board.shots[1], dose: "4x12" }, ...board.shots.slice(2)], /does not say/);
  fails([board.shots[0], { ...board.shots[1], dose: "heavy" }, ...board.shots.slice(2)], /needs a number/);
  // Variation 0 is cut to a beat and its demos are silent, so it drops cues; a narrated variation checks them.
  assert.equal(parseGainScanBoard(answer({ ...board, shots: [board.shots[0], { ...board.shots[1], cue: "bananas" }, ...board.shots.slice(2)] }), { text }).shots[1].cue, undefined);
  assert.throws(() => parseGainScanBoard(answer({ ...board, shots: [board.shots[0], { ...board.shots[1], cue: "bananas" }, ...board.shots.slice(2)] }), { text, theme: "gainscan3" }), /one exact word/);
  assert.equal(parseGainScanBoard(answer(board), { text, theme: "gainscan3" }).shots[1].cue, "fifteen");
  fails([board.shots[0], { ...board.shots[1], pose: "" }, ...board.shots.slice(2)], /add pose/);
  fails(board.shots, /add title/, "");
  fails([board.shots[0], { ...board.shots[1], motion: "He lifts his hips without arching his back." }, ...board.shots.slice(2)], /says what must not happen \("without"\)/);
  fails([board.shots[0], { ...board.shots[1], anchor: "His feet do not move." }, ...board.shots.slice(2)], /anchor .* \("not"\)/);
  assert.throws(() => parseGainScanBoard(answer(board), { text: "Only one passage." }), /at least two passages/);
  const extra = { ...board, shots: [board.shots[0], { ...board.shots[1], anchor: "His shoulders stay on the floor.", oneWay: true }, ...board.shots.slice(2)] };
  const kept = parseGainScanBoard(answer(extra), { text }).shots[1];
  assert.equal(kept.anchor, "His shoulders stay on the floor.");
  assert.equal(kept.oneWay, true);
  assert.equal(parseGainScanBoard(answer({ ...board, shots: [...board.shots.slice(0, 2), { ...board.shots[2], kind: "coach", label: "Hips", oneWay: true }, board.shots[3]] }), { text }).shots[2].oneWay, undefined);
});

test("Wan is told only what happens: exercises as steady reps, the action first, the don'ts in the negative prompt", () => {
  const scan = gainscanCharacter();
  const reps = { kind: "exercise", exercise: "Glute bridge", view: "side", pose: "lying on his back", motion: "He drives his hips up until his body is straight, then lowers them to the floor.", anchor: "His shoulders and feet stay on the floor." };
  assert.equal(loopMode(reps), "reps");
  assert.equal(loopMode({ ...reps, oneWay: true }), "oneway");
  assert.equal(loopMode({ kind: "coach" }), "gesture");
  const prompt = motionPrompt(scan, reps);
  assert.ok(prompt.startsWith("The faceless grey athlete performs slow, controlled Glute bridge reps"), prompt);
  assert.ok(prompt.includes(reps.motion + " " + reps.anchor) && /Fixed camera/.test(prompt));
  assert.ok(prompt.indexOf(scan.motion) > prompt.indexOf(reps.motion), "appearance comes after the action");
  for (const shot of [reps, { ...reps, oneWay: true }, { kind: "end", motion: "He nods once." }])
    assert.doesNotMatch(motionPrompt(scan, shot), /\b(no|not|never|without)\b/i, "no negations in the positive prompt");
  assert.match(negativePrompt(scan), /face, eyes/);
  assert.doesNotMatch(negativePrompt(gainscanCharacter("poppy")), /face, eyes/);
});

test("a clip loops between generated frames that match and is flagged when its light drifts", () => {
  // A 24-frame rep (a bright block moving down and back) with the exact still at frame 0 a little lighter.
  const frame = (y, light = 40) => { const f = new Uint8Array(90 * 160).fill(light); for (let r = y; r < y + 20; r++) f.fill(200, r * 90 + 30, r * 90 + 60); return f; };
  const pos = (i) => 60 + Math.round(30 * Math.sin((i * Math.PI * 2) / 24));
  const frames = Array.from({ length: 81 }, (_, i) => frame(pos(i), i === 0 || i > 77 ? 44 : 40));
  const cut = loopCut(frames, "reps");
  assert.ok(cut.from >= 1 && cut.to <= 77 && (cut.to - cut.from) % 24 === 0, JSON.stringify(cut));
  assert.ok(cut.seam < 0.5 && cut.light < 1 && cut.still > 0.6, JSON.stringify(cut));
  // The moving block is left out of the light measure; a backdrop brightening by one level every 8 frames is caught.
  const drifting = frames.map((f, i) => frame(pos(i), 40 + Math.floor(i / 8)));
  assert.ok(loopCut(drifting, "reps").light > 2.5, JSON.stringify(loopCut(drifting, "reps")));
  // oneway: the movement settles, so the clip ends shortly after.
  const settle = Array.from({ length: 49 }, (_, i) => frame(60 + Math.min(i, 20)));
  const once = loopCut(settle, "oneway");
  assert.equal(once.from, 1);
  assert.ok(once.to >= 20 && once.to <= 26, JSON.stringify(once));
});

test("built scenes are declarative storyboards that pass the style lint", () => {
  const { shots } = parseGainScanBoard(answer(board), { text });
  const built = shots.map(({ pose: _p, motion: _m, anchor: _a, oneWay: _o, ...rest }, i) => ({ ...rest, clip: String(i).repeat(32) }));
  const code = gainscanCode(built);
  const scene = inspectScene(code, "gainscan");
  assert.equal(scene.kind, "storyboard");
  assert.equal(scene.shots.length, 4);
  assert.equal(scene.shots[0].title, "Strong hips, stronger lifts");
  assert.deepEqual(lintScene(code, 4, "gainscan"), []);
  assert.ok(lintScene("export const Scene = () => null;", 4, "gainscan").length);
});

test("the video provider defaults to MuAPI Wan 2.2 and switches to local ComfyUI", () => {
  const saved = process.env.VIDEO_PROVIDER;
  try {
    delete process.env.VIDEO_PROVIDER;
    assert.equal(videoProvider(), "muapi");
    assert.equal(videoModel().model, "wan2.2-image-to-video");
    process.env.VIDEO_PROVIDER = "ComfyUI";
    assert.equal(videoProvider(), "comfyui");
    assert.match(videoModel().label, /local ComfyUI/);
  } finally {
    if (saved == null) delete process.env.VIDEO_PROVIDER; else process.env.VIDEO_PROVIDER = saved;
  }
});

test("the ComfyUI workflow template fills every placeholder with typed values", () => {
  const workflow = JSON.parse(fs.readFileSync(path.join("config", "comfyui", "wan22-i2v.json"), "utf8"));
  const filled = fillWorkflow(workflow, { IMAGE: "still.png", PROMPT: "one rep", NEGATIVE: "blur", FRAMES: 81, SEED: 7, WIDTH: 720, HEIGHT: 1280 });
  assert.doesNotMatch(JSON.stringify(filled), /\{\{/);
  const video = Object.values(filled).find((n) => n.class_type === "WanFirstLastFrameToVideo").inputs;
  assert.deepEqual([video.width, video.height, video.length], [720, 1280, 81]);
  assert.deepEqual(video.start_image, video.end_image);
  assert.equal(Object.values(filled).find((n) => n.class_type === "KSamplerAdvanced").inputs.noise_seed, 7);
  assert.equal(fillWorkflow({ a: "x {{PROMPT}} y" }, { PROMPT: "z" }).a, "x z y");
});

test("a missing MuAPI key or a stopped ComfyUI is reported with a fix", async () => {
  const saved = { HOME: process.env.HOME, KEY: process.env.MUAPI_API_KEY, URL: process.env.COMFYUI_URL };
  try {
    process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-home-"));
    delete process.env.MUAPI_API_KEY;
    const api = await videoStatus("muapi");
    assert.equal(api.ok, false);
    assert.match(api.problem, /MuAPI API key is missing/);
    assert.match(api.fix, /VIDEO_PROVIDER=comfyui/);
    process.env.COMFYUI_URL = "http://127.0.0.1:9";
    const local = await videoStatus("comfyui");
    assert.equal(local.ok, false);
    assert.match(local.problem, /ComfyUI is not answering/);
  } finally {
    for (const [k, v] of [["HOME", saved.HOME], ["MUAPI_API_KEY", saved.KEY], ["COMFYUI_URL", saved.URL]]) if (v == null) delete process.env[k]; else process.env[k] = v;
  }
});

test("every public style declares what it needs on this machine", () => {
  // These draw every picture in code, so they need only the writer and a narrator, which styleRequirements adds itself.
  const drawnInCode = ["atlastoons", "tinycinema", "kutzergast", "flatscience", "inkstage", "toontales"];
  for (const style of STYLES) assert.ok(NEEDS[style.id] && (drawnInCode.includes(style.id) || Object.keys(NEEDS[style.id]).length), style.id);
  assert.deepEqual(Object.keys(NEEDS.lifearc), ["codex"]);
  assert.deepEqual(Object.keys(NEEDS.gainscan), ["codex", "video"]);
});

test("SCAN's head box covers every sampled frame of the clip", () => {
  assert.deepEqual(unionBox([[0.42, 0.21, 0.57, 0.32], null, [0.43, 0.11, 0.58, 0.22]]), [0.42, 0.11, 0.58, 0.32]);
  assert.equal(unionBox([null, null]), null);
});

test("every GainScan variation has its own character, set, prompt, needs and look", async () => {
  const { GAINSCAN_LOOKS, gainscanLook, isGainScan } = await import("../server/gainscan-looks.js");
  const { agentGuide } = await import("../server/guide.js");
  const looks = fs.readFileSync(path.join("src", "gainscan", "looks.tsx"), "utf8");
  assert.equal(GAINSCAN_LOOKS.length, 5);
  assert.equal(new Set(GAINSCAN_LOOKS.map((l) => l.character)).size, 5, "one character per variation");
  for (const look of GAINSCAN_LOOKS) {
    assert.ok(isGainScan(look.id) && gainscanLook(look.id) === look);
    assert.equal(requestStyle(look.id).format, "9:16");
    assert.equal(STYLES.find((s) => s.id === look.id).label, look.label);
    const character = gainscanCharacter(look.character);
    assert.ok(fs.existsSync(character.sheet) && fs.existsSync(character.hero), look.id);
    assert.ok(character.render && character.motion && character.head, look.id);
    const prompt = gainscanPrompt({ theme: look.id, text });
    assert.ok(prompt.includes(`"${look.label}"`) && prompt.includes(character.name) && prompt.includes(look.overlay), look.id);
    assert.ok(agentGuide(look.id).startsWith("# " + look.label));
    assert.ok(NEEDS[look.id]?.codex && NEEDS[look.id]?.video, look.id);
    assert.match(looks, new RegExp(`\\b${look.id}: \\w+`), look.id);
  }
  assert.equal(gainscanLook("gymmotion").id, "gainscan");
  assert.ok(!isGainScan("gainscan10") && !isGainScan("gymmotion"));
});

test("Variation 0 keeps SCAN's storyboard prompt, cut to a beat, with an animated end card", () => {
  const prompt = gainscanPrompt({ theme: "gainscan", text });
  assert.match(prompt, /^You are directing "GainScan Variation 0"/);
  assert.match(prompt, /All shots take place in one gym: /);
  assert.match(prompt, /Studio adds a lime sets × reps tag and the exercise name;/);
  assert.match(prompt, /cut to a fast beat/);
  assert.match(prompt, /over the end card while SCAN stands there/);
  assert.match(prompt, /- end shot \(the LAST passage only, always\): \{"kind":"end","headline":"≤ 20 chars, 2–4 plain words/);
  assert.match(prompt, /Studio shows SCAN in a fixed calm pose, so the end shot has no view, pose or motion/);
  assert.doesNotMatch(prompt, /"cue":"optional word"/);
  // A narrated variation keeps its captions and spoken cues.
  const narrated = gainscanPrompt({ theme: "gainscan3", text });
  assert.match(narrated, /the exercise name and captions/);
  assert.match(narrated, /"cue":"optional word"/);
  assert.doesNotMatch(narrated, /cut to a fast beat/);
});

test("the hook freezes on the frame furthest from the pose and keys targets by muscle", () => {
  // Four 2-pixel frames: the pose, a small move, the peak of the rep, and back near the pose.
  const gray = Uint8Array.from([10, 10, 20, 12, 200, 90, 15, 10]);
  assert.equal(peakFrame(gray, 2), 2);
  assert.equal(targetKey("  Rear Delts "), "rear delts");
});

test("a character with a board can explain on it: board shots play no clip", () => {
  const poppy = gainscanCharacter("poppy");
  assert.ok(poppy.board && fs.existsSync(path.join("public", poppy.board.file)) && poppy.board.area.length === 4);
  assert.equal(gainscanCharacter().board, null);
  const passages = [lines[0], lines[1], "Your glutes do the lifting here, so train them twice a week.", lines[3]];
  const params = { theme: "gainscan2", text: passages.join("\n\n") };
  assert.match(gainscanPrompt(params), /board shot/);
  assert.doesNotMatch(gainscanPrompt({ theme: "gainscan", text }), /board shot/);
  const withBoard = (row) => ({ title: board.title, shots: [board.shots[0], board.shots[1], row, board.shots[3]] });
  const muscles = { kind: "board", board: "muscles", heading: "What it works", muscles: ["Glutes"], view: "back", cues: ["glutes"] };
  const { shots } = parseGainScanBoard(answer(withBoard(muscles)), params);
  assert.deepEqual(shots[2], muscles);
  // Only spoken numbers, only exact cue words, and never without a board, first or last.
  assert.throws(() => parseGainScanBoard(answer(withBoard({ ...muscles, heading: "3 muscles" })), params), /number/);
  assert.throws(() => parseGainScanBoard(answer(withBoard({ ...muscles, cues: ["hips"] })), params), /exact word/);
  assert.throws(() => parseGainScanBoard(answer(withBoard({ kind: "board", board: "compare", heading: "Fix it", wrong: ["Ribs up"], right: [] })), params), /right/);
  assert.throws(() => parseGainScanBoard(answer(withBoard(muscles)), { ...params, theme: "gainscan" }), /no board shots/);
  const week = { kind: "board", board: "week", heading: "Twice a week", days: [5, 2] };
  assert.throws(() => parseGainScanBoard(answer({ title: board.title, shots: [board.shots[0], board.shots[1], { ...board.shots[1], dose: undefined, cue: undefined }, week] }), { ...params, gainscanCta: false }), /last passage/);
  assert.deepEqual(parseGainScanBoard(answer(withBoard(week)), params).shots[2].days, [2, 5]);
  const five = { ...params, text: [...passages.slice(0, 3), passages[2], passages[3]].join("\n\n") };
  // Every explaining passage goes on the board, so two may follow each other.
  assert.deepEqual(parseGainScanBoard(answer({ title: board.title, shots: [board.shots[0], board.shots[1], muscles, week, board.shots[3]] }), five).shots.map((s) => s.kind),
    ["hook", "exercise", "board", "board", "end"]);
  // With a board, the character is on screen only to demonstrate: explaining is the board's job, not a coach shot's.
  assert.match(gainscanPrompt(params), /never a coach shot: POPPY is on screen only to demonstrate/);
  assert.doesNotMatch(gainscanPrompt(params), /for a hook, a tip or a mistake/);
  assert.match(gainscanPrompt({ theme: "gainscan6", text }), /for a hook, a tip or a mistake/);
  // Any explanation fits a points or fact board; a spoken compound number may be shown.
  const rest = { ...params, text: [passages[0], passages[1], "Give them forty-eight hours of rest, because muscle grows between sessions.", passages[3]].join("\n\n") };
  const fact = { kind: "board", board: "fact", heading: "Rest", value: "48 h", note: "between sessions", cues: ["hours"] };
  assert.deepEqual(parseGainScanBoard(answer(withBoard(fact)), rest).shots[2], fact);
  assert.throws(() => parseGainScanBoard(answer(withBoard({ ...fact, value: "72 h" })), rest), /number/);
  const points = { kind: "board", board: "points", heading: "Why rest", points: ["Muscle grows after", "Not during"] };
  assert.deepEqual(parseGainScanBoard(answer(withBoard(points)), rest).shots[2], points);
  // A flow board joins two or three links with arrows.
  const flow = { kind: "board", board: "flow", heading: "How it grows", flow: ["Rest", "Repair", "Growth"], cues: ["rest", "muscle", "grows"] };
  assert.deepEqual(parseGainScanBoard(answer(withBoard(flow)), rest).shots[2], flow);
  assert.throws(() => parseGainScanBoard(answer(withBoard({ ...flow, flow: ["Rest"], cues: undefined })), rest), /flow must be a list of 2–3/);
  // The built scene is a storyboard whose board shot has no clip, and the render gets the board image.
  const built = shots.map(({ pose: _p, motion: _m, anchor: _a, oneWay: _o, from: _f, ...rest }, i) => (rest.kind === "board" ? rest : { ...rest, clip: String(i).repeat(32) }));
  const scene = inspectScene(gainscanCode(built), "gainscan2");
  assert.equal(scene.kind, "storyboard");
  assert.equal(scene.shots[2].board, "muscles");
  assert.deepEqual(gainscanAssets([built[2]]), {});
  assert.deepEqual(gainscanBoardAssets(built, "poppy"), { backdrop: "gainscan/poppy/board.png", area: poppy.board.area, caption: poppy.board.caption, figures: {} });
  assert.equal(gainscanBoardAssets([built[1]], "poppy"), undefined);
  // AIKO (Variation 3) explains on her own board the same way.
  const aiko = gainscanCharacter("aiko");
  assert.ok(aiko.board && fs.existsSync(path.join("public", aiko.board.file)) && aiko.board.area.length === 4);
  assert.match(gainscanPrompt({ ...params, theme: "gainscan3" }), /board shot/);
  assert.deepEqual(parseGainScanBoard(answer(withBoard(muscles)), { ...params, theme: "gainscan3" }).shots[2], muscles);
  assert.equal(gainscanBoardAssets(built, "aiko").backdrop, "gainscan/aiko/board.png");
  // BRUNO (Variation 7) explains on the coach's whiteboard in his gym.
  const bruno = gainscanCharacter("bruno");
  assert.ok(bruno.board && fs.existsSync(path.join("public", bruno.board.file)) && bruno.board.area.length === 4);
  assert.match(gainscanPrompt({ ...params, theme: "gainscan7" }), /board shot/);
  const soft = { ...withBoard(muscles), shots: [...withBoard(muscles).shots.slice(0, 3), { ...board.shots[3], cta: "Logged in GainScan" }] };
  assert.deepEqual(parseGainScanBoard(answer(soft), { ...params, theme: "gainscan7" }).shots[2], muscles);
  assert.equal(gainscanBoardAssets(built, "bruno").backdrop, "gainscan/bruno/board.png");
});

test("GainScan: the held phone's blank screen is tracked through an end clip", () => {
  const w = 60, h = 100;
  const frame = (x, y, lit = 250) => {
    const px = new Uint8Array(w * h * 3).fill(120);
    for (let j = y; j < y + 20; j++) for (let i = x; i < x + 11; i++) px.fill(lit, (j * w + i) * 3, (j * w + i) * 3 + 3);
    return px;
  };
  const track = screenTrack([frame(20, 40), frame(20, 40), frame(21, 40), frame(21, 41), frame(21, 41)], w, h);
  assert.equal(track.length, 5);
  assert.deepEqual(track[0], [20 / w, 0.4, 31 / w, 0.6].map((v) => +v.toFixed(4)));
  assert.equal(screenTrack([frame(20, 40), frame(20, 40, 120)], w, h), null, "a screen missing from a frame is no screen");
  assert.equal(screenTrack([frame(5, 40), frame(40, 40)], w, h), null, "a screen that jumps is not one screen");
});

test("Gorilla Coach closes softly: a habit shared, a quiet app tag and the hook held to four seconds", async () => {
  const { writerGuide, writeTopicNarration } = await import("../server/topic-narration.js");
  const { isSoftCta } = await import("../server/gainscan-looks.js");
  assert.ok(isSoftCta("gainscan7") && !isSoftCta("gainscan2") && !isSoftCta("gainscan"));
  // The narration brief: a soft close for BRUNO, the usual call to action elsewhere, a plain takeaway without the app.
  assert.match(writerGuide({ theme: "gainscan7", text: "x" }), /soft close in the coach's own voice, never a pitch/);
  assert.doesNotMatch(writerGuide({ theme: "gainscan7", text: "x" }), /call to action for GainScan/);
  assert.match(writerGuide({ theme: "gainscan2", text: "x" }), /call to action for GainScan/);
  assert.match(writerGuide({ theme: "gainscan7", text: "x", gainscanCta: false }), /Do not mention GainScan/);
  // The storyboard: BRUNO holds up a phone for the app, and the end card's words give no command.
  const prompt = gainscanPrompt({ theme: "gainscan7", text });
  assert.match(prompt, /the reel closes softly: BRUNO stands relaxed and holds up a phone/);
  assert.doesNotMatch(prompt, /Try GainScan free/);
  const soft = (end) => ({ ...board, shots: [...board.shots.slice(0, 3), shot({ kind: "end", view: "front", ...end })] });
  const parsed = parseGainScanBoard(answer(soft({ headline: "Beat last week", cta: "Logged in GainScan" })), { theme: "gainscan7", text });
  assert.equal(parsed.shots[3].cta, "Logged in GainScan");
  assert.throws(() => parseGainScanBoard(answer(soft({ headline: "Beat last week", cta: "Try GainScan free" })), { theme: "gainscan7", text }), /closes softly.*cannot say "Try"/);
  assert.throws(() => parseGainScanBoard(answer(soft({ headline: "Download it now", cta: "Logged in GainScan" })), { theme: "gainscan7", text }), /closes softly/);
  // Other variations keep their call to action.
  assert.equal(parseGainScanBoard(answer(board), { theme: "gainscan2", text }).shots[3].cta, "Try GainScan free");
  // A hook longer than about four seconds aloud is sent back to the writer.
  // BRUNO's slow voice: one sentence of at most eight words (ten words in two sentences ran five seconds).
  const hook = "Your back rounds because your hips are stuck.";
  assert.match(writerGuide({ theme: "gainscan7", text: "x" }), /ONE sentence of 6–8 words/);
  assert.doesNotMatch(writerGuide({ theme: "gainscan2", text: "x" }), /ONE sentence of 6–8 words/);
  const long = "If your lower back rounds every single time you reach down for the kettlebell, it is because your hips have nowhere to go.";
  const rest = ["Start with wall taps. Send your hips back until they touch the wall. Do two sets of six.",
    "Then kettlebell deadlifts. Aim your hips at that same wall on the way down. Do three sets of eight.",
    "Add one rep next week. I log every set in GainScan, so I always know the number to beat."];
  const draft = (first) => ({ language: "en", brief: { viewer: "lifters", decision: "why the back rounds", detail: "hips", payoff: "a flat back" },
    openings: [[first, rest[0], rest[1]], ["a", "b", "c"], ["d", "e", "f"]], choice: 1, reason: "specific", beats: [first, rest[0], rest[1], "Remember that this is filler.", rest[2]] });
  const two = "Light dumbbells build shoulders. Heavy ones build ego.";
  const answers = [draft(long), draft(two), draft(hook), { cut: "Remember that this is filler.", payoff: "Hinge to the wall.", evidence: "Send your hips back", beats: [hook, ...rest] }];
  const retries = [];
  const result = await writeTopicNarration({ theme: "gainscan7", text: "Hip hinge for a flat back", fromTopic: true, sourceLanguage: "en" },
    async (prompt) => { assert.match(prompt, /soft close/); return JSON.stringify(answers.shift()); }, (stage, attempt, reason) => retries.push(reason));
  assert.equal(result.text.split("\n\n")[0], hook);
  assert.equal(retries.length, 2);
  assert.match(retries[0], /ONE sentence of 6–8 words.*It has 23 words;/);
  assert.match(retries[1], /It has 8 words in more than one sentence/);
});

test("GainScan: POPPY's end shot keeps her hands empty (no phone)", () => {
  const text = "Glutes first.\n\nGlute bridge. Three sets of twelve.\n\nLog it in GainScan.";
  const board = (pose) => JSON.stringify({ title: "Glutes", shots: [
    { kind: "hook", from: 2, muscle: "Glutes" },
    { kind: "exercise", exercise: "Glute Bridge", view: "side", pose: "lying on her back, knees bent", motion: "She lifts her hips, then lowers them.", dose: "3x12" },
    { kind: "end", headline: "Scan your progress", cta: "Try GainScan free", view: "front", pose, motion: "She raises one arm to flex, then lowers it." }] });
  assert.match(gainscanPrompt({ theme: "gainscan2", text }), /POPPY stands relaxed and smiling with both hands on her hips/);
  assert.throws(() => parseGainScanBoard(board("standing, holding a phone with a blank glowing screen"), { text, theme: "gainscan2" }), /no phone in hand/);
  assert.equal(parseGainScanBoard(board("standing relaxed, both hands on her hips"), { text, theme: "gainscan2" }).shots.at(-1).kind, "end");
});

test("the movement library hands a finished clip to a later reel instead of animating it again", async () => {
  const saved = process.env.GAINSCAN_LIBRARY, root = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-moves-"));
  process.env.GAINSCAN_LIBRARY = root;
  try {
    const aiko = gainscanCharacter("aiko"), id = (n) => String(n).repeat(32);
    const register = (n, still, clip) => {
      fs.mkdirSync(path.join(root, "stills", id(n)), { recursive: true });
      fs.mkdirSync(path.join(root, "clips", id(n)), { recursive: true });
      fs.writeFileSync(path.join(root, "stills", id(n), "still.json"), JSON.stringify({ design: { v: 2, character: "aiko", note: aiko.note, set: aiko.set,
        kind: "exercise", exercise: "Glute Bridge", view: "side", pose: "AIKO lies on her back on the mat, knees bent, feet flat.", ...still } }));
      fs.writeFileSync(path.join(root, "clips", id(n), "clip.json"), JSON.stringify({ design: { motion: "She lifts her hips until her body is straight, then lowers them to the mat.", anchor: "Her shoulders stay on the mat.", face: aiko.face },
        still: id(n), frames: 60, fps: 30, loop: "reps", check: { problems: [], seam: 1.2 }, head: [0.1, 0.5, 0.3, 0.6], targets: { glutes: { frame: 20, box: null } }, ...clip }));
      fs.writeFileSync(path.join(root, "clips", id(n), "clip.mp4"), "");
    };
    register(1, {}, {});
    register(2, {}, { check: { problems: [], seam: 0.9 } }); // the same movement and view with a cleaner loop
    register(3, { exercise: "Floor Pullover" }, { check: { problems: ["a different movement"], seam: 1 } }); // kept with problems
    register(4, { exercise: "Squat", note: "AIKO as she was drawn before" }, {}); // an older look
    register(5, { exercise: "Squat", character: "poppy" }, {}); // another character
    register(6, { exercise: "Old Squat" }, { loop: "pingpong", check: undefined }); // never checked
    register(7, { exercise: "Talking Squat" }, { design: { motion: "She squats down, then stands back up." } }); // made before her face was held still
    const moves = gainscanMovements("aiko");
    assert.deepEqual(moves.map((m) => [m.id, m.exercise, m.view]), [[id(2), "Glute Bridge", "side"]]);
    assert.deepEqual(gainscanMovements("scan"), []);

    // The writers are told: the storyboard writer gets the clips by id, the topic writer their names.
    const passages = [lines[0], "Start with hip bridges on the mat. Squeeze at the top and do three sets of fifteen.", "Then bridge again, slower, for three sets of 10."];
    const params = { theme: "gainscan3", text: passages.join("\n\n"), gainscanCta: false };
    assert.match(gainscanPrompt(params), new RegExp(`library shot: AIKO already has[^]*${id(2)}: Glute Bridge, side view\\. AIKO lies on her back`));
    assert.doesNotMatch(gainscanPrompt({ theme: "gainscan", text }), /library shot/);
    const { writerGuide } = await import("../server/topic-narration.js");
    assert.match(writerGuide({ theme: "gainscan3", text: "x" }), /Finished clips of these movements already exist for this reel's character: Glute Bridge\./);
    assert.doesNotMatch(writerGuide({ theme: "gainscan", text: "x" }), /Finished clips of these movements/);

    // A library shot carries the clip and its recorded design; only its words are new, and they are checked as usual.
    const picked = { title: board.title, shots: [{ kind: "hook", from: 2, muscle: "Glutes" },
      { kind: "exercise", move: id(2), exercise: "Hip bridge", dose: "3x15", cue: "fifteen" }, { kind: "exercise", move: id(2), dose: "3x10" }] };
    const { shots } = parseGainScanBoard(answer(picked), params);
    assert.deepEqual(shots[1], { kind: "exercise", view: "side", pose: moves[0].pose, motion: moves[0].motion, anchor: moves[0].anchor, exercise: "Hip bridge", clip: id(2), dose: "3x15", cue: "fifteen" });
    assert.equal(shots[2].exercise, "Glute Bridge");
    assert.equal(shots[0].exercise, "Hip bridge");
    assert.throws(() => parseGainScanBoard(answer({ ...picked, shots: [picked.shots[0], { ...picked.shots[1], move: id(3) }, picked.shots[2]] }), params), /not in the movement library/);
    assert.throws(() => parseGainScanBoard(answer({ ...picked, shots: [picked.shots[0], { ...picked.shots[1], dose: "4x15" }, picked.shots[2]] }), params), /does not say/);

    // A reel made only of library shots draws and animates nothing: no image or video model is asked.
    const task = { log: [] };
    const reel = { ...params, idea: "movement library test " + root };
    const made = await writeGainScanBoard(reel, task, () => {}, async () => ({ text: answer(picked), model: "test", cost: 0 }));
    artworkCheckpoint("gainscan-board", [gainscanPrompt(reel)]).clear();
    assert.deepEqual(made.shots.map((s) => s.clip), [id(2), id(2), id(2)]);
    assert.ok(made.shots.every((s) => !("pose" in s) && !("motion" in s)));
    assert.match(task.log.at(-1), /0 new clips \(0 reused\), 1 from the movement library/);
    assert.deepEqual(Object.keys(gainscanAssets(made.shots)), [id(2)]);
  } finally {
    if (saved == null) delete process.env.GAINSCAN_LIBRARY; else process.env.GAINSCAN_LIBRARY = saved;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
