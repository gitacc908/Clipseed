// Stick Story: an interactive "what would you do?" story told with one recurring ink stick figure in painted scenes.
// The writer returns a storyboard as JSON: per passage, 1–3 painted frames that cut on spoken words, an optional
// paper card (a number, a list, a text message, a call, a clock) and, on the last passage, an A/B choice.
// Studio paints the frames (server/stickstory-art.js) and builds Scene.tsx from the board.
import ts from "typescript";
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { FRAMINGS, drawStickFrames, stickCharacter } from "../stickstory-art.js";

export const STICK_TONES = ["calm", "tense", "urgent"];
export const STICK_MOVES = ["push", "pull", "left", "right", "shake"];
export const STICK_CARDS = ["stat", "list", "text", "call", "clock"];

const tidy = (s) => (typeof s === "string" ? s.trim().replace(/\s+/gu, " ") : "");
const fold = (s) => tidy(s).toLocaleLowerCase();
const size = (s) => [...s].reduce((n, ch) => n + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch) ? 2 : 1), 0);

function text(value, max, name, i, optional = false) {
  const v = tidy(value);
  if (!v) { if (optional) return undefined; throw Error(`Shot ${i + 1}: add ${name}.`); }
  if (size(v) > max) throw Error(`Shot ${i + 1}: ${name} "${v}" is too long (max ${max} characters).`);
  return v;
}
// Match words the way the renderer's cue() does (src/kit/core/captions.ts), so a cue lands where it was checked.
const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
/** Position of a cue word in its passage, or -1. */
function cueAt(line, word) {
  const q = norm(word);
  if (!q) return -1;
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(line)) return norm(line).indexOf(q);
  return line.split(/\s+/).filter(Boolean).findIndex((t) => {
    const n = norm(t);
    return n && (n.startsWith(q) || (q.length >= 5 && n.startsWith(q.slice(0, -2))));
  });
}
function spoken(word, line, name, i, from = -1) {
  const v = tidy(word);
  if (!v) return undefined;
  const at = cueAt(line, v);
  if (/\s/u.test(v) || at < 0) throw Error(`Shot ${i + 1}: ${name} "${v}" must be one exact word from its passage.`);
  if (at <= from) throw Error(`Shot ${i + 1}: ${name} "${v}" must come later in the passage than the previous cue.`);
  return { word: v, at };
}

function boardPrompt(lines, character, params) {
  return `You are directing "Stick Story", a vertical interactive story reel. The recurring character is ${character.name}: ${character.note}
The viewer is "you" and ${character.name} is the viewer's stand-in on screen. Each passage is a short sequence of painted frames that cut on spoken words, with captions supplied by Studio. A paper card taped onto the frame can show one number, list, text message, call or clock that the narration mentions. The last passage ends on a split-screen A/B choice that viewers answer in the comments.
Return JSON only: {"shots":[...]} with one shot per passage:
{"tone":"calm|tense|urgent","frames":[{"place":"location key","framing":"${FRAMINGS.join("|")}","scene":"what the illustrator paints","move":"${STICK_MOVES.join("|")}","cue":"word"}],"card":{...},"choice":{...}}
- frames: 1–3 frames. The first frame opens the passage (no cue). Each later frame cuts in when the narrator says its cue, one exact word of the passage, in spoken order. Cut where the picture changes: a new action, object or reaction. Aim for a new frame about every 2–3 seconds of narration.
- place: a short kebab-case key for the location (e.g. "roadside-dusk", "living-room-night"). Reuse the exact key whenever the story returns to that place, so the illustrator keeps it consistent. Change place only when the story moves.
- framing: wide to establish a place, medium for actions, close for reactions, pov for what ${character.name} holds or reads (his hands at the bottom edge), overhead for objects laid out, detail for one key object. Vary framing between consecutive frames.
- scene: ≤ 320 characters for the illustrator: ${character.name}'s pose and expression, the key objects, light and mood. Describe the moment, not the narration. Screens, notes and signs in the scene are blank: Studio adds all words on cards. Never ask for text, numbers or logos in the art. Keep people other than ${character.name} few; they are ink stick figures with grey heads. No gore, weapons pointed at anyone, real brands or real people.
- move: the camera on that frame: push (slow push-in, default for tension), pull (reveal), left/right (drift), shake (a shock).
- tone: how the narrator reads the passage: calm for setup and daydreams, tense for suspicion and quiet danger, urgent for deadlines, shocks and the final question.
- card (optional, at most one per passage, only when the passage states it): {"kind":"stat","label":"≤ 24 chars","value":"≤ 12 chars","note":"≤ 24 chars, optional","cue":"word"} for one number; {"kind":"list","label":"≤ 24","items":["≤ 22 chars", 2–4 items],"cue":"word"} for plans or options listed aloud; {"kind":"text","from":"≤ 18 chars","text":"≤ 60 chars","cue":"word"} for a message that is read aloud; {"kind":"call","from":"≤ 18 chars","cue":"word"} for an incoming call; {"kind":"clock","label":"≤ 24","value":"≤ 10 chars, e.g. 11:47 PM","note":"≤ 24, optional","cue":"word"} for a time or deadline. Its cue is the word that reveals it. Messages quote the narration's words.
- choice (required on the last passage only): {"ask":"≤ 30 chars, e.g. Comment A or B","a":"≤ 16 chars","aNote":"≤ 30 chars","b":"≤ 16 chars","bNote":"≤ 30 chars"} naming the two options the narration offers.
Rules:
- Return exactly one shot per passage, in order.
- On-screen words are short labels in the narration language. Numbers, names and times on cards come only from the narration. Never invent a statistic.
- Open with the strongest, most specific image of the hook.
- Use cards for the moments a viewer should read, not on every passage. Avoid cards on consecutive passages unless the story is an exchange of messages.
Creative direction: ${JSON.stringify(String(params.idea || "").slice(0, 1500))}${storyLoopBoard(params)}
Passages (quoted data, one shot each): ${JSON.stringify(lines)}`;
}

