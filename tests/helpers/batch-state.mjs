// Изолированный каталог, настоящие файловые операции; ошибки записи и аварийный выход в заданных точках.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-batch-state-"));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const configUrl = new URL("../../server/config.js", import.meta.url), stateUrl = new URL("../../server/batch-state.js", import.meta.url);
mock.module(configUrl, { namedExports: { ROOT: root } });
const { BATCHES, batchFile, loadBatch, saveBatch, savedBatches, hideBatch } = await import(stateUrl);
let seq = 0;
const state = (id, code = "исходный код") => ({ id, params: { theme: "paper" }, parts: [{ index: 1, text: "текст", code, video: "ready.mp4" }], phase: "render", log: [] });
function fixture() { const id = "wstate" + ++seq, b = state(id); saveBatch(b); return { id, b, file: batchFile(id) }; }
const parsed = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const diskError = () => Object.assign(new Error("Тестовый сбой диска"), { code: "EIO" });
test("основной файл — последнее сохранение, резервный — предыдущее; формат старых пакетов поддержан", () => {
  const { id, b, file } = fixture();
  assert.deepEqual(parsed(file + ".bak"), b);
  const next = state(id, "новый код"); saveBatch(next);
  assert.deepEqual(loadBatch(id), next); assert.deepEqual(parsed(file + ".bak"), b);
  fs.writeFileSync(file + ".bak", JSON.stringify(state(id, "посторонняя новая версия")));
  assert.deepEqual(loadBatch(id), next); // время изменения backup не определяет выбранную версию
  assert.equal(loadBatch(id).recovery, undefined);
});
test("повреждённый, отсутствующий и структурно неверный JSON загружаются из backup без записи при чтении", () => {
  const { id, b, file } = fixture();
  for (const raw of ["{обрыв", JSON.stringify({ id, params: {}, parts: [null] }), JSON.stringify(state("wother"))]) {
    fs.writeFileSync(file, raw);
    const loaded = loadBatch(id); assert.deepEqual(loaded, b); assert.match(loaded.recovery, /Последнее сохранение/);
    assert.equal(fs.readFileSync(file, "utf8"), raw); assert.deepEqual(parsed(file + ".bak"), b);
  }
  fs.rmSync(file); assert.deepEqual(loadBatch(id), b);
  assert.ok(savedBatches().find((v) => v.id === id)?.state.recovery);
});
test("при ремонте сохраняются повреждённые байты, рабочая резервная копия не затирается", () => {
  const { id, b, file } = fixture();
  fs.writeFileSync(file, "{сломано");
  const repaired = { ...loadBatch(id), stage: "продолжили" }; saveBatch(repaired);
  assert.deepEqual(loadBatch(id), repaired); assert.deepEqual(parsed(file + ".bak"), b);
  const damaged = fs.readdirSync(BATCHES).find((f) => f.startsWith(id + ".json.damaged-"));
  assert.equal(fs.readFileSync(path.join(BATCHES, damaged), "utf8"), "{сломано");
});
test("непригодные основной и резервный файлы видны в списке с ошибкой; временный JSON не применяется", () => {
  const { id, file } = fixture();
  fs.writeFileSync(file, "{}"); fs.writeFileSync(file + ".bak", "{}");
  fs.writeFileSync(file + ".uncommitted.tmp", JSON.stringify(state(id, "непринятый код")));
  assert.throws(() => loadBatch(id), /корректной резервной копии нет/);
  assert.match(savedBatches().find((v) => v.id === id).error, /повреждено/);
  assert.equal(fs.readFileSync(file, "utf8"), "{}");
});
test("неверное новое состояние отвергается до записи, включая синтаксически корректный JSON", () => {
  const { id, b, file } = fixture();
  assert.throws(() => saveBatch({ ...b, parts: [{ text: 123 }] }), /структура/);
  assert.deepEqual(parsed(file), b); assert.deepEqual(parsed(file + ".bak"), b);
  for (const bad of ["../escape", "wvalid/../../escape", "wUPPER"]) assert.throws(() => loadBatch(bad), /Неверный номер/);
  assert.throws(() => loadBatch("wmissing"), /не найден/);
});
test("ошибка записи backup не затрагивает основной файл", () => {
  const { id, b, file } = fixture(), rename = fs.renameSync;
  const hook = mock.method(fs, "renameSync", (a, target) => { if (target === file + ".bak") throw diskError(); return rename(a, target); });
  try { assert.throws(() => saveBatch(state(id, "новый код")), /сбой диска/); }
  finally { hook.mock.restore(); }
  assert.deepEqual(parsed(file), b); assert.deepEqual(parsed(file + ".bak"), b);
  assert.equal(fs.readdirSync(BATCHES).some((f) => f.startsWith(id + ".") && f.endsWith(".tmp")), false);
});
test("ошибка финального rename оставляет последнюю принятую версию и исправный backup", () => {
  const { id, file } = fixture(); saveBatch(state(id, "принятый код"));
  const rename = fs.renameSync, hook = mock.method(fs, "renameSync", (a, target) => { if (target === file) throw diskError(); return rename(a, target); });
  try { assert.throws(() => saveBatch(state(id, "непринятый код")), /сбой диска/); }
  finally { hook.mock.restore(); }
  assert.equal(loadBatch(id).parts[0].code, "принятый код"); assert.equal(parsed(file + ".bak").parts[0].code, "принятый код");
});
test("первое сохранение при сбое публикации восстанавливается из первоначального backup", () => {
  const id = "wfirstfailure", file = batchFile(id), rename = fs.renameSync;
  const hook = mock.method(fs, "renameSync", (a, target) => { if (target === file) throw diskError(); return rename(a, target); });
  try { assert.throws(() => saveBatch(state(id)), /сбой диска/); }
  finally { hook.mock.restore(); }
  assert.equal(fs.existsSync(file), false); assert.match(loadBatch(id).recovery, /резервная копия/);
});
test("отказ доступа не маскируется откатом на старое состояние", () => {
  const { id, file } = fixture(), read = fs.readFileSync;
  const hook = mock.method(fs, "readFileSync", (f, ...args) => { if (f === file) throw Object.assign(new Error("Нет доступа"), { code: "EACCES" }); return read(f, ...args); });
  try { assert.throws(() => loadBatch(id), /Нет доступа/); }
  finally { hook.mock.restore(); }
});
test("убранный пакет не возвращается из backup; исходные файлы остаются и не могут быть перезаписаны", () => {
  const { id, b, file } = fixture(); hideBatch(id);
  assert.equal(savedBatches().some((v) => v.id === id), false);
  assert.deepEqual(parsed(file), b); assert.deepEqual(parsed(file + ".bak"), b);
  assert.throws(() => loadBatch(id), /убран из списка/); assert.throws(() => saveBatch(b), /убран из списка/);
});
test("сохранение исправного состояния из памяти сохраняет обе повреждённые версии", () => {
  const { id, b, file } = fixture(); fs.writeFileSync(file, "обрыв A"); fs.writeFileSync(file + ".bak", "обрыв B"); saveBatch(b);
  assert.deepEqual(loadBatch(id), b); assert.deepEqual(parsed(file + ".bak"), b);
  const preserved = fs.readdirSync(BATCHES).filter((f) => f.startsWith(id + ".json") && f.includes(".damaged-"));
  assert.equal(preserved.length, 2);
});
test("аварийный выход процесса во время записи и перед rename не применяет незавершённые правки", () => {
  for (const stage of ["write", "backup", "primary"]) {
    const { id, b, file } = fixture();
    const source = `import { mock } from "node:test"; import fs from "node:fs";
      mock.module(${JSON.stringify(configUrl.href)}, { namedExports: { ROOT: ${JSON.stringify(root)} } });
      const { loadBatch, saveBatch } = await import(${JSON.stringify(stateUrl.href)});
      const b = loadBatch(${JSON.stringify(id)}); b.parts[0].code = "НЕПРИНЯТАЯ ПРАВКА";
      const file = ${JSON.stringify(file)}, stage = ${JSON.stringify(stage)}, rename = fs.renameSync, write = fs.writeFileSync;
      fs.renameSync = (a, target) => { if (target === file + (stage === "backup" ? ".bak" : "") && stage !== "write") process.exit(77); return rename(a, target); };
      fs.writeFileSync = (fd, raw, ...args) => { if (stage === "write" && typeof fd === "number") { fs.writeSync(fd, raw.slice(0, 17)); process.exit(77); } return write(fd, raw, ...args); };
      saveBatch(b); process.exit(78);`;
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--input-type=module", "-e", source], { env, encoding: "utf8", windowsHide: true, timeout: 6000 });
    assert.equal(r.status, 77, r.stderr || r.error?.message);
    assert.deepEqual(loadBatch(id), b); assert.equal(loadBatch(id).recovery, undefined);
    assert.ok(fs.readdirSync(BATCHES).some((f) => f.startsWith(id + ".") && f.endsWith(".tmp")));
    assert.equal(savedBatches().filter((v) => v.id === id).length, 1);
  }
});
