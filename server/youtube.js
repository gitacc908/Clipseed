// YouTube extras for a finished long-form video (Chronicle): subtitles (.srt), a description with chapter
// timestamps, and a thumbnail drawn from the video's own art. They are written next to the video in
// renders/youtube/<video name>/ when the render is published.
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROOT, PUBLIC, PYTHON } from "./config.js";

const exec = promisify(execFile);
const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");

const stamp = (t, sep = ",") => {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(ms % 1000).padStart(3, "0")}`;
};
/** 0:00 or 1:02:03, as YouTube reads chapter times. */
const clock = (t) => {
  const s = Math.max(0, Math.floor(t)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(s % 60).padStart(2, "0")}`;
};

/** Subtitles from the narration's word timings: one line of up to 42 characters, at most ~3.5 s each,
 *  broken after a sentence and, when long enough, after a comma. offset: when the voice starts in the video. */
export function subtitles(segments, offset = 0) {
  const cues = [];
  for (const seg of segments) {
    const words = (seg.words ?? []).filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && String(w.w).trim());
    let line = [];
    const flush = () => { if (line.length) cues.push({ start: line[0].start, end: line.at(-1).end, text: line.map((w) => w.w).join(" ") }); line = []; };
    for (const w of words) {
      const text = [...line, w].map((x) => x.w).join(" ");
      if (line.length && (text.length > 42 || w.end - line[0].start > 3.5)) flush();
      line.push(w);
      const said = line.map((x) => x.w).join(" ");
      if (/[.!?…]["»”)]?$/.test(w.w) || (/[,;:—]$/.test(w.w) && said.length > 24)) flush();
    }
    flush();
  }
  // Hold each line a little after its last word, but never into the next line.
  return cues.map((c, i) => {
    const next = cues[i + 1]?.start ?? Infinity;
    const end = Math.min(c.end + 0.6, next - 0.05, Math.max(c.end, c.start + 1));
    return `${i + 1}\n${stamp(c.start + offset)} --> ${stamp(end + offset)}\n${c.text}\n`;
  }).join("\n");
}

/** When a beat starts: the first beat of a passage at the passage start, a later beat on its cue word. */
function beatStart(seg, beat, first) {
  if (first || !beat.cue) return seg.start;
  const q = norm(beat.cue);
  const word = (seg.words ?? []).find((w) => { const n = norm(w.w); return n && (n === q || n.startsWith(q)); });
  return word ? word.start : seg.start;
}

/** YouTube chapters from the storyboard: chapter title cards, and year cards when there are too few titles.
 *  YouTube needs the first at 0:00, at least three, each at least 10 s long. */
export function chapters(shots, segments, offset = 0, opening = "Introduction") {
  const marks = { title: [], year: [] };
  shots.forEach((shot, p) => {
    const seg = segments[p];
    if (!seg) return;
    (shot.beats ?? []).forEach((beat, k) => {
      const at = (p === 0 && k === 0 ? 0 : beatStart(seg, beat, k === 0)) + offset;
      if (beat.title) marks.title.push({ at, name: beat.title });
      else if (beat.insert?.kind === "year") marks.year.push({ at, name: [beat.insert.value, beat.insert.label && beat.insert.label[0].toUpperCase() + beat.insert.label.slice(1)].filter(Boolean).join(" · ") });
    });
  });
  const list = [...marks.title, ...(marks.title.length >= 3 ? [] : marks.year)].sort((a, b) => a.at - b.at);
  const out = [{ at: 0, name: opening }];
  for (const m of list) {
    if (m.at - out.at(-1).at < 10) { if (out.length > 1 && marks.title.includes(m)) out[out.length - 1] = { ...m, at: out.at(-1).at }; continue; }
    out.push(m);
  }
  const end = segments.at(-1)?.end + offset;
  while (out.length > 1 && end - out.at(-1).at < 10) out.pop();
  return out.length >= 3 ? out : [];
}

/** Title cards are often set in capitals; a chapter name reads better in title case. Other names keep their case. */
const titleCase = (s) => String(s) !== String(s).toUpperCase() ? String(s)
  : String(s).toLowerCase().replace(/(^|[\s(“"'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(Bc|Ad|Bce|Ce)\b/g, (m) => m.toUpperCase());

/** The description: the opening of the narration as a hook, then the chapters. */
export function description({ title, segments, chapterList }) {
  const hook = segments.slice(0, 3).map((s) => s.text.trim()).join(" ");
  return [
    title,
    "",
    hook,
    ...(chapterList.length ? ["", "Chapters", ...chapterList.map((c) => `${clock(c.at)} ${titleCase(c.name)}`)] : []),
    "",
  ].join("\n");
}

/** The lead (the person on screen most), in the most expressive pose drawn, on the opening set. */
export function thumbnailSpec(shots, assets, text) {
  const count = new Map();
  let set;
  for (const b of shots.flatMap((s) => s.beats ?? [])) {
    set ??= b.set;
    for (const c of b.cast ?? []) count.set(c.art, (count.get(c.art) ?? 0) + 1);
  }
  const lead = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  const poses = assets.cast?.[lead]?.poses ?? {};
  const pose = ["shocked", "angry", "proud", "point", "happy", "think", "talk", "stand"].find((p) => poses[p]);
  if (!set || !assets.sets?.[set] || !pose) return null;
  return { set: assets.sets[set].file, puppet: poses[pose].file, text };
}

/**
 * Build the extras for a finished render. props: the render's props.json; shots: its storyboard;
 * publicDir: where the props' files live. Returns { srt, description, thumbnail (a jpg path) or null }.
 */
// "Hannibal: ..." or "Hannibal — ..." splits; a hyphen inside a word ("Flower-Boat") does not.
const lead = (title) => title.split(/:|\s[—–-]\s/)[0].trim();

export async function youtubeExtras({ props, shots, publicDir, workDir }) {
  const offset = Number(props.voiceDelay) || 0;
  const segments = props.segments ?? [];
  const title = String(props.title || "").trim() || segments[0]?.text.split(/(?<=[.!?])\s/)[0] || "";
  const chapterList = chapters(shots, segments, offset, titleCase(lead(title)) || "Introduction");
  const srt = subtitles(segments, offset);
  const text = String(props.subtitle || "").trim() || lead(title);
  let thumbnail = null;
  const spec = props.chronicle && thumbnailSpec(shots, props.chronicle, text);
  if (spec) {
    const file = path.join(workDir, "thumbnail.jpg"), specFile = path.join(workDir, "thumbnail.json");
    fs.writeFileSync(specFile, JSON.stringify({ ...spec, set: path.join(publicDir, spec.set), puppet: path.join(publicDir, spec.puppet),
      font: path.join(PUBLIC, "fonts", "LuckiestGuy.ttf") }));
    await exec(PYTHON, [path.join(ROOT, "scripts", "chronicle-thumb.py"), specFile, file]);
    thumbnail = file;
  }
  return { srt, description: description({ title, segments, chapterList }), thumbnail, chapters: chapterList };
}
