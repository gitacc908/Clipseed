import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
test("Архив материалов: полный перенос, старые ZIP, пути, лимиты, ошибки записи и аварийное восстановление", { timeout: 45000 }, () => {
  const r = spawnSync(process.env.PYTHON || "python", [fileURLToPath(new URL("./helpers/materials_zip_test.py", import.meta.url))], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" }, windowsHide: true, timeout: 40000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || "")); assert.match(r.stderr, /Ran 20 tests/);
});
test("Архив материалов: HTTP, потоковая загрузка, обрыв, busy и восстановление", { timeout: 30000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", fileURLToPath(new URL("./helpers/material-archive-api.mjs", import.meta.url))], { encoding: "utf8", env, windowsHide: true, timeout: 25000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || "")); assert.match(r.stdout, /tests 9\b/);
});
