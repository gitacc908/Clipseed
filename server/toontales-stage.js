// Draws Toon Tales on the graphics card: a small local server hands work to browser pages (src/toontales/worker.js) and
// collects sheets, checks and video pieces. In WSL the pages run in Windows Chrome, where the card is; elsewhere in Studio's own.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { build } from "esbuild";
import { ROOT } from "./config.js";
import { ensureChrome } from "./pult/chrome.js";
import { throwIfStopped } from "./operation.js";

const WINDOWS_CHROME = ["/mnt/c/Program Files/Google/Chrome/Application/chrome.exe", "/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe"];
const WORKERS = Math.max(1, Number(process.env.TOON_WORKERS) || 3);
const windowsTemp = () => { const base = "/mnt/c/Users"; try { for (const u of fs.readdirSync(base)) { const p = path.join(base, u, "AppData/Local/Temp"); try { fs.accessSync(p, fs.constants.W_OK); return [p, `C:\\Users\\${u}\\AppData\\Local\\Temp`]; } catch { /* another account */ } } } catch { /* not Windows */ } return null; };
/** The drawing page. Its text is part of every kept piece's name, so a change of the engine draws films again. */
export const toonPage = async () => (await build({ entryPoints: [path.join(ROOT, "src/toontales/worker.js")], bundle: true, write: false, format: "iife", target: "chrome120", logLevel: "silent", absWorkingDir: ROOT })).outputFiles[0].text;

/** Opens the drawing room. Close it when done. */
export async function openToonStage({ workers = WORKERS, task } = {}) {
  const script = await toonPage(), films = new Map(), jobs = new Map(), queue = [], kids = [], folders = []; let next = 0, closed = false, seen = Date.now(), noise = "";
  const token = crypto.randomBytes(9).toString("hex");
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"); if (!u.pathname.startsWith("/" + token) && !(q.headers.referer ?? "").includes("/" + token)) { r.statusCode = 404; return r.end(); } const p = u.pathname.replace("/" + token, "") || "/"; seen = Date.now();
    if (p.startsWith("/fonts/")) { const f = path.join(ROOT, "public/fonts", path.basename(p)); return fs.existsSync(f) ? fs.createReadStream(f).pipe(r) : r.writeHead(404).end(); }
    if (p === "/worker.js") { r.setHeader("content-type", "text/javascript; charset=utf-8"); return r.end(script); } if (p === "/film") return r.end(films.get(u.searchParams.get("id")) ?? "null");
    if (q.method === "GET") { r.setHeader("content-type", "text/html; charset=utf-8"); return r.end(`<!doctype html><script src="/${token}/worker.js"></script>`); }
    const b = []; q.on("data", (d) => b.push(d)); q.on("end", () => { const body = Buffer.concat(b), j = jobs.get(Number(u.searchParams.get("id"))); if (p === "/job") return r.end(JSON.stringify(closed ? { stop: true } : queue.length ? queue.shift() : { idle: true })); r.end(); if (!j) return; if (p === "/tick") return j.tick?.(Number(u.searchParams.get("n"))); jobs.delete(j.id); if (p === "/done") j.ok(body); else j.no(Error(body.toString().split("\n").slice(0, 3).join(" ").slice(0, 600))); });
  });
  await new Promise((ok, no) => server.once("error", no).listen(0, "0.0.0.0", ok)); const port = server.address().port;
  const win = WINDOWS_CHROME.find((f) => fs.existsSync(f)), temp = win && windowsTemp(), exe = win && temp ? win : await ensureChrome();
  const start = (i) => { const name = `clipseed-toon-${port}-${i}-${Date.now() % 1e5}`, dir = win && temp ? `${temp[1]}\\${name}` : path.join(os.tmpdir(), name); folders.push(win && temp ? path.join(temp[0], name) : dir); const k = spawn(exe, ["--headless=new", `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--mute-audio", "--force-high-performance-gpu", ...(win ? ["--disable-gpu-sandbox"] : ["--use-angle=default", "--enable-unsafe-swiftshader", "--no-sandbox"]), `http://localhost:${port}/${token}/`], { stdio: ["ignore", "ignore", "pipe"] }); k.stderr.on("data", (d) => (noise = (noise + d).slice(-1500))); k.on("exit", () => { const at = kids.indexOf(k); if (at >= 0) kids.splice(at, 1); if (!closed && jobs.size && !kids.length) for (const j of jobs.values()) { j.no(Error("The drawing browser closed: " + noise.slice(-300))); jobs.delete(j.id); } }); kids.push(k); };
  // Work lost to the graphics card (a dropped context, an encoder that would not start) is given out again, up to three times.
  const ask = async (job, o) => { for (let n = 1; ; n++) try { return await once(job, o); } catch (e) { if (n >= 3 || !/GPU|encod|browser closed/i.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 900)); } };
  const once = (job, { limit = 900, tick } = {}) => new Promise((ok, no) => {
    throwIfStopped(task); const id = ++next; let timer; const end = (f) => (v) => { clearInterval(timer); f(v); }; jobs.set(id, { id, ok: end(ok), no: end(no), tick }); queue.push({ ...job, id }); while (kids.length < Math.min(workers, jobs.size)) start(kids.length); const t0 = Date.now();
    timer = setInterval(() => { try { throwIfStopped(task); } catch (e) { jobs.delete(id); return end(no)(e); } if (Date.now() - t0 > limit * 1000) { jobs.delete(id); end(no)(Error(`Drawing did not finish in ${limit} seconds.`)); } }, 700);
  });
  const film = (data) => { const s = JSON.stringify(data), id = crypto.createHash("sha1").update(s).digest("hex").slice(0, 16); films.set(id, s); return id; };
  const save = async (file, job, o) => { const b = await ask(job, o); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); return file; };
  return {
    gpu: !!(win && temp), workers,
    /** Problems, sounds, cuts and cameras. only: shot numbers. */
    inspect: async (data, only, W = 1280) => JSON.parse((await ask({ type: "inspect", film: film(data), W, only })).toString()),
    /** Spots, surfaces and doors of every set of a film. */
    map: async (film) => JSON.parse((await ask({ type: "map", data: film }, { limit: 120 })).toString()),
    sheet: (file, data, at, cols = 4, tile = 480) => save(file, { type: "sheet", film: film(data), W: 1280, at, cols, tile }),
    gallery: (file, data, what, which) => save(file, { type: "gallery", W: 1920, data, what, which }, { limit: 240 }),
    video: (file, data, from, to, tick) => save(file, { type: "video", film: film(data), W: 1920, from, to }, { limit: 7200, tick }),
    close: async () => { closed = true; await new Promise((r) => setTimeout(r, 250)); for (const k of kids) k.kill(); server.close(); server.closeAllConnections?.(); await new Promise((r) => setTimeout(r, 300)); for (const f of folders) try { fs.rmSync(f, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch { /* Windows may still hold it */ } },
  };
}
