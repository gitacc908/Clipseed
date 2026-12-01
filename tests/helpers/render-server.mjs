// Use isolated voice files and deterministic artwork reviews for HTTP render tests.
import { mock } from "node:test";
import fs from "node:fs";
import path from "node:path";
const configUrl = new URL("../../server/config.js", import.meta.url);
const config = await import(configUrl);
const temp = path.dirname(process.env.STUDIO_JOBS);
const voiceUploads = path.join(temp, "voice-uploads");
const speechCache = path.join(temp, "tts");
for (const dir of [voiceUploads, speechCache]) fs.mkdirSync(dir, { recursive: true });
mock.module(configUrl, { namedExports: { ...config, VOICE_UPLOADS: voiceUploads, TTS_CACHE: speechCache } });

const provider = new URL("../../server/codex.js", import.meta.url);
const codex = await import(provider);
mock.module(provider, { namedExports: {
  ...codex,
  async askCodex({ user }) {
    const data = JSON.parse(user.slice(user.lastIndexOf("\n") + 1));
    let result;
    if (Number.isInteger(data.count)) {
      result = { images: Array.from({ length: data.count }, () => ({ visible: "Test character artwork", clear: true, marks: [] })) };
    } else if (Array.isArray(data.lines)) {
      const allowed = Object.keys(data.catalog).filter(key => data.catalog[key].clear);
      result = { passages: data.lines.map(quote => ({ quote, need: "Show the exercise cue", allowed, marks: [], requiredMarks: [], newArt: false })) };
    } else if (Array.isArray(data.passages)) {
      result = { checks: data.passages.map((_, index) => ({ index, verdict: "pass", reason: "Fixture for the HTTP render test" })) };
    } else {
      throw new Error("Unexpected artwork request in the HTTP render test");
    }
    return { text: JSON.stringify(result) };
  },
} });
await import("../../server.js");
