// Настоящие файлы транзакции и отдельный аварийный процесс. npm/pip и жизненный цикл студии подставные.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import net from "node:net";
import { spawnSync } from "node:child_process";
import { installUpdate, recoverUpdate, startServer, health, stopChild, updateLease } from "../scripts/update-runner.mjs";
import { atomicJson, readActive, loadTransaction, programPath, lockDigest, updateResult, activeFile } from "../scripts/update-transaction.mjs";
import { runtimeEnvironment } from "../scripts/python-runtime.mjs";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-updater-"));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
let seq = 0, pid = 10000;
const put = (root, name, value) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value)); };
const read = (root, name) => fs.readFileSync(path.join(root, name), "utf8");
const lock = (version, dependency) => ({ name: "fixture", version, lockfileVersion: 3, packages: { "": { name: "fixture", version, dependencies: { dep: dependency } }, "node_modules/dep": { version: dependency } } });
function fixture({ node = false, python = false } = {}) {
  const dir = path.join(temp, "установка с пробелом " + ++seq), root = path.join(dir, "app"), src = path.join(dir, "new");
  const files = ["server.js", "package.json", "package-lock.json", "requirements.txt", "scripts/updater.mjs"];
  for (const [folder, version, text, extra] of [[root, "1.0.0", "старый код", "obsolete.js"], [src, "2.0.0", "новый код", "added.js"]]) {
    put(folder, "server.js", text); put(folder, "package.json", { name: "fixture", version });
    put(folder, "scripts/updater.mjs", text);
    put(folder, "package-lock.json", lock(version, folder === src && node ? "2" : "1"));
    put(folder, "requirements.txt", folder === src && python ? "edge-tts==2\n" : "edge-tts==1\n");
    put(folder, extra, text); put(folder, "update-manifest.json", { version, files: [...files, extra] });
  }
  put(root, "node_modules/marker", "прежние пакеты"); put(root, "characters/own.png", "персонаж"); put(root, "renders/own.mp4", "готовый ролик");
  put(root, "voice-keys.json", "личный ключ"); put(root, ".cache/user-data.json", "сохранённые данные");
  return { root, src, from: "1.0.0", port: 3996 };
}
function adapters(f, options = {}) {
  const commands = [], servers = [], events = [];
  return {
    commands, servers, events, alive: () => false, portBusy: async () => false, sleep: async () => {}, point: options.point || (() => {}),
    async command(cmd, args, ctx) {
      commands.push({ cmd, args, ...ctx });
      assert.equal(ctx.cwd, f.src);
      if (cmd === "npm") { put(f.src, "node_modules/marker", "новые пакеты"); if (options.npmFail) throw new Error("Сбой npm"); }
      else if (args.includes("--target")) {
        const target = args[args.indexOf("--target") + 1]; assert.ok(target.startsWith(path.join(f.root, ".cache", "python-packages")));
        put(target, "marker.py", "новые Python-пакеты"); if (options.pipFail) throw new Error("Сбой pip");
      } else { assert.ok(ctx.env.PYTHONPATH.includes(path.join(f.root, ".cache", "python-packages"))); if (options.pythonCheckFail) throw new Error("Новые Python-пакеты не импортируются"); }
    },
    startServer(root, port, token) {
      const child = { pid: ++pid, exitCode: null, token, unref() { this.unreferenced = true; } }; servers.push(child);
      events.push("start:" + JSON.parse(read(root, "package.json")).version); return child;
    },
    async health(child, root, port, version, token, legacy) {
      assert.equal(JSON.parse(read(root, "package.json")).version, version);
      if (!legacy) {
        assert.equal(child.token, token); assert.equal(readActive(root).status, "validating");
        if (options.healthFail) throw new Error("Новый сервер не запустился");
      }
      events.push("healthy:" + version);
    },
    async stopChild(child) { if (child) { child.exitCode = 0; events.push("stop"); } },
  };
}
function intact(f) {
  assert.equal(read(f.root, "server.js"), "старый код"); assert.equal(JSON.parse(read(f.root, "package.json")).version, "1.0.0");
  assert.equal(read(f.root, "scripts/updater.mjs"), "старый код");
  assert.equal(read(f.root, "obsolete.js"), "старый код"); assert.equal(fs.existsSync(path.join(f.root, "added.js")), false);
  assert.equal(read(f.root, "node_modules/marker"), "прежние пакеты"); userData(f);
}
function userData(f) { for (const [file, content] of [["characters/own.png", "персонаж"], ["renders/own.mp4", "готовый ролик"], ["voice-keys.json", "личный ключ"], [".cache/user-data.json", "сохранённые данные"]]) assert.equal(read(f.root, file), content); }
test("успех фиксируется после проверки сервера; прежние файлы/пакеты остаются в резервной копии", async () => {
  const f = fixture({ node: true }), io = adapters(f), result = await installUpdate(f, io);
  assert.equal(result.ok, true); assert.equal(result.installed, "2.0.0"); assert.equal(readActive(f.root).status, "committed");
  assert.deepEqual(io.events, ["start:2.0.0", "healthy:2.0.0"]); assert.equal(io.commands.length, 1);
  assert.equal(read(f.root, "server.js"), "новый код"); assert.equal(read(f.root, "node_modules/marker"), "новые пакеты");
  const tx = loadTransaction(f.root); assert.equal(read(tx.dir, "backup/server.js"), "старый код"); assert.equal(read(tx.dir, "old-node_modules/marker"), "прежние пакеты");
  assert.equal(fs.existsSync(path.join(f.root, "obsolete.js")), false); assert.equal(fs.existsSync(path.join(tx.dir, "runner/updater.mjs")), true);
  assert.equal(fs.existsSync(path.join(f.root, ".cache/update/updating.flag")), false); userData(f);
});
test("смена только номера версии не переустанавливает зависимости", async () => {
  const f = fixture(), io = adapters(f); assert.equal(lockDigest(path.join(f.root, "package-lock.json")), lockDigest(path.join(f.src, "package-lock.json")));
  assert.equal((await installUpdate(f, io)).ok, true); assert.equal(io.commands.length, 0); assert.equal(read(f.root, "node_modules/marker"), "прежние пакеты");
});
test("неудачный npm не меняет установленный код и пакеты", async () => {
  const f = fixture({ node: true }), io = adapters(f, { npmFail: true }), result = await installUpdate(f, io);
  assert.equal(result.ok, false); assert.equal(result.rolledBack, true); assert.equal(result.retryable, true); intact(f);
  assert.equal(readActive(f.root).status, "preparation_failed"); assert.deepEqual(io.events, ["start:1.0.0", "healthy:1.0.0"]);
});
test("pip и проверка импортов устанавливаются отдельно; при ошибке активное окружение не меняется", async () => {
  for (const mode of ["pipFail", "pythonCheckFail"]) {
    const f = fixture({ python: true }), old = `.cache/python-packages/${crypto.randomUUID()}`;
    put(f.root, old + "/marker.py", "старый Python"); put(f.root, ".cache/python-runtime.json", { directory: old });
    const io = adapters(f, { [mode]: true }), result = await installUpdate(f, io); assert.equal(result.rolledBack, true); intact(f);
    assert.equal(JSON.parse(read(f.root, ".cache/python-runtime.json")).directory, old);
    assert.equal(read(f.root, old + "/marker.py"), "старый Python");
  }
});
test("ошибка посередине копирования возвращает старые файлы и node_modules", async () => {
  const f = fixture({ node: true }), io = adapters(f, { point(stage) { if (stage === "file:package.json") throw new Error("Сбой копирования"); } });
  const result = await installUpdate(f, io); assert.equal(result.rolledBack, true); intact(f); assert.equal(readActive(f.root).status, "rolled_back");
});
test("неудачный запуск новой версии останавливает её и восстанавливает код, пакеты и Python-указатель", async () => {
  const f = fixture({ node: true, python: true }), old = `.cache/python-packages/${crypto.randomUUID()}`;
  put(f.root, old + "/marker.py", "старый Python"); put(f.root, ".cache/python-runtime.json", { directory: old });
  const io = adapters(f, { healthFail: true }), result = await installUpdate(f, io); assert.equal(result.rolledBack, true); intact(f);
  assert.deepEqual(io.events, ["start:2.0.0", "stop", "start:1.0.0", "healthy:1.0.0"]);
  assert.equal(JSON.parse(read(f.root, ".cache/python-runtime.json")).directory, old);
});
test("при ошибке отката смешанная версия не запускается; восстановление можно повторить", async () => {
  const f = fixture({ node: true });
  const io = adapters(f, { point(stage) { if (stage === "file:server.js" || stage === "restored:server.js") throw new Error("Файл занят"); } });
  const result = await installUpdate(f, io); assert.equal(result.recoveryRequired, true); assert.equal(io.servers.length, 0); assert.equal(readActive(f.root).status, "rollback_failed");
  const recovered = await recoverUpdate({ root: f.root, port: f.port, start: false }, adapters(f));
  assert.equal(recovered.rolledBack, true); intact(f); assert.equal(await recoverUpdate({ root: f.root, port: f.port, start: false }, adapters(f)), null);
});
test("запрещены выход из папки, пользовательские данные, подмена ссылкой и активная рабочая копия", async () => {
  const f = fixture();
  for (const rel of ["../outside", "server/../../outside", "C:/outside", "server\\a.js", ".cache/user-data.json", ".long-form/studio.json", ".long-form/exports/a/episode.mp4", "voice-keys.json", "characters/own.png", ".git/config", "server./a.js", "public/con.txt", "public/voiceover.mp3", "public/music.mp3"]) assert.throws(() => programPath(f.root, rel));
  await assert.rejects(installUpdate({ ...f, src: f.root }, adapters(f)), /Папка пакета/);
  const external = path.join(path.dirname(f.root), "external"); fs.mkdirSync(external); put(external, "file.js", "не менять");
  fs.symlinkSync(external, path.join(f.root, "linked"), process.platform === "win32" ? "junction" : "dir"); assert.throws(() => programPath(f.root, "linked/file.js"), /ссылку/);
  const manifest = JSON.parse(read(f.src, "update-manifest.json")); manifest.files.push("voice-keys.json"); put(f.src, "voice-keys.json", "подмена"); put(f.src, "update-manifest.json", manifest);
  await assert.rejects(installUpdate(f, adapters(f)), /пользовательские данные/); intact(f);
  fs.mkdirSync(path.join(f.root, ".git")); await assert.rejects(installUpdate(f, adapters(f)), /git/);
});
test("живой сервер или занятый порт запрещают замену файлов", async () => {
  const f = fixture(), io = adapters(f);
  await assert.rejects(installUpdate({ ...f, pid: 123 }, { ...io, alive: () => true }), /не завершился/);
  await assert.rejects(installUpdate(f, { ...io, portBusy: async () => true }), /Порт.*занят/); intact(f); assert.equal(readActive(f.root), null);
});
test("повторная установка той же версии после сбоя принудительно готовит зависимости", async () => {
  const f = fixture(); put(f.root, "package.json", { name: "fixture", version: "2.0.0" });
  const io = adapters(f); const result = await installUpdate({ ...f, from: "2.0.0", retry: true }, io);
  assert.equal(result.ok, true); assert.ok(io.commands.some((c) => c.cmd === "npm")); assert.ok(io.commands.some((c) => c.args.includes("--target")));
});
test("Python-окружение выбирается указателем без смешивания предыдущих target-каталогов", () => {
  const f = fixture(), a = `.cache/python-packages/${crypto.randomUUID()}`, b = `.cache/python-packages/${crypto.randomUUID()}`;
  put(f.root, a + "/marker.py", "a"); put(f.root, b + "/marker.py", "b"); atomicJson(path.join(f.root, ".cache/python-runtime.json"), { directory: a });
  const first = runtimeEnvironment(f.root, { PYTHONPATH: "личный путь" }); assert.ok(first.PYTHONPATH.startsWith(path.join(f.root, a)));
  atomicJson(path.join(f.root, ".cache/python-runtime.json"), { directory: b }); const second = runtimeEnvironment(f.root, first);
  assert.equal(second.PYTHONPATH, path.join(f.root, b) + path.delimiter + "личный путь");
  atomicJson(path.join(f.root, ".cache/python-runtime.json"), { directory: "../../outside" }); assert.equal(runtimeEnvironment(f.root, second).PYTHONPATH, "личный путь");
});
const freePort = () => new Promise((resolve) => { const server = net.createServer(); server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); }); });
test("аварийный выход после замены файлов восстанавливается сохранённым исполнителем", async () => {
  const f = fixture(), port = await freePort();
  const source = `import { installUpdate } from ${JSON.stringify(new URL("../scripts/update-runner.mjs", import.meta.url).href)};
    await installUpdate(${JSON.stringify({ ...f, port })}, { alive:()=>false, portBusy:async()=>false, point(stage){ if(stage==='file:scripts/updater.mjs') process.exit(77); } });`;
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const crash = spawnSync(process.execPath, ["--input-type=module", "-e", source], { env, encoding: "utf8", windowsHide: true, timeout: 10000 });
  assert.equal(crash.status, 77, crash.stderr); const tx = loadTransaction(f.root); assert.equal(tx.status, "applying");
  put(f.root, "scripts/updater.mjs", "сломанный исполнитель");
  const restored = spawnSync(process.execPath, [path.join(tx.dir, "runner/updater.mjs"), "--recover", "--no-start", "--dest", f.root, "--port", String(port)], { env, encoding: "utf8", windowsHide: true, timeout: 10000 });
  assert.equal(restored.status, 0, restored.stdout + restored.stderr); intact(f); assert.equal(readActive(f.root).status, "rolled_back");
});
const serverCode = (version) => `require('http').createServer((req,res)=>{ res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({current:${JSON.stringify(version)},instance:process.env.STUDIO_UPDATE_TOKEN})); }).listen(Number(process.env.PORT),'127.0.0.1');`;
test("полная транзакция с настоящим запуском сервера и откатом после аварии нового процесса", { timeout: 20000 }, async () => {
  for (const fail of [false, true]) {
    const f = fixture({ node: true }), port = await freePort(), children = [];
    const previous = serverCode("1.0.0"); put(f.root, "server.js", previous);
    put(f.src, "server.js", fail ? "process.exit(12);" : serverCode("2.0.0"));
    try {
      const result = await installUpdate({ ...f, port }, {
        command: adapters(f).command,
        startServer(root, selected, token) { const child = startServer(root, selected, token); children.push(child); return child; },
      });
      assert.equal(result.ok, !fail);
      const actual = await (await fetch(`http://127.0.0.1:${port}/api/update/health`)).json();
      assert.equal(actual.current, fail ? "1.0.0" : "2.0.0");
      if (fail) { assert.equal(read(f.root, "server.js"), previous); assert.equal(read(f.root, "node_modules/marker"), "прежние пакеты"); }
      userData(f);
    } finally { for (const child of children) await stopChild(child); }
  }
});

