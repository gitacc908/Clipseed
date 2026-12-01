import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
test("Кэш стоков: смысл, версии, файлы, потоки и дедлайны", { timeout: 45000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", fileURLToPath(new URL("./helpers/stock-cache.mjs", import.meta.url))], { env, encoding: "utf8", windowsHide: true, timeout: 40000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || "")); assert.match(r.stdout, /tests 10\b/);
});
