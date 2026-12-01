// Подбор кадров зависит от смысла фразы, режима проверки и точной длительности, а не только поисковых слов.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
export const SELECTION_VERSION = 2;
export function selectionKey(items, { check, vertical, avoid, repeatOwn, short, subject, place, footage, textVersion, rankVersion }) {
  return crypto.createHash("sha256").update(JSON.stringify({ version: SELECTION_VERSION, rankVersion: check ? rankVersion : null,
    check: !!check, vertical: !!vertical, repeatOwn: !!repeatOwn, short: !!short, subject, place, footage, textVersion,
    avoid: [...avoid].sort(), items: items.map((i) => ({ q: i.q, kind: i.kind ?? "video", dur: i.dur ?? 0, text: i.text ?? "", bg: !!i.bg })) })).digest("hex");
}
function filesOf(items, dir) {
  const files = Object.create(null);
  for (const item of items) {
    if (!item || !["photo", "video"].includes(item.kind) || ![item.w, item.h].every((n) => Number.isFinite(n) && n > 0) || typeof item.q !== "string") return null;
    const name = item?.file;
    if (typeof name !== "string" || !name || path.basename(name) !== name || /[\\/\0]/.test(name)) return null;
    if (Object.hasOwn(files, name)) continue;
    const file = path.join(dir, name), relative = path.relative(fs.realpathSync(dir), fs.realpathSync(file));
    if (relative !== name) return null;
    const st = fs.statSync(file);
    if (!st.isFile() || !st.size) return null;
    files[name] = { size: st.size, mtime: st.mtimeMs };
  }
  return files;
}
const miss = (e) => e instanceof SyntaxError || ["ENOENT", "ENOTDIR", "EISDIR"].includes(e.code);
export function readSelection(file, key, count, dir) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!data || data.version !== SELECTION_VERSION || data.key !== key || !Array.isArray(data.items) || data.items.length !== count || !data.files) return null;
    const actual = filesOf(data.items, dir);
    if (!actual || JSON.stringify(actual) !== JSON.stringify(data.files)) return null;
    return data.items;
  } catch (e) { if (miss(e)) return null; throw e; }
}
export function saveSelection(file, key, items, dir) {
  let files;
  try { files = filesOf(items, dir); } catch (e) { if (!miss(e)) throw e; }
  if (!files) return false;
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify({ version: SELECTION_VERSION, key, items, files }), { flag: "wx", encoding: "utf8" });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
  return true;
}
/** Поток только во временный файл; дедлайн действует и на чтение тела ответа. */
export async function streamStockResponse(response, file, { signal, maxBytes }) {
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Файл стока превышает допустимый размер");
  }
  if (!response.body) throw new Error("Сток вернул пустой файл");
  let bytes = 0;
  const limit = new Transform({ transform(chunk, _encoding, done) {
    bytes += chunk.length;
    done(bytes > maxBytes ? new Error("Файл стока превышает допустимый размер") : null, chunk);
  } });
  await pipeline(Readable.fromWeb(response.body), limit, fs.createWriteStream(file, { flags: "wx" }), { signal });
  if (!bytes) throw new Error("Сток вернул пустой файл");
}
