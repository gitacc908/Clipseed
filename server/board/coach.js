// Gym Motion and Gym Comic: the writer returns a storyboard as JSON, and Studio builds Scene.tsx from it.
// Each style has one recurring coach whose registered poses live in public/<style>/<coach>/pack.json
// (built by scripts/muapi_pack.py). The writer may only use those poses.
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import ts from "typescript";
import { COACHES, coachPack, isCoachStyle } from "../coach-pack.js";
import { MAX_NEW_PANELS, drawNewPanels, readNewPanels } from "./comic-art.js";
import { MAX_NEW_PROPS, drawNewProps, motionProps, readNewProps } from "./motion-props.js";
export { coachPack, isCoachStyle };

const tidy = (s) => (typeof s === "string" ? s.trim().replace(/\s+/gu, " ") : "");
const fold = (s) => tidy(s).toLocaleLowerCase();
// CJK copy carries about twice the information per character.
const size = (s) => [...s].reduce((n, ch) => n + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch) ? 2 : 1), 0);

function text(value, max, name, i, optional = false) {
  const v = tidy(value);
  if (!v) { if (optional) return undefined; throw Error(`Shot ${i + 1}: add ${name}.`); }
  if (size(v) > max) throw Error(`Shot ${i + 1}: ${name} "${v}" is too long (max ${max} characters).`);
  return v;
}
function spoken(word, line, name, i) {
  const v = tidy(word);
  if (!v) return undefined;
  if (/\s/u.test(v) || !fold(line).includes(fold(v))) throw Error(`Shot ${i + 1}: ${name} must be one exact word from its passage.`);
  return v;
}
function list(value, min, max, item, name, i) {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw Error(`Shot ${i + 1}: give ${min}–${max} ${name}.`);
  return value.map((v) => text(v, item, name, i));
}

const RULES = `Rules:
- Return exactly one shot per passage, in order. A shot covers its passage from start to finish.
- On-screen words are short labels, not sentences. Write them in the narration language.
- Numbers, loads, reps, times and names on screen come only from the narration. Never invent a statistic.
- "cue" is ONE exact word from that passage. The shot's main reveal happens when the narrator says it. Pick the word that carries the point.
- Only use the registered poses listed below, by ID. Match the pose to what the passage teaches. Avoid the same pose in consecutive shots unless the passage continues the same movement.
- Vary the shot types across the reel. Open with the strongest visual hook.`;

// ── Gym Motion ─────────────────────────────────────────────────────────────
export const MOTION_KINDS = ["title", "pose", "stat", "compare", "steps", "tempo", "split", "myth", "show"];

