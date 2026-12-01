import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { PUBLIC, VOICE_UPLOADS, ROOT } from "./config.js";
import { run } from "./proc.js";
import { checkVoice, sharedVoice } from "./voice-request.js";

const home = path.join(homedir(), ".local", "share", "chatterbox-v3");
export const chatterboxPython = path.join(home, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const weights = path.join(home, "weights");
// English female prompt from Resemble AI’s multilingual Chatterbox demo (mtl_prompts/en_f1.flac).
const miraReference = path.join(PUBLIC, "anime", "mira", "voice-en-f1.flac");
const pending = new Map();
let gpuQueue = Promise.resolve();
const langs = new Set("ar da de el en es fi fr he hi it ja ko ms nl no pl pt ru sv sw tr zh".split(" "));

export function chatterboxLanguage(value) {
  const lang = value || "en";
  if (!langs.has(lang)) throw new Error("Chatterbox: unsupported narration language.");
  return lang;
}

export function chatterboxVoiceFile(text, language, log = () => {}, isCancelled = () => false, { signal, speaker } = {}) {
  const lang = chatterboxLanguage(language);
  const script = String(text).replace(/{{pause=[\d.]+}}/g, "").trim();
  if (!script) throw new Error("Chatterbox: enter narration text.");
  const hash = createHash("sha256").update(JSON.stringify(["v3", lang, script]));
  const reference = speaker === "secondlook" ? path.join(ROOT, "assets", "secondlook", "narrator.flac")
    : speaker === "mira" ? miraReference : null;
  if (reference) hash.update(fs.readFileSync(reference));
  const key = hash.digest("hex");
  const audio = `chatterbox_${key}.wav`;
  const out = path.join(VOICE_UPLOADS, audio);

  return sharedVoice(pending, key, (task) => {
    const work = gpuQueue.then(async () => {
      checkVoice(task);
      if (fs.existsSync(out)) return { audio };
      if (!fs.existsSync(chatterboxPython) || !fs.existsSync(weights))
        throw new Error("Chatterbox needs its local Python environment and V3 weights.");

      const input = out + ".txt";
      const partial = out + ".part.wav";
      try {
        fs.writeFileSync(input, script, "utf8");
        const args = ["scripts/chatterbox_voice.py", weights, lang, input, partial];
        if (reference) args.push("--reference", reference);
        await run(task.job, chatterboxPython, args, line => {
          if (line.startsWith("[COMPUTE] ")) task.log(line.slice(10));
        }, 0, { HF_HUB_OFFLINE: "1" });
        checkVoice(task);
        fs.renameSync(partial, out);
        return { audio };
      } catch (error) {
        checkVoice(task);
        throw new Error("Chatterbox: " + ((error.tail ?? []).at(-1) || error.message));
      } finally {
        fs.rmSync(input, { force: true });
        fs.rmSync(partial, { force: true });
      }
    });
    gpuQueue = work.catch(() => {});
    return work;
  }, log, isCancelled, signal);
}
