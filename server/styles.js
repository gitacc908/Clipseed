// Studio displays this catalog in order and uses its first style for new drafts.
export const STYLES = [
  {
    id: "chalkgym",
    label: "Chalkboard Gym",
    name: "Зал с мелом",
    text: "Миниатюрный спортзал: шарнирный атлет, счетчики повторов, журнал на доске и сравнение результатов.",
    format: "9:16",
  },
  {
    id: "anime",
    label: "Anime/Cartoon Explainer",
    name: "Аниме-эксплейнер",
    text: "Короткое объяснение с постоянным рисованным ведущим, анимированными позами, акцентами манги и схемами по словам диктора.",
    format: "9:16",
  },
  {
    id: "secondlook",
    label: "Second Look",
    name: "Second Look",
    text: "Иллюстрированная загадка в трёх кадрах: присмотритесь к детали и сделайте выбор.",
    format: "9:16",
  },
];

// Existing Blender scripts use this theme/niche pair for anatomical shots and GainScan workouts.
export const isFitness = ({ theme, niche }) => theme === "stock" && niche === "fitness";
const blenderStyle = { id: "stock", format: "9:16" };

// These IDs can still occur in local batch files with already-authored scene code.
export const isArchivedStyle = params => !isFitness(params) &&
  ["paper", "stickman", "flat", "tactical", "stock", "lesson"].includes(params.theme);

export function requestStyle(theme, niche) {
  if (isFitness({ theme, niche })) return blenderStyle;
  const style = theme == null || theme === "" ? STYLES[0] : STYLES.find(s => s.id === theme);
  if (!style || niche) throw new Error("Выберите доступный стиль на шаге 1.");
  return style;
}