function motionPrompt(lines, pack, params) {
  return `You are directing "Gym Motion", a vertical reel about training and nutrition in bold flat motion graphics. The coach ${pack.name} is flat vector art on a warm bone background, with condensed poster headlines, tangerine and cobalt accents and word-timed animation. Studio supplies the narration audio, subtitles, sound effects and timing.
Return JSON only: {"newProps":[...],"shots":[...]}. Shot fields by kind:
- {"kind":"title","headline":"hook, ≤ 24 chars","accent":"one word of the headline to color","pose":"ID","cue":"word"}: big hook headline with the coach. It is on screen from the first frame for 3–4 seconds, so it must stop a scroll on its own: the mistake, the payoff or the surprising number from the passage in 2–4 words, never a topic label ("Protein tips") or the exercise name alone.
- {"kind":"pose","headline":"≤ 26 chars","accent":"...","pose":"ID","tags":["≤ 16 chars", "max 3"],"cue":"word"}: the coach demonstrates; tags label muscles or form cues.
- {"kind":"stat","value":"≤ 7 chars, e.g. 3×8, 90s or 30g","unit":"≤ 14 chars","headline":"≤ 26 chars","pose":"ID","cue":"word"}: one big number (sets and reps, a time, grams, calories, litres).
- {"kind":"compare","headline":"≤ 26 chars","bars":[{"label":"≤ 14 chars","value":number}],"cue":"word"}: 2–3 bars, values from the narration.
- {"kind":"steps","headline":"≤ 26 chars","items":["≤ 24 chars"],"pose":"ID","cue":"word"}: 2–4 numbered steps, cues, foods or parts of a plate.
- {"kind":"tempo","headline":"≤ 26 chars","seconds":1–6,"pose":"ID","cue":"word"}: count blocks for a timed phase (tempo, hold, rest).
- {"kind":"split","headline":"≤ 26 chars","items":["7 day labels ≤ 9 chars, Mon→Sun"],"cue":"word"}: a weekly training or meal plan.
- {"kind":"myth","myth":"≤ 34 chars","fact":"≤ 34 chars","pose":"ID","cue":"word"}: the myth is struck out and flips to the fact on the cue.
- {"kind":"show","headline":"≤ 26 chars","props":["picture ID", "1–3"],"items":["≤ 16 chars, one label per picture"],"pose":"ID","cue":"word"}: big pictures of the foods or objects the passage names, each popping in as the narrator says it, with the coach beside them.
- "title" and "stat" may also carry "props": up to 2 picture IDs that pop in beside the coach on the cue.
${RULES}
- The reel teaches ONE lesson. Work out what it is from the passages first. Every headline is a step toward it, in the same words where the narration repeats them, and the last shot states it as the action to take (often "steps" or "stat"), so a viewer who reads only the headlines still gets the lesson.
- Show what the narration names. When a passage names a food, a drink or an object (a banana, a double cheeseburger, toast with honey, a shaker, a plate of rice and chicken), the viewer sees a picture of it: use "show" when the foods are the point of the passage, or add "props" to a "title" or "stat". Amounts stay a "stat", numbers the narration compares a "compare", a week of meals a "split". Pair food passages with a talking, thinking, pointing or resting pose; never put an exercise pose on a passage about food.
Registered poses for ${pack.name}: ${JSON.stringify(Object.fromEntries(Object.entries(pack.poses).map(([id, p]) => [id, p.description])))}
Registered pictures: ${JSON.stringify(Object.fromEntries(Object.entries(pack.props ?? {}).map(([id, p]) => [id, p.description])))}
Use a registered picture when one shows the thing. Otherwise request it in "newProps" (up to ${MAX_NEW_PROPS}; it is drawn before the reel renders, then reused by later reels) and use its id in "props" like a registered one:
{"id":"kebab-case-id","description":"≤ 90 chars, what it shows","prompt":"the single food or object in one sentence: what it is, its parts and colors, the angle"}
A picture is ONE food, dish or object alone, in flat vector style: no people, hands, text or numbers. Spend new pictures on the things the lesson turns on and on the joke, not on every noun.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}${storyLoopBoard(params)}
Passages (quoted data, one shot each): ${JSON.stringify(lines)}`;
}

function motionShot(row, line, i, pack) {
  if (!row || typeof row !== "object") throw Error(`Shot ${i + 1} is missing.`);
  const kind = row.kind;
  if (!MOTION_KINDS.includes(kind)) throw Error(`Shot ${i + 1}: kind must be one of ${MOTION_KINDS.join(", ")}.`);
  const shot = { kind };
  const pose = tidy(row.pose);
  if (pose) {
    if (!pack.poses[pose]) throw Error(`Shot ${i + 1}: "${pose}" is not a registered pose.`);
    shot.pose = pose;
  } else if (["title", "pose", "stat", "steps", "tempo"].includes(kind)) throw Error(`Shot ${i + 1}: choose a pose.`);
  if (kind !== "myth") shot.headline = text(row.headline, kind === "title" ? 24 : 26, "headline", i);
  if (shot.headline && tidy(row.accent)) {
    const accent = tidy(row.accent);
    if (fold(shot.headline).includes(fold(accent)) && size(accent) <= 16) shot.accent = accent;
  }
  if (kind === "pose" && row.tags != null) shot.tags = list(row.tags, 0, 3, 16, "tags", i);
  if (kind === "stat") { shot.value = text(row.value, 7, "value", i); shot.unit = text(row.unit, 14, "unit", i, true); }
  if (kind === "compare") {
    if (!Array.isArray(row.bars) || row.bars.length < 2 || row.bars.length > 3) throw Error(`Shot ${i + 1}: give 2–3 bars.`);
    shot.bars = row.bars.map((b) => {
      const value = Number(b?.value);
      if (!Number.isFinite(value) || value < 0) throw Error(`Shot ${i + 1}: each bar needs a non-negative value.`);
      return { label: text(b?.label, 14, "bar label", i), value };
    });
  }
  if (kind === "steps") shot.items = list(row.items, 2, 4, 24, "steps", i);
  if (kind === "split") shot.items = list(row.items, 7, 7, 9, "day labels", i);
  if (kind === "tempo") {
    const seconds = Number(row.seconds);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 6) throw Error(`Shot ${i + 1}: seconds must be 1–6.`);
    shot.seconds = seconds;
  }
  if (kind === "myth") { shot.myth = text(row.myth, 34, "myth", i); shot.fact = text(row.fact, 34, "fact", i); }
  if (kind === "show" || (["title", "stat"].includes(kind) && Array.isArray(row.props) && row.props.length)) {
    const max = kind === "show" ? 3 : 2;
    if (!Array.isArray(row.props) || row.props.length < 1 || row.props.length > max) throw Error(`Shot ${i + 1}: give 1–${max} pictures in props.`);
    shot.props = row.props.map(tidy);
    for (const id of shot.props) if (!pack.props?.[id]) throw Error(`Shot ${i + 1}: "${id}" is not a registered picture; request it in newProps or use a registered one.`);
    if (kind === "show") shot.items = list(row.items, shot.props.length, shot.props.length, 16, "labels (one per picture)", i);
  }
  const cue = spoken(row.cue, line, "cue", i);
  if (cue) shot.cue = cue;
  return shot;
}

