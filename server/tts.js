// Озвучка абзацев голосом студии (edge-tts, scripts/generate_voice.py) с кэшем .cache/tts — общая для обычной сборки
// (server/pipeline/voice.js) и «Ролика целиком» (server/ttsscript.js). Абзац запоминается по тексту + голосу + скорости
// + тону: если ничего из этого не менялось, берётся прошлая озвучка (быстрее, и тайминги слов те же).
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PYTHON, TTS_CACHE } from "./config.js";
import { sign } from "./util.js";
import { run } from "./proc.js";
import { throwIfStopped } from "./operation.js";
import { metrics } from "./metrics.js";

/** opts: { voice, rate, pitch } — скорость и тон числами (−50…50). */
export const ttsCacheFile = (text, { voice, rate, pitch }) =>
  path.join(TTS_CACHE, crypto.createHash("sha1").update([text, voice, sign(rate), sign(pitch), "t1"].join("|")).digest("hex").slice(0, 20) + ".mp3");

const cached = (f) => fs.existsSync(f) && fs.existsSync(f + ".words.json");

/**
 * Абзацы → файлы кэша по порядку (mp3, рядом .words.json: [{ w, s, e }]). Озвучиваются только недостающие
 * (скрипт делает до 4 сразу) во временной папке dir. Возвращает { files, fresh } — fresh: номера озвученных заново.
 * Ошибка скрипта пробрасывается как есть (её хвост — e.tail), job — задача для журнала и отмены.
 */
// запасной голос того же языка: основной не ответил и после повторов — весь ролик переозвучивается им
// (не только упавшие абзацы: два разных голоса в одном ролике хуже, чем другой голос целиком)
export const FALLBACK_VOICES = {
  "ru-RU-DmitryNeural": "ru-RU-SvetlanaNeural", "ru-RU-SvetlanaNeural": "ru-RU-DmitryNeural",
  "en-US-GuyNeural": "en-US-ChristopherNeural", "en-US-ChristopherNeural": "en-US-GuyNeural",
  "en-US-AndrewNeural": "en-US-BrianNeural", "en-US-BrianNeural": "en-US-AndrewNeural",
  "en-US-JennyNeural": "en-US-AriaNeural", "en-US-AriaNeural": "en-US-JennyNeural",
  "en-GB-RyanNeural": "en-GB-ThomasNeural", "en-GB-SoniaNeural": "en-GB-LibbyNeural",
};
// сбой именно сервиса озвучки (а не нашей программы): тогда есть смысл звать запасной голос
const SERVICE_FAIL = /No audio was received|не озвучил абзац|Ошибка генерации речи|WSServerHandshakeError|ClientConnector|timed? ?out/i;

/**
 * Как synthOnce, но если основной голос не ответил и после повторов — то же запасным голосом (FALLBACK_VOICES).
 * Возвращает { files, fresh, voice } — voice: каким голосом озвучено.
 */
export async function synthParagraphs(texts, opts, ctx) {
  try { return { ...(await synthOnce(texts, opts, ctx)), voice: opts.voice }; }
  catch (e) {
    throwIfStopped(ctx.job);
    const fb = FALLBACK_VOICES[opts.voice];
    const why = `${e.message} ${(e.tail ?? []).join(" ")}`;
    if (!fb || opts.fallback === false || !SERVICE_FAIL.test(why)) throw e;
    const say = ctx.onLine ?? ((l) => ctx.job?.log?.push?.(l));
    say(`⚠ Голос ${opts.voice} не отвечает — озвучиваю весь ролик запасным голосом ${fb}`);
    return { ...(await synthOnce(texts, { ...opts, voice: fb }, ctx)), voice: fb };
  }
}

async function synthOnce(texts, opts, { dir, job = {}, onLine = null }) {
  throwIfStopped(job);
  const files = texts.map((t) => ttsCacheFile(t, opts));
  const fresh = texts.map((_, i) => i).filter((i) => !cached(files[i]));
  metrics.count(job, "ttsHit", files.length - fresh.length);
  metrics.count(job, "ttsMiss", fresh.length);
  if (fresh.length) {
    const items = fresh.map((i) => ({ text: texts[i], out: path.join(dir, `tts_${i}.mp3`) }));
    const cfg = path.join(dir, "voice.json");
    fs.writeFileSync(cfg, JSON.stringify({ voice: opts.voice, rate: `${sign(opts.rate)}%`, pitch: `${sign(opts.pitch)}Hz`, items }), "utf8");
    await run(job, PYTHON, ["scripts/generate_voice.py", cfg], onLine, 0);
    for (const [k, i] of fresh.entries()) {
      const out = items[k].out;
      if (!cached(out)) throw new Error(`edge-tts не озвучил абзац ${i + 1} — проверьте интернет и голос`);
      fs.copyFileSync(out, files[i]);
      fs.copyFileSync(out + ".words.json", files[i] + ".words.json");
    }
  }
  return { files, fresh };
}