test("ярлык Windows восстанавливает прерванное обновление перед запуском сервера", { skip: process.platform !== "win32", timeout: 20000 }, async () => {
  const f = fixture(), port = await freePort(), env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const source = `import { installUpdate } from ${JSON.stringify(new URL("../scripts/update-runner.mjs", import.meta.url).href)};
    await installUpdate(${JSON.stringify({ ...f, port })}, { point(stage){ if(stage==='file:server.js') process.exit(77); } });`;
  const crash = spawnSync(process.execPath, ["--input-type=module", "-e", source], { env, encoding: "utf8", windowsHide: true, timeout: 10000 });
  assert.equal(crash.status, 77, crash.stderr);
  const launcher = fs.readFileSync(new URL("../launcher/studio.ps1", import.meta.url), "utf8");
  const recovery = launcher.slice(launcher.indexOf("function Recover-Update {"), launcher.indexOf("function Start-Server("));
  const script = path.join(path.dirname(f.root), "recover.ps1");
  fs.writeFileSync(script, '\uFEFFparam([string]$testRoot, [string]$testPort)\n$ErrorActionPreference="Stop"\n$root=$testRoot\n$port=$testPort\n$cache=Join-Path $root ".cache"\n$log=Join-Path $cache "test-launcher.log"\nfunction Say($text){ throw $text }\n' + recovery + '\nRecover-Update\n');
  const recovered = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, f.root, String(port)], { env, encoding: "utf8", windowsHide: true, timeout: 10000 });
  assert.equal(recovered.status, 0, recovered.stdout + recovered.stderr); intact(f); assert.equal(readActive(f.root).status, "rolled_back");
});

