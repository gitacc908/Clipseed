// Один кусок кадров на пульте: Chrome (puppeteer-core) рисует страницу из build.js, снимки JPEG идут в ffmpeg (x264).
// Отдельный процесс на кусок, как кусок `remotion render` (server/pipeline/frames.js).
//   node server/pult/render-part.mjs <папка страницы> <out.mp4> <первый кадр> <последний кадр>
//   окружение: PULT_CHROME_PATH — Chrome, PULT_TIMEOUT — сколько ждать кадр (мс), PULT_VCACHE — кэш кадров видео, X264_PRESET
// stdout: метки кадров ([SFX], [SHOT], [TEXTFIT]…) — строки console.warn страницы, прогресс «Рендер k/n».
// Ошибка — в stderr и код 1: «Ошибка на кадре N: …» со строками Scene.tsx (по sourcemap) или «Timeout (…ms) exceeded …
// delayRender() handles: …» — тот же текст, что у Remotion (на него настроен повтор сборки, server/writer.js).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SourceMap } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC_DIR = path.resolve(process.env.PULT_PUBLIC_DIR || path.join(ROOT, "public"));
const STOCK_FILES = path.join(ROOT, ".cache/stock/files");
const CHUNK = 4; // секунд видео в одном куске нарезки
const TIMEOUT = Number(process.env.PULT_TIMEOUT) || 600000;

const [pageDir, out, a, b] = process.argv.slice(2);
const first = Number(a), last = Number(b);
const props = JSON.parse(fs.readFileSync(path.join(pageDir, "props.js"), "utf8").match(/__PULT_PROPS=(.*?);window/s)[1]);
const { fps, width, height } = props;
const VCACHE = process.env.PULT_VCACHE || path.join(pageDir, "vframes");

// ---------- ошибки: позиции в app.js → строки исходников ----------
let smap = null;
const mapStack = (stack) => {
  try { smap ??= new SourceMap(JSON.parse(fs.readFileSync(path.join(pageDir, "app.js.map"), "utf8"))); } catch { return stack; }
  const lines = [], seen = new Set();
  for (const line of String(stack).split("\n")) {
    const m = line.match(/^(\s*at\s+)?(.*?)\(?https?:\/\/[^)\s]*?\/app\.js:(\d+):(\d+)\)?\s*$/);
    if (!m) { lines.push(line); continue; }
    const e = smap.findEntry(Number(m[3]) - 1, Number(m[4]) - 1);
    if (!e?.originalSource) { lines.push(line); continue; }
    const file = path.relative(ROOT, path.resolve(pageDir, e.originalSource)).replaceAll("\\", "/");
    if (file.includes("node_modules")) continue; // кишки React — не нужны
    const name = (e.name || m[2] || "").trim();
    const at = `${file}:${e.originalLine}:${e.originalColumn}`;
    if (seen.has(at)) continue; // React повторяет отрисовку после ошибки — та же строка дважды
    seen.add(at);
    lines.push(`    at ${name ? name + " " : ""}(${file}:${e.originalLine + 1}:${e.originalColumn + 1})`);
    if (file.startsWith("agent-workspace/") || (process.env.PULT_SCENE_PATH && path.resolve(ROOT, file) === path.resolve(process.env.PULT_SCENE_PATH))) {
      try {
        const src = fs.readFileSync(path.join(ROOT, file), "utf8").split("\n");
        for (let i = Math.max(0, e.originalLine - 1); i <= Math.min(src.length - 1, e.originalLine + 1); i++)
          lines.push(`    ${i === e.originalLine ? ">" : " "} ${String(i + 1).padStart(4)} | ${src[i].slice(0, 160)}`);
      } catch {}
    }
  }
  return lines.slice(0, 24).join("\n");
};
const fail = (msg) => {
  process.stderr.write(msg + "\n");
  process.exit(1);
};

