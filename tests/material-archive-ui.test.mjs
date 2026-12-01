// Настоящий код окна с подставными DOM/HTTP. Таймеры управляемые, архивы не загружаются.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../ui/js/materials.js", import.meta.url), "utf8");
const kinds = JSON.parse(fs.readFileSync(new URL("../shared/material-kinds.json", import.meta.url), "utf8"));
function windowFor({ replace = false, confirm = true, failure = false, statusFailure = false, status = { busy: false, recoveryRequired: false } } = {}) {
  const elements = new Map(), requests = [], timers = []; let refreshed = 0;
  const $ = (id) => { if (!elements.has(id)) elements.set(id, { disabled: false, hidden: false, files: [], value: "", textContent: "" }); return elements.get(id); };
  $("matReplace").checked = replace; $("matImport").files = [{ name: "all.zip", size: 100 }];
  const ctx = vm.createContext({ $, assets: { materialKinds: kinds }, location: {}, confirm: () => confirm,
    setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout() {},
    async api(url) {
      requests.push(url);
      if (url === "/api/materials-status") { if (statusFailure) throw new Error("нет связи"); return status; }
      if (url === "/api/materials-export") return { url: "/download/own.zip", files: 8, bytes: 100 };
      if (url === "/api/materials-recover") { status.recoveryRequired = false; return { restored: true }; }
    },
    async fetch(url) {
      requests.push(url); if (failure) throw new Error("сбой загрузки");
      return { ok: true, json: async () => ({ added: 2, by: { footage: 1, memes: 1 }, kept: 3, backedUp: replace ? 2 : 0, skipped: 1 }) };
    },
  });
  vm.runInContext(source, ctx); ctx.loadAssets = async () => { refreshed++; };
  return { ctx, $, requests, timers, get refreshed() { return refreshed; } };
}
test("Архив в окне: импорт по умолчанию сохраняет совпадающие имена, показывает кадры/мемы и пропущенные файлы", async () => {
  const w = windowFor(); await w.$("matImport").onchange();
  assert.ok(w.requests.includes("/api/materials-import")); assert.equal(w.refreshed, 1);
  assert.match(w.$("matIoSt").textContent, /своих кадров 1, мемов 1/); assert.match(w.$("matIoSt").textContent, /оставлены: 3/); assert.match(w.$("matIoSt").textContent, /пропущено: 1/);
  assert.equal(w.$("matImport").value, ""); assert.equal(w.$("matExport").disabled, false);
});
test("Архив в окне: явная замена подтверждается и сообщает о резервной копии", async () => {
  const w = windowFor({ replace: true }); await w.$("matImport").onchange();
  assert.ok(w.requests.includes("/api/materials-import?replace=1")); assert.match(w.$("matIoSt").textContent, /прежние файлы сохранены: 2/);
  const cancel = windowFor({ replace: true, confirm: false }); await cancel.$("matImport").onchange(); assert.equal(cancel.requests.length, 0);
});
test("Архив в окне: экспорт использует свой URL и освобождает кнопки", async () => {
  const w = windowFor(); await w.$("matExport").onclick(); assert.equal(w.ctx.location.href, "/download/own.zip"); assert.equal(w.$("matExport").disabled, false);
});
test("Архив в окне: после сбоя и недоступного статуса кнопки снова доступны", async () => {
  const w = windowFor({ failure: true, statusFailure: true }); await w.$("matImport").onchange();
  assert.match(w.$("matIoSt").textContent, /сбой загрузки/); assert.equal(w.$("matImportBtn").disabled, false); assert.equal(w.$("matExport").disabled, false);
});
test("Архив в окне: незавершённый импорт предлагает восстановление, сохраняет объяснение ошибки", async () => {
  const w = windowFor({ status: { recoveryRequired: true, error: "Резерв занят" } }); await w.ctx.refreshMaterialArchive();
  assert.equal(w.$("matRecover").hidden, false); assert.match(w.$("matIoSt").textContent, /Резерв занят/);
  await w.$("matRecover").onclick(); assert.ok(w.requests.includes("/api/materials-recover")); assert.equal(w.$("matRecover").hidden, true); assert.equal(w.refreshed, 1);
});
test("Архив в окне: чужая работа блокирует повторные операции и показывает стадию", async () => {
  const w = windowFor({ status: { busy: true, phase: "Проверка и импорт архива" } }); await w.ctx.refreshMaterialArchive();
  assert.equal(w.$("matImportBtn").disabled, true); assert.equal(w.$("matExport").disabled, true); assert.match(w.$("matIoSt").textContent, /Проверка и импорт/); assert.equal(w.timers.length, 1);
});
