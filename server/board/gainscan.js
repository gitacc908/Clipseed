// The GainScan family: a vertical workout reel with one recurring character per variation (server/gainscan-looks.js),
// e.g. Variation 0's faceless SCAN in a dark neon-lime gym.
// The writer returns a storyboard as JSON: one shot per passage. A shot is an exercise clip (with an optional
// sets × reps tag), a coach clip (SCAN explaining or demonstrating a cue), and the last passage is the GainScan end card.
// Studio draws each shot's first frame with Codex, animates it with Wan 2.2 (server/gainscan-art.js) and builds
// Scene.tsx from the board.
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { BOARD_VIEWS, GAINSCAN_VIEWS, drawGainScanFigures, drawGainScanShots, gainscanCharacter, gainscanMovements, locateHeads, locateTarget } from "../gainscan-art.js";
import { gainscanLook, isSoftCta } from "../gainscan-looks.js";
import { videoModel } from "../video-provider.js";
import { AURAS, beatAuras, pickBeatTrack } from "../beat-tracks.js";

export const GAINSCAN_KINDS = ["exercise", "coach", "board", "end"];
// A board shot explains on the character's board instead of playing a clip (characters with a board image only).
export const BOARD_TYPES = ["muscles", "compare", "week", "steps", "points", "fact", "flow"];

const tidy = (s) => (typeof s === "string" ? s.trim().replace(/\s+/gu, " ") : "");
const size = (s) => [...s].reduce((n, ch) => n + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch) ? 2 : 1), 0);

function text(value, max, name, i, optional = false) {
  const v = tidy(value);
  if (!v) { if (optional) return undefined; throw Error(`Shot ${i + 1}: add ${name}.`); }
  if (size(v) > max) throw Error(`Shot ${i + 1}: ${name} "${v}" is too long (max ${max} characters).`);
  return v;
}
// Match words the way the renderer's cue() does (src/kit/core/captions.tsx), so a cue lands where it was checked.
const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
function cueAt(line, word) {
  const q = norm(word);
  if (!q) return -1;
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(line)) return norm(line).indexOf(q);
  return line.split(/\s+/).filter(Boolean).findIndex((t) => {
    const n = norm(t);
    return n && (n.startsWith(q) || (q.length >= 5 && n.startsWith(q.slice(0, -2))));
  });
}
function spoken(word, line, name, i) {
  const v = tidy(word);
  if (!v) return undefined;
  if (/\s/u.test(v) || cueAt(line, v) < 0) throw Error(`Shot ${i + 1}: ${name} "${v}" must be one exact word from its passage.`);
  return v;
}

// Number words a narrator may use for sets and reps, so a tag can be checked against what is said.
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60 };
const numbersIn = (line) => {
  const words = (line.toLowerCase().match(/\p{L}+/gu) ?? []).map((w) => NUMBER_WORDS[w]);
  // "forty-eight" is 48 as well as 40 and 8.
  const compound = words.flatMap((n, i) => (n >= 20 && n % 10 === 0 && words[i + 1] < 10 ? [n + words[i + 1]] : []));
  return new Set([...(line.match(/\d+/g) ?? []).map(Number), ...words.filter(Boolean), ...compound]);
};
/** A dose tag may only show numbers the passage says (any language may use digits; English number words also count). */
function doseOf(value, line, i) {
  const dose = text(value, 12, "dose", i, true);
  if (!dose) return undefined;
  const said = numbersIn(line);
  const shown = (dose.match(/\d+/g) ?? []).map(Number);
  if (!shown.length) throw Error(`Shot ${i + 1}: dose "${dose}" needs a number, like 3x12 or 30s.`);
  if (shown.some((n) => !said.has(n))) throw Error(`Shot ${i + 1}: dose "${dose}" shows a number the passage does not say. Use only numbers from the narration, or leave dose out.`);
  return dose;
}

