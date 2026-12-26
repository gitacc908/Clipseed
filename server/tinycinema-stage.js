// Runs Tiny Cinema scene code in a Chrome page of its own, with no network, before anything is narrated or rendered:
// what breaks the director skill's rules comes back as plain sentences, and frames come back as pictures to review.
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { ROOT } from "./config.js";
import { ensureChrome } from "./pult/chrome.js";
import { readDrawing } from "./kutzergast-stage.js";

// Ordinary words in a 3D scene (a part's parent, a cup's top). In the closed page they lead nowhere.
const PLAIN = /: "(?:parent|top|frames)" is not available to a drawing\.$/;
/** Syntax and rule problems of one piece of scene code, found without running it. */
export function readScene(code, rules) {
  const problems = readDrawing(code, rules).filter((p) => !PLAIN.test(p));
  if (typeof code === "string" && /\bimport\s*\(|TextureLoader|FileLoader|ImageLoader|https?:/.test(code)) problems.push("Nothing can be loaded: build everything from geometry, D.mat and D.texture.");
  return problems;
}

let bundled;
const bundle = () => (bundled ??= build({ entryPoints: [path.join(ROOT, "src/tinycinema/stage.ts")], bundle: true, write: false, format: "iife", target: "chrome120", absWorkingDir: ROOT, logLevel: "silent" })
  .then((out) => out.outputFiles[0].text).catch((e) => { bundled = undefined; throw e; }));

/** A page that builds sets. Calls run one at a time; a scene that never ends costs its own call and a new page. */
export async function openSet({ timeoutMs = 180000 } = {}) {
  const executablePath = await ensureChrome(), script = await bundle();
  const font = fs.readFileSync(path.join(ROOT, "public", "fonts", "Inter.ttf")).toString("base64");
  let browser, page, queue = Promise.resolve();
  const start = async () => {
    browser = await puppeteer.launch({ executablePath, headless: "shell", protocolTimeout: timeoutMs, args: ["--use-gl=angle", "--mute-audio", "--force-color-profile=srgb", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
    page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setContent("<!doctype html><body></body>");
    await page.evaluate(async (data) => {
      document.fonts.add(await new FontFace("Inter", Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight: "100 900" }).load());
    }, font);
    await page.addScriptTag({ content: script });
  };
  const stop = async () => { const b = browser; browser = page = null; if (b) { b.process()?.kill("SIGKILL"); await b.close().catch(() => {}); } };
  const call = (name, ...args) => (queue = queue.catch(() => {}).then(async () => {
    if (!page) await start();
    try { return await page.evaluate((n, a) => window.cinema[n](...a), name, args); }
    catch (e) {
      if (/timed out|Target closed|Session closed|detached/i.test(e.message)) { await stop(); throw Error(`The scene did not finish within ${timeoutMs / 1000} seconds. Build far fewer parts.`); }
      throw Error(String(e.message).split("\n")[0]);
    }
  }));
  return {
    /** { problems: [sentence…], ms } for scene i of the board. */
    inspect: (shots, segments, i) => call("inspect", shots, segments, i),
    /** Saves scene i at `times` (seconds since it began), or the whole film at `times` when i is null. */
    sheet: async (file, shots, segments, i, times, columns = 5) => {
      const url = await call("sheet", shots, segments, i, times, columns);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      return file;
    },
    close: () => queue.catch(() => {}).then(stop),
  };
}