test("проверка запуска принимает только запущенный экземпляр нужной версии", { timeout: 15000 }, async () => {
  const f = fixture(), port = await freePort();
  put(f.root, "server.js", `require('http').createServer((req,res)=>{ res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({current:'1.0.0',instance:process.env.STUDIO_UPDATE_TOKEN})); }).listen(Number(process.env.PORT),'127.0.0.1');`);
  let child;
  try { child = startServer(f.root, port, "test-instance"); await health(child, f.root, port, "1.0.0", "test-instance"); }
  finally { await stopChild(child); }
  assert.ok(child.exitCode != null || child.signalCode != null);
});

test("служебный канал не допускает второй исполнитель и освобождается после завершения", async () => {
  const f = fixture(), release = await updateLease(f.root);
  try {
    await assert.rejects(installUpdate(f, adapters(f)), /Другой исполнитель/); intact(f);
    assert.equal(readActive(f.root), null);
  } finally { await release(); }
  const next = await updateLease(f.root); await next();
});

test("после точки завершения сбой указателя/итога не отменяет проверенную версию", async () => {
  const f = fixture(), io = adapters(f, { point(stage) {
    if (stage !== "committed") return;
    const pointer = JSON.parse(read(f.root, ".cache/update-active.json")); pointer.status = "validating";
    atomicJson(activeFile(f.root), pointer);
    throw new Error("Обрыв после записи журнала, до записи результата");
  } });
  const result = await installUpdate(f, io);
  assert.equal(result.ok, true); assert.equal(readActive(f.root).status, "committed");
  assert.deepEqual(io.events, ["start:2.0.0", "healthy:2.0.0"]); assert.equal(read(f.root, "server.js"), "новый код");
  assert.equal(await recoverUpdate({ root: f.root, start: false }, io), null);
  assert.equal(updateResult(f.root).transaction, result.transaction);
  put(f.root, ".cache/update/result.json", { transaction: result.transaction, ok: false, recoveryRequired: true });
  assert.equal(updateResult(f.root).ok, true);
});

