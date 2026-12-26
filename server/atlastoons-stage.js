// Runs Atlas Toons scene code in a Chrome page of its own, with no network, before anything is narrated or rendered:
// errors, covered faces and still pictures come back as plain sentences, and frames come back as pictures to review.
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { ROOT } from "./config.js";
import { ensureChrome } from "./pult/chrome.js";
import { readDrawing } from "./kutzergast-stage.js";

/** Syntax and rule problems of a piece of scene code, found without running it. */
export function readScene(code, rules) {
  const problems = readDrawing(code, rules);
  if (typeof code !== "string") return problems;
  // Words belong to the plan's labels: they are checked against the narration there, and translated with it.
  for (const m of code.matchAll(/\blabel\s*\(\s*[^,()]+(?:\([^()]*\))?\s*,\s*(["'`])((?:(?!\1).)*\p{L}{2}(?:(?!\1).)*)\1/gu)) problems.push(`Words on a sign come from the plan's labels. Pass L.<label> in place of "${m[2].slice(0, 40)}".`);
  return problems.slice(0, 12);
}

let bundled;
const bundle = () => (bundled ??= build({ entryPoints: [path.join(ROOT, "src/atlastoons/stage.ts")], bundle: true, write: false, format: "iife", target: "chrome120", absWorkingDir: ROOT, logLevel: "silent" })
  .then((out) => out.outputFiles[0].text).catch((e) => { bundled = undefined; throw e; }));

/** A page that builds and films scenes. Calls run one at a time; code that never ends costs its own call and a new page. */
export async function openStage({ timeoutMs = 120000 } = {}) {
  const executablePath = await ensureChrome(), script = await bundle();
  const fonts = [["Archivo Black", "ArchivoBlack.ttf", "400"], ["Inter Atlas", "Inter.ttf", "900"]].map(([name, file, weight]) => [name, fs.readFileSync(path.join(ROOT, "public", "fonts", file)).toString("base64"), weight]);
  let browser, page, queue = Promise.resolve();
  const start = async () => {
    // A machine without a graphics card falls back to Chrome's software renderer.
    browser = await puppeteer.launch({ executablePath, headless: "shell", protocolTimeout: timeoutMs, args: ["--use-gl=angle", "--enable-unsafe-swiftshader", "--mute-audio"] });
    page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setContent('<!doctype html><canvas id="movie" width="540" height="960"></canvas>');
    await page.evaluate(async (list) => {
      for (const [name, data, weight] of list) document.fonts.add(await new FontFace(name, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight }).load());
    }, fonts);
    await page.addScriptTag({ content: script });
  };
  const stop = async () => { const b = browser; browser = page = null; if (b) { b.process()?.kill("SIGKILL"); await b.close().catch(() => {}); } };
  const call = (name, ...args) => (queue = queue.catch(() => {}).then(async () => {
    if (!page) await start();
    try { return await page.evaluate((n, a) => window.atlas[n](...a), name, args); }
    catch (e) {
      if (/timed out|Target closed|Session closed|detached/i.test(e.message)) { await stop(); throw Error(`The scene did not finish within ${timeoutMs / 1000} seconds. Remove the loop that never ends or build far less.`); }
      throw Error(String(e.message).split("\n")[0]);
    }
  }));
  return {
    /** { problems: [sentence…], ms } for scene i of the board. */
    inspect: (shots, segments, i) => call("inspect", shots, segments, i),
    /** Saves scene i at `times` (seconds since it began; by default three per view), or the film at `times` when i is null. */
    sheet: async (file, shots, segments, i, times = null, columns = 6) => {
      const url = await call("sheet", shots, segments, i, times, columns);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      return file;
    },
    close: () => queue.catch(() => {}).then(stop),
  };
}
