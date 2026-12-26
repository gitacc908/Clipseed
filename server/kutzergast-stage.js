// Runs Deep Dive drawing code in a Chrome page of its own, with no network, before anything is narrated or rendered:
// errors, labels over faces, motion and speed come back as plain sentences, and frames come back as pictures to review.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { ROOT, GAP, LEAD, TAIL } from "./config.js";
import { ensureChrome } from "./pult/chrome.js";
import { HIDDEN } from "../shared/kutzergast.ts";

export const HOLD = 2.4; // seconds the last picture stays after the voice ends
const WORDS_A_SECOND = 2.55;

/** The narration's likely timing, for drawing and checking shots before the voice is recorded. */
export function estimateSegments(lines) {
  let clock = LEAD;
  return lines.map((text, i) => {
    const tokens = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? [...text.replace(/\s/g, "")] : text.split(/\s+/);
    const seconds = Math.max(1.6, tokens.length / (tokens.length && text.includes(" ") ? WORDS_A_SECOND : 4.6)), weight = tokens.map((w) => w.length + 2), total = weight.reduce((a, b) => a + b, 0);
    let at = clock;
    const words = tokens.map((w, k) => { const start = at; at += (seconds * weight[k]) / total; return { w, start: +start.toFixed(3), end: +at.toFixed(3) }; });
    const start = i ? clock : 0;
    clock += seconds + GAP;
    return { text, words, start: +start.toFixed(3), end: +(i === lines.length - 1 ? clock - GAP + Math.max(TAIL, HOLD) : clock).toFixed(3) };
  });
}

// The drawing gets the engine's functions and nothing else of the browser.
const BANNED = new Set(("eval Function constructor prototype __proto__ window document globalThis self top parent frames fetch XMLHttpRequest WebSocket EventSource Worker " +
  "SharedWorker importScripts localStorage sessionStorage indexedDB navigator location history setTimeout setInterval requestAnimationFrame performance Date crypto " +
  "Image ImageData OffscreenCanvas arguments canvas setTransform resetTransform reset").split(" "));
/** Syntax and rule problems of one piece of drawing code, found without running it. */
export function readDrawing(code, { limit = 16000, declares = [] } = {}) {
  if (typeof code !== "string" || !code.trim()) return ["Return the drawing code."];
  const problems = [], head = "function draw(t,s,u,d,at,L){\n";
  if (code.length > limit) problems.push(`The code is ${code.length} characters long; the limit is ${limit}. Move repeated shapes into loops or helper functions.`);
  if (code.includes("```")) problems.push("Leave out triple backticks.");
  const file = ts.createSourceFile("draw.js", head + code + "\n}", ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const line = (node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line;
  for (const e of file.parseDiagnostics.slice(0, 3)) {
    const { line: n } = file.getLineAndCharacterOfPosition(e.start);
    problems.push(`Syntax error on line ${n}: ${ts.flattenDiagnosticMessageText(e.messageText, " ")} (${file.text.split("\n")[n]?.trim().slice(0, 100)})`);
  }
  if (file.parseDiagnostics.length) return problems;
  if (file.statements.length !== 1) return ["The braces close the drawing function early. Return only its body."];
  // Studio's scene files count braces to catch cut-off code, strings and comments included.
  if (code.split("{").length !== code.split("}").length) problems.push("Unequal numbers of { and }, counting those inside strings and comments. Balance them.");
  const names = new Set(), own = new Set();
  // A drawing's own variable may be called top or parent; the browser's cannot be reached (HIDDEN).
  const collect = (node) => { if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) && ts.isIdentifier(node.name)) own.add(node.name.text); ts.forEachChild(node, collect); };
  collect(file);
  const local = (node) => HIDDEN.includes(node.text) && (own.has(node.text) || (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node));
  const visit = (node) => {
    if (ts.isIdentifier(node) && BANNED.has(node.text) && !local(node) && !(ts.isPropertyAssignment(node.parent) && node.parent.name === node)) problems.push(`Line ${line(node)}: "${node.text}" is not available to a drawing.`);
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(file) === "Math" && node.name.text === "random") problems.push(`Line ${line(node)}: use rnd(seed) in place of Math.random().`);
    if (ts.isWhileStatement(node) || ts.isDoStatement(node) || (ts.isForStatement(node) && !node.condition)) problems.push(`Line ${line(node)}: use a counted for loop.`);
    if (ts.isAwaitExpression(node) || ts.isImportDeclaration(node) || node.kind === ts.SyntaxKind.ImportKeyword || node.kind === ts.SyntaxKind.AsyncKeyword) problems.push(`Line ${line(node)}: a drawing is synchronous and imports nothing.`);
    const words = ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.arguments[{ text: 0, badge: 2, tag: 5 }[node.expression.text] ?? -1];
    if (words && ts.isStringLiteralLike(words) && /\p{L}{2}/u.test(words.text)) problems.push(`Line ${line(node)}: words on screen come from the plan's labels. Use L.<label> in place of "${words.text.slice(0, 40)}", or draw no words.`);
    if (ts.isFunctionDeclaration(node) && node.name) names.add(node.name.text);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) names.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  for (const name of declares) if (!names.has(name)) problems.push(`Declare the function ${name}, as planned.`);
  return [...new Set(problems)].slice(0, 12);
}

