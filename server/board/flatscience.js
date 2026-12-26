import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../config.js";
import { askClaude } from "../claude.js";
import { storyLoopBoard } from "../story-loop.js";
import { throwIfStopped } from "../operation.js";
import { splitText } from "../pipeline/segments.js";
import { readBoardJSON } from "./artwork-repair.js";
import { views, sounds } from "../../shared/flatscience.ts";
import { cueOffset } from "../../shared/whatif.ts";

const guide = (file) => fs.readFileSync(path.join(ROOT, "prompts", file), "utf8").trim();

export function flatSciencePrompt(params, lines = splitText(params.text, true)) {
  const art = guide("flatscience/SKILL.md").split("## Claves")[1];
  return [
    guide("styles/flatscience.md"),
    "## Claves" + art,
    "The two original examples below illustrate the source format and pacing only. Use the new schema below for Studio.",
    guide("flatscience/agujero-negro.json"),
    guide("flatscience/sistema-inmune.json"),
    "Available views",
    JSON.stringify(views),
    "Available sounds",
    sounds.join(", "),
    "---\n\n# ЗАДАНИЕ ОТ СТУДИИ",
    `Return JSON only, {"shots":[{"title":"The missing flash","view":"plunge","badge":"The beacon","cue":"black hole","label":"optional subject","sound":"blip"}]}.
Exactly ${lines.length} rows in order. title only on the FIRST row, up to 38 characters. Badge required (up to 26 characters). Label optional (up to 26 characters). Cue required (one to four exact words, first occurrence). Only for the suns view give count, a whole number from 1 to 24. Use the most specific view that shows the spoken event. Vary consecutive views. In a numbered beacon story use the pulse number alone as label on beacon, logbook, crossing and wait. Show the final hand lighting up with palm. Avoid duplicate labels. Sound is optional.
Creative direction: ${JSON.stringify([params.idea, params.plot].filter(Boolean))}${storyLoopBoard(params)}
Narration, one paragraph per shot:
${lines.map((line, i) => i + 1 + ". " + line).join("\n")}`,
  ].join("\n\n");
}

const short = (s, max) => typeof s === "string" && s.trim() && s.length <= max && !/[\r\n]/.test(s);
export function validateFlatScience(shots, lines) {
  if (!Array.isArray(shots) || !shots.length || shots.length !== lines.length)
    throw Error(`Flat Science needs exactly ${lines.length} shots, one per paragraph.`);
  for (const [i, shot] of shots.entries()) {
    const fail = (message) => {
      throw Error(`Flat Science shot ${i + 1}. ${message}`);
    };
    if (!shot || typeof shot.view !== "string" || !Object.hasOwn(views, shot.view)) fail("Select an available view.");
    if (!short(shot.badge, 26)) fail("Give a short phase badge of up to 26 characters.");
    if ((!i || shot.title != null) && (!short(shot.title, 38) || i)) fail("Give only shot one a title, up to 38 characters.");
    if (shot.label != null && !short(shot.label, 26)) fail("Shorten or omit the label.");
    if (shot.count != null && (shot.view !== "suns" || !Number.isInteger(shot.count) || shot.count < 1 || shot.count > 24))
      fail("Use count only for a row of 1–24 Suns.");
    if (shot.sound != null && !sounds.includes(shot.sound)) fail("Omit sound or select a listed effect.");
    if (!short(shot.caption, 20000)) fail("Keep the caption text.");
    try {
      cueOffset(lines[i], { phrase: shot.cue, occurrence: 1 });
    } catch {
      fail(`Copy the cue exactly from “${lines[i]}”.`);
    }
  }
  return shots;
}

export const flatScienceCode = (shots) => `import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { FlatScience, type ScienceShot } from "../src/flatscience";
const shots: ScienceShot[] = ${JSON.stringify(shots)};
export const Scene: FC<BaseProps> = (props) => <FlatScience {...props} shots={shots} />;
`;

export async function writeFlatScience(params, task, onStage = () => {}, ask = askClaude) {
  const lines = splitText(params.text, true),
    prompt = flatSciencePrompt(params, lines);
  let request = prompt,
    cost = 0;
  for (let attempt = 1; ; attempt++) {
    throwIfStopped(task);
    const reply = await ask(request, task, onStage);
    throwIfStopped(task);
    cost += reply.cost;
    const data = (() => {
      try {
        return readBoardJSON(reply.text);
      } catch {
        return {};
      }
    })();
    if (data?.missing) throw Error("Flat Science needs another illustration. " + String(data.missing).slice(0, 250));
    try {
      const rows =
        Array.isArray(data?.shots) &&
        data.shots.map((s, i) => ({
          view: s?.view,
          badge: s?.badge,
          cue: s?.cue,
          caption: lines[i],
          ...Object.fromEntries(
            ["title", "label", "sound", "count"].filter((k) => s?.[k] != null && s[k] !== "").map((k) => [k, s[k]]),
          ),
        }));
      const shots = validateFlatScience(rows, lines);
      return {
        shots,
        title: shots[0].title,
        text: lines.join("\n\n"),
        code: flatScienceCode(shots),
        model: reply.model,
        cost: Number.isFinite(cost) ? cost : undefined,
      };
    } catch (error) {
      if (attempt >= 3) throw error;
      onStage(error.message);
      request = prompt + "\nPrevious answer:\n" + reply.text.slice(0, 24000) + "\nCorrect and return all rows. " + error.message;
    }
  }
}
