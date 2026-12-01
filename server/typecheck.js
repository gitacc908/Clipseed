// Проверка типов кода сцены от ИИ во время сборки (scripts/scene-types.mjs) → замечания для ИИ.
// ИИ пишет свойства, которых у компонента нет (HandNote until, Move free): esbuild их не проверяет, кит молча
// пропускает — надпись не гаснет, свойство не действует (ролик Ever Given, 2026-11-01). Проверка идёт параллельно
// с озвучкой и кадрами (~2 с), замечание добавляется на этапе checks.
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { ROOT, JOBS } from "./config.js";

/** Код сцены → ошибки. Файл в собственном каталоге проверки, относительные импорты — как из agent-workspace. */
export function checkSceneTypes(code, _id = String(Date.now()), { dir = path.join(JOBS, "typecheck"), job } = {}) {
  if (job?.cancelled || job?.timedOut) return Promise.resolve([]);
  fs.mkdirSync(dir, { recursive: true });
  const own = fs.mkdtempSync(path.join(dir, ".types-")), file = path.join(own, "Scene.tsx");
  fs.writeFileSync(file, code);
  const finished = new Promise((resolve) => {
    let child, timer, settled = false, out = "", expired = false;
    const done = (v) => {
      if (settled) return; settled = true; clearTimeout(timer);
      job?.children?.delete(child);
      try { fs.rmSync(own, { recursive: true, force: true }); } catch { /* ошибка уборки не блокирует задачу */ }
      resolve(v);
    };
    try {
      child = spawn(process.execPath, [path.join(ROOT, "scripts/scene-types.mjs"), file, path.join(ROOT, "agent-workspace/Scene.tsx")], { cwd: ROOT, windowsHide: true });
      if (job) (job.children ??= new Set()).add(child);
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (d) => { out += d; if (out.length > 2e6) { expired = true; child.kill(); } });
      child.stderr.resume();
      timer = setTimeout(() => { expired = true; child.kill(); }, 60000);
      child.on("error", () => done([]));
      child.on("close", () => {
        if (expired || job?.cancelled || job?.timedOut) return done([]);
        try { const data = JSON.parse(out); done(Array.isArray(data) ? data : []); } catch { done([]); }
      });
    } catch { done([]); }
  });
  if (job) {
    (job.runs ??= new Set()).add(finished);
    finished.finally(() => job.runs.delete(finished));
  }
  return finished;
}

/** Ошибки → одно замечание по-русски (до 8 штук). */
export function typeNotes(errs) {
  if (!errs?.length) return [];
  const say = (e) => {
    const at = e.comp ? `у ${e.comp} ` : "";
    switch (e.kind) {
      case "noProp": return `${at}нет свойства ${e.prop}`;
      case "missing": return `${at}не хватает обязательного свойства ${e.prop}`;
      case "noField": return `у ${e.name.length > 40 ? "значения" : e.name} нет поля ${e.prop}`;
      case "noName": return `имя ${e.name} не объявлено (нет импорта или опечатка)`;
      case "noExport": return `в ките нет ${e.name} — проверь импорт`;
      case "badType": return `${at}свойство ${e.prop} — не тот тип (нужно ${e.want.length > 60 ? e.want.slice(0, 60) + "…" : e.want})`;
      default: return e.text;
    }
  };
  const list = [...new Set(errs.map((e) => `строка ${e.line}: ${say(e)}`))].slice(0, 8);
  return [`Ошибки в коде сцены — студия их молча пропускает, и задуманное не случается (надпись не гаснет, свойство не действует): ${list.join("; ")}. ` +
    "Бери только свойства, перечисленные у компонента в инструкции; нужного свойства нет — сделай иначе (until нет — убери элемент раньше другим способом или вынеси в следующую сцену)."];
}
