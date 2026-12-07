// Table read: before any artwork is drawn or a frame is rendered, a reviewer pictures each planned scene from its fields
// and the observed artwork, and judges it the way the final frame check will judge the finished video. A defect found
// here costs one text answer and a storyboard patch instead of a drawing, a render and a repair round.
import { codexJSON, shotArtwork } from "./artwork-review.js";
import { lessonsFor } from "./lessons.js";
import { throwIfStopped } from "./operation.js";

/** Rounds per storyboard. After them the final frame check decides; the table read never blocks a reel by itself. */
export const TABLE_READS = 2;

/** What a viewer must be able to see. The storyboard writer aims at it and the table read checks it. */
export const viewerChecks = [
  "every number, load, label and row the passage speaks is on screen, in the spoken order, appearing as it is said",
  "a passage about a change, a comparison or a sequence shows at least two of its states",
  "the character's exercise, equipment, load and direction agree with the words (for example no plate-loaded bar while the passage speaks of the empty bar)",
  "the scene can do what the passage claims: a title or caption alone cannot demonstrate an action, a speed, a load or a check",
  "static artwork cannot show speed or continuous movement",
  "no unrelated muscle emphasis, and any required emphasis is visible"
];

/** The aim given to a storyboard writer: the final check's criteria and what earlier reels of the style failed for. */
export function aimNote(style) {
  const lessons = lessonsFor(style);
  return "\nBefore answering, picture each scene as the viewer will see it while its passage is spoken. The finished video is checked " +
    "frame by frame against each passage, and a scene fails unless: " + viewerChecks.join("; ") + "." +
    (lessons.length ? " Earlier reels in this style failed that check for these reasons; plan so none can happen: " +
      lessons.map((rule, i) => i + 1 + ". " + rule).join(" ") : "");
}

const tablePrompt = [
  "Table read before filming. Nothing is drawn or rendered yet. For each scene, picture exactly what a viewer will see while",
  "its passage is spoken, from the renderer brief (what each scene type and field does), the scene's fields, the previous",
  "scene and the artwork (observed: what an existing drawing shows; notDrawnYet: the request a new drawing will follow).",
  "Then judge the scene the way the final frame check will judge the finished video against its passage and need. A scene",
  "fails unless: " + viewerChecks.join("; ") + ". knownMistakes lists what earlier reels of this style were rejected for;",
  "fail a scene that repeats one. Pass a scene that shows its point even if you would stage it differently. Ignore wording,",
  "style and cosmetic preferences, and do not demand anything that neither the passage nor its need asks for, nor anything the",
  "renderer brief says no scene can do. Limits in the brief apply to the whole board (listed in board): never suggest a scene",
  "type beyond its limit, such as another illustration when the board already has the most allowed. Prefer the smallest fix that uses the existing artwork and the scene's own fields (view,",
  "cue, marks, phase, reps, title, labels); ask for a new drawing only when nothing else can show the passage's point.",
  'Reply {"checks":[{"index":0,"verdict":"pass|fix","picture":"what the viewer sees, briefly","reason":"for fix: the',
  'defect and the smallest change to this scene that removes it","newDrawing":false}]} with one check per scene, copying each',
  'index. Set newDrawing true only when no existing artwork can show the passage\'s point, so the fix needs a new drawing.'
].join(" ");

/**
 * Check the scenes at `indices` before drawing. Returns issues ({index, quote, reason}) in the storyboard writer's repair
 * format. An unreadable or failed review returns no issues: the final frame check still verifies the finished video.
 */
export async function tableRead({ style, topic = "", direction = "", brief, lines, plans, shots, assets = [], catalog, indices }, task, review = codexJSON) {
  if (!indices.length) return [];
  const requested = new Map(assets.map((a) => ["asset:" + a.id, a]));
  const scenes = indices.map((i, index) => ({
    index,
    passage: lines[i],
    need: plans[i]?.need,
    gap: plans[i]?.gap || undefined,
    scene: shots[i],
    previousScene: i > 0 ? shots[i - 1] : undefined,
    artwork: shotArtwork(style, shots[i]).map((key) => requested.has(key)
      ? { key, notDrawnYet: requested.get(key).description }
      : { key, observed: catalog[key]?.visible })
  }));
  let answer;
  try {
    const board = shots.map((shot, i) => ({ passage: i + 1, view: shot.view, exercise: shot.exercise }));
    answer = await review(tablePrompt, { style, topic, direction, rendererBrief: brief, knownMistakes: lessonsFor(style), board, scenes }, task);
  } catch (e) {
    throwIfStopped(task);
    task.log?.push("Table read skipped: " + e.message);
    return [];
  }
  const checks = Array.isArray(answer?.checks) ? answer.checks : [];
  const issues = [], seen = new Set();
  for (const c of checks) {
    if (!Number.isInteger(c?.index) || !scenes[c.index] || seen.has(c.index)) continue;
    seen.add(c.index);
    if (c.verdict !== "fix" || typeof c.reason !== "string" || !c.reason.trim()) continue;
    const i = indices[c.index];
    issues.push({ index: i, quote: plans[i]?.quote ?? lines[i], reason: "Table read: " + c.reason.trim().slice(0, 700),
      ...(c.newDrawing === true ? { newDrawing: true } : {}) });
  }
  return issues;
}
