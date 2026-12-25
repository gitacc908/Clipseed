import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cutUnit, gridOf, trackHint } from "../server/beats.js";
import { beatSpan, beatTiming, spokenParagraphs } from "../server/pipeline/beat.js";
import { parseGainScanBoard } from "../server/board/gainscan.js";
import { defaultMusicLevel, isBeatReel } from "../server/gainscan-looks.js";
import { AURAS, beatAuras, beatTracks, pickBeatTrack } from "../server/beat-tracks.js";

/** A drum loop: a kick on every beat (a heavier one on each bar's first) and a hat between, after `intro` quiet seconds. */
function drums(bpm, seconds, intro = 0) {
  const rate = 11025, x = new Float32Array(Math.round(rate * (seconds + intro))), beat = 60 / bpm;
  for (let b = 0; intro + b * beat < seconds + intro - 0.2; b++) {
    const at = Math.round((intro + b * beat) * rate), gain = b % 4 === 0 ? 1 : 0.6;
    for (let k = 0; k < 900; k++) x[at + k] += gain * Math.exp(-k / 220) * Math.sin(2 * Math.PI * 60 * k / rate);
    const hat = Math.round((intro + (b + 0.5) * beat) * rate);
    for (let k = 0; k < 200; k++) x[hat + k] += 0.15 * Math.exp(-k / 40) * (Math.random() * 2 - 1);
  }
  for (let k = 0; k < intro * rate; k++) x[k] += 0.002 * (Math.random() * 2 - 1);
  return x;
}

test("the beat grid finds the tempo and starts on the first downbeat after a quiet intro", () => {
  const plain = gridOf(drums(150, 20));
  assert.ok(Math.abs(cutUnit(plain.bpm) - 0.4) < 0.004, `cut unit ${cutUnit(plain.bpm)} at ${plain.bpm} BPM`);
  const late = gridOf(drums(150, 20, 3), 150);
  assert.ok(Math.abs(late.bpm - 150) < 0.2, String(late.bpm));
  assert.ok(Math.abs(late.offset - 3) < 0.03, `offset ${late.offset}`);
});

test("slow and very fast tracks are cut on 0.3–0.5 s steps", () => {
  assert.equal(cutUnit(150), 0.4);
  assert.equal(cutUnit(75), 0.4);
  assert.ok(Math.abs(cutUnit(96) - 0.3125) < 1e-9);
  assert.ok(cutUnit(300) >= 0.3 && cutUnit(300) <= 0.5);
});

test("a track's tempo comes from its sidecar or its name", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "beats-"));
  fs.writeFileSync(path.join(dir, "Gym.json"), JSON.stringify({ bpm: 150, offset: 0 }));
  assert.deepEqual(trackHint(path.join(dir, "Gym.mp3")), { bpm: 150, offset: 0 });
  assert.deepEqual(trackHint(path.join(dir, "Rep Pocket 96 BPM.mp3")), { bpm: 96 });
  assert.deepEqual(trackHint(path.join(dir, "Other.mp3")), {});
});

test("only Variation 0 is a beat reel, and its music starts loud", () => {
  assert.equal(isBeatReel("gainscan"), true);
  assert.equal(isBeatReel("gainscan2"), false);
  assert.equal(defaultMusicLevel("gainscan"), 80);
  assert.equal(defaultMusicLevel("gainscan2"), 12);
});