// ---------- кадры видео: ffmpeg режет исходник кусками по 4 с в JPEG, кадр floor(t × fps исходника) ----------
const srcFps = new Map();
const localPath = (src) => {
  // A job's own clip (staticFile → "public/…") is read from the job's public folder.
  if (/^public\//.test(String(src))) {
    const f = path.resolve(PUBLIC_DIR, "." + String(src).slice(6).split(/[?#]/)[0]);
    const rel = path.relative(PUBLIC_DIR, f);
    if (rel && !rel.startsWith("..") && !path.isAbsolute(rel) && fs.existsSync(f)) return f;
  }
  const m = String(src).match(/\/stock\/file\/([^?#]+)/);
  const f = m && path.join(STOCK_FILES, path.basename(decodeURIComponent(m[1])));
  return f && fs.existsSync(f) ? f : src; // свой файл — с диска, иначе ffmpeg читает по ссылке
};
const probeFps = (file) => {
  if (!srcFps.has(file)) {
    const r = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "csv=p=0", file], { encoding: "utf8", windowsHide: true }).trim();
    const [n, d] = r.split("/").map(Number);
    srcFps.set(file, d ? n / d : n || 30);
  }
  return srcFps.get(file);
};
const chunks = new Map(); // ключ → Promise папки с кадрами
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cutChunk = (file, c) => {
  const key = crypto.createHash("sha1").update(`${file}|${c}`).digest("hex").slice(0, 16);
  if (!chunks.has(key)) chunks.set(key, (async () => {
    const dir = path.join(VCACHE, key), done = path.join(dir, "done");
    if (fs.existsSync(done)) return dir;
    fs.mkdirSync(VCACHE, { recursive: true });
    let mine = false;
    try { fs.mkdirSync(dir); mine = true; } catch {}
    if (!mine) { // режет другой кусок рендера — ждём
      for (let i = 0; i < 1200 && !fs.existsSync(done); i++) await sleep(100);
      return dir;
    }
    await new Promise((res, rej) => {
      const p = spawn("ffmpeg", ["-v", "error", "-ss", String(c), "-i", file, "-t", String(CHUNK), "-an", "-fps_mode", "passthrough", "-q:v", "2", "-start_number", "0", path.join(dir, "%04d.jpg")], { windowsHide: true });
      let err = ""; p.stderr.on("data", (d) => (err += d));
      p.on("close", (code) => (code ? rej(new Error("ffmpeg: " + err.slice(-500))) : res()));
    });
    fs.writeFileSync(done, "");
    return dir;
  })());
  return chunks.get(key);
};
const videoFrame = async (src, t) => {
  const file = localPath(src), f = probeFps(file);
  const c = Math.max(0, Math.floor(t / CHUNK) * CHUNK);
  const dir = await cutChunk(file, c);
  const n = fs.readdirSync(dir).filter((x) => x.endsWith(".jpg")).length;
  if (!n) return null;
  const k = Math.min(n - 1, Math.max(0, Math.floor((t - c) * f + 1e-3)));
  return path.join(dir, String(k).padStart(4, "0") + ".jpg");
};

// ---------- раздача страницы: её папка, /public — материалы задачи, /vframe — кадры видео ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".map": "application/json", ".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json" };
const send = (res, f) => {
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
};
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  try {
    if (u.pathname === "/vframe") {
      const f = await videoFrame(u.searchParams.get("src"), Number(u.searchParams.get("t")));
      if (!f) { res.writeHead(404); return res.end(); }
      return send(res, f);
    }
    const p = decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname);
    const isPublic = p.startsWith("/public/");
    const base = isPublic ? PUBLIC_DIR : path.resolve(pageDir);
    const f = path.resolve(base, "." + (isPublic ? p.slice(7) : p));
    const relative = path.relative(base, f);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    send(res, f);
  } catch (e) {
    console.log("⚠ пульт:", e.message);
    res.writeHead(500); res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

// ---------- рендер ----------
const t0 = Date.now();
const browser = await puppeteer.launch({
  executablePath: process.env.PULT_CHROME_PATH, headless: "shell",
  // кадр ждёт сервер до TIMEOUT («Хроника» — подбор стоков до 30 мин); свой предел puppeteer на вызов (180 с)
  // обрывал бы ожидание раньше — первый кадр «Хроники» падал, пока стоки ещё искались
  protocolTimeout: TIMEOUT + 60000,
  // как у Remotion: GL через ANGLE, без хинтинга шрифтов, sRGB; без засыпания фоновой вкладки
  args: ["--use-gl=angle", "--font-render-hinting=none", "--force-color-profile=srgb", "--hide-scrollbars", "--mute-audio",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--force-gpu-mem-available-mb=4096", "--no-first-run", "--no-default-browser-check", "--disable-extensions"],
  defaultViewport: { width, height, deviceScaleFactor: 1 },
});
const quit = async (msg) => { await browser.close().catch(() => {}); fail(msg); };
const page = await browser.newPage();
let pageError = null;
const netErrors = new Map(); // адрес → net::ERR_… (для текста ошибки картинки)
page.on("console", (m) => { const t = m.type(); if (t === "warn" || t === "warning" || t === "error") console.log(m.text()); });
page.on("pageerror", (e) => (pageError ??= e));
page.on("requestfailed", (r) => netErrors.set(r.url(), r.failure()?.errorText ?? "net::ERR_FAILED"));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load", timeout: 120000 }).catch((e) => quit(`Страница пульта не открылась: ${e.message}`));
const cdp = await page.createCDPSession();
if (pageError) await quit(`Ошибка при загрузке сцены: ${pageError.message}\n${mapStack(pageError.stack)}`);

const enc = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps), out], { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
let encErr = ""; enc.stderr.on("data", (d) => (encErr += d));
const encDone = new Promise((res, rej) => enc.on("close", (c) => (c ? rej(new Error("ffmpeg: " + encErr.slice(-800))) : res())));

const seek = async (fr) => {
  let timer;
  const timeout = new Promise((_, rej) => (timer = setTimeout(() => rej(Object.assign(new Error("timeout"), { timeout: true })), TIMEOUT)));
  try {
    await Promise.race([page.evaluate((f) => window.__pult.seek(f), fr), timeout]);
  } catch (e) {
    if (e.timeout) {
      const labels = await page.evaluate(() => window.__pult.pending()).catch(() => []);
      await quit(`Timeout (${TIMEOUT}ms) exceeded rendering the component at frame ${fr}. delayRender() handles: ${labels.join(", ") || "(нет — ждали картинки или шрифты)"}`);
    }
    const err = pageError ?? e;
    const [head, pageStack] = String(err.message ?? err).replace(/^Evaluation failed: /, "").split("\n__STACK__\n");
    let msg = head.split("\n")[0];
    const img = msg.match(/Error loading image with src: (\S+)/);
    if (img) { const why = [...netErrors].find(([u]) => u === new URL(img[1], `http://127.0.0.1:${port}/`).href)?.[1]; if (why) msg += ` (${why})`; }
    await quit(`Ошибка на кадре ${fr}: ${msg}\n${mapStack((pageStack ?? err.stack ?? "").split("\n").slice(1).join("\n"))}`);
  } finally {
    clearTimeout(timer);
  }
  if (pageError) await quit(`Ошибка на кадре ${fr}: ${pageError.message}\n${mapStack(pageError.stack)}`);
};

const n = last - first + 1;
let nextPreviewAt = 0;
let previewFile = process.env.PULT_PREVIEW_FILE;
for (let fr = first; fr <= last; fr++) {
  await seek(fr);
  // clip + captureBeyondViewport, как у Remotion: Chrome растеризует страницу заново под снимок — иначе элемент, который
  // только что анимировался, остаётся в слое композитора и встаёт со сдвигом до 1 px (кадр зависел бы от предыдущих)
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "jpeg", quality: 80, optimizeForSpeed: true, fromSurface: true,
    clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true,
  });
  const jpeg = Buffer.from(data, "base64");
  if (previewFile && Date.now() >= nextPreviewAt) {
    try {
      await fs.promises.writeFile(previewFile + ".tmp", jpeg);
      await fs.promises.rename(previewFile + ".tmp", previewFile);
      console.log(`[PREVIEW] ${fr}`);
    } catch {
      previewFile = null;
    }
    nextPreviewAt = Date.now() + 1000;
  }
  if (!enc.stdin.write(jpeg)) await new Promise((r) => enc.stdin.once("drain", r));
  const k = fr - first + 1;
  if (k % 10 === 0 || k === n) console.log(`Рендер ${k}/${n}`);
}
enc.stdin.end();
await encDone.catch((e) => quit(e.message));
await browser.close();
server.close();
console.log(`Кусок ${first}–${last}: ${n} кадров за ${((Date.now() - t0) / 1000).toFixed(1)} с`);
