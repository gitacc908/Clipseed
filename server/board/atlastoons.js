// Atlas Toons storyboards (style id atlastoons). The atlas-toons skill (prompts/atlastoons) directs: its guide, its example
// scene code and frames of its example film go to the writer. The writer plans one film, builds the cast and sets, then
// builds every scene in 3D code. Each scene runs in a real page and is looked at before it is accepted.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "../config.js";
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { estimateSegments } from "../kutzergast-stage.js";
import { openStage, readScene } from "../atlastoons-stage.js";
import { findCue } from "../../shared/ifyou.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { SOUNDS, timeScenes } from "../../shared/atlastoons.ts";

// The limits are what the writer is asked for. Code somewhat over them is kept: writing it again takes longer than it is worth.
const PARALLEL = 6, WORLD_LIMIT = 30000, SCENE_LIMIT = 14000, OVER = 1.5, TRIES = 4;
const SKILL = path.join(ROOT, "prompts", "atlastoons");
export const BENCHMARK = path.join(SKILL, "benchmark.jpg");
const skill = (file) => fs.readFileSync(path.join(SKILL, file), "utf8").trim();
/** The skill's directing steps, without the parts about files and commands that Studio does itself. */
export const directing = () => skill("SKILL.md").replace(/^---[\s\S]*?---\s*/, "").split(/\nThe Rat Bonus is a dramatization/)[0].trim();

export const atlasCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { AtlasToons, type AtlasShot } from "../src/atlastoons";
const shots: AtlasShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <AtlasToons {...props} shots={shots} />;
`;

const TASK = "\n\n---\n\n# ЗАДАНИЕ ОТ СТУДИИ\n\n"; // server/claude.js sends everything above this line as the cached system prompt
const studio = `# How Studio runs the skill
Studio does the project work the skill describes by hand: it records the voice, times the captions and cuts to it, writes the score, renders and checks the MP4. Ignore its commands, files and example paths. Your part is the direction and the 3D scenes.
- One narration paragraph is one scene of about four to nine seconds, filmed in two to four views. A view is one camera set-up; it changes on a spoken word.
- Nothing may be timed by a fixed film second: tie every event to its cue's word.
- No caption, title, sign, prop or arrow may cover a face, at any moment.

# The bar
The attached benchmark sheet shows frames of the skill's own film, The Rat Bonus. Its story, sets and players are taken: never reuse them. Match how much is built: full sets that reach past every edge of the frame, warm key light against cool shadow, dark outlines on players and hero props, many small modelled details (planks, bolts, tiles, windows, ropes), big readable poses, and a new camera idea in every view. Bare floors, empty skies behind a lone player, floating objects and flat diagrams fail.`;
const direct = () => [studio, "# The skill\n" + directing()].join("\n\n");
const building = () => [direct(), skill("engine.md"), "# Worked example from the skill\nStudy how the sets are dressed, how players are blocked, how each shot has its own camera path and how one set becomes day and night. It runs in its own page with absolute film times and slightly different helpers; Studio's engine guide above is the one that counts. Take the craft and none of the content.\n```js\n" + skill("example/redo.js") + "\n```"].join("\n\n");
const note = (params) => { const s = [params.idea, params.plot].filter((v) => typeof v === "string" && v.trim()).join(" ").slice(0, 3000); return s ? "\nThe author's direction: " + JSON.stringify(s) : ""; };
const numbered = (lines) => lines.map((l, i) => `${i + 1}. ${l}`).join("\n");