const noCta = (params) => params.gainscanCta === false;
// A soft close (look.softCta, server/topic-narration.js): the end card shows the takeaway and a quiet tag naming the
// app, beside the app's workout log on a phone, so its words never tell the viewer to get anything.
const softEnd = (params) => !noCta(params) && isSoftCta(params.theme) && !gainscanLook(params.theme).beat;
const PUSHY = /\b(free|download|install|try|get|join|sign up|now|today|link)\b/i;
const SOFT_END = (character) => `- end shot (the LAST passage only, always): {"kind":"end","headline":"≤ 26 chars, the takeaway of the closing line in a few words, e.g. Beat last week","cta":"≤ 22 chars, a quiet tag that names the app and gives no command, e.g. Logged in GainScan, Tracked in GainScan","view":"front|three-quarter","pose":"…","motion":"…"} — the reel closes softly: ${character.name} stands relaxed and holds up a phone in one hand at chest height, out to the side of the body and well below the face, its blank glowing white screen facing the camera (Studio shows the app's workout log on it). The motion is one small nod or a slight tilt of the phone, feet planted. Never write "free", "download", "try", "get" or "now" in the headline or cta.
`;

const BOARD_PROMPT = (character) => `- board shot: a passage that explains instead of showing a movement plays no clip. It shows a full-screen explainer board in ${character.name}'s medium, without ${character.name}; Studio draws its words and reveals them one by one, so a board shot has no pose or motion. Every passage without an exercise to perform is a board shot: which muscle does the work, a mistake against its fix, how often to train, a setup checklist, why something works, what leads to what, or one fact or number to remember. Pick the type that explains it fastest; "points" and "fact" fit any explanation:
  {"kind":"board","board":"muscles","heading":"≤ 20 chars","muscles":["1–2 muscle names as viewers say them, ≤ 14 chars each, e.g. Glutes"],"view":"${BOARD_VIEWS.join("|")} (the side of the body those muscles are on)","note":"optional ≤ 30 chars"}
  {"kind":"board","board":"compare","heading":"≤ 20 chars","wrong":["1–2 mistakes, ≤ 20 chars each"],"right":["the fix for each, ≤ 20 chars each"]}
  {"kind":"board","board":"week","heading":"≤ 20 chars","days":[2,5],"note":"optional ≤ 30 chars"} — days are the training days of one week, 1 = Monday … 7 = Sunday.
  {"kind":"board","board":"steps","heading":"≤ 20 chars","steps":["2–3 short cues in order, ≤ 24 chars each"]}
  {"kind":"board","board":"points","heading":"≤ 20 chars","points":["1–3 short reasons or facts, ≤ 24 chars each"]} — unnumbered lines, for why something works or what to remember.
  {"kind":"board","board":"fact","heading":"≤ 20 chars","value":"≤ 8 chars, one big word or number from the passage, e.g. 48 h, 2x, Slow","note":"optional ≤ 30 chars"}
  {"kind":"board","board":"flow","heading":"≤ 20 chars","flow":["2–3 short links of a chain, ≤ 18 chars each, e.g. Protein, Muscle repair, Growth"]} — drawn as boxes joined by arrows, for cause and effect or what leads to what.
  Optional "cues": one exact passage word per revealed item, in order (muscles, then wrong and right lines, the training days, the steps, the points, the flow's links, or the fact's value). Board text is in the narration language, says only what the passage says, and shows only numbers the passage says aloud.
`;

// A beat reel (look.beat, server/pipeline/beat.js) is cut to its soundtrack: the demos are silent and only the closing
// line is spoken, so the hook title must work read in a second with the sound off and nothing reveals on a spoken word.
const BEAT_NOTE = (character) => `This reel is cut to a fast beat: every shot lasts about four seconds, nobody speaks over the exercise demos and the passages before the last are never heard; they only tell you what each shot shows. Studio numbers the exercise demos on screen (1/5, 2/5 … 5/5). Only the last passage is spoken, as a voiceover over the end card while ${character.name} stands there.
`;
// A beat reel's end card always shows the character in the same calm pose (a hand near the face came out of a nod
// with crossed arms twice), so its clip is made once and then reused from the library by every reel.
const BEAT_END = { view: "front", pose: "standing facing the camera, feet shoulder-width apart, hands on his hips, chest up, relaxed and confident",
  motion: "He takes one slow, deep breath, his chest and shoulders rising gently and settling back." };
