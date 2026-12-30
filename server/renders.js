// Готовые ролики в renders/: имена по порядку, сведения о сборке (.meta) для склейки, удаление в Корзину.
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { RENDERS } from "./config.js";
import { GAINSCAN_LOOKS } from "./gainscan-looks.js";

// Префиксы имён по стилю; номера резервирует render-output с учётом готовых файлов, сведений и прежних попыток.
export const RENDER_PREFIX = { paper: "paper_cut", tactical: "tactic_map", stickman: "stickman", flat: "what_if", stock: "chronicle", lesson: "lesson", gymmotion: "gymmotion", gymcomic: "gymcomic", stickstory: "stickstory", kutzergast: "deep_dive", atlastoons: "atlas_toons", tinycinema: "tiny_cinema", ifyou: "if_you_were", inkstage: "ink_stage", toontales: "toon_tales", lifearc: "life_arc", chronicle: "storybook", whatif: "whatif", flatscience: "flat_science", ...Object.fromEntries(GAINSCAN_LOOKS.map(({ id }) => [id, "gainscan"])) };

// сведения о сборках (стиль, паузы до и после голоса) — рядом с самими видео; по ним склейка укорачивает паузы на стыках
export const RENDER_META = path.join(RENDERS, ".meta");
export const RENDER_SOURCES = path.join(RENDERS, ".sources");
export function readRenderMeta(file) {
  try { return JSON.parse(fs.readFileSync(path.join(RENDER_META, path.basename(file, ".mp4") + ".json"), "utf8")); } catch { return null; }
}

// Удаление ролика из шага 4: файл уходит в Корзину (на Windows — можно вернуть), вместе со сведениями для склейки
export function toRecycleBin(file) {
  if (process.platform !== "win32") { fs.rmSync(file, { force: true }); return Promise.resolve(); }
  const ps = `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:DEL_FILE, 'OnlyErrorDialogs', 'SendToRecycleBin')`;
  return new Promise((resolve, reject) => {
    const c = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { env: { ...process.env, DEL_FILE: file }, windowsHide: true });
    let err = "";
    c.stderr.on("data", (d) => (err += d));
    c.on("error", reject);
    c.on("close", (code) => (code === 0 && !fs.existsSync(file) ? resolve() : reject(new Error(err.trim() || "не удалось удалить файл"))));
  });
}
