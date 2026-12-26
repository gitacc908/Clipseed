// Проверяем реальную функцию окна с подставным DOM и управляемым опросом статуса.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../ui/js/batch.js", import.meta.url), "utf8");
const code = source.slice(source.indexOf("async function withVoicing("), source.indexOf('\n$("splitBtn").onclick'));
test("Окно: остановка только своей озвучки и очистка кнопки после ответа", async () => {
  const elements = new Map(), buttons = [], requests = [];
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, { value: "eleven", textContent: "", classList: { add() {}, remove() {} }, after(b) { buttons.push(b); } });
    return elements.get(id);
  };
  let poll, status, finish, cleared = false;
  const ctx = vm.createContext({ $, voiceRequestId: "", crypto: { randomUUID: () => "own-request" },
    document: { createElement: () => ({ remove() { this.removed = true; } }) },
    setInterval: (fn) => { poll = fn; return 1; }, clearInterval: () => { cleared = true; },
    fetch: async () => ({ json: async () => status }), api: async (url) => requests.push(url),
  });
  vm.runInContext(code, ctx);
  const done = ctx.withVoicing(() => new Promise((r) => finish = r));
  assert.equal(buttons[0].disabled, true);
  status = { requestId: "another-window", id: "wrong", status: "running", line: "прогресс" };
  await poll(); assert.equal(buttons[0].disabled, true);
  status = { requestId: "own-request", id: "voice-job", status: "running", line: "прогресс" };
  await poll(); assert.equal(buttons[0].disabled, false);
  await buttons[0].onclick(); assert.deepEqual(requests, ["/api/claude/write/voice-job/cancel"]);
  await poll(); assert.equal(buttons[0].disabled, true);
  finish("готово"); assert.equal(await done, "готово");
  assert.equal(buttons[0].removed, true); assert.equal(cleared, true); assert.equal(ctx.voiceRequestId, "");
  assert.equal($("batchBtn").disabled, false);
  $("batchParts").textContent = "новый пакет"; await poll(); assert.equal($("batchParts").textContent, "новый пакет");
  await assert.rejects(ctx.withVoicing(async () => { throw new Error("ошибка"); }), /ошибка/);
  assert.equal(buttons[1].removed, true); assert.equal($("splitBtn").disabled, false);
});

test("Saved Studio settings adopt the new default once and remember later voice selections", () => {
  const common = fs.readFileSync(new URL("../ui/js/common.js", import.meta.url), "utf8");
  const settings = common.slice(common.indexOf("const values ="), common.indexOf("const flash ="));
  const fields = { voiceMode: { value: "" }, text: { value: "" } };
  const store = new Map([["motion-studio", JSON.stringify({ voiceMode: "tts", text: "My draft" })]]);
  const ctx = vm.createContext({ FIELDS: Object.keys(fields), $: id => fields[id], isDemo: () => false,
    localStorage: { getItem: key => store.get(key), setItem: (key, data) => store.set(key, data) },
    currentCard: () => ({ id: "gymmotion" }) });
  vm.runInContext(settings, ctx);
  vm.runInContext('restore("chatterbox"); save()', ctx);
  assert.equal(fields.voiceMode.value, "chatterbox");
  assert.equal(fields.text.value, "My draft");
  fields.voiceMode.value = "tts";
  vm.runInContext('save(); restore("chatterbox")', ctx);
  assert.equal(fields.voiceMode.value, "tts");
});
