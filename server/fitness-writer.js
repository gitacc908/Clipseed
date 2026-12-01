// Fitness uses a shot description; the studio creates its TSX wrapper after Blender renders.
import { parseShot, lintFitness, loadLibrary } from "./fitness.js";

export { isFitness } from "./styles.js";

/** Keep the supplied narration and validate the model's JSON against the installed character. */
export function parseFitnessAnswer(answer, text, library = loadLibrary()) {
  const blocks = [...String(answer).matchAll(/```([\w-]*)[^\n]*\n([\s\S]*?)```/g)];
  const json = blocks.filter((m) => m[1].toLowerCase() === "json");
  const candidates = json.length ? json : blocks.filter((m) => !m[1] && m[2].trim().startsWith("{"));
  if (candidates.length > 1) throw new Error("Фитнес: нужен один JSON с полным описанием ролика");
  const shot = parseShot(candidates[0]?.[2] ?? String(answer));
  const errors = lintFitness(shot, text, library);
  if (errors.length) throw new Error("Описание «Фитнеса» с ошибками:\n- " + errors.join("\n- "));
  return { text: String(text).trim(), code: JSON.stringify(shot, null, 2) + "\n" };
}

/** Shared response contract for initial writing and repairs, regardless of AI provider. */
export function fitnessPrompt({ text, code, error, warnings = [], sheets = [], extra = "" }, guide, context = "") {
  return guide + "\n\n---\n\n# FITNESS TASK\n\n" +
    "Return exactly one ```json block containing the complete Fitness shot object. " +
    "The application renders this JSON with Blender. Do not return TSX, React, a Scene component, or patch blocks. " +
    "Keep the supplied narration unchanged; do not return a rewritten narration. " +
    "Use the workout format for GainScan exercises and the moves format for the anatomical mannequin. Use catalog IDs and documented camera views. " +
    "Use exact narration cues for timing. Only enable draft if the author requested it or the current description already enables it.\n\n" +
    context + "\n" + (extra ? String(extra).trim() + "\n\n" : "") +
    (code ? "Repair the current shot description. Preserve its exercise, narration cues and draft setting unless a reported problem requires a change.\n" +
      "CURRENT DESCRIPTION:\n```json\n" + String(code).trim() + "\n```\n\n" : "") +
    (error ? "RENDER ERROR:\n" + String(error).slice(-4000) + "\n\n" : "") +
    (warnings.length ? "PROBLEMS TO FIX:\n" + warnings.map((w) => "- " + w).join("\n") + "\n\n" : "") +
    (sheets.length ? "Inspect the render contact sheets with Read: " + sheets.join(", ") + ".\n\n" : "") +
    "SOURCE NARRATION (unchanged):\n<<<\n" + String(text).trim() + "\n>>>\n";
}
