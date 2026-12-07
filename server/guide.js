import fs from "node:fs";
import path from "node:path";
import { workoutCatalog } from "./fitness/workout.js";
import { loadLibrary } from "./fitness.js";
import { ROOT } from "./config.js";
import { isFitness, requestStyle } from "./styles.js";
import { gainscanLook, isGainScan } from "./gainscan-looks.js";
import { gainscanCharacter } from "./gainscan-art.js";

function fitnessLists() {
  const lib = loadLibrary();
  if (!lib) return "\n\n## Библиотека\n\nБиблиотека персонажа (fitness/library.json) не найдена — описание не соберётся.\n";
  const moves = Object.entries(lib.moves).map(([k, m]) => m.kind === "transition"
    ? `- \`${k}\` — переход «${m.from}» → «${m.to}» (своей длины)${m.title ? `, обычно под заголовок «${m.title}»` : ""}`
    : `- \`${k}\` — удержание/повторы в позе «${m.pose}» (hold / until)${m.muscles?.length ? `; работают: ${m.muscles.join(", ")}` : ""}${m.title ? `; заголовок «${m.title}»` : ""}`);
  const muscles = Object.entries(lib.muscles).map(([k, m]) => `\`${k}\` (${m.label})`);
  const views = Object.entries(lib.views).map(([p, v]) => `- поза «${p}»: ${v.map((x) => `\`${x}\``).join(", ")}`);
  return `\n\n## Библиотека персонажа (только эти имена)\n\nНачальная поза: «${lib.startPose || "stand"}».\n\n### Движения\n\n${moves.join("\n")}\n\n` +
    `### Мышцы\n\n${muscles.join(", ")}\n\n### Ракурсы камеры по позам\n\n${views.join("\n")}\n`;
}

export function agentGuide(theme, niche) {
  const style = requestStyle(theme, niche);
  const fitness = isFitness({ theme, niche });
  const guide = fs.readFileSync(path.join(ROOT, "prompts", "styles", (fitness ? "fitness" : isGainScan(style.id) ? "gainscan" : style.id) + ".md"), "utf8");
  if (fitness) return guide + fitnessLists() +
    "\n\n## GainScan narrated workout lessons\nUse this format for gym instruction about a catalog exercise. Write one workout section per narration paragraph, in order. Repeat an exercise with another view to teach a different phase. Use brief, specific form cues based on the script. Use dose for sets, reps or tempo when provided. Use the moves format above for the anatomical plank mannequin.\n" +
    '{"workout":[{"exercise":"bench-press","view":"three-quarter","cue":"Keep your feet planted","dose":"3 sets of 8"}]}\nViews: three-quarter, front, side, back. The studio times each section to its paragraph and adds captions. Repetition clips loop. Setup and finish clips hold their final pose. Optional playback: once or repeat.\n' +
    workoutCatalog().map(e => e.id + " — " + e.title).join("\n");
  if (isGainScan(style.id) && style.id !== "gainscan") {
    const look = gainscanLook(style.id), character = gainscanCharacter(look.character);
    return `# ${look.label}\n\nA GainScan variation: the same storyboard, art and render workflow as Variation 0 below, with its own recurring character, ` +
      `set and look. Character: ${character.name}. ${character.note}\nSet: ${character.set}\nArt: ${character.render}. Overlays: ${look.overlay}, ` +
      `in this variation's own palette and typography (src/gainscan/looks.tsx). The reference sheet and set image are public/gainscan/${character.id}/sheet.png and hero.png.\n\n` + guide;
  }
  return guide;
}
