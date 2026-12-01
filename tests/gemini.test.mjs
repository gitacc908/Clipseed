// Gemini (server/gemini.js): выбор модели, картинки из задания, ответ, лимиты — на подставном сервере вместо Google.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-test-"));
const shots = path.join(tmp, "shots");
fs.mkdirSync(shots);
process.env.STUDIO_SHOTS = shots;
process.env.STUDIO_GEMINI_KEY = path.join(tmp, "key");
process.env.STUDIO_GEMINI_MODEL_FILE = path.join(tmp, "model");
process.env.STUDIO_GEMINI_BUSY_WAITS = "0,0";

const seen = [];
let mode = "ok";
const srv = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    seen.push({ url: req.url, key: req.headers["x-goog-api-key"], body: body ? JSON.parse(body) : null });
    res.setHeader("content-type", "application/json");
    if (req.headers["x-goog-api-key"] !== "AIzaTEST_KEY_0123456789abcdefghijk") { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: "API key not valid" } })); }
    if (req.url.startsWith("/models?")) return res.end(JSON.stringify({ models: [
      { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.8-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-embedding-2", supportedGenerationMethods: ["embedContent"] },
    ] }));
    if (mode === "busy" && req.url.includes("gemini-3.8-flash:")) { res.statusCode = 503; return res.end(JSON.stringify({ error: { message: "This model is currently experiencing high demand." } })); }
    if (mode === "day" || (mode === "day-flash" && req.url.includes("gemini-3.8-flash:"))) { res.statusCode = 429; return res.end(JSON.stringify({ error: { message: "Quota exceeded", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } })); }
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "думаю…", thought: true }, { text: "```tsx\nок\n```" }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } }));
  });
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
process.env.STUDIO_GEMINI_API = `http://127.0.0.1:${srv.address().port}`;
const G = await import("../server/gemini.js");

test("gemini: порядок моделей — новее, стабильная, flash; без lite, image, tts", () => {
  assert.deepEqual(G.rankModels(["models/gemini-2.5-pro", "models/gemini-3.8-flash", "models/gemini-3.8-flash-lite", "models/gemini-3.1-pro-preview", "models/gemini-3.8-flash-tts", "models/gemini-2.5-flash"]),
    ["gemini-3.8-flash", "gemini-3.1-pro-preview", "gemini-2.5-flash", "gemini-2.5-pro"]);
});

test("gemini: картинки из задания — только из папки снимков, без повторов", () => {
  const a = path.join(shots, "sheet_1.jpg"), b = path.join(tmp, "чужой.jpg");
  fs.writeFileSync(a, "x"); fs.writeFileSync(b, "x");
  assert.deepEqual(G.imagesIn(`Открой ${a} и ${a}, а ещё ${b}`, shots), [path.resolve(a)]);
  // относительный путь (папка снимков задана относительно папки студии)
  const rel = path.relative(process.cwd(), a);
  assert.deepEqual(G.imagesIn(`Листы:\n1. ${rel}`, shots), [path.resolve(a)]);
  const nested = path.join(shots, "jobs", "test", "sheet_test.jpg"), sibling = path.join(tmp, "shots-private", "private.jpg");
  fs.mkdirSync(path.dirname(nested), { recursive: true }); fs.writeFileSync(nested, "x");
  fs.mkdirSync(path.dirname(sibling), { recursive: true }); fs.writeFileSync(sibling, "x");
  assert.deepEqual(G.imagesIn(`Листы: ${nested} и ${sibling}`, shots), [path.resolve(nested)]);
});

test("gemini: минутный лимит ждёт, дневной — ошибка", () => {
  assert.equal(G.retryAfter({ error: { details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "37s" }] } }), 37);
  assert.equal(G.retryAfter({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }), null);
});

test("gemini: ключ проверяется, ответ без «мыслей», картинки уходят в запрос, дневной лимит — понятная ошибка", async () => {
  await assert.rejects(G.setGeminiKey("AIzaWRONG_KEY_0123456789abcdefghijk"), /не прошёл проверку/);
  // новый формат ключа с точкой проходит проверку формата и идёт к Google
  await assert.rejects(G.setGeminiKey("AQ.Ab8_WRONG-key_0123456789abcdefghijk"), /не прошёл проверку/);
  assert.deepEqual(await G.setGeminiKey("AIzaTEST_KEY_0123456789abcdefghijk"), { ok: true, model: "gemini-3.8-flash" });
  const sheet = path.join(shots, "sheet_1.jpg");
  const r = await G.askGemini({ system: "инструкция", user: `Открой лист ${sheet}` }, { log: [] });
  assert.equal(r.text, "```tsx\nок\n```");
  assert.equal(r.model, "Gemini (gemini-3.8-flash)");
  const last = seen.at(-1);
  assert.match(last.url, /\/models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(last.body.system_instruction.parts[0].text, "инструкция");
  assert.equal(last.body.contents[0].parts[1].inline_data.mime_type, "image/jpeg");
  // перегрузка: повторы, потом запасная модель — но запомненная модель остаётся прежней
  mode = "busy";
  const r2 = await G.askGemini({ system: "s", user: "u" }, null);
  assert.equal(r2.model, "Gemini (gemini-2.5-pro)");
  assert.equal(fs.readFileSync(process.env.STUDIO_GEMINI_MODEL_FILE, "utf8"), "gemini-3.8-flash");
  // дневная квота одной модели — следующая модель; у всех — понятная ошибка с названием квоты
  mode = "day";
  await assert.rejects(G.askGemini({ system: "s", user: "u" }, null), /Дневной лимит.*PerDay/);
  mode = "day-flash";
  assert.equal((await G.askGemini({ system: "s", user: "u" }, null)).model, "Gemini (gemini-2.5-pro)");
  mode = "ok";
  srv.close();
});
