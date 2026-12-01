// Выкладка новой версии студии в папку обновлений (Google Диск автора, синхронизирует Drive for desktop):
//   node scripts/publish_update.mjs [--bump | --same] [--notes "что нового; ещё пункт"] [--dest папка] [--zip-only файл.zip]
// --same — выложить заново под той же версией (доработка к только что выложенной): у кого эта версия уже стоит, обновление
// не придёт (студия обновляет только на более новую), остальные получат новый пакет; заметки — прошлые + --notes.
// Пакет — закоммиченный код (git archive HEAD) без материалов и файлов разработки (EXCLUDE) + update-manifest.json.
// Сначала пишется MotionStudio-update.zip, потом version.json — студии видят новую версию, когда пакет уже лежит
// (а если Диск ещё не догрузил его, не сойдётся sha256 и студия попросит подождать).
// --bump — поднять последнюю цифру версии в package.json и закоммитить; без него версия должна быть новее выложенной.
// --zip-only — только собрать пакет в файл (для установщика), без version.json и проверки версии.
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// что в git есть, но пользователям не нужно: мои персонажи, настройки Claude Code, заметки для Claude (CLAUDE.md, docs/), сборка установщика
export const EXCLUDE = ["characters/", ".claude/", ".mcp.json", "CLAUDE.md", "docs/", "installer/", ".gitignore", "private-stubs/"];
// личная ниша hero «Герой» — только в студии автора: её файлов в пакете нет, а точки входа заменяются заглушками из private-stubs/
export const PRIVATE = ["AGENT_FLAT_HERO.md", "src/flat/hero.tsx", "src/flat/sets.tsx", "src/flat/ui.tsx", "src/flat/three/", "public/flat/",
  "ui/examples/hero.jpg", "ui/examples/hero.mp4", "src/demos/FlatHeroCheck.tsx", "src/demos/Hero3DIntro.tsx", "src/demos/Plate3D.tsx",
  "src/demos/FlatSetsCheck.tsx", "src/demos/FlatUICheck.tsx", "src/demos/FlatFocusCheck.tsx",
  "src/demos/Place3DCheck.tsx",
  // личная ниша fitness «Фитнес» (Blender): инструкция, библиотека персонажа, скрипты Blender, наложение; server/fitness.js — общий
  "prompts/styles/fitness.md", "fitness/", "server/fitness/", "src/fitness/", "ui/examples/fitness.jpg", "ui/examples/fitness.mp4"];
export const STUBS = ["src/flat/private.tsx", "src/demos/private.ts"];
const SKIP = [...EXCLUDE, ...PRIVATE, ...STUBS];
const excluded = (f) => [...EXCLUDE, ...PRIVATE].some((p) => f === p || (p.endsWith("/") && f.startsWith(p)));
export const VERSION_FILE = "version.json", ZIP_FILE = "MotionStudio-update.zip";

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] ?? "" : null; };
const bumpPatch = (v) => v.split(".").map(Number).map((n, i) => (i === 2 ? n + 1 : n)).join(".");
const newer = (a, b) => { const pa = a.split(".").map(Number), pb = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i]; return false; };

