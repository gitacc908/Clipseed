import { directionTime, directionWordIndex } from "./anime-directions.ts";

export type StoryShot =
  | { view: "opening"; art: string }
  | {
      view: "clue";
      art: string;
      kind: "clock" | "inscription" | "scenery";
      cue: string;
      occurrence: number;
      inscription: string;
    }
  | { view: "return"; art: string; choices: [string, string] };
export type StoryArt = {
  file: string;
  box: [number, number, number, number];
  observation: string;
  scene: string;
  detail: string;
  target: string;
};
type Passage = { text: string; start: number; end: number; words?: { w: string; start: number; end: number }[] };

export function validateStoryShots(shots: StoryShot[], passages: string[]) {
  const [first, clue, last] = shots;
  if (
    shots.length !== 3 ||
    passages.length !== 3 ||
    first?.view !== "opening" ||
    clue?.view !== "clue" ||
    last?.view !== "return"
  )
    throw Error("Second Look needs three passages: opening, clue, return.");
  if (first.art !== last.art) throw Error("The return shot must reuse the opening artwork.");
  if (
    !["clock", "scenery", "inscription"].includes(clue.kind) ||
    !Number.isInteger(clue.occurrence) ||
    clue.occurrence < 1 ||
    typeof clue.cue !== "string" ||
    directionWordIndex(passages[1], clue.cue, clue.occurrence) < 0
  )
    throw Error("The clue needs an exact spoken word from passage two.");
  if (
    clue.kind === "inscription" &&
    (typeof clue.inscription !== "string" || !clue.inscription.trim() || clue.inscription.length > 36)
  )
    throw Error("A written clue needs a short inscription.");
  if (
    !Array.isArray(last.choices) ||
    last.choices.length !== 2 ||
    last.choices.some((c) => typeof c !== "string" || !c.trim() || c.length > 38) ||
    last.choices[0].trim().toLowerCase() === last.choices[1].trim().toLowerCase()
  )
    throw Error("The ending needs two different choices.");
}

export function storyTiming(clue: Extract<StoryShot, { view: "clue" }>, segments: Passage[]) {
  const reveal = directionTime(segments[1], clue.cue, clue.occurrence) ?? segments[1].start;
  const back = Math.min(
    Math.max(segments[2].start, reveal + 1.5),
    Math.max(segments[2].start, segments[2].end - 2),
  );
  return { reveal, back };
}