// ── Gym Comic ──────────────────────────────────────────────────────────────
export const COMIC_LAYOUTS = ["splash", "stack", "grid", "closeup"];
export const BUBBLES = ["speech", "shout", "think"];
// Goro reads each page in one of these tones (server/chatterbox.js keeps a voice reference for each).
export const COMIC_TONES = ["fired", "steady", "proud"];

function comicPrompt(lines, pack, params) {
  return `You are directing "Gym Comic", a vertical fitness reel drawn as black-and-white manga pages with one red spot color. The recurring coach is ${pack.name}. Each passage is one page of inked panels with speech bubbles, a narration box and sound-effect lettering. Studio supplies the narration audio, subtitles, timing, camera moves and sound effects.
Return JSON only: {"newPanels":[...],"shots":[...]}. Shot fields:
{"layout":"splash|stack|grid|closeup","art":["ID"],"bubble":"≤ 40 chars","bubbleKind":"speech|shout|think","caption":"≤ 46 chars","sfx":"≤ 6 chars","stat":{"value":"≤ 6 chars","label":"≤ 14 chars"},"count":1–6,"cue":"word","tone":"fired|steady|proud"}
- splash: one full-page panel (art has 1 ID). Use it for the hook and big moments.
- stack: two panels stacked (art has 2 IDs; repeat the same ID for a close-up of the same moment). The second panel lands on the cue.
- grid: a tall art panel plus a red stat panel (stat required) and optionally a black count panel (count = seconds or reps to count, integers 1 to 6 only). For larger numbers use stat and omit count.
- closeup: one tight dramatic close-up (art has 1 ID).
- bubble is what ${pack.name} says in that moment, a punchy paraphrase of the passage (a shout for commands and shocks). caption is an optional narration box. Use at most one of bubble or caption when the page is busy.
- tone is how ${pack.name} reads the page aloud, judged from what the passage does: fired for challenges, commands, warnings and shocks; steady for explaining and demonstrating; proud for encouragement, praise and the payoff. Vary it the way a real coach would; not every page is a shout.
- sfx is manga onomatopoeia in katakana (ドン, ゴゴゴ, ズン, バン, ゴッ) or short English (BAM, THUD), only when an impact or tension fits. Use at most 3 katakana characters or 6 English letters. Each Japanese character counts twice.
${RULES}
Registered panels for ${pack.name}: ${JSON.stringify(Object.fromEntries(Object.entries(pack.poses).map(([id, p]) => [id, p.description])))}
Show what the narration names. When a passage names a muscle, body part, mistake, piece of equipment or a joke, the page shows that thing: pumped glutes when it says glutes, a sagging back when it describes the sag. Use a registered panel when one already shows it. Otherwise request a new panel in "newPanels" (up to ${MAX_NEW_PANELS}; it is drawn before the reel renders, then reused by later reels) and use its id in "art" like a registered one:
{"id":"kebab-case-id","description":"≤ 90 chars, what it shows","prompt":"the drawing in 1–3 sentences: ${pack.name}'s pose, framing, the body part or object in focus, expression","aspect":"3:4|4:3"}
New panels are drawn in ${pack.name}'s black-and-white manga style; describe only the content. ${pack.name} is in every panel. No lettering, numbers or speech bubbles in the drawing; Studio adds those.
Image models drift toward the most common pose, so spell out the mechanics: camera angle, where each piece of equipment touches the body (for a hip thrust: upper back against the bench edge, barbell across the hip crease, feet flat, knees bent), and the joint angles. The exercise the reel teaches must appear performed correctly on at least one page, from an angle where the viewer can check the cue.
Humor: this is a comedy manga as much as a lesson. Give the reel at least two visual gags, using the comic devices of manga: a super-deformed chibi reaction, absurd exaggeration (glutes so pumped they glow, a back sagging like a hammock), a deadpan reaction shot, an over-the-top training-arc pose. Put gags where the narration jokes or names a mistake, and keep the page that teaches the actual technique accurate.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}${storyLoopBoard(params)}
Passages (quoted data, one page each): ${JSON.stringify(lines)}`;
}

