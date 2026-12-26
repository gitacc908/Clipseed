import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { sharedVoice, voiceRequest, voiceWait, voiceDownload } from "../server/voice-request.js";
const tick = () => new Promise((r) => setImmediate(r));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test("Общая озвучка: отмена одного потребителя сохраняет запрос для другого", async () => {
  const pending = new Map(), a = new AbortController(), b = new AbortController(), done = deferred();
  let calls = 0, service, firstLogs = 0, secondLogs = 0;
  const work = (options) => { calls++; service = options; return done.promise; };
  const first = sharedVoice(pending, "key", work, () => firstLogs++, () => false, a.signal);
  const second = sharedVoice(pending, "key", work, () => secondLogs++, () => false, b.signal);
  const rejected = assert.rejects(first, /Отменено/);
  await tick(); a.abort(); await rejected;
  assert.equal(service.signal.aborted, false); service.log("прогресс");
  assert.equal(firstLogs, 0); assert.equal(secondLogs, 2); // сообщение присоединения и прогресс
  done.resolve({ audio: "cached.mp3" }); assert.deepEqual(await second, { audio: "cached.mp3" });
  assert.equal(calls, 1); assert.equal(pending.size, 0);
});

test("Общая озвучка: последний потребитель ждёт остановки запроса; новый не запускается поверх старого", async () => {
  const pending = new Map(), ctl = new AbortController(), finish = deferred(); let signal, calls = 0;
  const work = (o) => { calls++; signal = o.signal; return calls === 1 ? finish.promise : Promise.resolve("повтор"); };
  const first = sharedVoice(pending, "key", work, () => {}, () => false, ctl.signal);
  const rejected = assert.rejects(first, /Отменено/); await tick(); ctl.abort();
  assert.equal(signal.aborted, true); assert.equal(pending.size, 1);
  const retry = sharedVoice(pending, "key", work, () => {}, () => false);
  await tick(); assert.equal(calls, 1);
  finish.reject(new Error("остановлен")); await rejected;
  assert.equal(await retry, "повтор"); assert.equal(calls, 2); assert.equal(pending.size, 0);
});

test("Транспорт озвучки: отмена прерывает чтение тела, а не только получение заголовков", async (t) => {
  const ctl = new AbortController(); let requested;
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
    requested = signal;
    return { json: () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })) };
  });
  const done = voiceRequest("https://voice.test", {}, { signal: ctl.signal });
  await tick(); ctl.abort(); await assert.rejects(done, /Отменено/); assert.equal(requested.aborted, true);
});

test("Транспорт озвучки: зависший ответ ограничен собственным таймаутом", async (t) => {
  t.mock.method(globalThis, "fetch", (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })));
  const keepAlive = setTimeout(() => {}, 1000);
  try { await assert.rejects(voiceRequest("https://voice.test", {}, { timeoutMs: 5 }), /не ответил вовремя/); }
  finally { clearTimeout(keepAlive); }
});

test("Транспорт озвучки: ожидание повторной попытки можно отменить", async () => {
  const ctl = new AbortController(), wait = voiceWait(100000, { signal: ctl.signal });
  ctl.abort(); await assert.rejects(wait);
});

test("Скачивание озвучки: отмена удаляет незаконченный файл", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-download-")), file = path.join(dir, "audio.mp3"), ctl = new AbortController();
  t.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({ start(c) { c.enqueue(Buffer.from("часть")); } })));
  try {
    const done = voiceDownload("https://voice.test", file, { signal: ctl.signal });
    await tick(); ctl.abort(); await assert.rejects(done, /Отменено/);
    assert.equal(fs.existsSync(file), false); assert.equal(fs.existsSync(file + ".download"), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("Провайдеры: Lumean отменяет известный заказ, ElevenLabs не повторяет отменённый TTS", async (t) => {
  const previous = { lumean: process.env.LUMEAN_KEY, eleven: process.env.ELEVENLABS_API_KEY };
  let ownParts;
  process.env.LUMEAN_KEY = "test-only-lumean"; process.env.ELEVENLABS_API_KEY = "test-only-eleven";
  // Ключ из файла аккаунта не используется: изолируем только чтение файла ключей ElevenLabs.
  const realRead = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (file, ...args) => String(file).endsWith("voice-keys.json") ? '{}' : realRead(file, ...args));
  const { syncBuiltinESMExports } = await import("node:module"); syncBuiltinESMExports();
  let orders = 0, cancels = 0, synthesis = 0, inFlight;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/orders")) { orders++; return Response.json({ data: { id: "test-order" } }); }
    if (String(url).endsWith("/cancel")) { cancels++; return Response.json({ data: {} }); }
    if (String(url).includes("/text-to-speech/")) synthesis++;
    else assert.ok(String(url).endsWith("/orders/test-order"));
    inFlight = options.signal;
    return new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true }));
  });
  try {
    const { lumeanVoiceFile } = await import("../server/lumean.js");
    const { elevenVoiceFile } = await import("../server/elevenlabs.js");
    for (const synth of [lumeanVoiceFile, elevenVoiceFile]) {
      const ctl = new AbortController(); inFlight = null;
      const text = "test-" + crypto.randomUUID();
      if (synth === elevenVoiceFile) {
        const { VOICE_UPLOADS } = await import("../server/config.js");
        const key = crypto.createHash("sha1").update(`test-voice|eleven_multilingual_v2|${text}`).digest("hex").slice(0, 16);
        ownParts = path.join(VOICE_UPLOADS, `eleven_${key}_parts`);
        assert.equal(fs.existsSync(ownParts), false);
      }
      const done = synth(text, "test-voice", () => {}, () => false, { signal: ctl.signal });
      const rejected = assert.rejects(done, /Отменено/);
      for (let i = 0; i < 50 && !inFlight; i++) await tick();
      assert.ok(inFlight); ctl.abort(); await rejected; assert.equal(inFlight.aborted, true);
    }
    assert.equal(orders, 1); assert.equal(cancels, 1); assert.equal(synthesis, 1);
  } finally {
    if (ownParts) fs.rmSync(ownParts, { recursive: true, force: true });
    if (previous.lumean === undefined) delete process.env.LUMEAN_KEY; else process.env.LUMEAN_KEY = previous.lumean;
    if (previous.eleven === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = previous.eleven;
    t.mock.restoreAll(); syncBuiltinESMExports();
  }
});

