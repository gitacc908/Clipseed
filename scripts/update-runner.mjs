// Независимый исполнитель обновления и восстановления; не импортирует код приложения.
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { atomicJson, readActive, createTransaction, saveTransaction, loadTransaction, backupTransaction, applyTransaction, rollbackTransaction, updateResult, TERMINAL } from "./update-transaction.mjs";
import { runtimeEnvironment } from "./python-runtime.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code !== "ESRCH"; } };
const say = (s) => console.log(`[${new Date().toISOString()}] ${s}`);
const versionOf = (root) => { try { return JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version; } catch { return ""; } };
const resultFile = (root) => path.join(root, ".cache", "update", "result.json");
// ОС освобождает канал при аварии процесса; нет файлового lock, который пришлось бы удалять по PID.
export async function updateLease(root) {
  const name = crypto.createHash("sha256").update(fs.realpathSync(root).toLowerCase()).digest("hex").slice(0, 32);
  const address = process.platform === "win32" ? `\\\\.\\pipe\\motion-update-${name}` : process.platform === "linux" ? `\0motion-update-${name}`
    : { host: "127.0.0.1", port: 41000 + parseInt(name.slice(0, 6), 16) % 20000 };
  const server = net.createServer((socket) => socket.destroy());
  await new Promise((resolve, reject) => { server.once("error", () => reject(new Error("Другой исполнитель обновления уже работает или служебный канал занят"))); server.listen(address, resolve); });
  return () => new Promise((r) => server.close(r));
}
export const portBusy = (port) => new Promise((resolve) => {
  const socket = net.connect({ host: "127.0.0.1", port }); let done = false;
  const finish = (value) => { if (done) return; done = true; socket.destroy(); resolve(value); };
  socket.setTimeout(1000, () => finish(true)); socket.once("connect", () => finish(true)); socket.once("error", (e) => finish(e.code !== "ECONNREFUSED"));
});
export async function stopChild(child) {
  if (!child || child.exitCode != null || child.signalCode != null) return;
  const closed = new Promise((r) => child.once("close", r));
  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      killer.once("error", resolve); killer.once("close", resolve);
    });
  } else child.kill("SIGKILL");
  let timer;
  try { await Promise.race([closed, new Promise((_, reject) => timer = setTimeout(() => reject(new Error("Процесс не завершился после остановки")), 10000))]); }
  finally { clearTimeout(timer); }
  if (child.exitCode == null && child.signalCode == null) throw new Error("Не удалось остановить процесс обновления");
}
export async function command(cmd, args, { cwd, env, timeout = 15 * 60000 } = {}) {
  say(`> ${cmd} ${args.join(" ")}`);
  const windowsNpm = process.platform === "win32" && cmd === "npm";
  // В оболочку попадает только фиксированная команда npm, пути передаются через cwd.
  const child = spawn(windowsNpm ? "cmd.exe" : cmd, windowsNpm ? ["/d", "/s", "/c", "npm ci --no-audit --no-fund"] : args, { cwd, env, stdio: "inherit", windowsHide: true });
  let expired = false;
  const timer = setTimeout(() => { expired = true; stopChild(child).catch(() => {}); }, timeout);
  try {
    const status = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    if (expired || status !== 0) throw new Error(expired ? "Превышено время установки зависимостей" : `${cmd}: установка завершилась с кодом ${status}`);
  } finally { clearTimeout(timer); }
}
export function startServer(root, port, token) {
  fs.mkdirSync(path.join(root, ".cache"), { recursive: true });
  const log = fs.openSync(path.join(root, ".cache", "studio.log"), "a");
  try {
    const child = spawn(process.execPath, ["server.js"], { cwd: root, detached: true, stdio: ["ignore", log, log], windowsHide: true,
      env: { ...runtimeEnvironment(root), PORT: String(port), HOST: "127.0.0.1", STUDIO_UPDATE_TOKEN: token } });
    child.on("error", (e) => { child.startError = e; }); return child;
  } finally { fs.closeSync(log); }
}
function rememberLauncher(root, port, child, token) {
  const file = path.join(root, ".cache", "launcher.json");
  if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8")).port === port)
    atomicJson(file, { port, pid: child.pid, token });
}
export async function health(child, root, port, version, token, legacy = false) {
  for (let i = 0; i < 100; i++) {
    if (child.startError || child.exitCode != null || child.signalCode != null) throw new Error("Сервер не запустился: " + (child.startError?.message || "процесс завершился"));
    try {
      const r = await fetch(`http://127.0.0.1:${port}${legacy ? "/api/options" : "/api/update/health"}`, { signal: AbortSignal.timeout(1000) });
      const data = await r.json();
      if (r.ok && (legacy || (data.current === version && data.instance === token)) && versionOf(root) === version) return;
    } catch { /* загрузка модулей ещё не завершена */ }
    await sleep(300);
  }
  throw new Error("Новая версия не прошла проверку запуска сервера");
}
const defaults = { command, startServer, health, stopChild, alive, portBusy, sleep, lease: updateLease, point() {} };
async function quietServer(pid, port, io) {
  if (pid) {
    if (!Number.isSafeInteger(pid) || pid < 1 || pid === process.pid) throw new Error("Некорректный PID прежнего сервера");
    for (let i = 0; i < 60 && io.alive(pid); i++) await io.sleep(500);
    if (io.alive(pid)) throw new Error("Прежний сервер не завершился — файлы не заменены");
  }
  if (await io.portBusy(port)) throw new Error("Порт студии занят — работающий сервер не изменён");
}
function heartbeat(root) {
  const file = path.join(root, ".cache", "update", "updating.flag"); fs.mkdirSync(path.dirname(file), { recursive: true });
  const touch = () => { try { fs.writeFileSync(file, String(Date.now())); } catch { /* итог будет в журнале */ } };
  touch(); const timer = setInterval(touch, 15000);
  return (keep = false) => { clearInterval(timer); if (!keep) fs.rmSync(file, { force: true }); };
}
function snapshotRunner(tx) {
  const source = path.dirname(fileURLToPath(import.meta.url)), dest = path.join(tx.dir, "runner"); fs.mkdirSync(dest);
  for (const name of ["updater.mjs", "update-runner.mjs", "update-transaction.mjs", "python-runtime.mjs", "release-files.mjs", "git-update.mjs"]) fs.copyFileSync(path.join(source, name), path.join(dest, name));
}
function finish(tx, ok, notes, extra = {}) {
  const result = { ok, from: tx.from, version: tx.target, installed: versionOf(tx.root), notes, at: new Date().toISOString(), transaction: tx.id, ...extra };
  try { atomicJson(resultFile(tx.root), result); }
  catch (e) { say("Итог сохранён в журнале транзакции; отдельный result.json не записан: " + e.message); }
  return result;
}
export async function installUpdate({ root, src, from, port = 3000, pid = 0, retry = false, checkout = "" }, overrides = {}) {
  const io = { ...defaults, ...overrides }; root = path.resolve(root); let tx, child;
  if (!Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) throw new Error("Некорректный порт"); port = Number(port);
  if (!checkout && fs.existsSync(path.join(root, ".git"))) throw new Error("Рабочая копия с git не обновляется установщиком");
  const release = await io.lease(root); let end;
  try {
    end = heartbeat(root); await quietServer(Number(pid), port, io);
    tx = createTransaction(root, src, from, retry, snapshotRunner, checkout); io.point("created", tx);
    if (tx.nodeChanged) await io.command("npm", ["ci", "--no-audit", "--no-fund"], { cwd: tx.src, env: runtimeEnvironment(root, process.env, "") });
    if (tx.pythonChanged) {
      tx.pythonDirectory = `.cache/python-packages/${crypto.randomUUID()}`;
      const directory = path.join(root, tx.pythonDirectory); fs.mkdirSync(directory, { recursive: true }); saveTransaction(tx);
      await io.command(process.env.PYTHON || "python", ["-m", "pip", "install", "--ignore-installed", "--target", directory, "--disable-pip-version-check", "--timeout", "120", "--retries", "5", "-q", "-r", path.join(tx.src, "requirements.txt")], { cwd: tx.src, env: runtimeEnvironment(root, process.env, ""), timeout: 30 * 60000 });
      await io.command(process.env.PYTHON || "python", ["-c", "import edge_tts, numpy, scipy, cv2, rembg, onnxruntime, PIL, faster_whisper, ctranslate2"], { cwd: tx.src, env: runtimeEnvironment(root, process.env, tx.pythonDirectory), timeout: 60000 });
    }
    backupTransaction(tx); io.point("backed-up", tx);
    await quietServer(0, port, io);
    applyTransaction(tx, io.point);
    const token = crypto.randomUUID(); child = io.startServer(root, port, token);
    tx.newServerPid = child.pid; tx.instance = token; tx.port = port; saveTransaction(tx);
    await io.health(child, root, port, tx.target, token);
    rememberLauncher(root, port, child, token);
    tx.status = "committed"; saveTransaction(tx); child.unref?.(); io.point("committed", tx);
    return finish(tx, true, []);
  } catch (e) {
    // Запись state.json — точка завершения. Сбой короткого указателя/итога уже не отменяет проверенную версию.
    const saved = readActive(root);
    if (tx && saved?.id === tx.id && saved.status === "committed") { child?.unref?.(); return updateResult(root); }
    if (tx && saved?.id === tx.id) tx = loadTransaction(root);
    const notes = ["Обновление не завершено: " + e.message];
    if (!tx) {
      if (pid && !io.alive(pid) && !(await io.portBusy(port))) {
        const token = crypto.randomUUID(), old = io.startServer(root, port, token);
        await io.health(old, root, port, from, "", true);
        rememberLauncher(root, port, old, token); old.unref?.();
      }
      atomicJson(resultFile(root), { ok: false, from, version: "", notes, at: new Date().toISOString() });
      throw e;
    }
    tx.error = e.message;
    let old;
    try {
      await io.stopChild(child); rollbackTransaction(tx, io.point);
      const token = crypto.randomUUID(); old = io.startServer(root, port, token); await io.health(old, root, port, from, "", true); rememberLauncher(root, port, old, token); old.unref?.();
      notes.push("Прежняя версия восстановлена. Обновление можно повторить.");
      return finish(tx, false, notes, { rolledBack: true, retryable: true });
    } catch (restore) {
      await io.stopChild(old);
      tx.status = "rollback_failed"; saveTransaction(tx);
      notes.push("Автоматическое восстановление не завершено: " + restore.message);
      return finish(tx, false, notes, { recoveryRequired: true });
    }
  } finally {
    let keep = true;
    try { const active = readActive(root); keep = !!active && !TERMINAL.has(active.status); }
    finally { try { end?.(keep); } finally { await release(); } }
  }
}
export async function recoverUpdate({ root, port = 3000, pid = 0, start = true }, overrides = {}) {
  const io = { ...defaults, ...overrides }; root = path.resolve(root);
  if (!Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) throw new Error("Некорректный порт");
  const active = readActive(root);
  if (!active || TERMINAL.has(active.status)) return null;
  const release = await io.lease(root); let end, tx, child;
  try {
    const latest = readActive(root); if (!latest || TERMINAL.has(latest.status)) return null;
    await quietServer(Number(pid), Number(port), io);
    tx = loadTransaction(root); end = heartbeat(root);
    rollbackTransaction(tx, io.point);
    if (start) { const token = crypto.randomUUID(); child = io.startServer(root, Number(port), token); await io.health(child, root, Number(port), tx.from, "", true); rememberLauncher(root, Number(port), child, token); child.unref?.(); }
    return finish(tx, false, ["Прерванное обновление отменено, прежняя версия восстановлена. Можно повторить обновление."], { rolledBack: true, retryable: true });
  } catch (e) { await io.stopChild(child); if (tx) { tx.status = "rollback_failed"; saveTransaction(tx); } throw e; }
  finally { try { end?.(tx && !TERMINAL.has(tx.status)); } finally { await release(); } }
}
export async function runCli() {
  const arg = (name) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : ""; };
  const options = { root: arg("dest"), src: arg("src"), checkout: arg("checkout"), pid: Number(arg("pid")), port: Number(arg("port") || 3000), from: arg("from"), retry: process.argv.includes("--retry"), start: !process.argv.includes("--no-start") };
  try {
    if (!options.root) throw new Error("Не указана папка программы");
    const result = process.argv.includes("--recover") ? await recoverUpdate(options) : await installUpdate(options);
    if (result?.recoveryRequired) process.exitCode = 1;
  } catch (e) { say("ОШИБКА: " + (e.stack || e.message)); process.exitCode = 1; }
}
