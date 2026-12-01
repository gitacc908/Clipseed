// Статическая проверка: типы TypeScript во всём коде студии (src, без кода ИИ), синтаксис сервера и скриптов.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", shell: process.platform === "win32" && cmd === "npx", windowsHide: true });

test("TypeScript: код студии без ошибок типов", { timeout: 300000 }, () => {
  const r = run("npx", ["tsc", "--noEmit", "-p", "config/tsconfig.check.json"]);
  // сцена ИИ (agent-workspace/Scene.tsx, её тянет Root.tsx) — не код студии: её ошибки ловит сборка (server/typecheck.js)
  const errs = (r.stdout + r.stderr).split(/\r?\n/).filter((l) => /error TS\d+/.test(l) && !/^agent-workspace[\/]/.test(l));
  assert.ok(r.status === 0 || (errs.length === 0 && /agent-workspace/.test(r.stdout)), (r.stdout + r.stderr).slice(-3000));
});

test("Node: синтаксис сервера и модулей", () => {
  for (const f of ["server.js", "server/voicefile.js", "scripts/build-maps.mjs"]) {
    const r = run(process.execPath, ["--check", f]);
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});

// node --check видит только синтаксис server.js: опечатку в импорте внутри server/* ловит только настоящий запуск
test("Сервер: запускается и отвечает (все модули server/* грузятся)", { timeout: 60000 }, async () => {
  const PORT = 3995, TMP = fs.mkdtempSync(path.join(os.tmpdir(), "studio-boot-"));
  let log = "";
  const srv = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), STUDIO_RENDERS: path.join(TMP, "r"), STUDIO_SHOTS: path.join(TMP, "s"), STUDIO_JOBS: path.join(TMP, "jobs"), STUDIO_PREVIEW_ROOT: path.join(TMP, "studio-preview"), STUDIO_UPDATE_DIR: TMP }, windowsHide: true });
  srv.stdout.on("data", (d) => (log += d));
  srv.stderr.on("data", (d) => (log += d));
  try {
    let ok = false;
    for (let i = 0; i < 60 && !ok && srv.exitCode == null; i++) {
      try { ok = (await fetch(`http://127.0.0.1:${PORT}/api/options`)).ok; } catch { await new Promise((r) => setTimeout(r, 300)); }
    }
    assert.ok(ok, "сервер не ответил:\n" + log.slice(-2000));
    for (const u of ["/api/agent-guide?theme=chalkgym", "/api/agent-guide?theme=anime", "/api/agent-guide?theme=secondlook", "/api/assets", "/api/history"]) {
      const r = await fetch(`http://127.0.0.1:${PORT}${u}`);
      assert.equal(r.status, 200, `${u}: ${r.status}`);
    }
    // ярлык студии ждёт конца сборок по /api/busy, прежде чем выключить сервер
    assert.deepEqual(await (await fetch(`http://127.0.0.1:${PORT}/api/busy`)).json(), { busy: false, builds: 0, joins: 0, claude: 0, materials: false });
    // версия и папка обновлений (вместо Диска — пустая временная папка: version.json там нет)
    const v = await (await fetch(`http://127.0.0.1:${PORT}/api/version`)).json();
    assert.equal(v.current, JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version);
    assert.equal(v.dev, fs.existsSync(path.join(ROOT, ".git"))); // рабочая копия с git: кнопка «Обновить» скрыта; установленная студия — нет
    if (fs.existsSync(path.join(ROOT, "updates-disabled.flag"))) {
      assert.equal(v.disabled, true); assert.equal(v.available, false);
    } else assert.ok(v.error, "нет version.json — должна быть причина");
  } finally {
    srv.kill();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});

test("Ярлык студии: скрипты PowerShell в UTF-8 с BOM (иначе Windows PowerShell ломает кириллицу)", () => {
  // installer/ есть только в рабочей копии — у установленной студии его нет
  for (const f of ["launcher/studio.ps1", "launcher/install.ps1", "installer/setup.ps1", "installer/build.ps1"]) {
    if (f.startsWith("installer/") && !fs.existsSync(path.join(ROOT, "installer"))) continue;
    const b = fs.readFileSync(path.join(ROOT, f));
    assert.ok(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf, f + ": нет BOM");
  }
});

test("Python: скрипты компилируются", () => {
  const files = [...fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.endsWith(".py")).map((f) => "scripts/" + f)];
  const r = run("python", ["-m", "py_compile", ...files]);
  assert.equal(r.status, 0, r.stderr);
});

