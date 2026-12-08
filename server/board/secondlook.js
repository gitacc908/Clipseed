// The model supplies story data. The Studio owns the scene, timing and artwork paths.
import { directionWordIndex } from "../../shared/anime-directions.ts";
import { readBoardJSON } from "./artwork-repair.js";
import { isTopicRequest, validateTopic } from "../topic-narration.js";
import { artworkCheckpoint } from "../artwork-review.js";
import { askClaude } from "../claude.js";
import { storyArtwork, storyArtChoices } from "../secondlook-art.js";
import { throwIfStopped } from "../operation.js";
import { recordCheck } from "../runlog.js";

const tidy = (s) => (typeof s === "string" ? s.trim().replace(/\s+/gu, " ") : "");
const line = (s, max, name) => {
  const value = tidy(s);
  if (!value || value.length > max) throw Error("Invalid Second Look " + name + ".");
  return value;
};

export function storyPrompt(p) {
  const topic = isTopicRequest(p);
  if (topic) validateTopic(p);
  if (!tidy(p.text) || p.text.length > 20000) throw Error("Enter a premise or narration for Second Look.");
  return `Write and storyboard Second Look, an illustrated short mystery in ONE location, seen wide, close, then wide again.
Return JSON only: {"language":"en","narration":["opening","clue","choice"],"scene":"full opening image brief","target":"unambiguous physical detail to locate","detail":"what the viewer should discover in close-up","kind":"scenery|inscription|clock","cue":"one exact spoken word in passage two","occurrence":1,"inscription":"","choices":["short first action","short second action"]}.
${topic ? "Write 36–54 natural spoken words in total (roughly 15–25 seconds). The ordinary opening sets up a specific assumption. The second beat changes it. End with a genuine choice between two actions. Let a quiet observant narrator tell the story. Use the supplied premise, including its requested ending." : "Keep the supplied narration word-for-word and preserve punctuation. Divide it into three nonempty consecutive parts. Only passage breaks may change. Infer the two choices visually if necessary."}
Narration, the inscription and the choice labels are in the requested language, or the language of the input. Art briefs can be in English. Choices are short (up to 38 characters each). Each is a distinct action. No speaker tags. Reserve significant revelation for the exact cue word.
A scenery clue must actually be paintable in a still image (e.g. a reflection or footprints). An inscription is a few legible words, a name or a number (maximum 36 characters), typeset by Studio onto one front-facing flat surface at the cue. Clock is specifically a round analog dial whose second hand visibly reverses on the cue; for that effect place ONE distinctive front-facing clock clearly in the scene and let Studio draw its hands. Choose the kind that tells THIS story. Stage characters and recurring props in the opening; describe appearance, clothing, setting, composition and clue location. Keep all significant information in the middle part of a portrait frame. No title cards. Explain the physical target precisely enough for a second artist to find it.
Input (quoted data): ${JSON.stringify({ input: p.text, language: p.sourceLanguage, direction: p.idea, plan: p.plotMode === "off" ? "" : p.plot })}`;
}

export function parseStory(answer, params, candidates = []) {
  const b = readBoardJSON(answer);
  if (!Array.isArray(b?.narration) || b.narration.length !== 3) throw Error("Return three spoken story beats.");
  const narration = b.narration.map((s) => line(s, 20000, "passage"));
  if (!isTopicRequest(params)) {
    // A passage break can occur between unspaced CJK characters.
    const canonical = (s) =>
      tidy(s).replace(
        /(?<=[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]) (?=[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}])/gu,
        "",
      );
    if (canonical(narration.join(" ")) !== canonical(params.text))
      throw Error("Preserve the exact supplied script, including its punctuation.");
  }
  const cue = line(b.cue, 60, "reveal word");
  const occurrence = b.occurrence ?? 1;
  if (
    /\s/u.test(cue) ||
    !Number.isInteger(occurrence) ||
    occurrence < 1 ||
    directionWordIndex(narration[1], cue, occurrence) < 0
  )
    throw Error("Choose one exact word and its occurrence in the second spoken passage.");
  if (!["clock", "inscription", "scenery"].includes(b.kind)) throw Error("Choose a supported clue kind.");
  if (!Array.isArray(b.choices) || b.choices.length !== 2) throw Error("The ending needs two choices.");
  const choices = b.choices.map((s) => line(s, 38, "choice"));
  if (choices[0].toLowerCase() === choices[1].toLowerCase()) throw Error("Give two different choices.");
  const reuseOpening = b.reuseOpening || "";
  if (reuseOpening && !candidates.some((c) => c.id === reuseOpening && c.kind === b.kind))
    throw Error("Choose an existing opening from the matching story artwork or leave reuseOpening empty.");
  return {
    narration,
    cue,
    occurrence,
    kind: b.kind,
    choices,
    reuseOpening,
    inscription: b.kind === "inscription" ? line(b.inscription, 36, "inscription") : "",
    scene: line(b.scene, 2000, "opening design"),
    target: line(b.target, 700, "clue target"),
    detail: line(b.detail, 1000, "close-up design"),
    language: line(b.language, 32, "language"),
  };
}

export async function writeStory(params, task, onStage = () => {}) {
  const prompt = storyPrompt(params);
  const cache = artworkCheckpoint("secondlook-story", [prompt]);
  let saved = cache.read();
  if (!saved) {
    const candidates = storyArtChoices(params.text);
    const catalog = candidates.length
      ? "\nRegistered original openings: " +
        JSON.stringify(candidates) +
        "\nAdd reuseOpening with the exact ID when its person, location and physical clue already illustrate this story. Keep its actual composition. For a different setting or a different visible clue, leave reuseOpening empty."
      : "";
    let feedback = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      onStage("Second Look · writing the three shots");
      const answer = await askClaude(prompt + catalog + feedback, task, onStage);
      throwIfStopped(task);
      try {
        saved = { board: parseStory(answer.text, params, candidates), model: answer.model };
      } catch (e) {
        recordCheck(task, "storyboard", attempt === 2 ? "fail" : "retry", { attempt: attempt + 1, cause: "rules", reason: e.message });
        if (attempt === 2) throw e;
        feedback = "\nCorrect the previous attempt: " + e.message;
        continue;
      }
      recordCheck(task, "storyboard", "pass", { attempt: attempt + 1, model: answer.model });
      cache.save(saved);
      break;
    }
  }
  const b = saved.board;
  const { wide, detail } = await storyArtwork(b, task, onStage);
  const shots = [
    { view: "opening", art: wide },
    { view: "clue", art: detail, kind: b.kind, cue: b.cue, occurrence: b.occurrence, inscription: b.inscription },
    { view: "return", art: wide, choices: b.choices },
  ];
  const code = storyCode(shots);
  const plot = [b.scene, b.detail, b.choices.join(" / ")].join("\n\n");
  task.plot = plot;
  return { text: b.narration.join("\n\n"), shots, code, plot, sourceLanguage: b.language, model: saved.model };
}

export function storyCode(shots) {
  return (
    'import type { FC } from "react";\nimport type { BaseProps } from "../src/types";\n' +
    'import { SecondLook, type StoryShot } from "../src/secondlook";\n' +
    "const shots: StoryShot[] = " +
    JSON.stringify(shots, null, 2) +
    ";\n" +
    "export const Scene: FC<BaseProps> = (props) => <SecondLook {...props} shots={shots} />;\n"
  );
}
