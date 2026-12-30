// Compact Studio uses the same language preference as Full Studio.
const selector = document.querySelector('#uiLocale'),
  key = 'studio-ui-language';
let preference = 'auto';
try {
  preference = localStorage.getItem(key) || 'auto';
} catch {}
selector.value = preference;
selector.onchange = () => {
  try {
    localStorage.setItem(key, selector.value);
  } catch {}
  location.reload();
};
const russian =
  preference === 'ru' ||
  (preference === 'auto' &&
    (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('ru'));
const lang = russian ? 'ru' : 'en';
document.documentElement.lang = lang;
if (preference === 'auto') selector.options[0].textContent = lang.toUpperCase() + ' · Auto';
const terms = {
  'What If': 'Что, если',
  'Preview action': 'Проверить движение',
  'What If rehearsal': 'Репетиция «Что, если»',
  'Action to preview': 'Движение для просмотра',
  'Action frame': 'Кадр движения',
  'Pause': 'Пауза',
  'Play': 'Смотреть',
  'Render this storyboard': 'Собрать по этому плану',
  'Preparing the storyboard…': 'Готовим раскадровку…',
  'Add a topic or script to plan a preview.': 'Для просмотра добавьте тему или сценарий.',
  'Estimated timing': 'Примерный хронометраж',
  'All moves available': 'Все движения есть',
  'Hero + Sister': 'Герой и сестра',
  'Hero': 'Герой',
  'Kitchen': 'Кухня',
  'Hall': 'Прихожая',
  'Insert': 'Вставка',
  Shorts: 'Короткие',
  'Long-form': 'Длинные',
  'Video workspace': 'Формат видео',
  'Long-form production': 'Тип длинного видео',
  Stories: 'Истории',
  'Video type': 'Формат видео',
  'Video brief': 'Задание для видео',
  'Video languages': 'Языки видео',
  'Target length': 'Длительность',
  'Custom…': 'Вручную…',
  'Cast & shots': 'Актёры и кадры',
  'Art direction': 'Художественные пожелания',
  'Cast, locations, objects and camera (optional)': 'Персонажи, места, предметы и камера (необязательно)',
  'Keep her red mittens at every age. Show the little brass gears turning before the bell rings.': 'Пусть в любом возрасте она носит красные варежки. Перед звоном колокола покажите вращение маленьких латунных шестерёнок.',
  'Studio uses these notes to design the film. They stay out of the narration.': 'Студия использует эти пожелания для оформления фильма. В озвучку они не попадают.',
  'Clear notes': 'Очистить пожелания',
  'Life Arc builds a cast, moving props and painted sets for your story. Allow extra time for artwork and shot reviews.': 'Life Arc создаёт персонажей, подвижные предметы и декорации для вашего сюжета. На рисунки и проверку сцен нужно больше времени.',
  'Chapter outline': 'План по главам',
  'Continuous story': 'Цельный рассказ',
  'Match script': 'По сценарию',
  'What story should this video tell?': 'Какую историю рассказать в видео?',
  'Untitled video': 'Видео без названия',
  'Start a new video?': 'Начать новое видео?',
  'New video': 'Новое видео',
  'The style sets the frame and frame rate.': 'Формат и частоту кадров задаёт стиль.',
  'Add a topic or script to make a video.': 'Добавьте тему или сценарий для создания видео.',
  Progress: 'Ход работы',
  'Generating scene artwork': 'Создание иллюстрации сцены',
  'Matching artwork to scenes': 'Подбор иллюстраций для сцен',
  'Reviewing the artwork library': 'Проверка библиотеки иллюстраций',
  'Character reference': 'Образ персонажа',
  'Style reference': 'Образец стиля',
  'Storyboard artwork': 'Иллюстрация раскадровки',
  'Rendered frame': 'Кадр рендера',
  'Awaiting scene artwork': 'Ожидание иллюстрации сцены',
  'Scene ready': 'Сцена готова',
  'Recent stages': 'Недавние этапы',
  'Video creation progress': 'Ход создания видео',
  'Preparing narration': 'Подготовка озвучки',
  'Preparing scenes': 'Подготовка сцен',
  'Composing frames': 'Компоновка кадров',
  'Rendering animation': 'Рендер анимации',
  'Preparing renderer': 'Подготовка рендера',
  'Building the scene': 'Сборка сцены',
  'Rendering frames': 'Рендер кадров',
  'Mixing audio': 'Сведение звука',
  'Checking the video': 'Проверка видео',
  'Building contact sheets': 'Подготовка контактных листов',
  'Checking frames': 'Проверка кадров',
  'Publishing video': 'Публикация видео',
  'Checking scene code': 'Проверка кода сцены',
  'Preparing footage': 'Подготовка видеоматериалов',
  'Preparing artwork': 'Подготовка иллюстраций',
  'Writing narration': 'Написание текста',
  'Planning scenes': 'Планирование сцен',
  'Composing video': 'Создание видео',
  'Waiting for artwork': 'Ожидание иллюстраций',
  'Joining video parts': 'Склейка частей',
  'Checking artwork': 'Проверка иллюстраций',
  'Rendering video': 'Рендер видео',
  'Translating narration': 'Перевод текста',
  'Parts ready': 'Готово частей',
  'Editions ready': 'Готово версий',
  Frames: 'Кадры',
  Assembly: 'Склейка',
  Updates: 'Обновления',
  'App updates': 'Обновления приложения',
  'Check again': 'Проверить снова',
  'This style needs setup': 'Стилю нужна настройка',
  'Make anyway': 'Всё равно создать',
  OK: 'ОК',
  'Checking for updates…': 'Проверяем обновления…',
  'Install and restart': 'Установить и перезапустить',
  'Restore previous version': 'Восстановить прежнюю версию',
  'You have the latest version.': 'У вас последняя версия.',
  'No release has been published yet.': 'Релиз пока не опубликован.',
  'An interrupted installation needs recovery.': 'Требуется восстановить прерванное обновление.',
  'Waiting for Clipseed to restart…': 'Ждём перезапуска Clipseed…',
  'Installing and checking Clipseed…': 'Устанавливаем и проверяем Clipseed…',
  'Browse styles': 'Все стили',
  'Visual styles': 'Стили видео',
  'Search styles': 'Поиск стилей',
  'No matching styles': 'Стили не найдены',
  'Show more styles': 'Показать ещё',
  'Export / Render': 'Сборка и экспорт',
  'Rendered video': 'Готовое видео',
  'Final': 'Готово',
  'Expand': 'Развернуть',
  'Restart video': 'С начала',
  'Toggle stage fullscreen': 'Полноэкранный режим',
  'This export is no longer available.': 'Этот ролик больше недоступен.',
  'Writer account': 'Аккаунт сценариста',
  'Asset library': 'Библиотека материалов',
  'Scene code editor': 'Редактор кода сцены',
  'Scene.tsx': 'Scene.tsx',
  'Generated scene': 'Сгенерированная сцена',
  'Saved to this draft': 'Сохранено в черновике',
  'New scene': 'Новая сцена',
  'Unsaved changes': 'Несохранённые изменения',
  'Scene code saved.': 'Код сцены сохранён.',
  'Paste scene code here, or use Make video to generate a scene.': 'Вставьте код сцены или нажмите «Создать видео».',
  'Paste the complete Scene.tsx here.': 'Вставьте сюда полный код Scene.tsx.',
  'Narration used for this render': 'Текст озвучки для рендера',
  'Enter the narration that matches these scenes.': 'Введите текст озвучки для этих сцен.',
  'Render log': 'Журнал рендера',
  'Save code': 'Сохранить код',
  'Render scene': 'Собрать сцену',
  'Watch render': 'Смотреть видео',
  'In the render queue': 'В очереди на рендер',
  'Feature comparison': 'Сравнение возможностей',
  'Untitled reel': 'Новый ролик',
  'Topic & mode': 'Тема и режим',
  'Creative & voice': 'Стиль и голос',
  'Render & export': 'Сборка и экспорт',
  Writer: 'Сценарист',
  New: 'Новый',
  'Full Studio': 'Все инструменты',
  Create: 'Создать',
  'Preview & exports': 'Видео и экспорт',
  Autopilot: 'Автопилот',
  'Manual cues': 'Ручные указания',
  'AI-assisted writing, pacing and scene selection': 'ИИ подберёт текст, темп и сцены',
  'Direct the writer with your own shot and pacing notes': 'Задайте сценаристу кадры и темп',
  'Edit cues': 'Указания',
  'Topic prompt': 'Тема',
  'Paste script': 'Сценарий',
  'Narration script': 'Текст озвучки',
  'What should this reel teach or show?': 'Что должен показать или объяснить ролик?',
  'Paste the narration, with a blank line between passages.':
    'Вставьте текст озвучки. Разделите абзацы пустой строкой.',
  'Auto length': 'По голосу',
  'Scene plan': 'План сцен',
  'Title card': 'Заставка',
  'Style assets': 'Материалы стиля',
  'Visual style': 'Стиль видео',
  'Audio & voice track': 'Озвучка и звук',
  'Voice settings': 'Настройки голоса',
  Sample: 'Послушать',
  Upload: 'Загрузить',
  'Sound FX': 'Эффекты',
  Off: 'Выкл.',
  Low: 'Тихо',
  Normal: 'Обычные',
  High: 'Громко',
  'Music · None': 'Без музыки',
  Draft: 'Черновик',
  'Draft saved': 'Сохранено',
  'New draft': 'Черновик',
  'Make video': 'Создать видео',
  'Making video…': 'Создаём видео…',
  'Make another video': 'Создать ещё видео',
  'Studio is busy': 'Студия занята',
  'Sending…': 'Отправляем…',
  Productions: 'Ролики в работе',
  'Studio is full': 'Студия загружена',
  'Waiting for the renderer': 'Ждёт очереди рендера',
  'next in line': 'следующий',
  '9:16 Reel': '9:16 Рилс',
  '16:9 Wide': '16:9 Видео',
  '1:1 Square': '1:1 Квадрат',
  'Stage view': 'Просмотр',
  Preview: 'Просмотр',
  Render: 'Сборка',
  Exports: 'Экспорт',
  'Style preview': 'Пример стиля',
  'Export ready': 'Видео готово',
  'Render status': 'Ход сборки',
  Idle: 'Ожидание',
  'In progress': 'В работе',
  Starting: 'Запуск',
  Complete: 'Готово',
  Failed: 'Ошибка',
  Stopped: 'Остановлено',
  Interrupted: 'Прервано',
  'Needs input': 'Нужно действие',
  'Your next render will appear here.': 'Здесь появится ход сборки.',
  'The video is ready to play or download.': 'Готовое видео можно посмотреть и скачать.',
  flagged: 'с замечанием',
  'The video is saved. The frame review flagged it: check it before posting.': 'Видео сохранено. Проверка кадров отметила его: посмотрите перед публикацией.',
  'The frame review flagged this video. It is saved; check it before posting.': 'Проверка кадров отметила это видео. Оно сохранено; посмотрите его перед публикацией.',
  'The frame review could not run. The video is saved unchecked.': 'Проверка кадров не выполнилась. Видео сохранено без проверки.',
  'The frame review passed, with points it could not confirm:': 'Проверка кадров пройдена; подтвердить не удалось:',
  'See the checked frames': 'Проверенные кадры',
  'Checking shot selection': 'Проверка подбора кадров',
  'Sending to Studio…': 'Отправляем в студию…',
  'Reconnecting to Studio…': 'Восстанавливаем связь…',
  Stop: 'Остановить',
  'Play export': 'Смотреть видео',
  'Project exports': 'Экспорт проекта',
  'Recent exports': 'Готовые видео',
  'View all': 'Все видео',
  'Completed videos will appear here.': 'Здесь появятся готовые видео.',
  'Beats and visual cues': 'События и визуальные подсказки',
  'Describe a beat, shot or reveal per line.': 'Опишите по одному событию или кадру на строку.',
  'Generate plan': 'Создать план',
  Done: 'Готово',
  'Instructions for the storyboard writer': 'Указания для сценариста',
  'Specify framing, timing or transitions.': 'Задайте кадры, темп или переходы.',
  'Open scene code editor': 'Редактор кода сцены',
  Title: 'Заголовок',
  'Optional opening title': 'Заголовок заставки',
  Subtitle: 'Подзаголовок',
  'Optional second line': 'Вторая строка',
  'Card duration (seconds)': 'Длительность заставки (сек.)',
  'Reel languages': 'Языки видео',
  'Source language': 'Язык исходника',
  'Export a video for each selected language': 'Создать отдельное видео на каждом выбранном языке',
  'Detect automatically': 'Определять автоматически',
  'Voice & music': 'Голос и музыка',
  Narration: 'Озвучка',
  'Chatterbox · local': 'Chatterbox · локально',
  'No narration': 'Без озвучки',
  'Uploaded voice': 'Загруженный голос',
  'Edge voice': 'Голос Edge',
  'Chatterbox language': 'Язык Chatterbox',
  'Music track': 'Музыка',
  'No music': 'Без музыки',
  'All voice providers': 'Все сервисы озвучки',
  'Render settings': 'Настройки видео',
  Frame: 'Формат',
  'Vertical · 9:16': 'Вертикальный · 9:16',
  'Landscape · 16:9': 'Горизонтальный · 16:9',
  'Square · 1:1': 'Квадрат · 1:1',
  Resolution: 'Разрешение',
  'Frame rate': 'Частота кадров',
  Duration: 'Длительность',
  'Match narration': 'По голосу',
  'Set seconds': 'Вручную',
  Seconds: 'Секунды',
  'Start a new reel?': 'Начать новый ролик?',
  'This clears the current brief and its settings. Your exported videos stay in the library.':
    'Текущий черновик и его настройки будут сброшены. Готовые ролики сохранятся в библиотеке.',
  'Keep editing': 'Вернуться',
  'New reel': 'Новый ролик',
  Narrator: 'Рассказчик',
  'Uploaded narration': 'Загруженная озвучка',
  'Music and sound effects only': 'Только музыка и эффекты',
  English: 'Английский',
  Russian: 'Русский',
  Chinese: 'Китайский',
  Japanese: 'Японский',
  Korean: 'Корейский',
  Spanish: 'Испанский',
  Portuguese: 'Португальский',
  'Loading…': 'Загрузка…',
  'Long script': 'Длинный сценарий',
  Auto: 'Авто',
  Close: 'Закрыть',
  'Interface language': 'Язык интерфейса',
  'Play video': 'Воспроизвести',
  'Pause video': 'Пауза',
  'Mute video': 'Выключить звук',
  'Unmute video': 'Включить звук',
  'Add a topic or script first.': 'Сначала добавьте тему или сценарий.',
  'Writing scene plan…': 'Создаём план сцен…',
  'Scene plan saved.': 'План сцен сохранён.',
};
const dynamic = (s) => {
  if (terms[s]) return terms[s];
  if (s.startsWith("Available on GitHub: ")) return s.replace("Available on GitHub", "Доступно на GitHub");
  if (/^Scene \d+ \/ \d+$/.test(s)) return s.replace('Scene', 'Сцена');
  const a = s.match(/^(\d+) available$/);
  if (a) return a[1] + ' стиля';
  const v = s.match(/^(\d+) videos?$/);
  if (v) return v[1] + ' видео';
  const running = s.match(/^(\d+) (running|recent)$/);
  if (running) return (running[2] === 'running' ? 'В работе: ' : 'Недавние: ') + running[1];
  const position = s.match(/^position (\d+)$/);
  if (position) return 'место ' + position[1];
  const e = s.match(/^(\d+) editions$/);
  if (e) return 'Версий: ' + e[1];
  const count = s.match(/^(Parts ready|Editions ready|Frames|Render|Assembly) (\d+(?:\/\d+|%))$/);
  if (count) return terms[count[1]] + ' ' + count[2];
  const list = s.split(' · ');
  if (/^\d+ new drawings?$/.test(s)) return 'Новых рисунков ' + s.split(' ')[0];
  if (list.length > 1) return list.map(dynamic).join(' · ');
  return s;
};
if (russian) {
  const excluded =
    'script,style,textarea,#projectName,#lastCut,#exportList,#recent,#renderError,#renderFlagList,#voiceFile,#compositionLine,.production-open strong';
  function translateText(node) {
    if (!node.parentElement || node.parentElement.closest(excluded)) return;
    const value = node.nodeValue,
      trimmed = value.trim();
    if (!trimmed) return;
    const translation = dynamic(trimmed);
    if (translation !== trimmed) node.nodeValue = value.replace(trimmed, translation);
  }
  function translateElement(el) {
    for (const a of ['aria-label', 'title', 'placeholder']) {
      const v = el.getAttribute(a);
      if (v && terms[v] && terms[v] !== v) el.setAttribute(a, terms[v]);
    }
  }
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) return translateText(node);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    translateElement(node);
    const tree = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (tree.nextNode()) {
      const n = tree.currentNode;
      if (n.nodeType === Node.TEXT_NODE) translateText(n);
      else translateElement(n);
    }
  }
  walk(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (r.type === 'characterData') translateText(r.target);
      else translateElement(r.target);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-label', 'title', 'placeholder'],
  });
}