test("Инструкции для ИИ на месте и в UTF-8", () => {
  for (const f of ["anime.md", "chalkgym.md", "secondlook.md", "fitness.md"]) {
    const guide = fs.readFileSync(path.join(ROOT, "prompts", "styles", f), "utf8");
    assert.ok(guide.length > 3000 && !guide.includes("�"), f);
  }
});

test("Звуки ниш: файлы на месте, сервер подменяет обычные звуки звуками канала", async () => {
  const { sfxPlan, NICHE_SFX } = await import("../server/sfx.js");
  for (const swap of Object.values(NICHE_SFX))
    for (const name of Object.values(swap)) assert.ok(fs.existsSync(path.join(ROOT, "assets", "sfx", name + ".ogg")), name);
  const job = () => ({ sfx: new Map([["tick@1", { t: 1, name: "tick", vol: 1 }], ["done@2", { t: 2, name: "done", vol: 1 }], ["marker:0.50@3", { t: 3, name: "marker:0.50", vol: 1 }]]) });
  const files = (plan) => plan.inputs.filter((x) => /\.ogg$/.test(x)).map((f) => path.basename(f, ".ogg")).sort();
  assert.deepEqual(files(sfxPlan(job(), 10, 1, 1)), ["done", "marker", "tick"]);
  assert.deepEqual(files(sfxPlan(job(), 10, 1, 1, "finance")), ["cash", "flap", "marker"]);
  assert.deepEqual(files(sfxPlan(job(), 10, 1, 1, "tech")), ["beep_ok", "blip", "pencil"]);
  assert.deepEqual(files(sfxPlan(job(), 10, 1, 1, "crime")), ["marker", "typebell", "typekey"]);
  // одинаковые звуки вплотную сливаются: три шороха листа за 0.3 с — один
  const dense = { sfx: new Map([0, 0.1, 0.3].map((t) => [`paper@${t}`, { t: 1 + t, name: "paper", vol: 1 }])) };
  assert.equal(sfxPlan(dense, 10, 1, 1).filters.filter((f) => /adelay/.test(f)).length, 1);
});

test("Проверка стикманов: действия выживания и пузыри — это действие, длинная реплика — замечание", async () => {
  const { lintScene } = await import("../server/lint.js");
  const shot = (body) => `<Shot from={s.start} to={s.end}>${body}</Shot>`;
  const code = (shots) => `/* РАСКАДРОВКА */ const s = segments[0]; ${shots.join(" ")}`;
  const ok = lintScene(code([shot('<Stickman who="caveman" pose="firestarter" />'), shot('<Stickman who="modern" say={[{ t: 1, text: "So cold" }]} />')]), 1, "stickman");
  assert.ok(!ok.some((w) => /только стоит/.test(w)), ok.join(" | "));
  const long = lintScene(code([shot('<Stickman who="modern" say={[{ t: 1, text: "This is a very long line that nobody will read in time" }]} />')]), 1, "stickman");
  assert.ok(long.some((w) => /Реплики в пузырях длинные/.test(w)), long.join(" | "));
});

test("Проверка раскладок кадра: соседние разные, неизвестные имена, хотя бы 4 разные", async () => {
  const { lintScene } = await import("../server/lint.js");
  const head = (names) => `/* РАСКАДРОВКА */ const s = segments[0]; cue(s, "x"); ${names.map((n, i) => `const L${i} = layout("${n}", u);`).join(" ")}`;
  const shot = (i) => `<Shot from={s.start} to={s.end}><Move keys={[{t:1},{t:2}]} {...L${i}.hero} /></Shot>`;
  const run = (names) => lintScene(head(names) + names.map((_, i) => shot(i)).join(" "), names.length, "paper");
  const same = run(["thirds", "thirds", "pile"]);
  assert.ok(same.some((w) => /одна и та же раскладка "thirds"/.test(w)), same.join(" | "));
  assert.ok(run(["thirds", "nope"]).some((w) => /Нет таких раскладок: nope/.test(w)));
  assert.ok(run(["hero", "pile", "hero", "pile", "hero"]).some((w) => /Всего 2 разные раскладки/.test(w)));
  const good = run(["hero", "thirds", "pile", "deck", "strip"]);
  assert.ok(!good.some((w) => /раскладк/i.test(w)), good.join(" | "));
  const plain = [0, 1, 2].map(() => "<Shot from={s.start} to={s.end}><Move keys={[{t:1},{t:2}]} /></Shot>").join(" ");
  const none = lintScene(`/* РАСКАДРОВКА */ const s = segments[0]; cue(s, "x"); ${plain}`, 3, "paper");
  assert.ok(none.some((w) => /есть только в 0 из 3/.test(w)), none.join(" | "));
});

