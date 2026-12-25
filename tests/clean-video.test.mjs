import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const { cleanVideo, metadataTraces } = await import("../server/clean-video.js");

test("a published video loses its tags and encoder signatures but keeps its picture, sound and length", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clean-video-"));
  try {
    const file = path.join(dir, "video.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=30:duration=2", "-f", "lavfi", "-i", "sine=duration=2",
      "-c:v", "libx264", "-c:a", "aac", "-metadata", "comment=made with ComfyUI", "-metadata", "title=AI test", "-shortest", file]);
    const before = await metadataTraces(file);
    assert.ok(before.some((t) => t.startsWith("comment=")) && before.includes("x264") && before.includes("Lavf"));
    await cleanVideo(file);
    assert.deepEqual(await metadataTraces(file), []);
    const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width:format=duration", "-of", "json", file]));
    assert.equal(probe.streams.find((s) => s.codec_type === "video").width, 320);
    assert.ok(probe.streams.some((s) => s.codec_type === "audio"));
    assert.ok(Math.abs(Number(probe.format.duration) - 2) < 0.2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