let bundled;
const bundle = () => (bundled ??= build({ entryPoints: [path.join(ROOT, "src/kutzergast/stage.ts")], bundle: true, write: false, format: "iife", target: "chrome120", absWorkingDir: ROOT, logLevel: "silent" })
  .then((out) => out.outputFiles[0].text).catch((e) => { bundled = undefined; throw e; }));

/** A page that draws. Calls run one at a time; a drawing that never ends costs its own call and a new page. */
export async function openStage({ timeoutMs = 120000 } = {}) {
  const executablePath = await ensureChrome(), script = await bundle();
  const font = fs.readFileSync(path.join(ROOT, "public", "fonts", "Nunito.ttf")).toString("base64");
  let browser, page, queue = Promise.resolve();
  const start = async () => {
    browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: timeoutMs, args: ["--disable-gpu", "--mute-audio"] });
    page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setContent('<!doctype html><canvas id="movie" width="1920" height="1080"></canvas>');
    await page.evaluate(async (data) => {
      const face = await new FontFace("Nunito", Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight: "200 1000" }).load();
      document.fonts.add(face);
    }, font);
    await page.addScriptTag({ content: script });
  };
  const stop = async () => { const b = browser; browser = page = null; if (b) { b.process()?.kill("SIGKILL"); await b.close().catch(() => {}); } };
  const call = (name, ...args) => (queue = queue.catch(() => {}).then(async () => {
    if (!page) await start();
    try { return await page.evaluate((n, a) => window.kutz[n](...a), name, args); }
    catch (e) {
      if (/timed out|Target closed|Session closed|detached/i.test(e.message)) { await stop(); throw Error(`The drawing did not finish within ${timeoutMs / 1000} seconds. Remove the loop that never ends or draw far less.`); }
      throw Error(String(e.message).split("\n")[0]);
    }
  }));
  const save = async (file, name, ...args) => {
    const url = await call(name, ...args);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    return file;
  };
  return {
    /** { problems: [sentence…], ms } for shot i of the board. */
    inspect: (shots, segments, i) => call("inspect", shots, segments, i),
    /** Saves shot i at `times` (seconds since it began), or the whole film at `times` when i is null. */
    sheet: (file, shots, segments, i, times, columns = 3) => save(file, "sheet", shots, segments, i, times, columns),
    picture: (file, shots, segments, t) => save(file, "picture", shots, segments, t),
    close: () => queue.catch(() => {}).then(stop),
  };
}