const BEAT_END_PROMPT = (character) => `- end shot (the LAST passage only, always): {"kind":"end","headline":"≤ 20 chars, 2–4 plain words on what GainScan does for the viewer, e.g. Track every rep, See your progress","cta":"≤ 18 chars, 2–3 plain words, e.g. Try GainScan free"} — Studio shows ${character.name} in a fixed calm pose, so the end shot has no view, pose or motion.
`;
// A beat reel's soundtrack is a track of the aura the writer names (server/beat-tracks.js).
const BEAT_AURA = (auras) => `- aura: the mood of this reel's soundtrack, one of: ${auras.map((a) => `"${a}" (${AURAS[a]})`).join("; ")}. Match the training in the reel, not the word "aura".`;
const BEAT_TITLE = `- title: ≤ 28 characters, 2–5 words, the hook on screen from the very first frame over the opening clip, with no voice to explain it, so it must land read in one second with the sound off: a concrete payoff, often with a number ("5 moves for wider lats", "Bigger arms in 6 moves"), a call-out ("Stop skipping rear delts") or a challenge ("Can you do all 6?"). The last word is drawn in the accent colour, so end on the payoff word. Use the narration language.`;

// The movement library (server/gainscan-art.js): finished, checked exercise clips of this character. A passage whose
// exercise is one of them plays that clip, so the reel skips its drawing and its minutes of animation.
const LIBRARY_PROMPT = (character, moves, beat) => `- library shot: ${character.name} already has finished, checked clips of the movements listed below. When a passage's exercise is one of them (the same movement, equipment and body position, whatever the passage calls it), reuse the clip instead of describing a new one: {"kind":"exercise","move":"the id from the list","exercise":"≤ 28 chars, the name as the passage says it","dose":"optional"${beat ? "" : `,"cue":"optional word"`}} with no view, pose, motion or anchor. A library shot costs no drawing or animation time, so use one whenever its clip truly shows the passage's exercise; write a normal exercise shot when the movement, the equipment or the position differs. A hook shot's "from" may point at a library shot.
${moves.map((m) => `  ${m.id}: ${m.exercise}, ${m.view} view. ${m.pose.replace(/[.\s]+$/u, "")}. ${m.motion}`).join("\n")}
`;