// ───────────── 1. the film plan ─────────────
export const planPrompt = (params, lines) => direct() + "\n\n" + skill("engine.md") + TASK +
`Direct this short: ${lines.length} scenes, one per narration paragraph. Read all of it first. Sketch the decision, its immediate consequence, the missing information and the reveal, then design one small 3D world for them.
Return JSON only:
{"title":"2–5 words","look":"palette with hex values, day and night light, what the places feel like","kit":[{"name":"painter","call":"painter(p)","what":"for a player: every person(...) option and added part that makes them recognisable. For a set or prop: size in units, where it stands, what it is made of, its moving parts and how to move them"}],"payoff":"the early detail that changes its meaning at the end","shots":[{"title":"2–5 words","story":"the two or three distinct changes in order, and the word each lands on","views":[{"shows":"who and what is where in the frame, the pose and the mood","camera":"framing, path and why"}],"cues":[{"id":"paint","phrase":"words exactly as spoken","cut":true,"sound":"pop"}],"labels":{"place":"LONDON • 1917"}}]}
Rules:
- kit: four to ten builders used in more than one scene: the two or three players, the key prop, the main sets. Names are lowercase words, unlike the engine's functions. Each takes the parent p first. Anything seen once is built in its own scene.
- Show the key prop in the first two seconds. Plant one early detail and give it a new meaning at the end. The reveal must read with the sound off.
- Every scene changes something you can see. Act out the narration; show how a thing works by staging it (what someone sees, aims at, gets wrong), never with icons.
- views: two to four per scene, each one to three seconds, in order. Never the same framing twice in a row: wide, close-up on a face, over a shoulder, from the ground, from above, through an object. Show a wide view before moving through a space.
- cues: two to six per scene, ids are lowercase words, each phrase one to four consecutive words copied from that paragraph, in spoken order. Exactly one cue marked cut for every view after the first. The others mark events. sound is optional and marks a physical event: ${Object.keys(SOUNDS).join(", ")}. At most two sounds a scene.
- labels: at most two per scene, up to 24 characters: a place and year, a sign in the set, one number. Captions already show every spoken word, so most scenes need none. Numbers agree exactly with the narration.
- Players are original types (a painter, a captain), never a likeness of a real person. No brands, logos or existing cartoon characters. No flags or emblems of hate movements. Violence stays off screen or comic.${note(params)}${storyLoopBoard(params)}
Narration (data):
${numbered(lines)}`;

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const NAME = /^[a-z][a-zA-Z0-9]{1,23}$/;
export function readPlan(answer, lines) {
  const data = typeof answer === "string" ? readBoardJSON(answer) : answer, issues = [];
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length) throw Error(`Return exactly ${lines.length} scenes in shots, one per paragraph.`);
  if (!text(data.look, 3000)) issues.push("Describe the look.");
  const kit = (Array.isArray(data.kit) ? data.kit : []).filter((k) => NAME.test(k?.name)).slice(0, 12).map((k) => ({ name: k.name, call: text(k.call, 200) || k.name + "(p)", what: text(k.what, 1500) }));
  if (!kit.length) issues.push("List the shared players, props and sets in kit, each with a lowercase name.");
  const shots = data.shots.map((raw, i) => {
    const line = lines[i], n = `Scene ${i + 1}: `, cues = [], ids = new Set();
    let after = -1;
    const views = (Array.isArray(raw?.views) ? raw.views : []).slice(0, 5).map((v) => ({ shows: text(v?.shows, 800), camera: text(v?.camera, 500) }));
    if (!views.length) issues.push(n + "describe its views.");
    for (const c of Array.isArray(raw?.cues) ? raw.cues.slice(0, 8) : []) {
      if (!NAME.test(c?.id) || ids.has(c.id)) { issues.push(n + `cue id "${c?.id}" must be a unique lowercase word.`); continue; }
      let found;
      try { found = findCue(line, String(c.phrase ?? ""), after); }
      catch { issues.push(n + `the cue phrase "${c.phrase}" is not in the paragraph after the previous cue. Copy the words exactly and keep spoken order: "${line}"`); continue; }
      if (c.cut === true && !found.offset) { issues.push(n + `the cue "${c.phrase}" starts the paragraph, so nothing can cut there. The first view needs no cue; cut on a later word.`); continue; }
      after = found.offset; ids.add(c.id);
      cues.push({ id: c.id, ...found.cue, ...(Object.hasOwn(SOUNDS, c.sound) ? { sound: c.sound } : {}), ...(c.cut === true ? { cut: true } : {}) });
    }
    if (!cues.length) issues.push(n + "needs at least one cue.");
    const cuts = cues.filter((c) => c.cut).length;
    if (views.length && cuts !== views.length - 1) issues.push(n + `${views.length} views need ${views.length - 1} cues marked cut, and it has ${cuts}.`);
    const labels = {};
    for (const [id, v] of Object.entries(raw?.labels && typeof raw.labels === "object" ? raw.labels : {}).slice(0, 3)) {
      if (!NAME.test(id) || !text(v, 80)) continue;
      if (text(v, 80).length > 28) issues.push(n + `label "${text(v, 80)}" is longer than 24 characters.`);
      labels[id] = text(v, 28);
    }
    const story = text(raw?.story, 1500);
    if (!story) issues.push(n + "describe the story of the scene.");
    return { title: text(raw?.title, 60) || `Scene ${i + 1}`, story, cues, labels, plan: { views } };
  });
  if (issues.length) throw Error(issues.slice(0, 12).join("\n"));
  return { title: text(data.title, 80), look: text(data.look, 3000), payoff: text(data.payoff, 800), kit, shots };
}

