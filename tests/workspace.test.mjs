import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
test("Изоляция задач: исходники, оба сборщика, звук, типы, HTTP и совместимый предпросмотр", { timeout: 90000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const file = fileURLToPath(new URL("./helpers/workspace.mjs", import.meta.url));
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 80000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /tests 6\b/);
});
