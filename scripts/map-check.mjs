// Проверочный лист карт: временный сервер на отдельном порту (рабочий сервер не трогаем) → 12 кадров MapCheck → одна картинка.
// Запуск: node scripts/map-check.mjs   Результат: .cache/map_check/map_check.jpg (и кадры там же; renders/ — ролики пользователя, не трогаем)
import { spawn, execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.CHECK_PORT) || 3999;
const OUT = path.join(ROOT, ".cache", "map_check");
const N = 12;
fs.mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: "ignore", windowsHide: true });
const stop = () => { try { server.kill(); } catch {} };
process.on("exit", stop);

try {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/`); if (r.ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const props = path.join(OUT, "props.json");
  fs.writeFileSync(props, JSON.stringify({ durationInSeconds: N, fps: 30, width: 1920, height: 1080, title: "", subtitle: "", segments: [], voiceDelay: 0, musicFile: "", musicVolume: 0, theme: "tactical", serverUrl: `http://127.0.0.1:${PORT}`, people: [] }));
  const cli = path.join(ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js");
  for (let i = 0; i < N; i++) {
    const file = path.join(OUT, `check_${String(i).padStart(2, "0")}.png`);
    process.stdout.write(`кадр ${i + 1}/${N}… `);
    execFileSync(process.execPath, [cli, "still", "src/demos/index.tsx", "MapCheck", file, `--props=${props}`, `--frame=${i * 30 + 20}`, "--gl=angle", "--timeout=900000", "--log=error"], { cwd: ROOT, stdio: "inherit" });
    console.log("готово");
  }
  // склейка 4×3 через ffmpeg
  const inputs = Array.from({ length: N }, (_, i) => ["-i", path.join(OUT, `check_${String(i).padStart(2, "0")}.png`)]).flat();
  const scaled = Array.from({ length: N }, (_, i) => `[${i}:v]scale=960:540[v${i}]`).join(";");
  const stack = Array.from({ length: N }, (_, i) => `[v${i}]`).join("") + `xstack=inputs=${N}:layout=` +
    Array.from({ length: N }, (_, i) => `${(i % 4) * 960}_${Math.floor(i / 4) * 540}`).join("|");
  const sheet = path.join(OUT, "map_check.jpg");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", `${scaled};${stack}`, "-q:v", "3", sheet], { stdio: "inherit" });
  console.log("Лист: " + sheet);
} finally {
  stop();
}
