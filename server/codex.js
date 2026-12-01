// Use the installed Codex CLI and its own login store. The studio never reads tokens.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { imagesIn } from "./gemini.js";
import { throwIfStopped } from "./operation.js";

const codexBin = () => process.env.STUDIO_CODEX_BIN || "codex";
const TIMEOUT = 20 * 60 * 1000;

export async function codexStatus() {
  return new Promise((resolve) => {
    const child = spawn(codexBin(), ["login", "status"], { windowsHide: true });
    let output = "", settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      child.kill();
      done({ installed: true, ok: false, error: "Codex не ответил при проверке входа" });
    }, 8000);
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { output = (output + data).slice(-8000); });
    child.on("error", () => done({ installed: false, ok: false, error: "Codex CLI не найден" }));
    child.on("close", (code) => done({
      installed: true,
      ok: code === 0 && /^logged in\b/im.test(output),
      method: /using ChatGPT/i.test(output) ? "chatgpt" : /API key/i.test(output) ? "api_key" : "",
      ...((code !== 0 || !/^logged in\b/im.test(output)) ? { error: "Войдите в Codex: выполните codex login в терминале" } : {}),
    }));
  });
}

export async function askCodex({ system, user }, task = {}, { timeoutMs = TIMEOUT, imageReference, reviewImages, generateImage = Boolean(imageReference) } = {}) {
  task ??= {};
  throwIfStopped(task);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "motion-studio-codex-"));
  const outputFile = path.join(directory, "answer.txt");
  const images = imageReference ? [imageReference, ...(reviewImages ?? [])] : reviewImages ?? (generateImage ? [] : imagesIn(system + "\n" + user));
  const args = [
    "exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check",
    "--sandbox", "read-only", "--json", "--color", "never",
    "--output-last-message", outputFile,
    "-c", "project_doc_max_bytes=0", "-c", 'web_search="disabled"',
    "--disable", "apps", "--disable", "plugins", "--disable", "multi_agent",
    "--disable", "shell_tool", generateImage ? "--enable" : "--disable", "image_generation",
  ];
  if (process.env.STUDIO_CODEX_MODEL) args.push("--model", process.env.STUDIO_CODEX_MODEL);
  for (const file of images) args.push("--image", file);
  args.push("-");
  const prompt = generateImage ? user : `${system}\n\n${user}\n\n` +
    "Return only the requested scene/code or structured answer. Do not run tools, edit files, or create images. " +
    (images.length ? "The referenced contact sheets are attached as images: inspect those attachments instead of using a Read tool.\n" : "\n");

  return new Promise((resolve, reject) => {
    const child = spawn(codexBin(), args, { cwd: directory, windowsHide: true, detached: process.platform !== "win32" });
    let stderr = "", pending = "", failed = "", usage, completed = false, timedOut = false, cancelled = false, settled = false;
    let killTimer, threadId;
    const signal = (name) => {
      try {
        if (process.platform === "win32") child.kill(name);
        else process.kill(-child.pid, name);
      } catch { /* Process already stopped. */ }
    };
    const stop = () => {
      signal("SIGTERM");
      killTimer ??= setTimeout(() => signal("SIGKILL"), 2000);
    };
    const handle = { abort() { cancelled = true; stop(); } };
    task.child = handle;
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs || TIMEOUT);
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      if (task.child === handle) task.child = null;
      fs.rmSync(directory, { recursive: true, force: true });
      if (error) reject(error); else resolve(result);
    };
    const event = (line) => {
      let value;
      try { value = JSON.parse(line); } catch { return; }
      if (value.type === "thread.started" && /^[a-f0-9-]{36}$/.test(value.thread_id)) threadId = value.thread_id;
      if (value.type === "turn.completed") { completed = true; usage = value.usage; }
      if (value.type === "turn.failed") failed = value.error?.message || "Запрос Codex завершился ошибкой";
      if (value.type === "error") stderr = (stderr + "\n" + (value.message || value.error?.message || "")).slice(-8000);
    };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (data) => {
      pending += data;
      let end;
      while ((end = pending.indexOf("\n")) >= 0) {
        event(pending.slice(0, end));
        pending = pending.slice(end + 1);
      }
      if (pending.length > 8 * 1024 * 1024) { failed = "Слишком большой ответ Codex"; stop(); }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (data) => { stderr = (stderr + data).slice(-8000); });
    child.stdin.on("error", () => {}); // A rejected login may close stdin before the prompt is sent.
    child.on("error", (error) => finish(new Error(`Не удалось запустить Codex CLI: ${error.message}`)));
    child.on("close", (code) => {
      if (settled) return;
      if (pending.trim()) event(pending);
      try { throwIfStopped(task); } catch (error) { return finish(error); }
      if (timedOut) return finish(new Error("Codex не ответил за отведённое время"));
      if (cancelled) return finish(new Error("Отменено"));
      let text = "";
      try { text = fs.readFileSync(outputFile, "utf8").trim(); } catch {}
      if (code !== 0 || failed || !completed || !text) {
        const reason = (failed || stderr || `код ${code}, нет завершённого ответа`).trim().slice(-900);
        const hint = /401|unauthorized|authentication|not logged in|token.*invalid/i.test(reason)
          ? "Войдите в Codex заново: выполните codex login в терминале. " : "";
        return finish(new Error(`Codex: ${hint}${reason}`));
      }
      if (generateImage) {
        try {
          if (!threadId) throw new Error("Missing Codex generation session.");
          const folder = path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "generated_images", threadId);
          const files = fs.readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isFile() && /\.png$/i.test(entry.name));
          if (files.length !== 1) throw new Error("Expected one generated image.");
          return finish(null, { image: path.join(folder, files[0].name), text });
        } catch (error) { return finish(new Error("Codex image generation produced no usable sheet: " + error.message)); }
      }
      finish(null, { text, model: "Codex" + (process.env.STUDIO_CODEX_MODEL ? ` (${process.env.STUDIO_CODEX_MODEL})` : ""), turns: 1, usage, images: images.length });
    });
    child.stdin.end(prompt, "utf8");
  });
}
