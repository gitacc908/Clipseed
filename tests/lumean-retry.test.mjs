import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { VOICE_UPLOADS } from "../server/config.js";
import { lumeanVoiceFile } from "../server/lumean.js";

// Use a unique cache entry per test. Never contact the voice service.
function voice(t, fetch, log = () => {}, signal) {
  const old = process.env.LUMEAN_KEY;
  process.env.LUMEAN_KEY = "test-only";
  t.mock.method(globalThis, "fetch", fetch);
  const text = crypto.randomUUID();
  const key = crypto.createHash("sha1").update("test-voice|" + text).digest("hex").slice(0, 16);
  const audio = path.join(VOICE_UPLOADS, "lumean_" + key + ".mp3");
  t.after(() => {
    if (old === undefined) delete process.env.LUMEAN_KEY;
    else process.env.LUMEAN_KEY = old;
    for (const file of [audio, audio + ".part", audio + ".part.download"]) fs.rmSync(file, { force: true });
  });
  return () => lumeanVoiceFile(text, "test-voice", log, () => false, { signal });
}

test("a dropped order check and a dropped download reuse one accepted voice order", async (t) => {
  let orders = 0, checks = 0, downloads = 0;
  const request = voice(t, async (url, options) => {
    if (url.endsWith("/orders")) {
      assert.equal(options.method, "POST");
      orders++;
      return Response.json({ data: { id: "accepted" } });
    }
    if (url.endsWith("/orders/accepted")) {
      assert.equal(options.method, "GET");
      if (++checks === 1) throw new TypeError("fetch failed");
      return Response.json({ data: { status: "completed", result: { files: ["voice.mp3"] } } });
    }
    if (url.endsWith("/storage/url")) return Response.json({ data: { url: "https://voice.test/voice.mp3" } });
    assert.equal(url, "https://voice.test/voice.mp3");
    if (++downloads === 1) throw new TypeError("fetch failed");
    return new Response("original take");
  });
  const result = await request();
  assert.equal(fs.readFileSync(path.join(VOICE_UPLOADS, result.audio), "utf8"), "original take");
  assert.deepEqual(await request(), result);
  assert.deepEqual({ orders, checks, downloads }, { orders: 1, checks: 2, downloads: 2 });
});

test("an ambiguous failure while creating a voice order never repeats the submission", async (t) => {
  let calls = 0;
  const request = voice(t, async () => {
    calls++;
    throw new TypeError("fetch failed");
  });
  await assert.rejects(request(), /fetch failed/);
  assert.equal(calls, 1);
});

test("a persistent connection failure stops after two retries of the same order", async (t) => {
  let checks = 0;
  const request = voice(t, async (url) => {
    if (url.endsWith("/orders")) return Response.json({ data: { id: "offline" } });
    assert.ok(url.endsWith("/orders/offline"));
    checks++;
    throw new TypeError("fetch failed");
  });
  await assert.rejects(request(), /fetch failed/);
  assert.equal(checks, 3);
});

test("cancelling during a reconnect stops polling and cancels the accepted order", async (t) => {
  const controller = new AbortController();
  let checks = 0, cancels = 0;
  const request = voice(t, async (url) => {
    if (url.endsWith("/orders")) return Response.json({ data: { id: "pending" } });
    if (url.endsWith("/orders/pending/cancel")) {
      cancels++;
      return Response.json({ data: {} });
    }
    assert.ok(url.endsWith("/orders/pending"));
    checks++;
    throw new TypeError("fetch failed");
  }, (line) => {
    if (line.includes("1/2")) controller.abort();
  }, controller.signal);
  await assert.rejects(request(), /Отменено/);
  assert.equal(checks, 1);
  assert.equal(cancels, 1);
});
