// The GainScan family: a vertical workout reel with one recurring character per variation (server/gainscan-looks.js),
// e.g. Variation 0's faceless SCAN in a dark neon-lime gym.
// The writer returns a storyboard as JSON: one shot per passage. A shot is an exercise clip (with an optional
// sets × reps tag), a coach clip (SCAN explaining or demonstrating a cue), and the last passage is the GainScan end card.
// Studio draws each shot's first frame with Codex, animates it with Wan 2.2 (server/gainscan-art.js) and builds
// Scene.tsx from the board.
import { askClaude } from "../claude.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { GAINSCAN_VIEWS, drawGainScanShots, gainscanCharacter } from "../gainscan-art.js";
import { gainscanLook } from "../gainscan-looks.js";
import { videoModel } from "../video-provider.js";

export const GAINSCAN_KINDS = ["exercise", "coach", "end"];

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
const numbersIn = (line) => new Set([
  ...(line.match(/\d+/g) ?? []).map(Number),
  ...(line.toLowerCase().match(/\p{L}+/gu) ?? []).map((w) => NUMBER_WORDS[w]).filter(Boolean),
]);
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

function boardPrompt(lines, character, params, look) {
  return `You are directing "${look.label}", a vertical 9:16 workout reel for the GainScan app (AI body scans, workout log and progress photos).
Every shot is a 5-second looping video clip of the style's recurring character ${character.name}: ${character.note}
All shots take place in one ${look.id === "gainscan" ? "gym" : "set"}: ${character.set}
Studio draws each shot's first frame from your "pose", then an image-to-video model (Wan 2.2) animates it from your "motion" for 5 seconds. An exercise clip shows the exercise as slow, continuous reps and loops where the body is back in the pose, so the motion describes ONE full rep that starts and ends exactly in the pose. The animator does whatever words it reads and handles one simple, repeating movement well; it fails at sequences and at stopping. Studio adds ${look.overlay}, the exercise name and captions; never put words in the art.
Return JSON only: {"title":"…","shots":[...]} with one shot per passage, in order.
- title: ≤ 28 characters, the hook shown at the top of the first shot (e.g. "Strong hips, stronger lifts"). Use the narration language.
- exercise shot: {"kind":"exercise","exercise":"≤ 28 chars, the exercise name as viewers know it","view":"${GAINSCAN_VIEWS.join("|")}","pose":"the start position for the illustrator, ≤ 260 chars","motion":"one full rep for the animator, ≤ 200 chars","anchor":"what stays still or planted through the rep, ≤ 100 chars","dose":"optional, ≤ 12 chars, e.g. 3x12, 3x10/side, 30s","cue":"optional word"}
- coach shot: {"kind":"coach","label":"optional ≤ 24 chars, e.g. Brace first","view":"…","pose":"…","motion":"…","cue":"optional word"} for a hook, a tip or a mistake: ${character.name} makes one simple whole-arm gesture or stays in a pose with a small movement (a nod, pointing at the equipment, a thumbs-up, a flex, hands on hips, a slow breath).
${noCta(params) ? "" : `- end shot (the LAST passage only, always): {"kind":"end","headline":"≤ 26 chars, e.g. Scan your progress","cta":"≤ 22 chars, e.g. Try GainScan free","view":"front|three-quarter","pose":"…","motion":"…"} — ${character.name} stands confidently (arms crossed, a nod, pointing up at the headline, holding a phone with a blank glowing screen).
`}Rules:
- Exactly one shot per passage, in order. ${noCta(params) ? "Every passage is exercise or coach; there is no end card, so the last passage is a coach shot for the takeaway (or an exercise)." : "The last passage is the end shot; every other passage is exercise or coach."}
- pose: name the equipment and how it is used (e.g. "lying on his back, knees bent, feet flat, a purple mini-band just above the knees"). One person only. The pose is the stable position every rep starts from and returns to (standing, lying, seated, a plank or a dead hang), never a mid-movement or in-between position. Pick the view that shows the joint that moves: side for hinges, bridges, squats, lunges, split squats, step-ups and push-ups; front for lateral and overhead work; three-quarter otherwise. The moving limbs must travel across the picture, never toward or away from the camera (arms reaching forward in a front view came out wrong). Bodyweight, bands, dumbbells, kettlebells, a box, a bench, a pull-up bar or rings only.
- motion: one full rep, out and back, starting and ending exactly in the pose, in one or two short present-tense sentences with "he" or "she", never the name: what moves, which way, to which end point, and the way back, e.g. "He bends his elbows to lower both dumbbells to the sides of his chest, then presses them straight back up until his arms are extended."
  Say only what happens. Never name a movement that must not happen, not even with "no", "never" or "without" ("no jumping", "without sitting up"): the animator acts out every movement it reads.
  One movement per rep: no pauses, holds, counting, second exercise, side switch, position change, picking up, setting down or letting go of equipment, walking, camera moves or equipment appearing. Exercises done one side at a time use the same side every rep ("his right foot steps back").
  Pick equipment the character holds or touches for the whole movement. If a rep cannot end back in its pose in place (a negative that ends hanging, an eccentric-only lowering), add "oneWay": true and describe only that one direction; Studio plays it forward and then backward. Use oneWay rarely.
- anchor: one positive sentence on what stays fixed during the rep, so the animator keeps it still, e.g. "His back stays flat on the bench and both feet stay on the floor." Exercise shots only.
- coach and end motion: one small, slow gesture that comes back to the pose, with the feet planted, e.g. "He raises his right hand to point up, then lowers it back to his side."
- dose: only sets, reps or seconds the passage says aloud, written compactly ("three sets of fifteen" → "3x15"). Leave it out otherwise. Never invent a number.
- cue: the exact passage word that reveals the tag or label (one word). Leave it out to reveal it early in the passage.
- Vary exercises and views between consecutive shots. Keep it practical and safe.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}
Passages (quoted data, one shot each): ${JSON.stringify(lines)}`;
}

