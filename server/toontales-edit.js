// A finished soundtrack can include action after speech and lines across cuts.
// Use its clock only when the uploader supplied an edit for this exact script.
import fs from "node:fs";
import path from "node:path";
import { VOICE_UPLOADS, maxSeconds } from "./config.js";
import { audioDuration } from "./proc.js";
import { alignParagraphs, readTimingWords } from "./voicefile.js";

export function fixedToonSegments(edit, lines, words, duration) {
  if (!edit) return;
  const { starts, paragraphs } = edit;
  if (!Number.isFinite(duration) || duration > maxSeconds("toontales") || !Array.isArray(starts) ||
      starts.length !== lines.length || starts[0] !== 0 || !Array.isArray(paragraphs) ||
      paragraphs.length !== lines.length || starts.some((t,i) => !Number.isFinite(t) ||
        t < 0 || (starts[i+1] ?? duration)-t < 1/24 || paragraphs[i] !== lines[i]))
    throw Error("The supplied Toon Tales edit needs one ordered start per matching paragraph and must fit the recording.");
  const found = alignParagraphs(lines,words);
  if (found.some(p => p.skipped || !p.words.length)) throw Error("Missing paragraph in the Toon Tales recording.");
  return found.map((p,i)=>({text:lines[i], start:starts[i], end:starts[i+1] ?? duration, words:p.words}));
}

export async function toonEdit(params, lines) {
  if (params.theme !== "toontales" || params.voiceMode !== "file" || !params.voiceTiming || !params.voiceAudio) return;
  const upload = (name,ext) => {
    if (typeof name !== "string" || path.basename(name) !== name || !ext.test(name))
      throw Error("Choose a valid uploaded soundtrack and JSON timings.");
    return path.join(VOICE_UPLOADS,name);
  };
  const timing = upload(params.voiceTiming,/\.json$/i);
  const edit = JSON.parse(fs.readFileSync(timing,"utf8")).toonEdit;
  if (!edit) return;
  const audio = upload(params.voiceAudio,/\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i);
  const duration = await audioDuration(audio);
  return {duration, segments:fixedToonSegments(edit, lines, readTimingWords(timing), duration)};
}
