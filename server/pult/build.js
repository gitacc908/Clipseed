// Сборка страницы пульта: src/pult/page.tsx (AiWrapper → Scene.tsx задачи) одним файлом через esbuild,
// "remotion" подменяется своей прослойкой src/pult/remotion.tsx. ~0,1 с вместо ~7 с сборки Remotion.
// В папке страницы: index.html, props.js (props ролика), app.js + app.js.map (по карте — строки Scene.tsx в ошибках).
import fs from "fs";
import path from "path";
import { build } from "esbuild";
import { ROOT } from "../config.js";
import sceneContext from "../scene-context.cjs";

/** props — то же, что props.json для Remotion. Без sceneFile сохранён старый режим отдельного предпросмотра. */
export async function buildPage(pageDir, props, sceneFile) {
  fs.rmSync(pageDir, { recursive: true, force: true });
  fs.mkdirSync(pageDir, { recursive: true });
  try {
    await build({
      entryPoints: [path.join(ROOT, "src/pult/page.tsx")],
      outfile: path.join(pageDir, "app.js"),
      bundle: true, format: "iife", target: "chrome120", jsx: "automatic", sourcemap: true,
      alias: { remotion: path.join(ROOT, "src/pult/remotion.tsx") },
      define: { "process.env.NODE_ENV": '"production"' },
      absWorkingDir: ROOT, logLevel: "silent",
      plugins: sceneFile ? [{ name: "scene-for-job", setup(builder) {
        builder.onLoad({ filter: /Scene\.tsx$/ }, (args) => {
          if (path.resolve(args.path) === path.resolve(sceneFile)) return { contents: fs.readFileSync(sceneFile, "utf8"), loader: "tsx", resolveDir: path.join(ROOT, "agent-workspace") };
        });
        builder.onResolve({ filter: /.*/ }, (args) => {
          if (args.pluginData?.sceneResolved) return;
          const target = sceneContext.sceneRequest(args.path, args.importer, sceneFile, ROOT);
          if (target) return builder.resolve(target, { kind: args.kind, resolveDir: ROOT, pluginData: { sceneResolved: true } });
        });
      } }] : [],
    });
  } catch (e) {
    // ошибка сборки (синтаксис сцены, нет импорта) — как у Remotion: файл, строка и текст
    const msgs = (e.errors ?? []).map((m) => `${m.location ? `${m.location.file}:${m.location.line}:${m.location.column}: ` : ""}${m.text}${m.location?.lineText ? `\n    ${m.location.lineText}` : ""}`);
    throw new Error("Сборка сцены не удалась:\n" + (msgs.join("\n") || e.message));
  }
  // основа страницы как у Remotion при рендере: border-box у всех элементов, body без полей — иначе плашки с рамкой
  // и отступами шире (кит рассчитан на border-box)
  fs.writeFileSync(path.join(pageDir, "index.html"), `<!doctype html>
<html><head><meta charset="UTF-8"><style>*{box-sizing:border-box}
html,body{margin:0;width:${props.width}px;height:${props.height}px;overflow:hidden;background:#000}
#app{position:absolute;inset:0}</style></head>
<body><div id="app"></div><script src="props.js"></script><script src="app.js"></script></body></html>`);
  fs.writeFileSync(path.join(pageDir, "props.js"), `window.__PULT_PROPS=${JSON.stringify(props)};window.__PULT_VFRAME="/vframe";`);
}
