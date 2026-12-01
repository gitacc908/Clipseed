/**
 * Фото людей из папки people/ (сервер режет «по грудь» вокруг лица и приводит к единому тону).
 * Используется бумажной Pic person="…" и Figure.
 */
import { getInputProps } from "remotion";

export type PhotoTone = "bw" | "sepia" | "color";

const serverUrl = () => ((getInputProps() as { serverUrl?: string }).serverUrl ?? "http://127.0.0.1:3000");
const normName = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9а-яё]+/g, " ").trim();

/**
 * Фото человека из папки people/ по имени: файл — фамилия или полное имя в любом виде
 * («Matthew Ridgway» → ridgway.jpg, «Marshal Philippe Pétain» → petain.png, «Peng Dehuai» → Peng_Dehuai_1950.jpg).
 * Возвращает имя файла или null.
 */
export const findPhoto = (name?: string): string | null => {
  const files = (getInputProps() as { people?: string[] }).people ?? [];
  if (!name || !files.length) return null;
  const n = normName(name), toks = n.split(" ").filter(Boolean);
  // цифры в имени файла не мешают: patton2.jpg, Peng_Dehuai_1950.jpg
  const stems = files.map((f) => ({ f, t: normName(f.replace(/\.[^.]+$/, "").replace(/\d+/g, " ")).split(" ").filter(Boolean) }));
  // 1) файл = имя целиком; 2) все слова файла есть в имени (самый длинный); 3) фамилия (последнее слово имени) есть в имени файла
  const exact = stems.find((x) => x.t.join(" ") === n);
  if (exact) return exact.f;
  const sub = stems.filter((x) => x.t.length && x.t.every((w) => toks.includes(w))).sort((a, b) => b.t.length - a.t.length)[0];
  if (sub) return sub.f;
  const last = toks[toks.length - 1];
  const bySurname = last && last.length >= 3 ? stems.find((x) => x.t.includes(last)) : undefined;
  return bySurname ? bySurname.f : null;
};

/** Адрес обрезанного портрета размером w×h (в единицах кадра; разрешение берётся с запасом под наезд). */
export const photoUrl = (file: string, w: number, h: number, tone: PhotoTone = "bw", cut = false) => {
  // длинная сторона всегда 1400 px: адрес не меняется, когда рамка растёт с картой (новый адрес — новое фото и рывок)
  const k = 1400 / Math.max(w, h);
  return `${serverUrl()}/people/${encodeURIComponent(file)}?w=${Math.round(w * k)}&h=${Math.round(h * k)}&tone=${tone}${cut ? "&cut=1" : ""}`;
};
