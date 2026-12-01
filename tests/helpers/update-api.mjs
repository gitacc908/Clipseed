// HTTP-маршруты обновления с временным корнем и локальным version.json, без внешней сети.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createTransaction, saveTransaction } from "../../scripts/update-transaction.mjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-update-api-"));
const src = path.join(root, "package"), local = path.join(root, "release");
const put = (folder, file, data) => { const target = path.join(folder, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, JSON.stringify(data)); };
put(root, "package.json", { version: "1.0.0" }); put(src, "package.json", { version: "2.0.0" }); put(src, "server.js", "новый код");
put(src, "update-manifest.json", { version: "2.0.0", files: ["package.json", "server.js"] }); put(local, "version.json", { version: "2.0.0", notes: [] });
process.env.STUDIO_UPDATE_DIR = local; process.env.STUDIO_UPDATE_TOKEN = "api-test-instance";
const base = await import("../../server/config.js");
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, ROOT: root } });
const { updateGuard, checkUpdate } = await import("../../server/update.js");
const { default: router } = await import("../../server/routes/update.js");
let accepted = 0;
const app = express(); app.use(updateGuard); app.use(router); app.post("/api/test-task", (_req, res) => { accepted++; res.json({ ok: true }); });
app.use((e, _req, res, _next) => res.status(500).json({ message: e.message }));
const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); fs.rmSync(root, { recursive: true, force: true }); });

test("API: disabling updates blocks checks, installation and recovery", async () => {
  const flag = path.join(root, "updates-disabled.flag");
  fs.writeFileSync(flag, "disabled");
  try {
    for (const endpoint of ["/api/version", "/api/version?check=1"]) {
      const info = await (await fetch(url + endpoint)).json();
      assert.equal(info.disabled, true); assert.equal(info.available, false);
      assert.equal(info.latest, undefined);
    }
    for (const endpoint of ["/api/update", "/api/update/recover"]) {
      const response = await fetch(url + endpoint, { method: "POST" });
      assert.equal(response.status, 400);
      assert.match((await response.json()).message, /disabled/);
    }
    assert.equal(fs.existsSync(path.join(root, ".cache/update/update.zip")), false);
  } finally { fs.rmSync(flag); }
});

test("API: health сообщает версию загруженного приложения и экземпляр", async () => {
  assert.deepEqual(await (await fetch(url + "/api/update/health")).json(), { current: "1.0.0", instance: "api-test-instance" });
});
test("API: проверяемая версия не принимает задания, статус доступен; после завершения блокировка снимается", async () => {
  const tx = createTransaction(root, src, "1.0.0"); tx.status = "validating"; saveTransaction(tx);
  assert.equal((await fetch(url + "/api/test-task", { method: "POST" })).status, 503); assert.equal(accepted, 0);
  const status = await (await fetch(url + "/api/update/status")).json(); assert.equal(status.installation.status, "validating");
  assert.equal(status.installation.recoveryRequired, false);
  tx.status = "rolled_back"; saveTransaction(tx);
  assert.equal((await fetch(url + "/api/test-task", { method: "POST" })).status, 200); assert.equal(accepted, 1);
  const finished = await (await fetch(url + "/api/update/status")).json(); assert.equal(finished.installation, null); assert.equal(finished.last.rolledBack, true);
});
test("API: повтор прежней версии после сбоя доступен и с кэшированными метаданными", async () => {
  put(src, "package.json", { version: "1.0.0" }); put(src, "update-manifest.json", { version: "1.0.0", files: ["package.json", "server.js"] });
  put(local, "version.json", { version: "1.0.0", notes: [] });
  const tx = createTransaction(root, src, "1.0.0"); tx.status = "preparation_failed"; tx.error = "Сбой npm"; saveTransaction(tx);
  for (const force of [true, false]) { const info = await checkUpdate(force); assert.equal(info.available, true); assert.equal(info.retry, true); }
  tx.status = "committed"; saveTransaction(tx);
  const info = await checkUpdate(); assert.equal(info.retry, false); assert.equal(info.available, false);
});
test("API: повреждение журнала запрещает новые задания", async () => {
  fs.writeFileSync(path.join(root, ".cache/update-active.json"), "{");
  assert.equal((await fetch(url + "/api/test-task", { method: "POST" })).status, 503); assert.equal(accepted, 1);
});
