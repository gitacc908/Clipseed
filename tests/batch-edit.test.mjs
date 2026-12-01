import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import vm from "node:vm";

test("Ручная правка частей: маршруты, сохранение, отмена, версии и повторная склейка", { timeout: 25000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const file = fileURLToPath(new URL("./helpers/batch-edit.mjs", import.meta.url));
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 20000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /tests 10\b/);
});

test("Окно редактора: отдельные поля, черновик кода, просмотр, принятие и повторная склейка", async () => {
  const elements = new Map(), requests = [], stored = new Map();
  const $ = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, { value: "", classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: (c) => classes.has(c) }, pause() {}, load() {}, removeAttribute(k) { delete this[k]; } });
    }
    return elements.get(id);
  };
  const detail = { revision: "r1", code: "исходный код", text: "исходный текст", video: "/renders/one.mp4", versions: 0, parts: [{ ready: true }, { ready: true }], needsMontage: false };
  const ctx = vm.createContext({ $, localStorage: { getItem: (k) => stored.get(k), setItem: (k, v) => stored.set(k, v), removeItem: (k) => stored.delete(k) },
    api: async (url, body) => {
      requests.push({ url, body });
      if (url.endsWith("/accept")) return { ...detail, revision: "r2", code: "новый код", versions: 1, needsMontage: true };
      if (url.endsWith("/rejoin")) return { id: "join", kind: "batch-join" };
      return { id: "edit", kind: "part-edit" };
    },
    fetch: async () => ({ ok: true, json: async () => ({ id: "edit", kind: "part-edit", status: "done", preview: { url: "/renders/edited.mp4" }, job: { warnings: ["Проверьте композицию"], sheetUrl: "/screenshots/job/sheet.jpg" } }) }),
    setTimeout() {}, navigator: { clipboard: { writeText: async (v) => requests.push({ copied: v }) } },
  });
  vm.runInContext(fs.readFileSync(new URL("../ui/js/batch-edit.js", import.meta.url), "utf8"), ctx);
  $("peBatch").value = "wexample"; $("pePart").value = "1";
  $("code").value = "новый выпуск"; $("text").value = "другой текст";
  ctx.peShowPart(detail); assert.equal($("peText").value, "исходный текст");
  $("peCode").value = "новый код"; $("peCode").oninput();
  assert.equal(stored.size, 1); ctx.peShowPart(detail); assert.equal($("peCode").value, "новый код");
  await $("peCopy").onclick(); assert.match(requests[0].copied, /исходный текст/);
  await ctx.peStart(false); await ctx.pePoll("edit");
  assert.equal(requests[1].url, "/api/batch/wexample/parts/1/render"); assert.equal(requests[1].body.revision, "r1");
  assert.equal(requests[1].body.code, "новый код"); assert.equal(requests[1].body.text, undefined);
  assert.equal($("pePreview").src, "/renders/edited.mp4"); assert.equal($("peAccept").disabled, false);
  $("peCode").value = "ещё одна правка"; $("peCode").oninput(); assert.equal($("peAccept").disabled, true);
  $("peCode").value = "новый код"; $("peCode").oninput(); await ctx.peCommit(false);
  assert.equal(requests.at(-1).url, "/api/batch/wexample/parts/1/accept"); assert.equal(requests.at(-1).body.taskId, "edit");
  assert.equal(stored.size, 0); assert.equal($("peRestore").disabled, false); assert.match($("peAssembly").textContent, /Часть заменена/);
  await ctx.peStart(true); assert.equal(requests.at(-1).url, "/api/batch/wexample/rejoin");
  assert.equal($("code").value, "новый выпуск"); assert.equal($("text").value, "другой текст");
});