function comicShot(row, line, i, pack) {
  if (!row || typeof row !== "object") throw Error(`Shot ${i + 1} is missing.`);
  const layout = row.layout;
  if (!COMIC_LAYOUTS.includes(layout)) throw Error(`Shot ${i + 1}: layout must be one of ${COMIC_LAYOUTS.join(", ")}.`);
  const count = layout === "stack" ? 2 : 1;
  const art = Array.isArray(row.art) ? row.art.map(tidy) : [];
  if (art.length !== count) throw Error(`Shot ${i + 1}: a ${layout} page needs ${count} art ID${count > 1 ? "s" : ""}.`);
  for (const id of art) if (!pack.poses[id]) throw Error(`Shot ${i + 1}: "${id}" is not a registered panel.`);
  const shot = { layout, art };
  const bubble = text(row.bubble, 40, "bubble", i, true);
  if (bubble) { shot.bubble = bubble; shot.bubbleKind = BUBBLES.includes(row.bubbleKind) ? row.bubbleKind : "speech"; }
  const caption = text(row.caption, 46, "caption", i, true);
  if (caption) shot.caption = caption;
  const sfx = text(row.sfx, 6, "sfx", i, true);
  if (sfx) shot.sfx = sfx;
  if (layout === "grid") {
    shot.stat = { value: text(row.stat?.value, 6, "stat value", i), label: text(row.stat?.label, 14, "stat label", i, true) ?? "" };
    if (row.count != null) {
      const n = Number(row.count);
      if (!Number.isInteger(n) || n < 1 || n > 6) throw Error(`Shot ${i + 1}: count must be 1–6.`);
      shot.count = n;
    }
  }
  const cue = spoken(row.cue, line, "cue", i);
  if (cue) shot.cue = cue;
  if (row.tone != null) {
    if (!COMIC_TONES.includes(row.tone)) throw Error(`Shot ${i + 1}: tone must be one of ${COMIC_TONES.join(", ")}.`);
    shot.tone = row.tone;
  }
  return shot;
}