// ───────────── 2. the cast and sets ─────────────
const viewsOf = (s) => s.plan.views.map((v, n) => `n=${n}: ${v.shows} Camera: ${v.camera}`).join(" | ");
export const worldPrompt = (plan) => building() + TASK +
`Build the shared world of the short "${plan.title}": the functions every scene will call. They set the quality of the whole film, so give them the detail of the benchmark.
Look: ${plan.look}
Payoff: ${plan.payoff}
Functions to declare, with these names and signatures:
${plan.kit.map((k) => `- ${k.call} [name ${k.name}]: ${k.what}`).join("\n")}
How the scenes use them: ${plan.shots.map((s, i) => `${i + 1}. ${s.story} (${viewsOf(s)})`).join("\n")}
- Declare plain functions, and constants for the palette. A player returns what person(...) returned, with its costume added. A set or prop builds itself under its parent and returns {root, ...} with its moving parts, plus a pose(...) function if it moves. Batch what is still. Outline players and hero props with edge.
- Sets reach past the frame on every side a camera may look, with a foreground, a middle and a background. Two sets that appear in one scene are switched by root.visible, so each is complete by itself. Sets do not call light or look.
- Also declare showcase(), the scene Studio looks at your world through. It builds every player, prop and set, calls light, and returns (s,u,n,v)=>{…} that shows, by s: 0 to 1 the players together in the main set, 1 to 2 the key prop close and large, 2 to 3 the main set wide, 3 to 4 a second set, or the main set at night (hide what does not belong).
- Up to ${WORLD_LIMIT} characters. Words on signs are passed in as arguments.
Return one \`\`\`js block with the declarations and nothing else.`;

// ───────────── 3. one scene ─────────────
function sceneBrief(plan, lines, segments, i) {
  const s = plan.shots[i], timed = timeScenes(plan.shots, segments)[i], row = (k) => plan.shots[k] && `Scene ${k + 1} "${plan.shots[k].title}": ${plan.shots[k].story} (${viewsOf(plan.shots[k])})`;
  return `Film: "${plan.title}". Look: ${plan.look}
Payoff: ${plan.payoff}
${i ? "Before: " + row(i - 1) + "\n" : "This is the opening: the key prop is large and readable from the first frame.\n"}THIS IS SCENE ${i + 1} of ${lines.length}, "${s.title}".
Narration: "${lines[i]}"
Story: ${s.story}
Views: ${viewsOf(s)}
${plan.shots[i + 1] ? "After: " + row(i + 1) + "\n" : "This is the last scene. The picture holds about a second after the voice ends: land the reveal and let the players react.\n"}Length about ${(timed.end - timed.start).toFixed(1)} s (d). Cues at about: ${s.cues.map((c) => `at.${c.id} = ${timed.at[c.id].toFixed(2)} on "${c.phrase}"${c.cut ? " (CUT to the next view)" : ""}${c.sound ? ` (sound: ${c.sound})` : ""}`).join("; ")}. The real recording will shift these, so use the names.
Labels: ${Object.keys(s.labels).length ? Object.entries(s.labels).map(([k, v]) => `L.${k} = "${v}"`).join("; ") : "none, so put no words in the picture"}.`;
}
export const scenePrompt = (plan, lines, segments, i, world) => building() +
`\n\n# The world of this film\nThese functions exist in every scene. Call them; do not redeclare or restyle them.\n\`\`\`js\n${world}\n\`\`\`` + TASK +
sceneBrief(plan, lines, segments, i) + `
Build it: create the light, the sets and the players it needs, then return (s,u,n,v)=>{…}. Pose every player and call look in every view, and write a separate branch for each n. Each view has its own camera path that keeps moving, with the subject large and clear of the edges. Stage each event on its cue with anticipation before and a reaction after. Give hands something to do, keep standing feet still, turn heads before bodies, and keep props out of faces. Before you answer, work out from the camera distance and the frame's size that each subject really is in frame and not behind something.
Up to ${SCENE_LIMIT} characters. Return one \`\`\`js block with only the scene's code.`;

