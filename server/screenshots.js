// Пути снимков сборки и преобразование публичных адресов в файлы для моделей.
import path from "node:path";
import { SHOTS } from "./config.js";

export function jobShots(job) {
  const id = String(job.id ?? "");
  if (!/^[a-z0-9_-]{1,80}$/i.test(id)) throw new Error("Некорректный номер сборки для снимков");
  return { dir: path.resolve(SHOTS, "jobs", id), url: `/screenshots/jobs/${id}` };
}

export function insideShots(file, root = SHOTS) {
  const rel = path.relative(path.resolve(root), path.resolve(file));
  return !!rel && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/** Поддерживает прежние /screenshots/sheet_*.jpg и новые адреса с подпапкой задачи. */
export function screenshotPath(url) {
  const pathname = String(url).split(/[?#]/)[0];
  if (!pathname.startsWith("/screenshots/")) return null;
  try {
    const rel = decodeURIComponent(pathname.slice("/screenshots/".length));
    if (!rel || rel.includes("\\") || rel.includes("\0")) return null;
    const file = path.resolve(SHOTS, rel);
    return insideShots(file) ? file : null;
  } catch { return null; }
}
