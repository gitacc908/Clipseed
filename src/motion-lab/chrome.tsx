const russianLabels: Record<string, string> = {
  "Back to draft": "К черновику",
  "Open saved reel": "Открыть ролик",
  "Choose a reel": "Выберите ролик",
  "No saved reels yet.": "Сохранённых роликов пока нет.",
  "Passage": "Фрагмент",
  "Artwork check": "Проверка иллюстраций",
  "Storyboard": "Раскадровка",
  "Cancel": "Отмена",
  "Rehearsal": "Репетиция",
  "Rehearse": "Репетировать",
  "Rehearsing": "Готовим репетицию",
  "Rehearsal range": "Фрагменты для репетиции",
  "Rehearsal unavailable": "Репетиция недоступна",
  "Restart the Studio server to load the rehearsal tools.": "Перезапустите сервер Studio, чтобы загрузить инструменты репетиции.",
  "Current animation, saved voices, no music. Nothing is added to your library.": "Новая анимация с записанными голосами, без музыки. Ролик не появится в библиотеке.",
  "Over one minute": "Больше минуты",
  "Full mix": "Со звуком",
  "Playback unavailable": "Не удалось открыть видео",
  "Playback position": "Позиция воспроизведения",
  "Playback speed": "Скорость воспроизведения",
  "Full screen": "На весь экран",
  "Full screen unavailable": "Полноэкранный режим недоступен",
  "Muted": "Без звука",
  "Sound only": "Только звук",
};

export const t = (label: string) =>
  document.documentElement.lang === "ru" ? russianLabels[label] ?? label : label;

export function LabHeader() {
  return (
    <header className="lab-header">
      <a href="/" className="brand"><img src="/clipseed/icon.png" alt="" /><strong>Clipseed</strong></a>
      <a className="lab-section" href="/motion-lab/">Motion Lab</a>
      <a className="studio" href="/"><span aria-hidden="true">←</span> {t("Back to draft")}</a>
    </header>
  );
}
