import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import vm from "node:vm";
test("Сохранение пакетов: backup, восстановление, сбои диска и аварийный выход", { timeout: 25000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const file = fileURLToPath(new URL("./helpers/batch-state.mjs", import.meta.url));
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 20000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /tests 12\b/);
});

test("Окно: повреждённый пакет виден с ошибкой, продолжение отключено, предупреждение об откате показано", async () => {
  const rows = [], elements = new Map();
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, { classList: { toggle() {} }, appendChild: (e) => rows.push(e) });
    return elements.get(id);
  };
  const ctx = vm.createContext({ $, visibleCards: [], api: async () => [
    { id: "wbroken", broken: true, error: "Корректной резервной копии нет" },
    { id: "wrecovered", theme: "paper", recovery: "Загружена резервная копия", parts: 2, built: 1, written: 2 },
  ], document: { createElement: () => { const children = [{}, {}, {}]; return { children, firstChild: children[0], style: {} }; } } });
  const source = fs.readFileSync(new URL("../ui/js/batch.js", import.meta.url), "utf8");
  vm.runInContext(source.slice(source.indexOf("async function batchCheckResume("), source.indexOf('\n$("batchBtn").onclick')), ctx);
  await ctx.batchCheckResume();
  // Первая строка — общая кнопка уборки, дальше два пакета.
  assert.equal(rows[1].children[1].disabled, true); assert.match(rows[1].firstChild.textContent, /Корректной резервной копии нет/);
  assert.equal(rows[2].children[1].disabled, false); assert.match(rows[2].firstChild.textContent, /Загружена резервная копия/);
});