test("смена только регистра имени файла на Windows не архивирует его новую версию", { skip: process.platform !== "win32" }, async () => {
  const f = fixture(), manifest = JSON.parse(read(f.src, "update-manifest.json"));
  manifest.files.push("OBSOLETE.js"); put(f.src, "OBSOLETE.js", "замена с новым регистром"); put(f.src, "update-manifest.json", manifest);
  assert.equal((await installUpdate(f, adapters(f))).ok, true);
  assert.equal(read(f.root, "OBSOLETE.js"), "замена с новым регистром"); userData(f);
});

test("занятый result.json не превращает успешную установку в ошибочный откат", async () => {
  const f = fixture(), io = adapters(f, { point(stage) { if (stage === "committed") fs.mkdirSync(path.join(f.root, ".cache/update/result.json")); } });
  assert.equal((await installUpdate(f, io)).ok, true); assert.equal(updateResult(f.root).ok, true);
  assert.deepEqual(io.events, ["start:2.0.0", "healthy:2.0.0"]);
});

test("ошибка записи committed использует сохранённый validating и откатывает установку", async () => {
  const f = fixture({ node: true }), io = adapters(f), check = io.health, rename = fs.renameSync;
  io.health = async (...args) => {
    await check(...args);
    if (args[5]) return;
    fs.renameSync = (source, dest) => {
      if (String(dest).endsWith("state.json") && JSON.parse(fs.readFileSync(source, "utf8")).status === "committed") {
        fs.renameSync = rename; throw new Error("Не записался committed");
      }
      return rename(source, dest);
    };
  };
  try { assert.equal((await installUpdate(f, io)).rolledBack, true); intact(f); assert.equal(readActive(f.root).status, "rolled_back"); }
  finally { fs.renameSync = rename; }
});

test("обрыв между переносом прежних и новых node_modules оставляет возможность отката", async () => {
  const f = fixture({ node: true }), io = adapters(f, { point(stage) { if (stage === "old-node-moved") throw new Error("Обрыв переноса пакетов"); } });
  assert.equal((await installUpdate(f, io)).rolledBack, true); intact(f);
});

test("повреждённая резервная копия останавливает откат до первой замены", async () => {
  const f = fixture({ node: true }), io = adapters(f, { point(stage, tx) {
    if (stage === "file:package.json") { put(tx.dir, "backup/server.js", "повреждено"); throw new Error("Ошибка копирования"); }
  } });
  const result = await installUpdate(f, io);
  assert.equal(result.recoveryRequired, true); assert.equal(readActive(f.root).status, "rollback_failed");
  assert.equal(io.servers.length, 0); assert.equal(read(f.root, "server.js"), "новый код");
  assert.equal(read(f.root, "node_modules/marker"), "новые пакеты"); userData(f);
});