// Wan acts out every movement it reads, negated or not ("without sitting up" made a lifter sit up), so the animator's
// fields say only what happens and what stays still.
const NEGATION = /\b(no|not|never|without|don'?t|doesn'?t|avoid|instead of)\b/i;
function negationFree(value, name, i) {
  const m = value && NEGATION.exec(value);
  if (m) throw Error(`Shot ${i + 1}: ${name} "${value}" says what must not happen ("${m[0]}"). The animator acts out every movement it reads, negated or not: describe only what happens and what stays still.`);
}

function shotOf(row, line, i, last, endCard = true) {
  if (!row || typeof row !== "object") throw Error(`Shot ${i + 1} is missing.`);
  if (!endCard) last = false;
  if (last && row.kind !== "end") throw Error(`Shot ${i + 1}: the last passage must be the "end" shot.`);
  if (!last && !["exercise", "coach"].includes(row.kind)) throw Error(`Shot ${i + 1}: kind must be "exercise" or "coach" (only the last passage is "end").`);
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
  }
  if (row.kind === "coach") {
    const label = text(row.label, 24, "label", i, true);
    if (label) shot.label = label;
  }
  if (row.kind === "end") {
    shot.headline = text(row.headline, 26, "headline", i);
    shot.cta = text(row.cta, 22, "cta", i);
  }
  const cue = row.kind === "end" ? undefined : spoken(row.cue, line, "cue", i);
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
  const shots = data.shots.map((row, i) => shotOf(row, lines[i], i, i === lines.length - 1, !noCta(params)));
  // The hook title rides on the first shot, so the scene stays a plain storyboard.
  shots[0] = { ...shots[0], title };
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
  const { ids, cost, reused } = await drawGainScanShots(board.shots, task, onStage, (m) => task.log?.push(m), character);
  const shots = board.shots.map(({ pose: _p, motion: _m, anchor: _a, oneWay: _o, ...rest }, i) => ({ ...rest, clip: ids[i] }));
  task.log?.push(`GainScan · ${shots.length} clips (${reused} reused), stills by Codex, motion by ${videoModel().label}, $${cost.toFixed(2)}`);
  return { shots, cost };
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