export const lookPrompt = (what, brief, code, notes, final) => building() + TASK + `${brief}

You built this and Studio filmed it: the first attached picture is your ${what}, with the time in each corner, three frames per view; the second is the skill's benchmark sheet.
Your code:
\`\`\`js
${code}
\`\`\`
${notes ? `The director's notes, which must be answered: ${notes}\n` : ""}Look at the pictures as a demanding director at phone size. Check in order: is the subject of each view instantly readable, large and inside the frame; does the story visibly happen, on time, with the sound off; is any face covered by a prop, a caption, a sign or the frame edge; do limbs, props and players pass through each other, float or slide; is the camera inside or behind something; are there bare floors, empty backgrounds or black areas where the benchmark is full; do views differ from each other.
${final ? "" : "A first build almost always has something worth fixing. "}If nothing on that list needs work, answer KEEP and one sentence. Otherwise fix the most visible problems, keep what works, and return the complete corrected code in one \`\`\`js block.`;

export const reviewPrompt = (plan, lines) => direct() + TASK + `The attached pictures are the whole short "${plan.title}" in order, one frame every second or so, each stamped with its film time; the last picture is the skill's benchmark sheet.
${plan.shots.map((s, i) => `${i + 1}. "${lines[i]}" → ${s.story}`).join("\n")}
Payoff: ${plan.payoff}
Name the scenes that let the film down: the event in the narration is not visible, a player or prop changes design, the frame is empty or confusing, a face is covered, two neighbours look the same, the reveal does not read. Up to ${Math.max(2, Math.round(lines.length / 3))}, the worst first, and none if the film holds.
Return JSON only: {"redo":[{"shot":3,"notes":"what is wrong and what to build or film instead, concretely"}]}`;

const fenced = (answer) => String(answer).match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/i)?.[1]?.trim();

// ───────────── the finished board ─────────────
export function validateAtlasToons(shots, lines) {
  if (!Array.isArray(shots) || shots.length !== lines.length) throw Error("Use an Atlas Toons storyboard with one scene per paragraph.");
  if (shots[0].world !== undefined) { const p = readScene(shots[0].world, { limit: WORLD_LIMIT * OVER }); if (p.length) throw Error("Shared world: " + p[0]); }
  shots.forEach((s, i) => {
    const p = readScene(s.draw, { limit: SCENE_LIMIT * OVER });
    if (p.length) throw Error(`Scene ${i + 1}: ${p[0]}`);
    if (!Array.isArray(s.cues) || !s.labels || typeof s.labels !== "object") throw Error(`Scene ${i + 1} is incomplete.`);
    for (const c of s.cues) try { cueOffset(lines[i], c); } catch { throw Error(`Scene ${i + 1}: the narration no longer says "${c.phrase}". Write the storyboard again for the changed text.`); }
  });
  return shots;
}

async function inBatches(items, size, fn) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
export const atlasPrompt = (params) => planPrompt(params, splitText(params.text, true));