test("Проверка кода ниш: свой цвет страницы, надписи по-английски, чертёж без белой кромки", async () => {
  const { lintScene } = await import("../server/lint.js");
  const shot = (bg, body) => `<Shot from={s.start} to={s.end}${bg ? ` bg="${bg}"` : ""}>${body}</Shot>`;
  const code = (shots) => `/* РАСКАДРОВКА */ const s = segments[0]; cue(s, "x"); ${shots.join(" ")}`;
  // технологии: свой цвет страницы, русская надпись, чертёж без белой кромки (cut={false})
  const bad = lintScene(code([shot("#FFFFFF", '<Dymo text="ВЗЛОМ" />'), shot("", '<Move cut={false} keys={[]}><Chip line /></Move>')]), 2, "paper", "tech");
  assert.ok(bad.some((w) => /свой цвет страницы/.test(w)), "свой цвет страницы");
  assert.ok(bad.some((w) => /по-английски/.test(w) && /ВЗЛОМ/.test(w)), "русская надпись");
  assert.ok(bad.some((w) => /без белой кромки/.test(w)), "чертёж без кромки");
  const good = lintScene(code([shot("", '<Dymo text="FIG. 1  HACK" />'), shot("", '<Move keys={[]}><Chip line /></Move><Say text="один клик" />')]), 2, "paper", "tech");
  assert.ok(!good.some((w) => /цвет страницы|по-английски|кромки|чертежа/.test(w)), good.join(" | "));
  // glitch больше 2 раз — замечание
  const gl = lintScene(code([1, 2, 3].map(() => shot("", "<Move keys={[{t:1},{t:2}]} />").replace("<Shot ", '<Shot transition="glitch" '))), 3, "paper", "tech");
  assert.ok(gl.some((w) => /"glitch" стоит 3 раз/.test(w)), gl.join(" | "));
  // финансы: нет живых цифр — замечание; без ниши — ни одного замечания ниши
  const fin = lintScene(code([shot("", '<Cash />')]), 1, "paper", "finance");
  assert.ok(fin.some((w) => /живой цифры/.test(w)));
  // русские строки внутри экрана и ленты
  const lists = lintScene(code([shot("", '<Screen x={1} y={1} rows={[{ kind: "title", text: "Банк" }]} /><Ticker items={["ИНДЕКС ▲ 1%"]} />')]), 1, "paper", "finance");
  assert.ok(lists.some((w) => /по-английски/.test(w) && /Банк/.test(w) && /ИНДЕКС/.test(w)), lists.join(" | "));
  // досье: мало материалов и нет красной нити — замечания; с материалами — нет
  const crimeBad = lintScene(code([1, 2, 3, 4].map(() => shot("", "<Move keys={[{t:1},{t:2}]} />"))), 4, "paper", "crime");
  assert.ok(crimeBad.some((w) => /Материалов досье мало/.test(w)) && crimeBad.some((w) => /красной нити/.test(w)), crimeBad.join(" | "));
  const crimeOk = lintScene(code([shot("", '<Polaroid x={1} y={1} w={300} h={340} /><RedString links={[]} at={1} />'), shot("", '<CaseFile x={1} y={1} w={800} h={600} title="CASE" />'), shot("", "<Move />"), shot("", "<Move />")]), 4, "paper", "crime");
  assert.ok(!crimeOk.some((w) => /досье|нити/.test(w)), crimeOk.join(" | "));
  const none = lintScene(code([shot("#FFFFFF", '<Dymo text="ВЗЛОМ" />')]), 1, "paper");
  assert.ok(!none.some((w) => /по-английски|цвет страницы/.test(w)));
});

