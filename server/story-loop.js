import { readFileSync } from "node:fs";
import { STYLES } from "./styles.js";
import { isBeatReel, isGainScan } from "./gainscan-looks.js";

// Use Studio's catalog category even when a film is short or a reel is landscape.
const shorts = new Set(STYLES.filter(s => (s.contentForm ?? "short") === "short").map(s => s.id));
export const usesStoryLoop = theme => shorts.has(theme);
const direction = readFileSync(new URL("../prompts/clipseed-story-loop/references/direction.txt", import.meta.url), "utf8").trim();

const focus = {
  flatscience: "Follow one object. Let the viewer predict what it will do, reveal the cause in a close-up and show the outcome. Distinguish what we can see from what we infer.",
  tinycinema: "Let the same miniature object carry the mystery and the answer. Reveal the mechanism through one physical change on the set.",
  atlastoons: "Plant a clue to the odd choice. Let the missing fact change how the viewer reads that same action at the end.",
  stickstory: "Pay off the planted clue just before the vote. Reveal the cost of each option and leave the final choice to the viewer.",
  gymmotion: "Connect the opening claim to a real frustration. Let a visible comparison settle it and give one usable training or nutrition decision.",
  gymcomic: "Put the opening claim to a visible test in the next panels. Let the coach's reaction or a visual joke reveal the practical correction.",
};

function styleFocus(theme) {
  if (isBeatReel(theme)) return "Use the silent opening title and exercise sequence to carry the question and answer. Only the prescribed closing line is spoken.";
  if (isGainScan(theme)) return "Use the exercises to prove one training claim. Let each movement add a useful cue, without a second mystery. Preserve the selected closing rule.";
  return focus[theme] ?? "Make the result visible using the style's own storytelling rules.";
}

export function storyLoopGuide({ theme, fromTopic, part, voiceMode }, editing = false) {
  if (!usesStoryLoop(theme) || fromTopic === false || part || voiceMode === "file") return "";
  const task = editing
    ? "Check where the viewer first gets an answer. Replace any filler after it with a consequence or cut it. Verify the payoff against the opening promise."
    : "Compare the openings by the question each raises and how well the visible payoff earns it.";
  return `\n\n## Clipseed Story Loop\n${direction}\n${task}\n${styleFocus(theme)}`;
}

// writeScene retains the original topic in artTopic after it locks the new narration.
export function storyLoopBoard({ theme, artTopic, part, voiceMode }) {
  if (!artTopic || part || voiceMode === "file" || !usesStoryLoop(theme)) return "";
  return "\nClipseed Story Loop. Show the opening clue immediately. Time the visual result to the passage that earns it. Keep earlier titles and props from spoiling a reveal. Preserve the supplied words and shot count.";
}