function boardPrompt(lines, character, params, look) {
  const beat = !!look.beat;
  const auras = beat ? beatAuras() : [];
  const moves = gainscanMovements(character.id);
  return `You are directing "${look.label}", a vertical 9:16 workout reel for the GainScan app (AI body scans, workout log and progress photos).
Every shot is a 5-second looping video clip of the style's recurring character ${character.name}: ${character.note}
All shots take place in one ${look.id === "gainscan" ? "gym" : "set"}: ${character.set}
Studio draws each shot's first frame from your "pose", then an image-to-video model (Wan 2.2) animates it from your "motion" for 5 seconds. An exercise clip shows the exercise as slow, continuous reps and loops where the body is back in the pose, so the motion describes ONE full rep that starts and ends exactly in the pose. The animator does whatever words it reads and handles one simple, repeating movement well; it fails at sequences and at stopping. Studio adds ${look.overlay}${beat ? " and the exercise name" : ", the exercise name and captions"}; never put words in the art.
${beat ? BEAT_NOTE(character) : ""}Return JSON only: {"title":"…",${beat && auras.length ? '"aura":"…",' : ""}"shots":[...]} with one shot per passage, in order.
${beat && auras.length ? BEAT_AURA(auras) + "\n" : ""}${beat ? BEAT_TITLE : `- title: ≤ 28 characters, the hook shown at the top of the first shot (e.g. "Strong hips, stronger lifts"). Use the narration language.`}
- hook shot (the FIRST passage only, always): {"kind":"hook","from":N,"muscle":"≤ 16 chars, the muscle or body part the reel trains, as viewers say it, e.g. Glutes, Rear delts, Core"}. The reel opens on the clip of exercise shot N (the 1-based passage number of an exercise shot later in this board; pick the most dynamic, eye-catching exercise), started mid-rep: the picture freezes at the peak of the rep while a body scan locks onto that muscle and the title slams in, then the reps play on. Studio reuses that shot's clip, so a hook shot has no pose or motion of its own. If the first passage is itself an exercise passage, make it a normal exercise shot with "muscle" added instead; it then opens the same way.
- exercise shot: {"kind":"exercise","exercise":"≤ 28 chars, the exercise name as viewers know it","view":"${GAINSCAN_VIEWS.join("|")}","pose":"the start position for the illustrator, ≤ 260 chars","motion":"one full rep for the animator, ≤ 200 chars","anchor":"what stays still or planted through the rep, ≤ 100 chars","dose":"optional, ≤ 12 chars, e.g. 3x12, 3x10/side, 30s"${beat ? "" : `,"cue":"optional word"`}}
- coach shot: {"kind":"coach","label":"optional ≤ 24 chars, e.g. Brace first","view":"…","pose":"…","motion":"…"${beat ? "" : `,"cue":"optional word"`}} ${character.board ? `only to show a piece of equipment or the setup position an exercise starts from: ${character.name} holds it or stays in the position with a small movement (a nod, pointing at the equipment, a slow breath).` : `for a hook, a tip or a mistake: ${character.name} makes one simple whole-arm gesture or stays in a pose with a small movement (a nod, pointing at the equipment, a thumbs-up, a flex, hands on hips, a slow breath).`}
${moves.length ? LIBRARY_PROMPT(character, moves, beat) : ""}${character.board ? BOARD_PROMPT(character) : ""}${noCta(params) ? "" : softEnd(params) ? SOFT_END(character) : beat ? BEAT_END_PROMPT(character) : `- end shot (the LAST passage only, always): {"kind":"end","headline":"≤ 26 chars, e.g. Scan your progress","cta":"≤ 22 chars, e.g. Try GainScan free","view":"front|three-quarter","pose":"…","motion":"…"} — ${character.name} ${character.end ?? "stands confidently (arms crossed, a nod, pointing up at the headline, holding a phone with a blank glowing screen)"}.
`}Rules:
- Exactly one shot per passage, in order. The first passage is the hook shot (or an exercise shot with "muscle"). ${noCta(params) ? "Every other passage is exercise or coach; there is no end card, so the last passage is a coach shot for the takeaway (or an exercise)." : "The last passage is the end shot; every other passage is exercise or coach."}${character.board ? ` A passage between them that explains instead of demonstrating an exercise is always a board shot, never a coach shot: ${character.name} is on screen only to demonstrate. Keep coach shots for ${character.name} showing a piece of equipment or a position.` : ""}
- pose: name the equipment and how it is used (e.g. "lying on his back, knees bent, feet flat, a purple mini-band just above the knees"). One person only. The pose is the stable position every rep starts from and returns to (standing, lying, seated, a plank or a dead hang), never a mid-movement or in-between position. Pick the view that shows the joint that moves: side for hinges, bridges, squats, lunges, split squats, step-ups and push-ups; front for lateral and overhead work; three-quarter otherwise. The moving limbs must travel across the picture, never toward or away from the camera (arms reaching forward in a front view came out wrong). Bodyweight, bands, dumbbells, kettlebells, a box, a bench, a pull-up bar or rings only. Put only the equipment this movement uses in the pose: the animator uses whatever is in the picture (a spare bench behind a standing lifter made him sit down on it).
- motion: one full rep, out and back, starting and ending exactly in the pose, in one or two short present-tense sentences with "he" or "she", never the name: what moves, which way, to which end point, and the way back, e.g. "He bends his elbows to lower both dumbbells to the sides of his chest, then presses them straight back up until his arms are extended."
  Describe what the eye sees: which body part or weight moves, along which path, and where it stops ("raises both dumbbells straight out to his sides until his hands are level with his hips"), not coaching words that name no visible path ("elbows leading", "hinge", "brace", "squeeze"). When a range is shorter than the usual exercise, give the end point as a body landmark the hands reach (hips, navel, chest), never "halfway" or "partial".
  Say only what happens. Never name a movement that must not happen, not even with "no", "never" or "without" ("no jumping", "without sitting up"): the animator acts out every movement it reads.
  One movement per rep: no pauses, holds, counting, second exercise, side switch, position change, picking up, setting down or letting go of equipment, walking, camera moves or equipment appearing. Exercises done one side at a time use the same side every rep ("his right foot steps back").
  Pick equipment the character holds or touches for the whole movement. If a rep cannot end back in its pose in place (a negative that ends hanging, an eccentric-only lowering), add "oneWay": true and describe only that one direction; Studio plays it forward and then backward. Use oneWay rarely.
- anchor: one positive sentence on what stays fixed during the rep, so the animator keeps it still, e.g. "His back stays flat on the bench and both feet stay on the floor." Exercise shots only.
- coach and end motion: one small, slow movement that comes back to the pose, with the feet planted, e.g. "He raises one arm straight up overhead, index finger pointing at the ceiling, then lowers it back to his side." Name the one body part that moves and say where the others rest ("her other hand stays on her hip"). Write "one arm" or "one hand", never left or right, and never a gesture that depends on a side or touches the body (pointing at a shoulder, tapping the head): the animator mixes up sides and turns pointing near the head into touching it. For a nod, write only the head movement and where both hands rest.${character.face ? " Never write a facial expression or a mouth movement (a smile, a grin, a wink, speaking): the face stays as it is in the pose." : ""}
- dose: only sets, reps or seconds the passage ${beat ? "states" : "says aloud"}, written compactly ("three sets of fifteen" → "3x15"). Leave it out otherwise. Never invent a number.
${beat ? "" : "- cue: the exact passage word that reveals the tag or label (one word). Leave it out to reveal it early in the passage.\n"}- Vary exercises and views between consecutive shots. Keep it practical and safe.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}${storyLoopBoard(params)}
Passages (quoted data, one shot each): ${JSON.stringify(lines)}`;
}