test("Окно студии: ui/index.html подключает все ui/js/*.js, скрипты без синтаксических ошибок", () => {
  const html = fs.readFileSync(path.join(ROOT, "ui", "index.html"), "utf8");
  assert.ok(!/<script>/.test(html) && !/<style>/.test(html), "код окна — в ui/js и ui/style.css, не внутри index.html");
  assert.ok(html.includes('<link rel="stylesheet" href="/style.css">') && fs.existsSync(path.join(ROOT, "ui", "style.css")));
  const tags = [...html.matchAll(/<script src="\/js\/([\w-]+\.js)"><\/script>/g)].map((m) => m[1]);
  const files = fs.readdirSync(path.join(ROOT, "ui", "js")).filter((f) => f.endsWith(".js"));
  assert.deepEqual([...tags].sort(), [...files].sort(), "каждый файл ui/js подключён в index.html ровно один раз");
  assert.equal(tags.at(-1), "init.js", "init.js — последним: запуск окна, когда всё загружено");
  const code = tags.map((f) => fs.readFileSync(path.join(ROOT, "ui", "js", f), "utf8"));
  tags.forEach((f, i) => assert.doesNotThrow(() => new Function(code[i]), f));
  // обычные скрипты делят одну глобальную область: одно имя const/let/function в двух файлах ломает окно
  assert.doesNotThrow(() => new Function(code.join("\n;\n")), "одно и то же имя объявлено в двух файлах ui/js");
});

test("Установщик: setup.cmd — без BOM, строки CRLF, пути с обратной косой, без следов bash (/dev/null)", { skip: !fs.existsSync(path.join(ROOT, "installer")) && "нет installer/" }, () => {
  const b = fs.readFileSync(path.join(ROOT, "installer", "setup.cmd"));
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb), "BOM ломает первую строку @echo off");
  const s = b.toString("utf8");
  assert.ok(!/[^\r]\n/.test(s), "строки должны кончаться CRLF");
  assert.ok(s.includes(String.raw`%TEMP%\MotionStudioSetup`) && s.includes(String.raw`%MS_TMP%\setup.ps1`), "пути без обратной косой");
  assert.ok(!s.includes("/dev/null"), "в cmd — >nul, не /dev/null");
});

test("Списки-дубли кита и сервера совпадают: раскладки, фоны стикманов, иконки, встроенные клипарты", async () => {
  const kit = (f) => fs.readFileSync(path.join(ROOT, "src", "kit", f), "utf8");
  const { LAYOUTS, ICONS } = await import("../server/lint/paper.js");
  const { SCENE_KINDS, builtinClips } = await import("../server/config.js");
  const lay = kit("layout.tsx").match(/export const LAYOUTS = \[([^\]]*)\]/);
  assert.ok(lay, "в src/kit/layout.tsx нет export const LAYOUTS = [...]");
  assert.deepEqual(LAYOUTS, [...lay[1].matchAll(/"(\w+)"/g)].map((m) => m[1]), "LAYOUTS в server/lint/paper.js ≠ src/kit/layout.tsx");
  const kind = kit("scenes.tsx").match(/export type SceneKind = ([^;]*);/);
  assert.ok(kind, "в src/kit/scenes.tsx нет export type SceneKind");
  assert.deepEqual([...SCENE_KINDS].sort(), [...kind[1].matchAll(/"(\w+)"/g)].map((m) => m[1]).sort(), "SCENE_KINDS в server/config.js ≠ SceneKind в src/kit/scenes.tsx");
  // иконки, которые знает проверка «Бумаги», — настоящие компоненты кита
  const all = fs.readdirSync(path.join(ROOT, "src", "kit"), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => kit(f)).join("\n");
  const missing = ICONS.filter((n) => !new RegExp(`export (const|function) ${n}\\b`).test(all));
  assert.deepEqual(missing, [], "ICONS из server/lint/paper.js нет в ките");
  // builtinClips вытаскивает имена между маркерами const ART и export const CLIP_NAMES — маркеры не переименованы
  // древние войска и знамёна «Тактики»: списки линтера = списки кита
  const tl = await import("../server/lint/tactical.js");
  const arr = (f, name) => { const m = kit(f).match(new RegExp(`export const ${name}: \\w+\\[\\] = \\[([^\\]]*)\\]`)); assert.ok(m, `нет ${name} в ${f}`); return [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]); };
  assert.deepEqual(tl.ANCIENT_TYPES, arr("tactical/units.tsx", "ANCIENT_TYPES"), "ANCIENT_TYPES линтера ≠ кита");
  assert.deepEqual(tl.ANCIENT_FLAGS, arr("tactical/flags.tsx", "ANCIENT_FLAGS"), "ANCIENT_FLAGS линтера ≠ кита");
  const clips = builtinClips();
  assert.ok(clips.length >= 10 && clips.includes("cross"), `builtinClips нашёл ${clips.length} клипартов — маркеры в clipart.tsx на месте?`);
});
