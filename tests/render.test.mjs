// Тесты отрисовки: проверочные наборы студии (src/demos) рендерятся в нескольких кадрах — падение любого элемента
// (персонажи, эффекты, клипарты, фоны, схемы, карты, бумага) ловится здесь. Проект собирается один раз.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 3997;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "studio-render-"));
const CLI = path.join(ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js");
const BUNDLE = path.join(TMP, "bundle");
let server, serverLog = "";

const backgrounds = fs.existsSync(path.join(ROOT, "backgrounds")) ? fs.readdirSync(path.join(ROOT, "backgrounds")).map((f) => f.replace(/\.[^.]+$/, "")) : [];
const clipart = fs.existsSync(path.join(ROOT, "clipart")) ? fs.readdirSync(path.join(ROOT, "clipart")).map((f) => f.replace(/\.[^.]+$/, "")) : [];
const PROPS = path.join(TMP, "props.json");
fs.writeFileSync(PROPS, JSON.stringify({ serverUrl: `http://127.0.0.1:${PORT}`, durationInSeconds: 40, fps: 30, width: 1920, height: 1080, backgrounds, clipart, characters: ["caveman", "modern"], people: [] }));

function still(comp, frame) {
  const out = path.join(TMP, `${comp}_${frame}.png`);
  const r = spawnSync(process.execPath, [CLI, "still", BUNDLE, comp, out, `--frame=${frame}`, `--props=${PROPS}`, "--log=error", "--timeout=240000"], { cwd: ROOT, encoding: "utf8", windowsHide: true });
  return { code: r.status, out, err: (r.stderr || "") + (r.stdout || "") };
}

before(async () => {
  server = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), STUDIO_RENDERS: path.join(TMP, "r"), STUDIO_SHOTS: path.join(TMP, "s"), STUDIO_JOBS: path.join(TMP, "jobs"), STUDIO_PREVIEW_ROOT: path.join(TMP, "studio-preview") }, windowsHide: true });
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/options`)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const b = spawnSync(process.execPath, [CLI, "bundle", "src/demos/index.tsx", `--out-dir=${BUNDLE}`], { cwd: ROOT, encoding: "utf8", windowsHide: true });
  assert.equal(b.status, 0, "сборка проекта: " + (b.stderr || "").slice(-1500));
});
after(() => {
  server?.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// набор → кадры (30 к/с)
const CASES = {
  StickCheck: [0, 20, 60, 150, 250],     // лист поз, лист эмоций, сценка: ходьба, жесты, речь
  StickFx: [40, 150, 250],               // ночь у костра, жаркая пустыня, снег и злость
  ClipCheck: [0, 60, 150, 240, 280],     // все клипарты, ряд с подписью, перечёркивание, бросок копья
  ExplainCheck: [5, 100, 190, 280, 370, 460, 550, 640, 730, 820, 910, 1000], // 12 схем и шаблонов
  SceneCheck: [60],                       // все фоны кодом и погода
  AnimalCheck: [10],
  BackdropCheck: [40],                    // фоны и животные пользователя
  FixCheck: [40],                         // глаза ×, сон, предметы в руке
  ActionCheck: [15, 45, 130],             // действия, речь с жестами, поднять/положить/бросить предмет
  StickLive: [45, 87, 222, 300, 456, 552, 610, 690], // лев крадётся и атакует, пузыри, огонь трением, ноша и крик, тычок копьём, падение
  StickFix: [45, 190, 300, 371, 560, 650], // пузырь у края при наезде, надписи на картинке, кресты по словам и по зайцу, ряд клипартов, стрелки без точек, ноша
  TacticalDemo: [30, 150, 330],       // «Тактика»: заставка главы, рельеф с подписями, наезд на Седан с фишками и командиром (нужен интернет для плиток рельефа)
  PaperFxDemo: [30, 150],
  PaperFx3Demo: [30, 150],
  PaperFx4Demo: [30],
  LayoutCheck: [66, 138, 210, 282, 354, 426, 498, 570, 642, 714, 786], // 11 раскладок кадра, конец каждой сцены
  PaperFx5Demo: [30],
  IconSheet: [0],
  // ниши поверх paper: синька (технологии) и гроссбух (финансы) — оформление, иконки, материалы
  NicheCheck: [60, 150, 250, 330],        // чертежи на кальке, фишинг, цветные вырезки, столбики на синьке
  NicheFinanceCheck: [60, 150, 250, 330], // табло, столбик с газетой, банк и счётчик, слова на листках + пометка
  MediaTechCheck: [90, 210, 330],         // терминал, браузер с пометкой в адресе и кликом, шифр и печать
  MediaFinanceCheck: [90, 210, 330],      // бегущая лента и табло, телефон банка, названия компаний
  IconSheetNiche: [0],                    // иконки ниш цветными вырезками
  IconSheetLine: [0],                     // иконки ниш калькой на синьке
  PilotFinance: [75, 99, 183, 189, 276, 283], // заставка-газета и её уход, удар штампа, уход в шредер
  PilotTech: [75, 97, 183, 188, 277],     // заставка — штамп чертежа и её уход, glitch, scan
  PilotFinance2: [97, 101, 185, 192],     // receipt, riffle
  PilotTech2: [93, 97, 185],              // pixel
  PilotCrime: [30, 75, 99, 160, 185],     // папка дела печатается, штамп, уход вправо; иконки досье; stamp «GUILTY»
  DossierPilot: [75, 285, 375, 615],      // досье: папка, доска с нитью, цензура, бирка и лента
  FlatCheck: [60, 200, 330, 450, 585, 690, 855], // плоский: система, Земля и ракета, пояс, газовый гигант и комета, удар, звёзды, чёрная дыра
  FlatMoon: [90, 230, 310, 420, 600],    // плоский, как пишет ИИ: Луна на орбите, исчезает, приливы, ось качается
  FlatSurface: [60, 108, 150, 315, 420, 480, 600, 720], // плоский на Земле: космос, вспышка перехода, город и космонавт, вулкан, цунами, потоп, ледник, флаг
  ChartFinanceCheck: [40, 120, 250],      // площадь с событиями и биркой, свечи на лог-шкале
  ChartTechCheck: [40, 120, 250],         // полёт камеры вдоль линии (chartPt), линия на кальке
  NetTechCheck: [40, 75, 140, 215],       // сеть: заражение, DDoS, разрыв связи
  MoneyFlowCheck: [60, 200],              // поток денег: монеты, толщина, таблички
  AiTechCheck: [30, 60, 95, 140, 160, 245], // плата и ток, нырок в чип, нейросеть: волна, ответ, обучение
  AiPaperCheck: [70, 220],                // нейросеть на бумаге, зелёная плата
};
for (const [comp, frames] of Object.entries(CASES)) {
  test(`отрисовка: ${comp}`, { timeout: 900000 }, () => {
    for (const f of frames) {
      const r = still(comp, f);
      assert.equal(r.code, 0, `${comp} кадр ${f} упал:\n${r.err.slice(-1500)}`);
      assert.ok(fs.statSync(r.out).size > 20000, `${comp} кадр ${f}: пустая картинка`);
    }
  });
}
