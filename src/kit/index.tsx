/**
 * Paper-cut KIT — готовые кирпичики для сцен в стиле «бумажная аппликация».
 *
 * Правила:
 *  • Координаты — в «единицах» холста: 1920×1080 для 16:9, 1080×1920 для 9:16, 1080×1080 для 1:1.
 *    Реальный размер кадра kit подгоняет сам (внутри <Stage>).
 *  • x, y — ЦЕНТР элемента.
 *  • Всё время (at, until, from, to) — в секундах от начала видео (абсолютное).
 *
 * Код разложен по модулям src/kit/core/ (theme, hooks, stage, item, captions, shot, vox); этот файл их собирает,
 * поэтому сцены и остальной кит импортируют всё отсюда, как раньше.
 */
export * from "./core/theme";
export * from "./core/hooks";
export * from "./core/stage";
export * from "./core/item";
export * from "./core/captions";
export * from "./core/shot";
export * from "./core/vox";