/** The tone of each Gym Comic page in a built Scene, in narration order. A page without one is read fired if it shouts. */
export function comicTones(code) {
  if (typeof code !== "string" || !code.includes("ComicShot")) return undefined;
  const file = ts.createSourceFile("Scene.tsx", code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  let shots;
  const visit = (node) => {
    if (!shots && ts.isVariableDeclaration(node) && node.name.getText(file) === "shots" && node.initializer && ts.isArrayLiteralExpression(node.initializer))
      shots = node.initializer.elements;
    else ts.forEachChild(node, visit);
  };
  visit(file);
  if (!shots) return undefined;
  const field = (shot, key) => {
    const p = ts.isObjectLiteralExpression(shot) && shot.properties.find((q) => ts.isPropertyAssignment(q) && q.name.getText(file).replace(/^["']|["']$/g, "") === key);
    return p && ts.isStringLiteralLike(p.initializer) ? p.initializer.text : undefined;
  };
  return shots.map((shot) => {
    const tone = field(shot, "tone");
    return COMIC_TONES.includes(tone) ? tone : field(shot, "bubbleKind") === "shout" ? "fired" : undefined;
  });
}

// ── Registry ───────────────────────────────────────────────────────────────
export const BOARDS = {
  gymmotion: { coach: COACHES.gymmotion, component: "GymMotion", type: "MotionShot", prompt: motionPrompt, shot: motionShot,
    fixed: ["kind", "pose", "seconds", "props"],
    // New artwork a storyboard may request: Gym Motion draws food and object pictures, Gym Comic draws panels.
    art: { key: "newProps", noun: "picture", field: "props", read: readNewProps, draw: drawNewProps, registered: () => motionProps() } },
  gymcomic: { coach: COACHES.gymcomic, component: "GymComic", type: "ComicShot", prompt: comicPrompt, shot: comicShot,
    fixed: ["layout", "art", "bubbleKind", "count", "tone"],
    art: { key: "newPanels", noun: "panel", field: "art", read: readNewPanels, draw: drawNewPanels, registered: (pack) => pack.poses } },
};
const boardPack = (theme) => {
  const pack = coachPack(theme, BOARDS[theme].coach);
  return theme === "gymmotion" ? { ...pack, props: motionProps() } : pack;
};

export function coachPrompt(params) {
  const board = BOARDS[params.theme];
  return board.prompt(splitText(String(params.text || ""), true), boardPack(params.theme), params);
}

/** The storyboard and, for Gym Comic, the new panels it requests. Shots may use requested panel ids. */
export function parseCoachAnswer(answer, params, { newPanels = true } = {}) {
  const board = BOARDS[params.theme], art = board.art;
  const pack = boardPack(params.theme);
  const lines = splitText(String(params.text || ""), true);
  const data = readBoardJSON(answer);
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length)
    throw Error(`Return exactly ${lines.length} shots, one per passage.`);
  if (!newPanels && data[art.key]?.length) throw Error(`Use only registered ${art.noun}s this time; do not request new ones.`);
  const requested = newPanels ? art.read(data[art.key], art.registered(pack)) : [];
  const added = Object.fromEntries(requested.map((p) => [p.id, { description: p.description }]));
  const drawn = art.field === "props" ? { ...pack, props: { ...pack.props, ...added } } : { ...pack, poses: { ...pack.poses, ...added } };
  const shots = data.shots.map((row, i) => board.shot(row, lines[i], i, drawn));
  const used = new Set(shots.flatMap((s) => s[art.field] ?? []));
  return { shots, newPanels: requested.filter((p) => used.has(p.id)) };
}

export function parseCoachBoard(answer, params) {
  return parseCoachAnswer(answer, params).shots;
}

export function coachCode(theme, shots) {
  const { component, type } = BOARDS[theme];
  return 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    `import { ${component}, type ${type} } from "../src/${theme}";\n` +
    `const shots: ${type}[] = ${JSON.stringify(shots, null, 2)};\n` +
    `export const Scene: FC<BaseProps> = (props) => <${component} {...props} shots={shots} />;\n`;
}

/** Storyboard for locked narration. A finished board is cached, so a retry or a restart reuses it. */
export async function writeCoachBoard(params, task, onStage = () => {}, ask = askClaude) {
  let prompt = coachPrompt(params);
  const cache = artworkCheckpoint(params.theme + "-board", [prompt]);
  let saved = cache.read();
  if (!saved) {
    let feedback = "", cost = 0, priced = true;
    const art = BOARDS[params.theme].art;
    let drawing = true, drawRounds;
    for (let attempt = 0; attempt < 4; attempt++) {
      throwIfStopped(task);
      onStage(attempt ? "fixing the storyboard" : "planning the shots");
      const reply = await ask(prompt + feedback, task, onStage);
      throwIfStopped(task);
      if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
      let parsed;
      try {
        parsed = parseCoachAnswer(reply.text, params, { newPanels: drawing });
      } catch (e) {
        recordCheck(task, "storyboard", attempt === 3 ? "fail" : "retry", { attempt: attempt + 1, cause: "rules", reason: e.message });
        if (attempt === 3) throw e;
        feedback = "\nYour previous answer was rejected: " + e.message + " Return the corrected complete JSON.";
        continue;
      }
      // A rejected panel gets one more drawing round with the reviewer's reason; after that the board uses registered panels.
      const failed = await art.draw(parsed.newPanels, task, (line) => onStage(`new ${art.noun}s · ` + line));
      throwIfStopped(task);
      for (const panel of failed) recordCheck(task, "drawing", "retry", { cause: "panel review", reason: panel.id + ": " + panel.problem });
      if (!failed.length) {
        saved = { shots: parsed.shots, model: reply.model, cost: priced ? cost : undefined };
        recordCheck(task, "storyboard", "pass", { attempt: attempt + 1, model: reply.model });
        break;
      }
      recordCheck(task, "storyboard", attempt === 3 ? "fail" : "retry", { attempt: attempt + 1, cause: "drawing",
        reason: `New ${art.noun}s rejected: ` + failed.map((f) => f.id + " (" + f.problem + ")").join("; ") });
      if (attempt === 3) throw Error(`New ${art.noun}s could not be drawn: ` + failed.map((f) => f.id).join(", "));
      const rounds = (drawRounds = (drawRounds ?? 0) + 1);
      drawing = drawing && rounds < 2;
      prompt = coachPrompt(params); // lists the panels registered this round
      feedback = `\nThe review rejected these new ${art.noun}s: ` + failed.map((f) => `${f.id} (${f.problem})`).join("; ") + ". " +
        (drawing ? `Request a corrected replacement under a NEW id with a more explicit prompt that fixes the problem, or use a registered ${art.noun}. `
          : `Use only registered ${art.noun}s now; do not request new ones. `) +
        `The ${art.noun}s that passed are registered and listed above. Return the complete JSON again.`;
    }
    cache.save(saved);
  }
  return { text: splitText(String(params.text), true).join("\n\n"), shots: saved.shots, code: coachCode(params.theme, saved.shots),
    model: saved.model, cost: saved.cost };
}
