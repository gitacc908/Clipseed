// Use the published picture for the edit reference. A later change to the
// renderer, lenses or actors must not change the film an editor is looking at.
import { run } from "../proc.js";

export function representativeFrames(cuts, fps = 24) {
  const out = [];
  for (const { t, d } of cuts) {
    if (!Number.isFinite(t) || !Number.isFinite(d) || t < 0 || d <= 0) continue;
    const first = Math.ceil(t * fps - 1e-6), last = Math.ceil((t + d) * fps - 1e-6) - 1;
    if (last >= first) out.push(first + Math.round((last - first) * .55));
  }
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 24);
}

export async function publishedSheet(file, source, frames) {
  const first = frames[0], cols = Math.min(4, frames.length), rows = Math.ceil(frames.length / cols);
  const select = frames.map((n) => "eq(n," + (n - first) + ")").join("+");
  const filters = [
    "select='" + select + "'",
    "scale=480:270:flags=lanczos",
    "tile=" + cols + "x" + rows + ":nb_frames=" + frames.length + ":color=0x142031",
  ].join(",");
  await run({}, "ffmpeg", ["-y", "-v", "error", "-ss", String(first / 24), "-threads", "3",
    "-i", source, "-an", "-vf", filters, "-frames:v", "1", "-q:v", "2", file], undefined, 30000);
}
