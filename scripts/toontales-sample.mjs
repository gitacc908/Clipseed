// Poster and hover clip of the Toon Tales tile, cut from a finished film: node scripts/toontales-sample.mjs <film.mp4> <clip start, s> [poster at, s]
import { execFileSync } from "node:child_process";
import path from "node:path";
const [film, from = "0", poster = from] = process.argv.slice(2), out = path.join(import.meta.dirname, "..", "ui", "examples", "toontales");
if (!film) throw Error("Give the finished film.");
const ff = (...a) => execFileSync("ffmpeg", ["-y", "-v", "error", ...a]);
ff("-ss", poster, "-i", film, "-frames:v", "1", "-vf", "scale=960:540", "-q:v", "3", "-map_metadata", "-1", out + ".jpg");
ff("-ss", from, "-i", film, "-t", "6.5", "-an", "-vf", "scale=1280:720", "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-map_metadata", "-1", "-fflags", "+bitexact", out + ".mp4");
