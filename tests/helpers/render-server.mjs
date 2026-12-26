// Use isolated voice files for HTTP render tests.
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

await import("../../server.js");
