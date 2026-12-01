// Страница пульта рендера: React рисует ролик (AiWrapper — как композиция AiScene у Remotion) на кадре, который
// присылает server/pult/render-part.mjs (window.__pult.seek). Кадр готов, когда закрыты все delayRender, загружены
// шрифты и все картинки (в том числе кадры видео). "remotion" здесь — своя прослойка (./remotion.tsx).
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { PultProvider, renderIdle, pendingLabels, type VideoConfig } from "./remotion"; // тот же модуль, что "remotion" кита
import { AiWrapper } from "../AiWrapper";
import { defaultProps, type BaseProps } from "../types";

const input = (globalThis as unknown as { __PULT_PROPS: Partial<BaseProps> }).__PULT_PROPS;
const props: BaseProps = { ...defaultProps, ...input };
const root = createRoot(document.getElementById("app")!);
const config: VideoConfig = {
  fps: props.fps, width: props.width, height: props.height,
  durationInFrames: Math.max(1, Math.round(props.durationInSeconds * props.fps)), id: "AiScene", defaultProps: {}, props,
};
const draw = (frame: number) =>
  flushSync(() => root.render(<PultProvider frame={frame} config={config}><AiWrapper {...props} /></PultProvider>));

// картинка не загрузилась — ещё две попытки, потом ошибка (как Img у Remotion); причину сети допишет render-part.mjs
const tries = new Map<string, number>();
const images = async () => {
  for (let round = 0; round < 3; round++) {
    await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))));
    const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.getAttribute("src"));
    if (!broken.length) return;
    for (const i of broken) {
      const src = i.getAttribute("src")!, n = (tries.get(src) ?? 0) + 1;
      if (n > 2) throw new Error(`Error loading image with src: ${src}`);
      tries.set(src, n);
      await new Promise((r) => setTimeout(r, 500 * n));
      i.src = src; // повтор запроса
    }
  }
};
// После continueRender (ответ сервера — подбор стоков, портрет) React перерисовывает сцену не сразу: даём ему
// задачу и рисуем кадр ещё раз синхронно, пока не останется ни ожиданий, ни незагруженных картинок.
const settle = async (frame: number) => {
  for (let k = 0; k < 50; k++) {
    await renderIdle();
    await new Promise((r) => setTimeout(r, 0));
    draw(frame);
    await document.fonts.ready;
    await images();
    if (pendingLabels().length === 0 && [...document.images].every((i) => i.complete)) break;
  }
};
(window as unknown as { __pult: unknown }).__pult = {
  pending: pendingLabels,
  // стек страницы puppeteer не передаёт — кладём его в текст ошибки, render-part.mjs переведёт строки в Scene.tsx
  seek: async (frame: number) => {
    try { draw(frame); await settle(frame); } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      throw new Error(`${err.message}\n__STACK__\n${err.stack ?? ""}`);
    }
  },
};