// Wan acts out every movement it reads, negated or not ("without sitting up" made a lifter sit up), so the animator's
// fields say only what happens and what stays still.
const NEGATION = /\b(no|not|never|without|don'?t|doesn'?t|avoid|instead of)\b/i;
function negationFree(value, name, i) {
  const m = value && NEGATION.exec(value);
  if (m) throw Error(`Shot ${i + 1}: ${name} "${value}" says what must not happen ("${m[0]}"). The animator acts out every movement it reads, negated or not: describe only what happens and what stays still.`);
}

/** Board text may only show numbers the passage says. */
function saidNumbers(values, line, i) {
  const said = numbersIn(line);
  const shown = values.flatMap((v) => (String(v).match(/\d+/g) ?? []).map(Number));
  if (shown.some((n) => !said.has(n))) throw Error(`Shot ${i + 1}: the board shows a number the passage does not say. Use only numbers from the narration.`);
}
function list(value, min, max, size, name, i) {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw Error(`Shot ${i + 1}: ${name} must be a list of ${min}–${max} short texts.`);
  return value.map((v) => text(v, size, name, i));
}
function boardShot(row, line, i) {
  if (!BOARD_TYPES.includes(row.board)) throw Error(`Shot ${i + 1}: board must be one of ${BOARD_TYPES.join(", ")}.`);
  const shot = { kind: "board", board: row.board, heading: text(row.heading, 20, "heading", i) };
  let items = 0;
  if (row.board === "muscles") {
    shot.muscles = list(row.muscles, 1, 2, 14, "muscles", i);
    if (!BOARD_VIEWS.includes(row.view)) throw Error(`Shot ${i + 1}: a muscles board needs "view": ${BOARD_VIEWS.join(" or ")}.`);
    shot.view = row.view;
    items = shot.muscles.length;
  }
  if (row.board === "compare") {
    shot.wrong = list(row.wrong, 1, 2, 20, "wrong", i);
    shot.right = list(row.right, 1, 2, 20, "right", i);
    if (shot.wrong.length !== shot.right.length) throw Error(`Shot ${i + 1}: give one fix in "right" for each mistake in "wrong".`);
    items = shot.wrong.length + shot.right.length;
  }
  if (row.board === "week") {
    const days = Array.isArray(row.days) ? [...new Set(row.days)].sort((a, b) => a - b) : [];
    if (!days.length || days.length > 6 || !days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7))
      throw Error(`Shot ${i + 1}: days must list 1–6 training days as numbers from 1 (Monday) to 7 (Sunday).`);
    shot.days = days;
    items = days.length;
  }
  if (row.board === "steps") {
    shot.steps = list(row.steps, 2, 3, 24, "steps", i);
    items = shot.steps.length;
  }
  if (row.board === "points") {
    shot.points = list(row.points, 1, 3, 24, "points", i);
    items = shot.points.length;
  }
  if (row.board === "flow") {
    shot.flow = list(row.flow, 2, 3, 18, "flow", i);
    items = shot.flow.length;
  }
  if (row.board === "fact") {
    shot.value = text(row.value, 8, "value", i);
    items = 1;
  }
  if (row.board === "muscles" || row.board === "week" || row.board === "fact") {
    const note = text(row.note, 30, "note", i, true);
    if (note) shot.note = note;
  }
  saidNumbers([shot.heading, shot.note ?? "", ...(shot.muscles ?? []), ...(shot.wrong ?? []), ...(shot.right ?? []), ...(shot.steps ?? []), ...(shot.points ?? []), ...(shot.flow ?? []), shot.value ?? ""], line, i);
  if (row.cues != null) {
    if (!Array.isArray(row.cues) || row.cues.length !== items) throw Error(`Shot ${i + 1}: cues must be ${items} passage words, one per revealed item, or left out.`);
    shot.cues = row.cues.map((w) => spoken(w, line, "cue", i) ?? "");
    if (shot.cues.some((w) => !w)) throw Error(`Shot ${i + 1}: every cue must be one exact word from its passage.`);
  }
  return shot;
}