test("a beat reel cuts on the beat and speaks only its closing line on the end card", async () => {
  const kinds = ["hook", "exercise", "exercise", "exercise", "end"];
  const chunks = ["Hook", "Bridge. Three sets of 15.", "Hip thrust. Three sets of 10.", "Kickback. Three sets of 12.", "You won't see it day to day. GainScan does."];
  const P = { fps: 30, music: "", gainScan: { beat: { kinds } } };
  assert.deepEqual(spokenParagraphs(chunks, P), [chunks[4]]);
  assert.deepEqual(spokenParagraphs(chunks, { ...P, muteVoice: true }), []);
  assert.deepEqual(spokenParagraphs(chunks.slice(0, 4), { ...P, gainScan: { beat: { kinds: kinds.slice(0, 4) } } }), []);
  const words = [[{ w: "You", s: 0, e: 0.2 }, { w: "GainScan", s: 2.6, e: 3.2 }]];
  const r = await beatTiming({ P, chunks, voiceDur: 3.4, words, fileSegs: null, maxSeconds: 60 });
  // No music: a steady 150 BPM, cut every 0.4 s. The hook and each demo last 10 steps (4 s).
  assert.equal(r.unit, 0.4);
  assert.equal(beatSpan("hook", 0.4), 10);
  assert.equal(beatSpan("exercise", 0.4), 10);
  assert.deepEqual(r.segments.map((s) => s.start), [0, 4, 8, 12, 16]);
  for (const s of r.segments) assert.ok(Math.abs(s.start / 0.4 - Math.round(s.start / 0.4)) < 1e-6, `cut at ${s.start} is on the grid`);
  assert.equal(r.voiceAt, 16.4);
  assert.deepEqual(r.segments[4].words, [{ w: "You", start: 16.4, end: 16.6 }, { w: "GainScan", start: 19, end: 19.6 }]);
  assert.ok(r.duration >= r.voiceAt + 3.4 + 1.5 - 1e-9, `holds after the line (${r.duration})`);
  assert.equal(r.segments[4].end, r.duration);
  assert.equal(r.segments.slice(0, 4).some((s) => s.words), false);
  // Nothing spoken: the end card still holds for 14 steps, so its clip plays once through.
  const quiet = await beatTiming({ P, chunks, voiceDur: 0, words: [], fileSegs: null, maxSeconds: 60 });
  assert.equal(quiet.voiceAt, null);
  assert.equal(quiet.duration, 21.6);
});

test("Variation 0's end shot is a fixed calm pose, and its storyboard names the soundtrack's aura", (t) => {
  const text = ["Bigger glutes in 2 moves.", "Glute bridge. Three sets of 15.", "Hip thrust. Three sets of 10.", "You won't see it day to day. GainScan does."].join("\n\n");
  const shot = (extra) => ({ view: "side", pose: "He lies on his back.", motion: "He drives his hips up and lowers them.", ...extra });
  const board = (aura) => "```json\n" + JSON.stringify({ title: "Bigger glutes in 2 moves", aura, shots: [{ kind: "hook", from: 2, muscle: "Glutes" },
    shot({ kind: "exercise", exercise: "Glute bridge", dose: "3x15" }), shot({ kind: "exercise", exercise: "Hip thrust", dose: "3x10" }),
    { kind: "end", headline: "See what the mirror misses", cta: "Try GainScan free", view: "front", pose: "He stands.", motion: "He nods." }] }) + "\n```";
  const auras = beatAuras();
  if (!auras.length) return t.skip("no beat tracks in music/beats");
  const { shots } = parseGainScanBoard(board(auras[0]), { text, theme: "gainscan" });
  // The end shot always gets the same calm pose (its clip is made once and reused), whatever the writer sends.
  assert.deepEqual(shots[3], { kind: "end", view: "front", pose: "standing facing the camera, feet shoulder-width apart, hands on his hips, chest up, relaxed and confident",
    motion: "He takes one slow, deep breath, his chest and shoulders rising gently and settling back.", headline: "See what the mirror misses", cta: "Try GainScan free" });
  assert.equal(shots[0].aura, auras[0]);
  // The storyboard keeps the track it chose, so a language version of the reel plays the same one.
  assert.ok(beatTracks().some((t) => t.file === shots[0].track && t.aura === auras[0]), shots[0].track);
  assert.throws(() => parseGainScanBoard(board("sparkly"), { text, theme: "gainscan" }), /"aura" must be one of/);
  assert.equal(parseGainScanBoard(board(undefined), { text, theme: "gainscan" }).shots[0].aura, undefined);
});

