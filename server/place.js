// «Хроника»: место ролика (<StockStage place="Saint Petersburg, Neva, Gulf of Finland">) — общее для подбора стоков
// (server/stock.js), проверки кадров Claude (server/stockcheck.js) и проверки кода (server/lint/stock.js).
const PLACE_STOP = new Set(["saint", "sankt", "river", "city", "gulf", "lake", "mount", "island", "islands", "north", "south", "east", "west", "great", "port", "bay", "sea", "old", "new", "the", "of"]);
export const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** «Saint Petersburg, Neva, -Florida» → [{ name: "Saint Petersburg", keys: ["petersburg"] }, { name: "Neva", keys: ["neva"] }],
 *  у массива names.not = ["florida"] — тёзки: описание с этим словом местом не считается (Сент-Питерсберг во Флориде). */
export const placeNames = (place) => {
  const parts = String(place ?? "").split(/[,;]/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const names = parts.filter((p) => !p.startsWith("-")).slice(0, 6).map((name) => {
    const words = fold(name).split(/[^a-zа-яё0-9]+/).filter((w) => w.length >= 3);
    const keys = words.filter((w) => w.length >= 4 && !PLACE_STOP.has(w));
    return { name, keys: keys.length ? keys : words.slice(-1) };
  }).filter((p) => p.keys.length);
  names.not = parts.filter((p) => p.startsWith("-")).map((p) => fold(p.slice(1)).trim()).filter((w) => w.length >= 3);
  return names;
};
/** Есть ли в тексте одно из мест (по ключевым словам, без учёта регистра и диакритики) и нет ли тёзки из names.not. */
export const mentionsPlace = (text, names) => {
  const t = fold(text);
  return !(names.not ?? []).some((k) => t.includes(k)) && names.some((p) => p.keys.some((k) => t.includes(k)));
};
/** Запрос кадра показывает место (вода, город, улица, погода, природа) — в нём должно быть название места. */
export const SCENERY = /\b(sea|ocean|river|water|waves?|coast|shore|beach|bay|gulf|lake|harbou?r|port|island|city|cityscape|street|skyline|aerial|embankment|bridge|canal|storm\w*|rain\w*|snow\w*|wind\w*|fog\w*|flood\w*|forest|park|square|town|village|landscape|sunset|sunrise|dam|barrier)\b/i;
