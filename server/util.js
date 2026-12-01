// Мелкие общие помощники сервера.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const num = (v, lo, hi, d) => {
  v = Number(v);
  return Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : d;
};
export const sign = (n) => (n >= 0 ? "+" : "") + n;
export const stem = (f) => f.replace(/\.[^.]+$/, "");
export const fmtTime = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m} мин ${String(s).padStart(2, "0")} с` : `${s} с`;
};
/** Секунды → «м:сс» (для замечаний ИИ и лога). */
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** Код сцены без комментариев — чтобы проверки не срабатывали на раскадровку и пометки ИИ. */
export const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
/** Файл из списка по имени без расширения, без учёта регистра (имя из адреса или кода сцены). */
export const findByStem = (list, name) => list.find((f) => stem(f).toLowerCase() === String(name).toLowerCase());

/** Ответ API с ошибкой: { status: "error", message }. */
export const fail = (res, e, code = 400) =>
  res.status(code).json({ status: "error", message: e.message || String(e) });

// Кадры рендера (Remotion) берут материалы с сервера с другого порта — нужен CORS.
// cors — на маршрутах, где заголовок нужен всегда; allowCors(res) — только в ветке удачного ответа.
export const allowCors = (res) => res.set("Access-Control-Allow-Origin", "*");
export const cors = (req, res, next) => (allowCors(res), next());