test("a beat reel plays the track of its aura it played least recently", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "beats-"));
  for (const [name, aura] of [["a 150 BPM", "dark"], ["b 140 BPM", "dark"], ["c 92 BPM", "smooth"], ["d", "glitter"]]) {
    fs.writeFileSync(path.join(dir, name + ".mp3"), "");
    fs.writeFileSync(path.join(dir, name + ".json"), JSON.stringify({ aura }));
  }
  const tracks = beatTracks(dir);
  // A track whose aura is unknown is left out of the set.
  assert.deepEqual(tracks.map((x) => [x.file, x.aura]), [["beats/a 150 BPM.mp3", "dark"], ["beats/b 140 BPM.mp3", "dark"], ["beats/c 92 BPM.mp3", "smooth"]]);
  assert.deepEqual(beatAuras(tracks), ["dark", "smooth"]);
  assert.ok(Object.keys(AURAS).includes("hype"));
  assert.equal(pickBeatTrack("dark", tracks, {}), "beats/a 150 BPM.mp3");
  assert.equal(pickBeatTrack("dark", tracks, { "beats/a 150 BPM.mp3": 5 }), "beats/b 140 BPM.mp3");
  assert.equal(pickBeatTrack("dark", tracks, { "beats/a 150 BPM.mp3": 5, "beats/b 140 BPM.mp3": 9 }), "beats/a 150 BPM.mp3");
  assert.equal(pickBeatTrack("smooth", tracks, {}), "beats/c 92 BPM.mp3");
  // An aura the set has no track for draws from the whole set; an empty set gives nothing.
  assert.equal(pickBeatTrack("hype", tracks, { "beats/a 150 BPM.mp3": 5 }), "beats/b 140 BPM.mp3");
  assert.equal(pickBeatTrack("dark", [], {}), "");
});

test("Variation 0's spoken line is sent back until it is one short, plain sentence naming GainScan", async () => {
  const { writeTopicNarration, writerGuide } = await import("../server/topic-narration.js");
  assert.match(writerGuide({ theme: "gainscan", text: "x" }), /one short, plain sentence \(6–12 words/);
  assert.match(writerGuide({ theme: "gainscan", text: "x" }), /5–6 exercises/);
  const hook = "Strong core, zero crunches.";
  const notes = ["Plank. Keep your hips level. Three sets of thirty seconds.", "Dead bug. Keep your low back flat. Three sets of ten.",
    "Side plank. Hold a straight line. Three sets of twenty seconds.", "Bird dog. Reach long. Three sets of ten per side.", "Glute bridge. Squeeze at the top. Three sets of fifteen."];
  const close = "Track every set and watch your progress with GainScan.";
  const filler = "Remember that this is filler.";
  const draft = (last) => ({ language: "en", brief: { viewer: "home trainees", decision: "which core moves", detail: "no crunches", payoff: "a stronger core" },
    openings: [[hook, notes[0], notes[1]], ["a", "b", "c"], ["d", "e", "f"]], choice: 1, reason: "plain", beats: [hook, ...notes, filler, last] });
  // The wordy line from a real reel (2026-12-11), then one without the app, then a good one.
  const wordy = "Five moves, zero crunches, and your neck finally gets the day off. Log every hold and rep in GainScan and watch the numbers climb.";
  const answers = [draft(wordy), draft("Log every single rep you do."), draft(close),
    { cut: filler, payoff: "Five core moves.", evidence: "Dead bug", beats: [hook, ...notes, close] }];
  const retries = [];
  const result = await writeTopicNarration({ theme: "gainscan", text: "A stronger core with no equipment", fromTopic: true, sourceLanguage: "en" },
    async () => JSON.stringify(answers.shift()), (stage, attempt, reason) => retries.push(reason));
  assert.equal(result.text.split("\n\n").at(-1), close);
  assert.equal(retries.length, 2);
  assert.match(retries[0], /ONE short, plain sentence of 6–12 everyday words.*It has 24 words\./);
  assert.match(retries[1], /It has 6 words and does not name GainScan/);
});
