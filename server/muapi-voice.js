// Narration read directly by a MuAPI-hosted voice (Stick Story's narrator is ElevenLabs v4 "Daniel").
// The whole script is read in one take (split at paragraph breaks only past the model's 2,000-character limit),
// so the delivery keeps its flow. The file is cached by voice and text; word timings are recognized afterwards,
// like an uploaded voiceover.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { VOICE_UPLOADS } from "./config.js";
import { run } from "./proc.js";
import { muapiKey } from "./muapi.js";
import { checkVoice, sharedVoice, voiceDownload, voiceRequest, voiceWait } from "./voice-request.js";

const BASE = "https://api.muapi.ai/api/v1";
const LIMIT = 1900;
export const MUAPI_VOICES = {
  daniel: { name: "Daniel", endpoint: "elevenlabs-v4", body: { voice_id: "voice_daniel" } },
};
const pending = new Map();

/** Paragraph groups that each fit one request. */
export function voiceParts(script, limit = LIMIT) {
  const parts = [];
  for (const p of script.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    if (p.length > limit) throw new Error("MuAPI voice: a paragraph is longer than " + limit + " characters.");
    const last = parts.length - 1;
    if (last >= 0 && parts[last].length + 2 + p.length <= limit) parts[last] += "\n\n" + p;
    else parts.push(p);
  }
  return parts;
}

async function speak(voice, text, options) {
  const headers = { "x-api-key": muapiKey(), "Content-Type": "application/json" };
  const { response, data } = await voiceRequest(`${BASE}/${voice.endpoint}`, { method: "POST", headers, body: JSON.stringify({ prompt: text, ...voice.body }) }, options);
  if (!response.ok || !data.request_id) throw new Error(`MuAPI voice ${response.status}: ${JSON.stringify(data).slice(0, 300)}`);
  for (let i = 0; i < 120; i++) {
    await voiceWait(2500, options);
    const { response: r, data: res } = await voiceRequest(`${BASE}/predictions/${data.request_id}/result`, { headers }, options).catch(() => ({ response: {}, data: {} }));
    const status = String(res.status || "").toLowerCase();
    if (r.ok && status === "completed") return { url: res.outputs[0], cost: Number(data.cost?.amount_usd) || 0 };
    if (["failed", "cancelled", "canceled", "expired"].includes(status)) throw new Error(`MuAPI voice ${status}: ${String(res.error || "").slice(0, 300)}`);
  }
  throw new Error("MuAPI voice did not finish in time.");
}

export function muapiVoiceFile(text, voiceId = "daniel", log = () => {}, isCancelled = () => false, { signal } = {}) {
  const voice = MUAPI_VOICES[voiceId];
  if (!voice) throw new Error("Unknown MuAPI voice: " + voiceId);
  const script = String(text).replace(/{{pause=[\d.]+}}/g, "").trim();
  if (!script) throw new Error("MuAPI voice: enter narration text.");
  const key = createHash("sha256").update(JSON.stringify(["muapi-v1", voice.endpoint, voice.body, script])).digest("hex");
  const audio = `muapi_${key}.mp3`;
  const out = path.join(VOICE_UPLOADS, audio);
  return sharedVoice(pending, key, async (task) => {
    if (fs.existsSync(out)) return { audio };
    const parts = voiceParts(script);
    const files = [];
    let cost = 0;
    try {
      for (const [i, part] of parts.entries()) {
        checkVoice(task);
        task.log(`🎙 ${voice.name} (MuAPI ElevenLabs): reading part ${i + 1}/${parts.length}`);
        const r = await speak(voice, part, task);
        cost += r.cost;
        const file = `${out}.${i}.mp3`;
        await voiceDownload(r.url, file, task);
        files.push(file);
      }
      if (files.length === 1) fs.renameSync(files[0], out);
      else {
        const list = out + ".txt";
        fs.writeFileSync(list, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"));
        try { await run(task.job, "ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c:a", "libmp3lame", "-q:a", "2", out + ".part.mp3"]); }
        finally { fs.rmSync(list, { force: true }); }
        fs.renameSync(out + ".part.mp3", out);
      }
      task.log(`🎙 MuAPI voice: $${cost.toFixed(3)}`);
      return { audio };
    } finally {
      for (const f of files) fs.rmSync(f, { force: true });
      fs.rmSync(out + ".part.mp3", { force: true });
    }
  }, log, isCancelled, signal);
}