export async function writeAtlasToons(params, task, onStage = () => {}, ask = askClaude, stageOf = openStage) {
  const lines = splitText(params.text, true), segments = estimateSegments(lines);
  let model, cost = 0, priced = true;
  const say = async (prompt, images = []) => {
    throwIfStopped(task);
    const reply = await ask(prompt, task, () => {}, images.length ? { images, needsClaude: true } : undefined);
    throwIfStopped(task);
    model = reply.model;
    if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
    return reply.text;
  };

  onStage("Directing the cartoon");
  const planned = planPrompt(params, lines), planCache = artworkCheckpoint("atlastoons-plan", [planned]);
  let plan = planCache.read()?.plan;
  for (let attempt = 1, feedback = ""; !plan; attempt++) {
    const answer = await say(planned + feedback, [BENCHMARK]);
    try { plan = readPlan(answer, lines); planCache.save({ plan }); }
    catch (e) {
      recordCheck(task, "storyboard", attempt >= 3 ? "fail" : "retry", { reason: e.message, attempt });
      if (attempt >= 3) throw e;
      feedback = `\nYour previous answer: ${answer.slice(0, 60000)}\nCorrect these problems and return the complete JSON again: ${e.message}`;
    }
  }

  const stage = await stageOf(), folder = fs.mkdtempSync(path.join(os.tmpdir(), "atlastoons-"));
  const board = (world, i, draw) => plan.shots.map((s, k) => ({ ...s, draw: k === i ? draw : "", ...(k ? {} : { world }) }));
  /** What is wrong with a piece of code: rules first, then the scene itself. "hard" problems may not ship. */
  const test = async (shots, segs, i, code, rules, soft = false) => {
    const broken = readScene(code, rules);
    if (broken.length) return { hard: broken, problems: broken };
    let seen;
    try { seen = await stage.inspect(shots, segs, i); } catch (e) { return { hard: [e.message], problems: [e.message] }; }
    const hard = seen.problems.filter((p) => /throws|face|two different pictures|is empty|takes \d+ ms/.test(p));
    return { hard, problems: soft ? seen.problems.filter((p) => /throws|two different/.test(p)) : seen.problems };
  };
  /** Ask for code until it passes, then let the writer look at it. Returns the best code that passed. */
  const produce = async ({ name, first, start, check, picture, brief, looks, notes = "" }) => {
    let passed = start, feedback = "";
    for (let attempt = 1; !passed; attempt++) {
      const answer = await say(first + feedback, [BENCHMARK]), code = fenced(answer), missing = ["Return the code in one ```js block."];
      const result = code ? await check(code) : { hard: missing, problems: missing };
      if (!result.problems.length || (attempt >= TRIES && !result.hard.length)) { passed = code; if (result.problems.length) recordCheck(task, "storyboard", "flag", { reason: `${name}: ${result.problems.join(" ")}` }); break; }
      recordCheck(task, "storyboard", attempt >= TRIES ? "fail" : "retry", { reason: `${name}: ${result.problems.join(" ")}`, attempt });
      if (attempt >= TRIES) throw Error(`${name} could not be built: ${result.problems[0]}`);
      feedback = `\nYour previous code:\n\`\`\`js\n${(code ?? answer).slice(0, 60000)}\n\`\`\`\nStudio ran it and found these problems. Fix them and return the complete code again:\n- ${result.problems.join("\n- ")}`;
    }
    for (let look = 1; look <= looks; look++) {
      const prompt = lookPrompt(name, brief, passed, look === 1 ? notes : "", look > 1), images = [await picture(passed, look), BENCHMARK];
      let better = fenced(await say(prompt, images));
      if (!better) break;
      let result = await check(better);
      if (result.problems.length) {
        better = fenced(await say(prompt + `\nYou answered with this code:\n\`\`\`js\n${better.slice(0, 60000)}\n\`\`\`\nStudio ran it and found: ${result.problems.join(" ")}\nReturn the complete code with these fixed.`, images)) ?? better;
        result = await check(better);
      }
      if (result.problems.length) { recordCheck(task, "storyboard", "note", { reason: `${name}: kept the earlier build, the revision had problems. ${result.problems[0]}` }); break; }
      passed = better;
    }
    return passed;
  };

  try {
    onStage("Building the cast and sets");
    const worldAsk = worldPrompt(plan), worldCache = artworkCheckpoint("atlastoons-world", [worldAsk]);
    let world = worldCache.read()?.code;
    if (!world) {
      const segs = [{ text: "", words: [], start: 0, end: 4 }], shots = (code) => [{ title: "World", story: "", cues: [], labels: {}, world: code, draw: "return showcase()" }];
      world = await produce({ name: "world showcase", first: worldAsk, looks: 2, brief: `The shared world of the short "${plan.title}". Look: ${plan.look}\n${plan.kit.map((k) => `- ${k.call}: ${k.what}`).join("\n")}\nshowcase() shows the players (0–1 s), the key prop (1–2 s), the main set (2–3 s) and a second set (3–4 s).`,
        check: (code) => test(shots(code), segs, 0, code, { limit: WORLD_LIMIT * OVER, declares: [...plan.kit.map((k) => k.name), "showcase"] }, true),
        picture: (code, look) => stage.sheet(path.join(folder, `world-${look}.jpg`), shots(code), segs, 0, [0.2, 0.8, 1.2, 1.8, 2.2, 2.8, 3.2, 3.8], 4) });
      worldCache.save({ code: world });
    }
    let done = 0;
    const count = () => onStage(`Building the scenes · ${done}/${lines.length}`);
    count();
    const buildScene = (i, start, notes, looks) => produce({ name: `scene ${i + 1}`, start, notes, looks, first: scenePrompt(plan, lines, segments, i, world),
      brief: sceneBrief(plan, lines, segments, i) + "\nThe world functions, which exist already:\n```js\n" + world + "\n```",
      check: (code) => test(board(world, i, code), segments, i, code, { limit: SCENE_LIMIT * OVER }),
      picture: (code, look) => stage.sheet(path.join(folder, `scene-${i + 1}-${notes ? "redo" : "look"}-${look}.jpg`), board(world, i, code), segments, i) });
    const caches = lines.map((_, i) => artworkCheckpoint("atlastoons-scene", [scenePrompt(plan, lines, segments, i, world)]));
    const draws = await inBatches(lines, PARALLEL, async (_, i) => {
      const kept = caches[i].read()?.code, code = kept ?? (await buildScene(i, undefined, "", 2));
      if (!kept) caches[i].save({ code });
      done++; count();
      return code;
    });

    const film = () => plan.shots.map(({ plan: _, ...s }, i) => ({ ...s, draw: draws[i], ...(i ? {} : { world }) }));
    // The whole film once, in order: the scenes were built side by side, so this is the first look at how they cut together.
    onStage("Reviewing the whole film");
    const reviewCache = artworkCheckpoint("atlastoons-review", [draws, world]);
    let redo = reviewCache.read()?.redo;
    if (!redo) {
      try {
        const end = segments.at(-1).end, step = Math.max(1, end / 64), times = Array.from({ length: Math.floor(end / step) }, (_, k) => (k + 0.4) * step), pages = [];
        for (let k = 0; k < times.length; k += 32) pages.push(await stage.sheet(path.join(folder, `film-${k}.jpg`), film(), segments, null, times.slice(k, k + 32), 8));
        const answer = readBoardJSON(await say(reviewPrompt(plan, lines), [...pages, BENCHMARK]));
        redo = (Array.isArray(answer?.redo) ? answer.redo : []).filter((r) => Number.isInteger(r?.shot) && r.shot >= 1 && r.shot <= lines.length && text(r.notes, 1500)).slice(0, Math.max(2, Math.round(lines.length / 3)));
        reviewCache.save({ redo });
      } catch (e) { throwIfStopped(task); redo = []; recordCheck(task, "storyboard", "flag", { reason: "The film review did not finish: " + e.message }); }
    }
    let again = 0;
    await inBatches(redo, PARALLEL, async ({ shot, notes }) => {
      onStage(`Rebuilding after the film review · ${++again}/${redo.length}`);
      recordCheck(task, "storyboard", "retry", { reason: `Scene ${shot}: ${text(notes, 300)}` });
      try { draws[shot - 1] = await buildScene(shot - 1, draws[shot - 1], text(notes, 1500), 1); caches[shot - 1].save({ code: draws[shot - 1] }); }
      catch (e) { throwIfStopped(task); recordCheck(task, "storyboard", "flag", { reason: `Scene ${shot} kept its first build: ${e.message}` }); }
    });
    const shots = validateAtlasToons(film(), lines);
    return { shots, title: plan.title, text: lines.join("\n\n"), code: atlasCode(shots), model, cost: priced ? cost : undefined };
  } finally {
    await stage.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
