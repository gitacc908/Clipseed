# Chalkboard Gym

Create a Scene.tsx using the studio component. Match one shot to one narration paragraph. The studio supplies narration, word timings, music, optional sound effects and output size. Localize titles, units, citations and labels with the script.

## Writing from an English topic

For a new one-minute reel, choose the viewer and the specific decision the topic asks them to make. Identify the detail that would change their choice. Write the payoff before drafting the opener so the first line promises something the script can deliver.

Audition three different first lines with their next two spoken lines. Read each opening straight through. Choose the version that gives the viewer an immediate clue and makes the next sentence worth hearing. The reference opens with “Stop adding weight every week. Add reps first.” That opening earns attention by offering a concrete alternative. Find a fresh entry point for each topic.

Carry one example through a change, its consequence, and a usable ending. At the reference English studio voice’s +8% setting, aim for about 220 spoken words for a minute. Adjust the word budget to the selected speech rate. In a separate edit, find the earliest skippable sentence, cut or rewrite it, and check the last beat against the opening promise. A logging reel can end on the completed entry. A comparison reel can end on what the matched evidence shows. Assign shots after the spoken paragraphs are final. When the author supplies narration, storyboard those words directly.

```tsx
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { ChalkGym, type GymShot } from "../src/chalkgym";

const shots: GymShot[] = [
  {view:"rack", title:"What changed?", exercise:"squat", effect:"anatomy", reps:[0,2]},
  {view:"log", title:"Training log", values:[6,7,8], labels:["Session","Load","Reps"]},
  {view:"load", title:"A small increase", plates:2, detail:"Load both sides"},
  {view:"graph", title:"Double progression", values:[6,7,8,6,7,8]},
];
export const Scene: FC<BaseProps> = props => <ChalkGym {...props} shots={shots}/>;
```

The rack and training log use a planted-foot, side-on puppet. A completed ascent advances the counter. Choose squat, calf-raise, hold, or a movement in the selected library. Optional effects include anatomy, stack, ghost, stall and reject. The load scene magnifies the sliding plate. The graph draws a numerical progression. Supply a real source for a paper scene, a headcount for cohort, the first and last weeks for calendar, and two labels and values for compare or results. Results can use a schematic caliper (scan) or barbell (strength). The phone ending features a scroll, tap, saved state and fade. Cite studies supplied by the author. Keep fictional session histories explicitly illustrative.

Use the Studio storyboard and render workflow for requests from chat and from the UI. The writer must request each required missing movement through the signed-in Codex art provider. The studio records them under public/chalkgym/moves, keyed to its coach identity. Reuse a registered movement when it already depicts the exercise. For a marked anatomical target or a multi-object teaching diagram, choose the illustration view and set exercise to the corresponding illustration or sequence asset ID. Its visible subject and markings must match the spoken passage. Keep movement strips neutral. A text detail cannot draw an arrow on a generated athlete. The camera and native muscle overlay controls belong to the style. The opening shot supplies the title when a timed intro is enabled.

## Timing the reference sequence

For a registered movement strip, a rack shot can hold the `start`, `middle` or `end` pose using `phase`. Consecutive shots of the same exercise travel from the previous pose. Set `fromPhase` explicitly when the starting pose changes, or set both fields to the same pose for a stationary cut. The spoken `cue` times arrival. Keep the rep counter steady during a timed pause. Advance it once when the whole repetition finishes. Free-standing phase demonstrations omit the rack fixture by default.

The 30 fps reference moves from a close rack shot into the lifter-and-log composition around 3.1 seconds. Sessions accumulate from about 12 to 22 seconds. A circular sleeve inset explains the load change around 23–25 seconds, followed by the reset and chalk graph. The study card arrives around 36.7 seconds, followed by participants, calendar, paired lifters and measurements. The rack returns for the takeaway around 46 seconds. The phone rises around 56–57 seconds and fades after the tap. Select these scenes to fit the new script and its actual voice timings.

Use `marks` for the exact spoken words that complete successive reps or log rows. For example, a log continuing after a six-rep set can use values [6,7,8], loads [1,1,1], and marks ["seven","eight"]. A later log can append another block to those values. The loads are relative plate levels. Supply sessions on the calendar only when the training frequency is known. The phone shot accepts two localized button labels for its pre-tap and confirmed states.