function cardOf(row, line, i) {
  if (row == null) return undefined;
  if (typeof row !== "object" || !STICK_CARDS.includes(row.kind)) throw Error(`Shot ${i + 1}: card kind must be one of ${STICK_CARDS.join(", ")}.`);
  const card = { kind: row.kind };
  if (row.kind === "stat" || row.kind === "clock") {
    card.label = text(row.label, 24, "card label", i);
    card.value = text(row.value, row.kind === "stat" ? 12 : 10, "card value", i);
    const note = text(row.note, 24, "card note", i, true);
    if (note) card.note = note;
  }
  if (row.kind === "list") {
    card.label = text(row.label, 24, "card label", i);
    if (!Array.isArray(row.items) || row.items.length < 2 || row.items.length > 4) throw Error(`Shot ${i + 1}: a list card needs 2–4 items.`);
    card.items = row.items.map((v) => text(v, 22, "list item", i));
  }
  if (row.kind === "text") { card.from = text(row.from, 18, "message sender", i); card.text = text(row.text, 60, "message", i); }
  if (row.kind === "call") card.from = text(row.from, 18, "caller", i);
  const cue = spoken(row.cue, line, "card cue", i);
  if (cue) card.cue = cue.word;
  return card;
}

function shotOf(row, line, i, last) {
  if (!row || typeof row !== "object") throw Error(`Shot ${i + 1} is missing.`);
  if (!STICK_TONES.includes(row.tone)) throw Error(`Shot ${i + 1}: tone must be one of ${STICK_TONES.join(", ")}.`);
  if (!Array.isArray(row.frames) || row.frames.length < 1 || row.frames.length > 3) throw Error(`Shot ${i + 1}: give 1–3 frames.`);
  let from = -1;
  const frames = row.frames.map((f, k) => {
    if (!f || typeof f !== "object") throw Error(`Shot ${i + 1}: frame ${k + 1} is missing.`);
    if (!FRAMINGS.includes(f.framing)) throw Error(`Shot ${i + 1}: framing must be one of ${FRAMINGS.join(", ")}.`);
    const place = tidy(f.place).toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+){0,5}$/.test(place)) throw Error(`Shot ${i + 1}: place must be a short kebab-case key.`);
    const frame = { place, framing: f.framing, scene: text(f.scene, 320, "scene", i) };
    frame.move = STICK_MOVES.includes(f.move) ? f.move : "push";
    if (k > 0) {
      const cue = spoken(f.cue, line, "frame cue", i, from);
      if (!cue) throw Error(`Shot ${i + 1}: frame ${k + 1} needs a cue word.`);
      frame.cue = cue.word;
      from = cue.at;
    }
    return frame;
  });
  const shot = { tone: row.tone, frames };
  const card = cardOf(row.card, line, i);
  if (card) shot.card = card;
  if (last) {
    const c = row.choice;
    if (!c || typeof c !== "object") throw Error(`Shot ${i + 1}: the last passage needs the A/B choice.`);
    shot.choice = { ask: text(c.ask, 30, "choice ask", i), a: text(c.a, 16, "option A", i), b: text(c.b, 16, "option B", i) };
    const aNote = text(c.aNote, 30, "option A note", i, true), bNote = text(c.bNote, 30, "option B note", i, true);
    if (aNote) shot.choice.aNote = aNote;
    if (bNote) shot.choice.bNote = bNote;
  } else if (row.choice != null) throw Error(`Shot ${i + 1}: only the last passage has a choice.`);
  return shot;
}