function shotOf(row, line, i, last, endCard = true, canBoard = false, beat = false, moves = new Map()) {
  if (!row || typeof row !== "object") throw Error(`Shot ${i + 1} is missing.`);
  if (!endCard) last = false;
  if (last && row.kind !== "end") throw Error(`Shot ${i + 1}: the last passage must be the "end" shot.`);
  if (last && beat) row = { ...row, ...BEAT_END };
  if (i === 0 && row.kind === "hook") {
    // The hook borrows a later exercise shot's design (and so its clip): parseGainScanBoard copies it in.
    const from = Number(row.from);
    if (!Number.isInteger(from)) throw Error(`Shot 1: the hook needs "from", the passage number of the exercise shot it opens on.`);
    return { kind: "hook", from, muscle: text(row.muscle, 16, "muscle", i) };
  }
  if (i === 0 && !(row.kind === "exercise" && tidy(row.muscle)))
    throw Error(`Shot 1: the first passage must be the hook shot {"kind":"hook","from":N,"muscle":"…"} (or an exercise shot with "muscle").`);
  if (row.kind === "board") {
    if (!canBoard) throw Error(`Shot ${i + 1}: this style has no board shots. Use "exercise" or "coach".`);
    if (last || i === 0) throw Error(`Shot ${i + 1}: a board shot cannot be the first or the last passage.`);
    return boardShot(row, line, i);
  }
  if (!last && !["exercise", "coach"].includes(row.kind)) throw Error(`Shot ${i + 1}: kind must be "exercise"${canBoard ? ', "coach" or "board"' : ' or "coach"'} (only the first passage is "hook" and only the last is "end").`);
  if (row.kind === "exercise" && tidy(row.move)) {
    // A library shot plays a finished clip: its design comes from the clip's record, and only its words are new.
    const move = moves.get(tidy(row.move));
    if (!move) throw Error(`Shot ${i + 1}: "${tidy(row.move)}" is not in the movement library. Copy an id from the list, or leave "move" out and write the shot's view, pose and motion.`);
    const shot = { kind: "exercise", view: move.view, pose: move.pose, motion: move.motion, ...(move.anchor ? { anchor: move.anchor } : {}),
      ...(move.oneWay ? { oneWay: true } : {}), exercise: text(row.exercise || move.exercise, 28, "exercise", i), clip: move.id };
    const dose = doseOf(row.dose, line, i);
    if (dose) shot.dose = dose;
    if (i === 0) shot.muscle = text(row.muscle, 16, "muscle", i);
    const cue = beat ? undefined : spoken(row.cue, line, "cue", i);
    if (cue) shot.cue = cue;
    return shot;
  }
  const views = row.kind === "end" ? ["front", "three-quarter"] : GAINSCAN_VIEWS;
  const shot = { kind: row.kind, view: views.includes(row.view) ? row.view : row.kind === "end" ? "front" : "three-quarter",
    pose: text(row.pose, 260, "pose", i), motion: text(row.motion, 240, "motion", i) };
  negationFree(shot.motion, "motion", i);
  if (row.kind === "exercise") {
    shot.exercise = text(row.exercise, 28, "exercise", i);
    const anchor = text(row.anchor, 120, "anchor", i, true);
    if (anchor) shot.anchor = anchor;
    negationFree(anchor, "anchor", i);
    if (row.oneWay === true) shot.oneWay = true;
    const dose = doseOf(row.dose, line, i);
    if (dose) shot.dose = dose;
    if (i === 0) shot.muscle = text(row.muscle, 16, "muscle", i);
  }
  if (row.kind === "coach") {
    const label = text(row.label, 24, "label", i, true);
    if (label) shot.label = label;
  }
  if (row.kind === "end") {
    shot.headline = text(row.headline, 26, "headline", i);
    shot.cta = text(row.cta, 22, "cta", i);
  }
  // A beat reel's demos are silent, so nothing waits for a spoken word.
  const cue = row.kind === "end" || beat ? undefined : spoken(row.cue, line, "cue", i);
  if (cue) shot.cue = cue;
  return shot;
}

