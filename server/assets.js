// Материалы стилей: портреты людей, нарезка персонажей, свои клипарты — Python-скрипты с кэшем в .cache/.
// Ключ кэша — хэш имени, размера и даты файла + суффикс версии ("v2", "c4", "k3"): поменял скрипт — подними суффикс.
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { clamp, findByStem, stem } from "./util.js";
import { ROOT, PYTHON, mk, PEOPLE, PEOPLE_CACHE, PHOTO_EXT, CHARACTERS, CHAR_CACHE, listCharacters, CLIPART, CLIP_CACHE, listClipart, BACKGROUNDS, MEMES, MEME_CACHE, listMemes, isAnimalName } from "./config.js";
import { run } from "./proc.js";

const building = new Map();
/**
 * Готовый результат из кэша или запуск scripts/<script>; одинаковые запросы во время сборки ждут один процесс.
 * check — файл, по которому видно, что сборка удалась; result — что вернуть (файл или папка).
 */
function buildCached({ label, key, check, result, script, args }) {
  if (fs.existsSync(check)) return Promise.resolve(result);
  const id = label + ":" + key;
  if (!building.has(id)) {
    const pr = new Promise((resolve, reject) => {
      const child = spawn(PYTHON, [script, ...args].map(String), { cwd: ROOT, windowsHide: true });
      let err = "";
      child.stderr.on("data", (d) => (err += d));
      child.on("error", reject);
      child.on("close", (code) => (code === 0 && fs.existsSync(check) ? resolve(result) : reject(new Error(label + ": " + err.slice(-400)))));
    }).finally(() => building.delete(id));
    building.set(id, pr);
  }
  return building.get(id);
}

// /people/<файл>?w&h&tone — портрет, обрезанный вокруг лица (scripts/portrait.py)
export function buildPortrait(file, q) {
  const name = path.basename(String(file));
  const src = path.join(PEOPLE, name);
  if (!PHOTO_EXT.test(name) || !fs.existsSync(src)) return Promise.reject(new Error("нет фото " + name));
  return buildPortraitFile(src, q);
}
/** Портрет из любого файла фото (папка people/ или скачанное «Хроникой» из Commons): обрезка вокруг лица, тон. */
export function buildPortraitFile(src, q) {
  const name = path.basename(src);
  const w = Math.round(clamp(Number(q.w) || 600, 32, 2400)), h = Math.round(clamp(Number(q.h) || 750, 32, 3000));
  const tone = ["bw", "sepia", "color"].includes(q.tone) ? q.tone : "bw";
  // cut=1 — фигура без фона (rembg), прозрачный WebP; первый раз дольше (модель ~170 МБ скачивается один раз)
  const cut = q.cut === "1";
  const st = fs.statSync(src);
  const key = crypto.createHash("sha1").update([name, st.size, st.mtimeMs, w, h, tone, cut ? "cut" : "", "v2"].join("|")).digest("hex").slice(0, 20);
  const out = path.join(PEOPLE_CACHE, key + (cut ? ".webp" : ".jpg"));
  return buildCached({ label: "portrait", key, check: out, result: out, script: "scripts/portrait.py", args: [src, out, w, h, tone].concat(cut ? ["cut"] : []) });
}

// /character/<имя>/rig.json | head.webp | costume.webp — нарезка персонажа (scripts/character.py); возвращает папку
export function buildCharacter(name) {
  const file = findByStem(listCharacters(), name);
  if (!file) return Promise.reject(new Error("нет персонажа " + name));
  const src = path.join(CHARACTERS, file);
  const st = fs.statSync(src);
  const key = crypto.createHash("sha1").update([file, st.size, st.mtimeMs, "c4"].join("|")).digest("hex").slice(0, 16);
  const dir = path.join(CHAR_CACHE, key);
  return buildCached({ label: "character", key, check: path.join(dir, "rig.json"), result: dir, script: "scripts/character.py", args: [src, dir] });
}

/** Предпросмотр нарезки персонажа для окна «Мои материалы»: debug.jpg (найденные голова, костюм, руки, ноги). */
export function buildCharacterPreview(name) {
  const file = findByStem(listCharacters(), name);
  if (!file) return Promise.reject(new Error("нет персонажа " + name));
  const src = path.join(CHARACTERS, file);
  const st = fs.statSync(src);
  const key = crypto.createHash("sha1").update([file, st.size, st.mtimeMs, "c4", "dbg"].join("|")).digest("hex").slice(0, 16);
  const dir = path.join(CHAR_CACHE, key);
  return buildCached({ label: "character-preview", key, check: path.join(dir, "debug.jpg"), result: dir, script: "scripts/character.py", args: [src, dir, "debug"] });
}

// /clipart/<имя> — свой клипарт без фона (scripts/clipart.py)
export function buildClip(name) {
  const file = findByStem(listClipart(), name);
  if (!file) return Promise.reject(new Error("нет клипарта " + name));
  const src = path.join(CLIPART, file);
  const st = fs.statSync(src);
  // животное — ногами на низ картинки (стоит на земле), предмет — по центру (в руке и в ряду с другими)
  const animal = isAnimalName(stem(file));
  const key = crypto.createHash("sha1").update([file, st.size, st.mtimeMs, "k3", animal ? "a" : "o"].join("|")).digest("hex").slice(0, 16);
  const out = path.join(CLIP_CACHE, key + ".webp");
  return buildCached({ label: "clipart", key, check: out, result: out, script: "scripts/clipart.py", args: [src, out, ...(animal ? ["--bottom"] : [])] });
}

// /meme/<имя>?cut=1 — мем «Юмор-шортса» (scripts/meme.py): картинка целиком или фигура без фона (cut), WebP
export function buildMeme(name, q) {
  const file = findByStem(listMemes(), name);
  if (!file) return Promise.reject(new Error("нет мема " + name));
  const src = path.join(MEMES, file);
  const st = fs.statSync(src);
  const cut = q.cut === "1";
  const key = crypto.createHash("sha1").update([file, st.size, st.mtimeMs, cut ? "cut" : "", "m1"].join("|")).digest("hex").slice(0, 16);
  const out = path.join(MEME_CACHE, key + ".webp");
  return buildCached({ label: "meme", key, check: out, result: out, script: "scripts/meme.py", args: [src, out, ...(cut ? ["cut"] : [])] });
}

// миниатюра фона (фоны в 2K тяжёлые для списка): ffmpeg → .cache/thumbs, по дате файла; null — не вышло
const THUMBS = mk(".cache", "thumbs");
export async function buildThumb(file) {
  const src = path.join(BACKGROUNDS, file), st = fs.statSync(src);
  const out = path.join(THUMBS, crypto.createHash("sha1").update([file, st.size, st.mtimeMs].join("|")).digest("hex").slice(0, 16) + ".jpg");
  if (!fs.existsSync(out)) {
    try { await run({}, "ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=320:-2", "-q:v", "5", out]); }
    catch { return null; }
  }
  return out;
}
