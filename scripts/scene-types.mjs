// Проверка типов кода сцены от ИИ: node scripts/scene-types.mjs <файл.tsx> → JSON-список ошибок В ЭТОМ файле
// [{ line, code, kind, comp, prop, name, want, text }]. Второй аргумент — логический путь для импортов.
// Кит компилятор читает только по нужде (корень — один файл сцены), поэтому проверка идёт секунды, а не весь проект.
// Зачем: ИИ пишет свойства, которых у компонента нет (HandNote until, Move free) — сборка их молча пропускает,
// задуманное не случается (ролик Ever Given, 2026-11-01). Разбор в замечания — server/typecheck.js.
import ts from "typescript";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.resolve(process.argv[2]);
const anchor = path.resolve(process.argv[3] || file);
const cfg = ts.readConfigFile(path.join(ROOT, "tsconfig.json"), ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(cfg.config, ts.sys, ROOT);
const host = ts.createCompilerHost(options);
host.resolveModuleNames = (names, containingFile) => names.map((name) => {
  const from = path.resolve(containingFile) === file ? anchor : containingFile;
  const resolved = ts.resolveModuleName(name, from, options, host).resolvedModule;
  if (resolved && path.resolve(resolved.resolvedFileName) === anchor) return { ...resolved, resolvedFileName: file };
  return resolved;
});
const program = ts.createProgram([file], { ...options, noEmit: true }, host);
const sf = program.getSourceFile(file);
// неиспользованное и неявный any — не ошибки сцены
const SKIP = new Set([6133, 6138, 6192, 6196, 6198, 7006, 7031]);
const out = [];
for (const d of [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)]) {
  if (d.category !== ts.DiagnosticCategory.Error || SKIP.has(d.code) || d.start == null) continue;
  const text = ts.flattenDiagnosticMessageText(d.messageText, "\n");
  const { line } = sf.getLineAndCharacterOfPosition(d.start);
  const src = sf.text;
  // компонент — ближайший открытый тег перед ошибкой; свойство — имя атрибута на месте ошибки
  const before = src.slice(Math.max(0, d.start - 4000), d.start);
  const comp = [...before.matchAll(/<([A-Z][\w.]*)/g)].pop()?.[1] ?? "";
  const attr = (src.slice(d.start).match(/^([A-Za-z_]\w*)\s*=/) || [])[1] ?? "";
  const r = { line: line + 1, code: d.code, kind: "other", comp, prop: "", name: "", want: "", text: text.split("\n").pop().trim().slice(0, 200) };
  let m;
  if ((m = text.match(/Property '(\w+)' does not exist on type 'IntrinsicAttributes/))) Object.assign(r, { kind: "noProp", prop: m[1] });
  else if ((m = text.match(/Property '(\w+)' is missing in type .* but required/))) Object.assign(r, { kind: "missing", prop: m[1] });
  else if ((m = text.match(/Property '(\w+)' does not exist on type '([^']+)'/))) Object.assign(r, { kind: "noField", prop: m[1], name: m[2] });
  else if ((m = text.match(/Cannot find name '(\w+)'/))) Object.assign(r, { kind: "noName", name: m[1] });
  else if ((m = text.match(/has no exported member(?: named)? '(\w+)'/))) Object.assign(r, { kind: "noExport", name: m[1] });
  else if (d.code === 2322 && attr && (m = text.match(/is not assignable to type '([^']+)'\.?$/m))) Object.assign(r, { kind: "badType", prop: attr, want: m[1] });
  out.push(r);
}
process.stdout.write(JSON.stringify(out));