test("Провайдеры: готовый звук и тайминги повторно берутся из кэша без оплаты", async (t) => {
  const { VOICE_UPLOADS } = await import("../server/config.js");
  const oldL = process.env.LUMEAN_KEY, oldE = process.env.ELEVENLABS_API_KEY, own = [];
  process.env.LUMEAN_KEY = "test-only"; process.env.ELEVENLABS_API_KEY = "test-only";
  const read = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (file, ...args) => String(file).endsWith("voice-keys.json") ? '{}' : read(file, ...args));
  t.mock.method(cp, "spawn", (cmd, args) => {
    const p = new EventEmitter(); p.stdout = new PassThrough(); p.stderr = new PassThrough();
    queueMicrotask(() => {
      if (cmd === "ffprobe") p.stdout.end("1\n");
      else { assert.equal(cmd, "ffmpeg"); fs.writeFileSync(args.at(-1), "готовый звук"); }
      p.emit("close", 0);
    }); return p;
  });
  syncBuiltinESMExports();
  let orders = 0, tts = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const u = String(url);
    if (u.endsWith("/orders")) { orders++; return Response.json({ data: { id: "cache-test" } }); }
    if (u.endsWith("/orders/cache-test")) return Response.json({ data: { status: "completed", result: { files: ["voice.mp3"], service_files: ["result.json"] } } });
    if (u.endsWith("/storage/url")) return Response.json({ data: { url: "https://voice.test/" + JSON.parse(init.body).path } });
    if (u.endsWith("/voice.mp3")) return new Response("готовый звук");
    if (u === "https://voice.test/result.json") return Response.json({ words: [{ word: "тест", start: 0, end: 1 }] });
    assert.ok(u.includes("/text-to-speech/")); tts++;
    return Response.json({ audio_base64: Buffer.from("звук").toString("base64"), alignment: { characters: ["т", "е", "с", "т"], character_start_times_seconds: [0, 0.2, 0.4, 0.6], character_end_times_seconds: [0.2, 0.4, 0.6, 0.8] } });
  });
  try {
    const { lumeanVoiceFile } = await import("../server/lumean.js"), { elevenVoiceFile } = await import("../server/elevenlabs.js");
    for (const [provider, synth] of [["lumean", lumeanVoiceFile], ["eleven", elevenVoiceFile]]) {
      const text = "cache-test-" + crypto.randomUUID();
      const key = crypto.createHash("sha1").update(provider === "lumean" ? `test-voice|${text}` : `test-voice|eleven_multilingual_v2|${text}`).digest("hex").slice(0, 16);
      const base = path.join(VOICE_UPLOADS, `${provider}_${key}`);
      own.push(base + ".mp3", base + ".json", base + ".part", base + ".part.mp3", base + "_parts");
      const a = await synth(text, "test-voice"), b = await synth(text, "test-voice");
      assert.deepEqual(b, a); assert.ok(a.timing);
      assert.ok(fs.existsSync(path.join(VOICE_UPLOADS, a.audio)));
      assert.ok(JSON.parse(fs.readFileSync(path.join(VOICE_UPLOADS, a.timing), "utf8")).words.length);
    }
    assert.equal(orders, 1); assert.equal(tts, 1);
  } finally {
    for (const file of own) fs.rmSync(file, { recursive: true, force: true });
    if (oldL === undefined) delete process.env.LUMEAN_KEY; else process.env.LUMEAN_KEY = oldL;
    if (oldE === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = oldE;
    t.mock.restoreAll(); syncBuiltinESMExports();
  }
});

test("Dex shares his Chatterbox voice between Studio previews and renders with a separate audio cache", async (t) => {
  const { voiceApi } = await import("../server/voiceapi.js");
  const { normalize } = await import("../server/params.js");
  const { VOICE_UPLOADS } = await import("../server/config.js");
  const params = { theme: "gymmotion", voiceMode: "chatterbox", chatterboxLanguage: "en",
    text: "The next set.", code: "import React from 'react'; export const Scene = () => null;" };
  const requestHash = crypto.createHash("sha256").update(JSON.stringify(["v3", "en", params.text]));
  const defaultFile = "chatterbox_" + requestHash.copy().digest("hex") + ".wav";
  const { SPEAKERS } = await import("../server/chatterbox.js");
  const tuning = Object.entries(SPEAKERS.dex).filter(([key]) => key !== "reference");
  const dexFile = "chatterbox_" + crypto.createHash("sha256").update(JSON.stringify(["v3", "en", params.text, tuning])).digest("hex") + ".wav";
  const exists = fs.existsSync;
  t.mock.method(fs, "existsSync", file => path.dirname(String(file)) === VOICE_UPLOADS &&
    /^chatterbox_.*[.]wav$/.test(path.basename(String(file))) || exists(file));
  for (const [p, expected] of [[params, dexFile], [normalize(params), dexFile],
    [{ ...params, theme: "paper" }, defaultFile]]) {
    const voice = voiceApi(p);
    assert.equal((await voice.file(params.text, voice.v1)).audio, expected);
  }
});
