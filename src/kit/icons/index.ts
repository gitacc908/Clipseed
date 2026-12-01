/**
 * Иконки по темам. Каждая группа — свой файл в этой папке:
 *   money.tsx        — деньги
 *   charts.tsx       — графики
 *   institutions.tsx — банки, государство, биржа, магазин, офис
 *   people.tsx       — люди
 *   trade.tsx        — торговля и логистика
 *   resources.tsx    — нефть, газ, золото, зерно, энергия
 *   concepts.tsx     — экономические понятия
 *   world.tsx        — флаги, сделки
 *   tech.tsx         — технологии и кибербез (у всех ещё line — «чертёж на синьке»)
 *   tech2.tsx        — технологии, второй набор (монитор, роутер, GPU, камера, троян, база данных…)
 *   finance.tsx      — финансы, второй набор (купюра, банкомат, акция, облигация, бык и медведь…)
 *   common.tsx       — общие для ниш (песочные часы, шкала, лупа, календарь)
 *   crime.tsx        — досье (наручники, жетон, следы)
 * Новую группу: создайте файл рядом (по образцу) и добавьте строку export * ниже,
 * затем впишите имена в AGENT.md (раздел «Фигуры»).
 */
export * from "./money";
export * from "./charts";
export * from "./institutions";
export * from "./people";
export * from "./trade";
export * from "./resources";
export * from "./concepts";
export * from "./world";
export * from "./tech";
export * from "./tech2";
export * from "./finance";
export * from "./common";
export * from "./crime";
