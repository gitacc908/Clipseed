// Chrome для пульта рендера: chrome-headless-shell из Chrome for Testing (та же версия, что берёт Remotion 4).
// Ищем по порядку: PULT_CHROME → свой в .cache/chrome → качаем туда (~100 МБ, один раз). Не скачался — берём
// Chrome, который скачал Remotion (node_modules/.remotion), если он ещё есть.
import fs from "fs";
import path from "path";
import { install, computeExecutablePath, detectBrowserPlatform, Browser } from "@puppeteer/browsers";
import { ROOT, PULT_CHROME_BUILD, mk } from "../config.js";

const CACHE = mk(".cache", "chrome");
const REMOTION_CHROME = path.join(ROOT, "node_modules/.remotion/chrome-headless-shell", process.platform === "win32" ? "win64" : process.platform === "darwin" ? "mac-arm64" : "linux64",
  `chrome-headless-shell-${process.platform === "win32" ? "win64" : process.platform === "darwin" ? "mac-arm64" : "linux64"}`, process.platform === "win32" ? "chrome-headless-shell.exe" : "chrome-headless-shell");

const ownPath = () => computeExecutablePath({ browser: Browser.CHROMEHEADLESSSHELL, buildId: PULT_CHROME_BUILD, cacheDir: CACHE, platform: detectBrowserPlatform() });

const systemChrome = process.platform === "linux" && fs.existsSync("/opt/google/chrome/chrome") ? "/opt/google/chrome/chrome" : "";

let pending = null; // одна загрузка на всех
/** Путь к Chrome пульта; при первом вызове может скачать его. onProgress(доля 0..1) — для окна студии. */
export async function ensureChrome(onProgress) {
  if (process.env.PULT_CHROME) {
    if (!fs.existsSync(process.env.PULT_CHROME)) throw new Error(`PULT_CHROME: нет файла ${process.env.PULT_CHROME}`);
    return process.env.PULT_CHROME;
  }
  if (systemChrome) return systemChrome;
  const own = ownPath();
  if (fs.existsSync(own)) return own;
  pending ??= install({
    browser: Browser.CHROMEHEADLESSSHELL, buildId: PULT_CHROME_BUILD, cacheDir: CACHE,
    downloadProgressCallback: (got, total) => total && onProgress?.(got / total),
  }).finally(() => (pending = null));
  try {
    await pending;
    if (fs.existsSync(own)) return own;
    throw new Error("после загрузки нет файла " + own);
  } catch (e) {
    if (fs.existsSync(REMOTION_CHROME)) return REMOTION_CHROME;
    throw new Error(`Не удалось скачать Chrome для рендера (${e.message}). Проверьте интернет и запустите рендер ещё раз.`);
  }
}

/** Есть ли уже Chrome пульта (без загрузки) — для проверки при запуске сервера. */
export const chromeReady = () => !!process.env.PULT_CHROME || !!systemChrome || fs.existsSync(ownPath()) || fs.existsSync(REMOTION_CHROME);
