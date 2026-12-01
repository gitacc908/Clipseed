// Пакеты Python обновления устанавливаются отдельно, глобальное окружение не меняется.
import fs from "node:fs";
import path from "node:path";
export function runtimeEnvironment(root, env = process.env, directory) {
  const base = env.STUDIO_BASE_PYTHONPATH ?? env.PYTHONPATH ?? "";
  if (directory === undefined) {
    try { directory = JSON.parse(fs.readFileSync(path.join(root, ".cache", "python-runtime.json"), "utf8")).directory; } catch { directory = ""; }
  }
  let target = "";
  if (typeof directory === "string" && /^\.cache\/python-packages\/[a-f0-9-]{36}$/.test(directory)) {
    try {
      const file = fs.realpathSync(path.resolve(root, directory)), relative = path.relative(fs.realpathSync(root), file);
      if (relative && !relative.startsWith("..") && !path.isAbsolute(relative) && fs.statSync(file).isDirectory()) target = file;
    } catch { /* нет готового окружения */ }
  }
  return { ...env, STUDIO_BASE_PYTHONPATH: base, PYTHONPATH: [target, base].filter(Boolean).join(path.delimiter) };
}
