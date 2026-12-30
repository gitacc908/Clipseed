// Draws single Ink Stage pictures in the background browser, so a film can be looked at before it is rendered.
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
import { build } from "esbuild"; import puppeteer from "puppeteer-core";
import { ROOT } from "./config.js"; import { ensureChrome } from "./pult/chrome.js"; import { throwIfStopped } from "./operation.js";
const bundle = async () => (await build({ entryPoints: [path.join(ROOT, "src/inkstage/page.js")], bundle: true, write: false, format: "iife", target: "chrome120", logLevel: "silent", absWorkingDir: ROOT })).outputFiles[0].text;
const font = () => "data:font/ttf;base64," + fs.readFileSync(path.join(ROOT, "public/fonts/PatrickHandSC.ttf")).toString("base64");
export async function openInkPage({ workers = 4, task } = {}) {
  const code = await bundle(), url = font(), errors = [], browser = await puppeteer.launch({ executablePath: await ensureChrome(), headless: "shell", args: ["--no-sandbox", "--disable-gpu"] });
  const open = async () => { const p = await browser.newPage(); p.on("pageerror", (e) => errors.push(e.message)); await p.evaluate((f) => { window.FONT = f; }, url); await p.addScriptTag({ content: code }); await p.evaluate(() => window.ready); return p; };
  const pages = await Promise.all(Array.from({ length: workers }, open)).catch(async (e) => { await browser.close(); throw e; });
  /** jobs: {film, frame}. Pictures come back in the same order, as JPEG data. */
  const stills = async (jobs, width = 960) => { const out = new Array(jobs.length); let next = 0; await Promise.all(pages.map(async (p) => { let film; while (next < jobs.length) { throwIfStopped(task); const i = next++, j = jobs[i]; if (j.film !== film) { film = j.film; await p.evaluate((d) => void window.setup(d), film); } out[i] = Buffer.from(await p.evaluate((f, w) => window.frame(f, w), j.frame, width), "base64"); } })); return out; };
  return { stills, errors, close: () => browser.close() };
}
/** Many pictures on one sheet, each with its label, for a review by eye. */
export async function contactSheet(cells, cols, file, width = 480) {
  const dir = fs.mkdtempSync(path.join(path.dirname(file), ".sheet-")), h = Math.round(width * 9 / 16 / 2) * 2, ttf = path.join(ROOT, "public/fonts/DMSans.ttf");
  try {
    cells.forEach((c, i) => fs.writeFileSync(path.join(dir, `${i}.jpg`), c.data)); const inputs = cells.flatMap((_, i) => ["-i", path.join(dir, `${i}.jpg`)]), clean = (s) => String(s ?? "").replace(/[^\p{L}\p{N} .#_-]/gu, ""), labels = cells.map((c, i) => `[${i}]scale=${width}:${h}${c.label ? `,drawtext=fontfile=${ttf}:text='${clean(c.label)}':x=8:y=6:fontsize=${Math.round(width / 22)}:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=5` : ""}[v${i}]`), layout = cells.map((_, i) => `${(i % cols) * width}_${Math.floor(i / cols) * h}`).join("|");
    const graph = cells.length === 1 ? labels[0].replace("[v0]", "[o]") : `${labels.join(";")};${cells.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${cells.length}:layout=${layout}:fill=black[o]`;
    await new Promise((ok, no) => { let err = ""; const k = spawn("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph, "-map", "[o]", "-frames:v", "1", "-q:v", "3", file]); k.stderr.on("data", (d) => (err += d)); k.on("error", no); k.on("close", (c) => (c ? no(Error("Contact sheet: " + err.slice(-300))) : ok())); });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
