// Настоящий код окна, подставные DOM/HTTP и управляемый опрос без ожидания таймеров.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../ui/js/update.js", import.meta.url), "utf8");
const flush = () => new Promise((resolve) => setImmediate(resolve));
function windowFor(info, statuses) {
  const elements = new Map(), requests = [], timers = []; let reloads = 0;
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, { addEventListener() {}, disabled: false });
    return elements.get(id);
  };
  const ctx = vm.createContext({ $, esc: (s) => String(s), confirm: () => true,
    localStorage: { getItem() {}, setItem() {} }, location: { reload() { reloads++; } },
    setTimeout(fn) { timers.push(fn); },
    async api(url) {
      requests.push(url);
      if (url.startsWith("/api/version")) return info;
      if (url === "/api/update/status") { const next = statuses.shift(); if (next instanceof Error) throw next; return next; }
      return { ok: true };
    },
  });
  vm.runInContext(source, ctx);
  return { ctx, $, requests, timers, get reloads() { return reloads; } };
}
const info = () => ({ current: "1.0.0", latest: "2.0.0", available: true, last: { at: "предыдущая операция", ok: true } });

test("Обновление в окне: откат на прежнюю версию завершает ожидание", async () => {
  const w = windowFor(info(), [new Error("сервер выключен"), { current: "1.0.0", last: { at: "новая операция", ok: false }, installation: null }]);
  await w.ctx.updCheck(); await w.ctx.updRun(); await flush();
  assert.equal(w.$("updBtn").disabled, true); assert.equal(w.reloads, 0);
  await w.timers.shift()(); assert.equal(w.reloads, 1);
  assert.deepEqual(w.requests, ["/api/version", "/api/update", "/api/update/status", "/api/update/status"]);
});
test("Обновление в окне: быстрый перезапуск не требует замеченного обрыва связи", async () => {
  const w = windowFor(info(), [{ current: "2.0.0", last: { at: "новый итог", ok: true }, installation: null }]);
  await w.ctx.updCheck(); await w.ctx.updRun(); await flush(); assert.equal(w.reloads, 1); assert.equal(w.timers.length, 0);
});
test("Обновление в окне: старый итог и ещё идущая проверка не завершают ожидание", async () => {
  const w = windowFor(info(), [
    { last: { at: "предыдущая операция" }, installation: null },
    { last: { at: "новый итог" }, installation: { status: "validating" } },
  ]);
  await w.ctx.updCheck(); await w.ctx.updRun(); await flush(); assert.equal(w.reloads, 0);
  await w.timers.shift()(); assert.equal(w.reloads, 0); assert.equal(w.timers.length, 1);
});
test("Обновление в окне: прерывание предлагает восстановление и прекращает опрос", async () => {
  const w = windowFor(info(), [{ installation: { status: "applying", recoveryRequired: true } }]);
  await w.ctx.updCheck(); await w.ctx.updRun(); await flush();
  assert.equal(w.$("updBtn").disabled, false); assert.match(w.$("updBtn").textContent, /Восстановить/); assert.equal(w.timers.length, 0);
});
test("Обновление в окне: восстановление и повтор той же версии доступны отдельно", async () => {
  const w = windowFor({ ...info(), recoveryRequired: true }, [{ last: { at: "восстановлено" }, installation: null }]);
  await w.ctx.updCheck(); assert.match(w.$("updBtn").textContent, /Восстановить/);
  await w.ctx.updRun(); await flush(); assert.ok(w.requests.includes("/api/update/recover")); assert.equal(w.reloads, 1);
  const retry = windowFor({ ...info(), latest: "1.0.0", retry: true }, []);
  await retry.ctx.updCheck(); assert.match(retry.$("updBtn").textContent, /Повторить.*1\.0\.0/); assert.equal(retry.$("updBtn").disabled, false);
});


test("Disabled updates hide the button and never submit an update", async () => {
  const w = windowFor({ ...info(), disabled: true, reason: "Updates disabled" }, []);
  await w.ctx.updCheck(); await w.ctx.updRun();
  assert.equal(w.$("updBtn").hidden, true);
  assert.equal(w.$("updBtn").disabled, true);
  assert.match(w.$("updVer").textContent, /updates disabled/);
  assert.deepEqual(w.requests, ["/api/version"]);
});