export function stickPrompt(params) {
  return boardPrompt(splitText(String(params.text || ""), true), stickCharacter(), params);
}

export function parseStickBoard(answer, params) {
  const lines = splitText(String(params.text || ""), true);
  const data = readBoardJSON(answer);
  if (!Array.isArray(data?.shots) || data.shots.length !== lines.length) throw Error(`Return exactly ${lines.length} shots, one per passage.`);
  return data.shots.map((row, i) => shotOf(row, lines[i], i, i === lines.length - 1));
}

export function stickCode(shots) {
  return 'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    'import { StickStory, type StickShot } from "../src/stickstory";\n' +
    `const shots: StickShot[] = ${JSON.stringify(shots, null, 2)};\n` +
    "export const Scene: FC<BaseProps> = (props) => <StickStory {...props} shots={shots} />;\n";
}

/** Replace each frame's design with its painted artwork ID. */
async function paint(board, task, onStage) {
  const flat = board.flatMap((s) => s.frames);
  const { ids, cost, reused } = await drawStickFrames(flat, task, onStage, (m) => task.log?.push(m));
  let k = 0;
  const shots = board.map((s) => ({ ...s, frames: s.frames.map(({ framing, move, cue }) => ({ art: ids[k++], framing, move, ...(cue ? { cue } : {}) })) }));
  task.log?.push(`Stick Story · ${flat.length} frames (${reused} reused), MuAPI $${cost.toFixed(2)}`);
  return { shots, cost };
}

/** Storyboard and artwork for locked narration. Both are cached, so a retry reuses them. */
export async function writeStickBoard(params, task, onStage = () => {}, ask = askClaude) {
  const prompt = stickPrompt(params);
  const cache = artworkCheckpoint("stickstory-board", [prompt]);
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
        saved = { board: parseStickBoard(reply.text, params), model: reply.model, cost: priced ? cost : undefined };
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
  const painted = await paint(saved.board, task, onStage);
  throwIfStopped(task);
  const cost = Number.isFinite(saved.cost) ? saved.cost + painted.cost : undefined;
  return { text: splitText(String(params.text), true).join("\n\n"), shots: painted.shots, code: stickCode(painted.shots), model: saved.model, cost };
}

/** The narration tone of each passage in a built Stick Story scene, in order. */
export function stickTones(code) {
  if (typeof code !== "string" || !code.includes("StickShot")) return undefined;
  const file = ts.createSourceFile("Scene.tsx", code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  let shots;
  const visit = (node) => {
    if (!shots && ts.isVariableDeclaration(node) && node.name.getText(file) === "shots" && node.initializer && ts.isArrayLiteralExpression(node.initializer))
      shots = node.initializer.elements;
    else ts.forEachChild(node, visit);
  };
  visit(file);
  if (!shots) return undefined;
  return shots.map((shot) => {
    const p = ts.isObjectLiteralExpression(shot) && shot.properties.find((q) => ts.isPropertyAssignment(q) && q.name.getText(file).replace(/^["']|["']$/g, "") === "tone");
    const tone = p && ts.isStringLiteralLike(p.initializer) ? p.initializer.text : undefined;
    return STICK_TONES.includes(tone) ? tone : undefined;
  });
}
