// Каждый сценарий изолирует импорты: реальные модули очереди/конвейера/пакета, подставные исполнители.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

for (const name of ["queue", "pipeline", "batch", "voice-prepare"]) test("Остановка задач: " + name, { timeout: 20000 }, () => {
  const file = fileURLToPath(new URL(`./helpers/cancel-${name}.mjs`, import.meta.url));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // вложенный runner должен печатать свой отчёт, а не протокол родителя
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", file], { env, encoding: "utf8", windowsHide: true, timeout: 15000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || ""));
  assert.match(r.stdout, /tests [1-9]/, "дочерний процесс должен действительно выполнить тесты");
});
