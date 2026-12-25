// Every video Clipseed publishes leaves without metadata (a standing rule set by the owner on 2026-12-12): no container
// or stream tags, no encoder settings inside the picture stream, no encoder name in the sound. The picture is copied
// untouched; only the sound is re-encoded, at a high bitrate, so it carries no encoder signature.
import fs from "fs";
import { run } from "./proc.js";

// Text that identifies the tools that made a file: encoder names and versions, generator workflows, content-credential boxes.
const TRACES = ["Lavf", "Lavc", "x264", "libx264", "ffmpeg", "FFmpeg", "ComfyUI", "comfy", "workflow", "c2pa", "jumb", "Remotion", "remotion"];

/** Writes a metadata-free copy of src to out. */
export async function stripMetadata(src, out, job = {}) {
  await run(job, "ffmpeg", ["-y", "-v", "error", "-i", src, "-map", "0:v:0", "-map", "0:a?", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
    "-map_metadata", "-1", "-map_chapters", "-1", "-bsf:v", "filter_units=remove_types=6",
    "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", out], null, 10 * 60e3);
}

/** What still identifies the file: tag names with values and tool names found anywhere in its bytes (empty = clean). */
export async function metadataTraces(file, job = {}) {
  let raw = "";
  await run(job, "ffprobe", ["-v", "error", "-show_entries", "format_tags:stream_tags", "-of", "json", file], (line) => { raw += line + "\n"; }, 30000);
  const data = JSON.parse(raw || "{}");
  // MP4 always names its tracks and brand; those say nothing about how the file was made.
  const harmless = new Set(["language", "handler_name", "vendor_id", "major_brand", "minor_version", "compatible_brands"]);
  const found = [];
  for (const tags of [data.format?.tags, ...(data.streams ?? []).map((s) => s.tags)])
    for (const [k, v] of Object.entries(tags ?? {})) if (!harmless.has(k)) found.push(`${k}=${v}`);
  const bytes = searchableBytes(file);
  for (const t of TRACES) if (bytes.includes(t)) found.push(t);
  return found;
}

/**
 * The parts of an MP4 where identifying text can live: every box except the media data in full, and the start of the
 * media data, where encoders write their signatures (x264 settings, the AAC encoder name). Scanning all of the media
 * data would match a short word such as "x264" by chance in about one video in a hundred.
 */
function searchableBytes(file, mediaHead = 256 * 1024) {
  const fd = fs.openSync(file, "r"), size = fs.fstatSync(fd).size, parts = [];
  const read = (at, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; };
  try {
    for (let at = 0; at + 8 <= size;) {
      const head = read(at, 16);
      let length = head.readUInt32BE(0), header = 8;
      if (length === 1) { length = Number(head.readBigUInt64BE(8)); header = 16; } else if (length === 0) length = size - at;
      if (length < header) break;
      const type = head.toString("latin1", 4, 8);
      parts.push(read(at, Math.min(length, type === "mdat" ? header + mediaHead : length, size - at)));
      at += length;
    }
  } finally { fs.closeSync(fd); }
  return Buffer.concat(parts);
}

/** Replaces file with its metadata-free copy, and refuses to finish if anything identifying remains. */
export async function cleanVideo(file, job = {}) {
  const tmp = file.replace(/\.mp4$/i, "") + ".clean.mp4";
  try {
    await stripMetadata(file, tmp, job);
    const left = await metadataTraces(tmp, job);
    if (left.length) throw new Error(`Метаданные не удалены: ${left.join(", ")}`);
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