export function gainscanPrompt(params) {
  const look = gainscanLook(params.theme);
  return boardPrompt(splitText(String(params.text || ""), true), gainscanCharacter(look.character), params, look);
}

export function parseGainScanBoard(answer, params) {
  const lines = splitText(String(params.text || ""), true);
  if (lines.length < 2) throw Error(`${gainscanLook(params.theme).label} needs at least two passages${noCta(params) ? "" : ": one or more exercises and the closing call to action"}.`);
  const data = readBoardJSON(answer);
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length) throw Error(`Return exactly ${lines.length} shots, one per passage.`);
  const title = text(data.title, 28, "title", 0);
  const canBoard = !!gainscanCharacter(gainscanLook(params.theme).character).board;
  const beat = !!gainscanLook(params.theme).beat;
  const moves = new Map(gainscanMovements(gainscanLook(params.theme).character).map((m) => [m.id, m]));
  const shots = data.shots.map((row, i) => shotOf(row, lines[i], i, i === lines.length - 1, !noCta(params), canBoard, beat, moves));
  const auras = beat ? beatAuras() : [];
  // A board without an aura plays the least recently played track of the whole set.
  if (auras.length && data.aura !== undefined && !auras.includes(data.aura)) throw Error(`"aura" must be one of ${auras.map((a) => `"${a}"`).join(", ")}.`);
  const aura = auras.includes(data.aura) ? data.aura : undefined;
  // The track is chosen here and kept in the storyboard, so every render of this reel (a language version too) plays it.
  const track = auras.length ? pickBeatTrack(aura) : undefined;
  const end = shots[shots.length - 1];
  if (softEnd(params) && end.kind === "end") for (const name of ["headline", "cta"]) {
    const m = PUSHY.exec(end[name]);
    if (m) throw Error(`Shot ${shots.length}: this reel closes softly, so the end ${name} "${end[name]}" cannot say "${m[0]}". Name the takeaway, and tag the app without a command (e.g. "Logged in GainScan").`);
  }
  // A character whose pack sets its own end pose keeps its hands empty there (POPPY: the app shows on the card's phone only).
  if (end.kind === "end" && gainscanCharacter(gainscanLook(params.theme).character).end && /\b(phone|screen)\b/i.test(`${end.pose} ${end.motion}`))
    throw Error(`Shot ${shots.length}: the end shot shows no phone in hand for this character. Use the end pose given for it, with empty hands.`);
  const boards = shots.flatMap((s, i) => (s.kind === "board" ? [i] : []));
  if (boards.some((i) => i === shots.length - 1)) throw Error(`Shot ${shots.length}: a board shot cannot be the last passage.`);
  if (shots[0].kind === "hook") {
    const source = shots[shots[0].from - 1];
    if (shots[0].from < 2 || source?.kind !== "exercise")
      throw Error(`Shot 1: "from" ${shots[0].from} must be the passage number of an exercise shot in this board.`);
    // The hook plays the same design, so the clip library hands it the same clip.
    const { pose, motion, view, exercise, anchor, oneWay } = source;
    shots[0] = { ...shots[0], exercise, view, pose, motion, ...(anchor ? { anchor } : {}), ...(oneWay ? { oneWay } : {}) };
  }
  // The hook title rides on the first shot, so the scene stays a plain storyboard.
  shots[0] = { ...shots[0], title, ...(aura ? { aura } : {}), ...(track ? { track } : {}) };
  return { title, shots };
}

