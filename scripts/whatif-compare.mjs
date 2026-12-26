// Rebuild the comparison screening from two finished Studio jobs. Run from the
// project root with the filename of the controlled benchmark, e.g.
// node scripts/whatif-compare.mjs whatif_011.mp4
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { hotelStory } from "../tests/fixtures/whatif-hotel-story.mjs";
import { fixture, sequences } from "../tests/fixtures/whatif-ensemble.mjs";

const root = path.resolve("renders");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const fps = 24;

function job(name) {
  if (!/^whatif_\d+\.mp4$/.test(name))
    throw Error("Use a published What If filename");
  const { jobId, duration } = read(
    path.join(root, ".meta", name.replace(".mp4", ".json")),
  );
  const { segments } = read(path.join(".jobs", jobId, "props.json"));
  return { file: path.join(root, name), segments, duration, jobId };
}
const before = job("whatif_009.mp4");
const after = job(process.argv[2]);
const script = after.segments.map((s) => s.text).join("\n\n");
const story = hotelStory();
const continuous = script === story.text;
if (!continuous && script !== fixture().text)
  throw Error("Select a published hotel benchmark.");
const target = path.join(
  root,
  "whatif-tests",
  continuous ? "continuous" : "performance",
);
fs.mkdirSync(target, { recursive: true });
const tmp = fs.mkdtempSync(path.join(target, ".screen-"));
const parts = [
  [
    "suitcase",
    "Suitcase and sticker",
    [
      [0, 8.93],
      [38.84, 45.3],
    ],
  ],
  [
    "sugar",
    "The crank and the sugar",
    [
      [120.81, 141.03],
      [172.25, 180.22],
    ],
  ],
  ["wind", "Wind and the handoff", [[239.98, 260.8]]],
  [
    "secret",
    "The discovery",
    [
      [328.33, 335.7],
      [359.96, 376.31],
    ],
  ],
  [
    "rescue",
    "Wheel, brake and rescue",
    [
      [424.47, 432.52],
      [472.91, 480.99],
      [517.64, 529.66],
      [550.08, 561.72],
    ],
  ],
  [
    "reunion",
    "Reunion and callback",
    [
      [561.72, 578.47],
      [602.29, before.duration],
    ],
  ],
];
const cuts = {};
if (continuous) {
  const sections = ["suitcase", "sugar", "wind", "secret", "gear", "reunion"];
  for (const [i, [name]] of parts.entries()) {
    const start = story.sections[sections[i]].start;
    const end = story.sections[sections[i + 1]]?.start;
    cuts[name] = [
      after.segments[start].start,
      after.segments[end]?.start ?? after.duration,
    ];
  }
} else {
  let index = 0;
  for (const [name, , , , , , lines] of sequences) {
    const a = after.segments[index].start;
    index += lines.length;
    cuts[name] = [a, after.segments[index]?.start ?? after.duration];
  }
  cuts.reunion[1] = cuts.callback[1];
}
function ff(...args) {
  return execFileSync(
    "ffmpeg",
    ["-nostdin", "-loglevel", "error", "-y", ...args],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
}
function loudness(source) {
  const report = spawnSync(
    "ffmpeg",
    [
      "-nostdin",
      "-hide_banner",
      "-nostats",
      "-i",
      source.file,
      "-vn",
      "-af",
      "ebur128=framelog=verbose",
      "-f",
      "null",
      "-",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const level = /Integrated loudness:\s+I:\s+([-0-9.]+) LUFS/.exec(
    String(report.stderr),
  );
  if (report.status || !level) throw Error("Unable to measure " + source.file);
  return Number(level[1]);
}
function clip(source, [from, to], file, tag, title, level, serial) {
  const start = Math.round(from * fps) / fps;
  const len = Math.round(to * fps) / fps - start;
  const head = tag === "AFTER" ? "0x50e3c2" : "0xf9c966";
  const style = "font=DejaVu Sans";
  const banner = [
    "scale=1280:720:flags=lanczos",
    "setsar=1",
    "pad=1280:800:0:80:0x16182a",
    `drawbox=x=31:y=25:w=7:h=30:c=${head}:t=fill`,
    `drawtext=${style}:text='${tag}':fontsize=23:x=55:y=31:fontcolor=${head}`,
    `drawtext=${style}:text='${title}':fontsize=28:x=215:y=26:fontcolor=white`,
    `drawtext=${style}:text='0${serial}    /    06':fontsize=19:x=w-tw-36:y=32:fontcolor=0xc9cedc`,
  ].join(",");
  ff(
    "-ss",
    String(start),
    "-t",
    String(len),
    "-i",
    source.file,
    "-vf",
    banner,
    "-af",
    `volume=${level}dB,alimiter=limit=0.94:level=false:latency=true,afade=t=in:d=0.018,afade=t=out:st=${len - 0.027}:d=0.026,aresample=48000`,
    "-map_metadata",
    "-1",
    "-c:v",
    "libx264",
    "-threads",
    "6",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "pcm_s16le",
    file,
  );
  return len;
}
function join(files, name) {
  const list = path.join(tmp, "list.txt");
  fs.writeFileSync(
    list,
    files.map((f) => "file '" + path.basename(f) + "'").join("\n"),
  );
  const output = path.join(tmp, name + ".mp4");
  ff(
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    output,
  );
  fs.renameSync(output, path.join(target, name + ".mp4"));
}
try {
  const measured = { before: loudness(before), after: loudness(after) };
  const gain = Number(
    process.env.WHATIF_AFTER_DB ??
      (measured.before - measured.after).toFixed(1),
  );
  if (!Number.isFinite(gain)) throw Error("Invalid audio gain");
  console.log("LUFS", measured, "after gain", gain);
  const all = [],
    rows = [];
  let cursor = 0;
  for (const [idx, [name, title, windows]] of parts.entries()) {
    const files = [];
    const draw = (film, times, tag, vol) => {
      const f = path.join(tmp, name + files.length + ".mkv");
      const sec = clip(film, times, f, tag, title, vol, idx + 1);
      files.push(f);
      all.push(f);
      cursor += sec;
    };
    const start = cursor;
    for (const window of windows) draw(before, window, "BEFORE", 0);
    const afterAt = cursor;
    draw(after, cuts[name], "AFTER", gain);
    rows.push({
      name,
      title,
      start,
      afterAt,
      end: cursor,
      windows,
      cut: cuts[name],
    });
    join(files, name);
    console.log(title, Math.round(cursor - start), "s");
  }
  join(all, "compare");
  const [first, b] = cuts.rescue;
  const a = continuous
    ? after.segments[story.sections.rescue.start].start
    : first;
  ff(
    "-ss",
    String(a),
    "-t",
    String(b - a),
    "-i",
    after.file,
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-threads",
    "6",
    "-crf",
    "17",
    "-movflags",
    "+faststart",
    path.join(target, "silent-rescue.mp4"),
  );
  ff(
    "-i",
    after.file,
    "-vn",
    "-c:a",
    "copy",
    path.join(target, "dialogue.m4a"),
  );
  const screen = fs.readFileSync(
    new URL("./whatif-screening.html", import.meta.url),
    "utf8",
  );
  fs.writeFileSync(
    path.join(target, "screen.html"),
    screen.replace(
      '<html lang="en">',
      '<html lang="en" data-edition="' + after.jobId + '">',
    ),
  );
  fs.writeFileSync(
    path.join(target, "chapters.json"),
    JSON.stringify(
      {
        original: before.jobId,
        benchmark: after.jobId,
        afterGain: gain,
        measured,
        silent: [a, b],
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
