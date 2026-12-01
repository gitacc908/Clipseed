import { spreadWords } from "../voicefile.js";

// ASS layout coordinates use the same 9:16 design space at every export resolution.
const stamp = seconds => {
  const n = Math.max(0, Math.round(seconds * 100));
  return `${Math.floor(n / 360000)}:${String(Math.floor(n / 6000) % 60).padStart(2, "0")}:${String(Math.floor(n / 100) % 60).padStart(2, "0")}.${String(n % 100).padStart(2, "0")}`;
};
const plain = value => String(value ?? "").replace(/[{}\\]/g, ch => ({ "{": "｛", "}": "｝", "\\": "＼" })[ch]).replace(/\s+/g, " ").trim();
const style = (name, size, color, bold = false) =>
  `Style: ${name},Inter,${size},&H00${color},&H00FFFFFF,&H00231B16,&H00000000,${bold ? -1 : 0},0,0,0,100,100,0,0,1,0,0,7,64,64,0,1`;

function captionGroups(segment, start, end) {
  const words = segment.words?.length ? segment.words : spreadWords(segment.text, start, end);
  const groups = [];
  let group;
  for (const word of words) {
    const s = Math.max(word.start, start), e = Math.min(word.end, end);
    if (e <= s) continue;
    if (!group || /[.!?。！？]$/.test(group.text) || group.text.length + word.w.length > 37 || s - group.from > 2.5 || s - group.to > 0.5) {
      group = { from: s, to: e, text: word.w };
      groups.push(group);
    } else {
      group.text += " " + word.w;
      group.to = e;
    }
  }
  return groups;
}

export function workoutSubtitles(chapter, index, count, fps) {
  const start = chapter.start / fps, end = chapter.end / fps, duration = end - start;
  const lines = [
    "[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 0", "ScaledBorderAndShadow: yes",
    "[V4+ Styles]", "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    style("Label", 34, "8DEED2", true), style("Title", 80, "F6F7F2", true), style("Body", 44, "F6F7F2", true),
    style("Kit", 36, "D6DCD8"), style("Caption", 46, "FFFFFF"), "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const event = (layer, from, to, style, content) => lines.push(
    `Dialogue: ${layer},${stamp(from)},${stamp(to)},${style},,0,0,0,,${content}`);
  const rect = (x, y, w, h, color) => event(0, 0, duration, "Body",
    `{\\an7\\pos(${x},${y})\\p1\\bord0\\shad0\\1c&H${color}&}m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`);
  const label = (style, x, y, value, extra = "") => event(1, 0, duration, style, `{\\pos(${x},${y})${extra}}${plain(value)}`);
  rect(0, 0, 1080, 308, "27211A");
  rect(0, 302, 1080, 6, "4E4941");
  rect(0, 302, Math.round(1080 * (index + 1) / count), 6, "8DEED2");
  label("Label", 64, 58, "GAINSCAN   /   WORKOUT");
  label("Kit", 1016, 55, `${index + 1} / ${count}`, "\\an9");
  label("Title", 62, 118, chapter.title, chapter.title.length > 22 ? "\\fs62" : "");
  label("Kit", 65, 223, chapter.equipment.length ? chapter.equipment.join("  ·  ") : "Bodyweight");

  // Keep instructional text in its own band below the action. Captions get a separate baseline.
  rect(0, 1490, 1080, 430, "27211A");
  if (chapter.cue || chapter.dose) {
    label("Label", 64, 1522, chapter.cue ? "FORM CUE" : "WORKING SET");
    if (chapter.cue) label("Body", 64, 1576, chapter.cue, chapter.cue.length > 54 ? "\\fs36" : "");
    if (chapter.dose) label("Kit", 64, chapter.cue ? 1700 : 1580, chapter.dose);
  }
  for (const group of captionGroups(chapter.segment, start, end)) {
    event(2, group.from - start, Math.min(duration, group.to - start), "Caption",
      `{\\an2\\pos(540,1842)}${plain(group.text)}`);
  }
  return lines.join("\n") + "\n";
}