export function gainscanCode(shots) {
  return 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    'import { GainScanReel, type GainScanShot } from "../src/gainscan";\n' +
    `const shots: GainScanShot[] = ${JSON.stringify(shots, null, 2)};\n` +
    "export const Scene: FC<BaseProps> = (props) => <GainScanReel {...props} shots={shots} />;\n";
}

/** Replace each shot's pose and motion with its animated clip. The design stays in the clip's library record. */
async function animate(board, task, onStage, character) {
  const note = (m) => task.log?.push(m);
  // A hook shot plays a later exercise shot's clip and a board shot plays none, so only the other shots are drawn
  // and animated. A muscles board gets its figure instead. A library shot already has its clip (shotOf).
  const plays = (s) => s.kind !== "hook" && s.kind !== "board";
  const drawn = board.shots.filter((s) => plays(s) && !s.clip);
  const picked = [...new Set(board.shots.filter((s) => plays(s) && s.clip).map((s) => s.clip))];
  const figures = await drawGainScanFigures(board.shots, task, onStage, note, character);
  const made = await drawGainScanShots(drawn, task, onStage, note, character);
  // A library clip registered before heads were measured gets its head box now, like a new one.
  await locateHeads(picked, task, onStage, gainscanCharacter(character));
  let k = 0;
  const ids = board.shots.map((s) => (!plays(s) ? null : s.clip ?? made.ids[k++]));
  board.shots.forEach((s, i) => { if (s.kind === "hook") ids[i] = ids[s.from - 1]; });
  const first = board.shots[0];
  if (first?.muscle) await locateTarget(ids[0], first.muscle, first.exercise, task, onStage, gainscanCharacter(character), note);
  const shots = board.shots.map(({ pose: _p, motion: _m, anchor: _a, oneWay: _o, from: _f, ...rest }, i) =>
    rest.kind === "board" ? { ...rest, ...(figures[i] ? { figure: figures[i] } : {}) } : ids[i] ? { ...rest, clip: ids[i] } : rest);
  note(`GainScan · ${drawn.length} new clips (${made.reused} reused)${picked.length ? `, ${picked.length} from the movement library` : ""}, stills by Codex, motion by ${videoModel().label}, $${made.cost.toFixed(2)}`);
  return { shots, cost: made.cost };
}

/** Storyboard, stills and clips for locked narration. All are cached, so a retry reuses them. */
export async function writeGainScanBoard(params, task, onStage = () => {}, ask = askClaude) {
  const prompt = gainscanPrompt(params);
  const cache = artworkCheckpoint("gainscan-board", [prompt]);
  let saved = cache.read();
  if (!saved?.board) {
    let feedback = "", cost = 0, priced = true;
    for (let attempt = 0; attempt < 3; attempt++) {
      throwIfStopped(task);
      onStage(attempt ? "fixing the storyboard" : "planning the shots");
      const reply = await ask(prompt + feedback, task, onStage);
      throwIfStopped(task);
      if (Number.isFinite(reply.cost)) cost += reply.cost; else priced = false;
      try {
        saved = { board: parseGainScanBoard(reply.text, params), model: reply.model, cost: priced ? cost : undefined };
        recordCheck(task, "storyboard", "pass", { attempt: attempt + 1, model: reply.model });
        break;
      } catch (e) {
        recordCheck(task, "storyboard", attempt === 2 ? "fail" : "retry", { attempt: attempt + 1, cause: "rules", reason: e.message });
        if (attempt === 2) throw e;
        feedback = "\nYour previous answer was rejected: " + e.message + " Return the corrected complete JSON.";
      }
    }
    cache.save(saved);
  }
  const animated = await animate(saved.board, task, onStage, gainscanLook(params.theme).character);
  throwIfStopped(task);
  const cost = Number.isFinite(saved.cost) ? saved.cost + animated.cost : undefined;
  return { text: splitText(String(params.text), true).join("\n\n"), title: saved.board.title, shots: animated.shots,
    code: gainscanCode(animated.shots), model: saved.model, cost };
}
