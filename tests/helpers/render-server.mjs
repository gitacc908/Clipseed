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

// Artwork reviews moved from Codex to Claude (2026-12-07). Both are answered here, so a render test never waits on a
// live model or depends on what it happens to say about the fixture artwork.
function review(data) {
  if (Number.isInteger(data.count))
    return { images: Array.from({ length: data.count }, () => ({ visible: "Test character artwork", clear: true, marks: [] })) };
  if (Array.isArray(data.lines)) {
    const allowed = Object.keys(data.catalog).filter(key => data.catalog[key].clear);
    return { passages: data.lines.map(quote => ({ quote, need: "Show the exercise cue", allowed, marks: [], requiredMarks: [], newArt: false })) };
  }
  if (Array.isArray(data.passages))
    return { checks: data.passages.map((_, index) => ({ index, verdict: "pass", reason: "Fixture for the HTTP render test" })) };
  throw new Error("Unexpected artwork request in the HTTP render test");
}
const lastLine = (text) => JSON.parse(text.slice(text.lastIndexOf("\n") + 1));
const provider = new URL("../../server/codex.js", import.meta.url);
const codex = await import(provider);
mock.module(provider, { namedExports: {
  ...codex,
  askCodex: async ({ user }) => ({ text: JSON.stringify(review(lastLine(user))) }),
} });
const claudeUrl = new URL("../../server/claude.js", import.meta.url);
const claude = await import(claudeUrl);
mock.module(claudeUrl, { namedExports: {
  ...claude,
  async askClaude(prompt, ...rest) {
    if (!prompt.startsWith("You review Clipseed artwork.")) return claude.askClaude(prompt, ...rest);
    return { text: JSON.stringify(review(lastLine(prompt))), model: "fixture", cost: 0 };
  },
} });
await import("../../server.js");