/** Пакет текущего HEAD в файл out; возвращает { version, files }. */
export function buildZip(out) {
  const version = JSON.parse(git("show", "HEAD:package.json")).version;
  const files = git("ls-tree", "-r", "--name-only", "-z", "HEAD").split("\0").filter((f) => f && !excluded(f));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-pub-"));
  try {
    const manifest = path.join(tmp, "update-manifest.json");
    fs.writeFileSync(manifest, JSON.stringify({ version, commit: git("rev-parse", "--short", "HEAD"), files }, null, 1), "utf8");
    fs.rmSync(out, { force: true });
    const skip = SKIP.map((p) => `:(exclude)${p.replace(/\/$/, "")}`);
    // заглушка ложится на место файла: --prefix перед --add-file задаёт папку в архиве
    // (имя в архиве — имя файла, поэтому каждая заглушка — в своей временной папке под настоящим именем)
    const stubs = STUBS.flatMap((f, i) => {
      const tmpStub = path.join(tmp, `stub${i}`, path.basename(f));
      fs.mkdirSync(path.dirname(tmpStub));
      fs.writeFileSync(tmpStub, git("show", `HEAD:private-stubs/${f}`) + "\n", "utf8");
      return [`--prefix=${path.posix.dirname(f)}/`, `--add-file=${tmpStub}`];
    });
    execFileSync("git", ["archive", "--format=zip", "-o", out, `--add-file=${manifest}`, ...stubs, "--prefix=", "HEAD", "--", ".", ...skip], { cwd: ROOT });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { version, files };
}

function main() {
  const zipOnly = arg("zip-only");
  if (zipOnly) {
    const { version, files } = buildZip(path.resolve(zipOnly));
    console.log(`Пакет ${version}: ${files.length} файлов → ${zipOnly}`);
    return;
  }
  const dest = arg("dest") || process.env.STUDIO_PUBLISH_DIR || "G:\\Мой диск\\MotionStudio";
  if (!fs.existsSync(dest)) throw new Error(`Нет папки ${dest} — запущен ли Google Drive for desktop?`);
  if (git("status", "--porcelain", "--untracked-files=no")) throw new Error("Есть незакоммиченные изменения — в пакет попадает только закоммиченное. Закоммитьте их.");
  const prevFile = path.join(dest, VERSION_FILE);
  const prev = fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, "utf8").replace(/^\uFEFF/, "")) : null;
  let version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  const same = arg("same") !== null && prev && version === prev.version;
  if (prev && !newer(version, prev.version) && !same) {
    if (arg("bump") === null) throw new Error(`Версия ${version} не новее выложенной ${prev.version}. Поднимите version в package.json или запустите с --bump.`);
    version = bumpPatch(prev.version);
    for (const f of ["package.json", "package-lock.json"]) {
      const p = path.join(ROOT, f), j = JSON.parse(fs.readFileSync(p, "utf8"));
      j.version = version;
      if (j.packages?.[""]) j.packages[""].version = version;
      fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n", "utf8");
    }
    git("add", "package.json", "package-lock.json");
    // имя автора — как у прошлого коммита: на свежей Windows git config может быть пуст
    const [an, ae] = git("log", "-1", "--format=%an%n%ae").split("\n");
    git("-c", `user.name=${an}`, "-c", `user.email=${ae}`, "commit", "-q", "-m", `Версия ${version}`);
  }
  // что нового: из --notes («;» — разделитель пунктов) или заголовки коммитов с прошлой выкладки
  const given = arg("notes");
  let notes = given ? given.split(";").map((s) => s.trim()).filter(Boolean) : [];
  if (same) notes = [...(prev.notes ?? []), ...notes.filter((n) => !(prev.notes ?? []).includes(n))];
  else if (!notes.length && prev?.commit) {
    try { notes = git("log", "--format=%s", `${prev.commit}..HEAD`).split("\n").filter((s) => s && !/^Версия \d/.test(s)).slice(0, 15); } catch { /* прошлого коммита нет в истории */ }
  }
  const tmpZip = path.join(os.tmpdir(), `studio-${version}.zip`);
  const { files } = buildZip(tmpZip);
  const buf = fs.readFileSync(tmpZip);
  // поверх старого файла с тем же именем: у файла на Диске остаётся прежний id
  fs.copyFileSync(tmpZip, path.join(dest, ZIP_FILE));
  fs.rmSync(tmpZip, { force: true });
  const meta = { version, date: new Date().toLocaleDateString("sv-SE") /* ГГГГ-ММ-ДД по местному времени */, commit: git("rev-parse", "--short", "HEAD"), notes, size: buf.length, sha256: crypto.createHash("sha256").update(buf).digest("hex") };
  fs.writeFileSync(prevFile, JSON.stringify(meta, null, 1), "utf8");
  console.log(`Выложена версия ${version}: ${files.length} файлов, ${(buf.length / 1048576).toFixed(1)} МБ → ${dest}`);
  if (notes.length) console.log("Что нового:\n" + notes.map((n) => "  • " + n).join("\n"));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { console.error("✖ " + e.message); process.exit(1); }
}
