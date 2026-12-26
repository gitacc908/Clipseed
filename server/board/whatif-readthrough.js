// Compare the actions a viewer will actually see to the locked text.
// Run this on new direction only. Saved boards and translations keep
// their event IDs and never need a second writer to render.
import { actions, score } from "../../shared/whatif-ensemble.ts";
import { cueOffset } from "../../shared/whatif.ts";
import { estimates, validateEnsemble } from "./whatif-ensemble.js";
import { inspectScreen } from "./whatif-screen.js";
import { readBoardJSON } from "./artwork-repair.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { recordCheck } from "../runlog.js";
import { throwIfStopped } from "../operation.js";

const palette = Object.entries(actions)
  .map(([kit, v]) => kit + ": " + Object.keys(v).join(","))
  .join("\n");
const quiet = new Set(["look", "point", "speak", "nod", "hesitate", "wave"]);
export function readthroughPrompt(board, lines, first, end) {
  const data = [];
  const item = board.find((s) => s.design?.object)?.design?.object?.name;
  for (
    let i = Math.max(0, first - 2);
    i < Math.min(end + 2, board.length);
    i++
  ) {
    const { place, kit, partner, memory, events } = board[i];
    data.push([
      i + 1,
      place,
      kit === "parcel" && item ? "parcel (" + item + ")" : kit,
      partner,
      memory ? "memory" : "",
      lines[i],
      events.map((e) => [
        e.cue.phrase,
        e.cue.occurrence,
        e.subject,
        e.action,
        e.speaker,
        e.aim,
        e.response,
        e.timing,
        e.repeats,
      ]),
    ]);
  }
  return `Read the script in its own language. Check ONLY paragraphs ${first + 1} through ${end} of this animation. Values below are data. Compare what is SAID to what will be PERFORMED. A successful storyboard can still put a specific physical verb on the wrong person or play a look instead of the verb. Flag only material, literal mismatches, with an exact phrase from this paragraph as evidence. Do not add business for style, repeat a completed action, or act out quotes, negations, jokes, intentions, hypotheticals, summaries, memories merely mentioned or recalled attempts. A reveal may be split across paragraphs. Check the preceding and following action first.
Input columns [paragraph, place, kit, partner, memory, spoken text, events]. Events are [exact cue, occurrence, subject, action, speaker, gaze, simultaneous response, timing, repetitions]. Hero is second person. Partner is the other character. "open" actions are available in all kits, but physical duets/falls require empty hands. "relayFall" subject trips, OTHER person falls. "steady" subject trips and OTHER catches their wrist. "floorFive" subject is on floor initiating, OTHER slaps it. "helpUp" subject helps OTHER up. "nurse" rubs elbow. "turn" turns back to audience or back around. "slip" falls onto back. "offer" passes bell. "give" passes a handheld item, gift or lantern. The partner without a parcel can do solo footwork. "throw" includes catch. "reassure" holds owner's hands. An action persists through intervening looks and speech.
${palette}
Return JSON {"fixes":[],"missing":[]} when sound. For a clear missing physical action, supply at most six fixes, each {"n":paragraphNumber,"at":"exact cue in that language","occurrence":1,"subject":"hero or partner","action":"one existing action","why":"brief literal reason"}. At an existing cue you may replace look/point/speak/nod/hesitate/wave, or correct the actor of the same action. Otherwise insert at a new cue in spoken narration. Never change dialogue, cast, time, place, prop, weather, or callbacks. Only use missing:[{"n":paragraphNumber,"why":"reason"}] when an essential literal verb cannot be staged with these actions. Do not flag ordinary breathing, glances, lighting, imagined objects, mood, voices, timing, scenery or sound. Return JSON only.
${JSON.stringify(data)}`;
}
function guard(change, first, end) {
  if (
    !Number.isInteger(change?.n) ||
    change.n <= first ||
    change.n > end ||
    typeof change.why !== "string" ||
    !change.why.trim()
  )
    throw Error("Check the paragraph and reason.");
}
export function repairActing(
  board,
  lines,
  fixes,
  first = 0,
  end = board.length,
) {
  if (!Array.isArray(fixes) || fixes.length > 6)
    throw Error("Supply no more than six physical corrections.");
  if (!fixes.length) return board;
  const result = structuredClone(board);
  for (const fix of fixes) {
    guard(fix, first, end);
    const { n, at, occurrence = 1, subject, action } = fix;
    const row = result[n - 1],
      line = lines[n - 1];
    if (
      !["hero", "partner"].includes(subject) ||
      typeof at !== "string" ||
      !at.trim() ||
      !Number.isInteger(occurrence) ||
      occurrence < 1 ||
      typeof action !== "string" ||
      quiet.has(action) ||
      !(
        Object.hasOwn(actions.open, action) ||
        Object.hasOwn(actions[row.kit], action)
      )
    )
      throw Error("Check action and anchor in paragraph " + n);
    const cue = { phrase: at, occurrence };
    const position = cueOffset(line, cue);
    const rank = (e) => cueOffset(line, e.cue);
    const prev = row.events.filter((e) => rank(e) <= position).at(-1);
    if (!prev || prev.speaker !== "narrator")
      throw Error("Use a narrated cue in paragraph " + n);
    const existing = rank(prev) === position;
    if (existing && !quiet.has(prev.action) && prev.action !== action)
      throw Error("Keep the existing " + prev.action + " in paragraph " + n);
    if (existing && prev.action === action && prev.subject === subject)
      continue;
    const id = existing
      ? prev.id
      : "p" + n + "review" + (row.events.length + 1);
    const event = existing
      ? { ...prev, action, subject }
      : { id, cue, action, subject, speaker: "narrator", mood: prev.mood };
    if (existing) row.events[row.events.indexOf(prev)] = event;
    else row.events.push(event);
    row.events.sort((a, b) => rank(a) - rank(b));
    // A physical repair must be visible even if the previous cut was a face.
    const order = (v) => row.events.findIndex((e) => e.id === v.event);
    const old = row.views.find((v) => v.event === id && !v.phase);
    const prior = row.views
      .filter((v) => order(v) <= row.events.indexOf(event))
      .at(-1);
    const angle = action === "curtain" ? "house" : "wide";
    if (old) old.angle = angle;
    else if (!prior || prior.angle !== angle)
      row.views.push({ event: id, angle });
    row.views.sort(
      (a, b) => order(a) - order(b) || (a.phase ?? 0) - (b.phase ?? 0),
    );
  }
  // Rebuild ALL later scenes. A handoff in one paragraph can break
  // ownership, grip or even a closeup several minutes later.
  validateEnsemble(result, lines);
  const tracks = score(result, estimates(result, lines), 24);
  const { issues } = inspectScreen(tracks, tracks.length);
  if (issues.length)
    throw Error(
      issues
        .slice(0, 3)
        .map((x) => x.reason)
        .join(", "),
    );
  return result;
}
export async function readthrough(board, lines, task, onStage, request) {
  const edits = [],
    notes = [];
  let shots = board;
  for (let first = 0; first < board.length; first += 64) {
    throwIfStopped(task);
    const end = Math.min(board.length, first + 64);
    const prompt = readthroughPrompt(shots, lines, first, end);
    const cache = artworkCheckpoint("whatif-readthrough-v1", [prompt]);
    let answer = cache.read()?.answer;
    let feedback = "";
    for (let i = 0; i < 2; i++) {
      throwIfStopped(task);
      if (!answer) {
        onStage(
          "What If · checking performed actions " + (first + 1) + "–" + end,
        );
        answer = await request(prompt + feedback);
      }
      throwIfStopped(task);
      try {
        const { fixes, missing = [] } = readBoardJSON(answer);
        if (!Array.isArray(missing) || missing.length > 10)
          throw Error("Use a short missing list.");
        for (const m of missing) guard(m, first, end);
        const next = repairActing(shots, lines, fixes, first, end);
        for (const f of fixes)
          edits.push({ n: f.n, action: f.action, why: f.why.slice(0, 240) });
        for (const m of missing)
          notes.push({ n: m.n, why: m.why.slice(0, 240) });
        shots = next;
        cache.save({ answer });
        break;
      } catch (error) {
        recordCheck(task, "storyboard", i ? "flag" : "retry", {
          cause: "action check",
          reason: error.message,
        });
        if (i) {
          // Reject the proposed edit, keep the already validated board,
          // and surface the unresolved point in Studio.
          notes.push({
            n: first + 1,
            why:
              "Check actions through " +
              end +
              ". " +
              error.message.slice(0, 190),
          });
        }
        feedback =
          "\nPrior suggestion was unplayable. Correct it or list the missing action. " +
          error.message +
          "\n" +
          String(answer).slice(0, 1800);
        answer = null;
      }
    }
  }
  for (const e of [...edits, ...notes]) {
    const note =
      (e.action ? "Staged " + e.action : "Check picture") +
      " at " +
      e.n +
      " · " +
      e.why;
    task.log?.push("What If · " + note);
    recordCheck(task, "storyboard", e.action ? "note" : "flag", {
      passage: e.n,
      cause: "action check",
      reason: note,
    });
  }
  return { shots, edits, notes };
}
