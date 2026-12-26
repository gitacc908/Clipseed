/**
 * Звуковые эффекты. Компоненты студии сами отмечают события («предмет выпрыгнул», «крест», «наезд камеры»)
 * меткой в логе рендера; сервер собирает метки и подмешивает звуки из assets/sfx (свои — из папки sfx/) к голосу.
 * ИИ ничего про звук писать не нужно.
 *
 *   [SFX] время|имя|громкость — короткий звук в момент времени
 *   [AMB] время|имя|громкость — фоновая петля (костёр, дождь, ветер): метка 4 раза в секунду, пока источник в кадре
 */
type Clk = { frame: number; fps: number };

/** Короткий звук name в момент at (сек). Срабатывает ровно в одном кадре — первом, где t ≥ at. */
export const sfx = (clk: Clk, name: string, at: number | null | undefined, vol = 1, pan?: number) => {
  if (!name || at == null || !Number.isFinite(at) || at < 0) return;
  if (clk.frame === Math.ceil(at * clk.fps - 1e-6)) console.warn(`[SFX] ${at.toFixed(3)}|${name}|${vol.toFixed(2)}${pan==null?"":"|"+Math.max(-1,Math.min(1,pan)).toFixed(2)}`);
};

/** Начало сцены (Shot) в момент at — метка «[SHOT] время» в первом кадре сцены: студия берёт по кадру на сцену в контактный лист. */
export const shotMark = (clk: Clk, at: number) => {
  if (Number.isFinite(at) && at >= 0 && clk.frame === Math.ceil(at * clk.fps - 1e-6)) console.warn(`[SHOT] ${at.toFixed(3)}`);
};

/** Фоновая петля name, пока on (источник виден в кадре). */
export const ambient = (clk: Clk, name: string, on: boolean, vol = 1) => {
  if (!on) return;
  const step = Math.max(1, Math.round(clk.fps / 4));
  if (clk.frame % step === 0) console.warn(`[AMB] ${(clk.frame / clk.fps).toFixed(2)}|${name}|${vol.toFixed(2)}`);
};
