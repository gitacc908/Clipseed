// Style metadata comes from the Studio catalog in /api/options.
let visibleCards = [], styleLimits = {}, defaultLimit = 600;
const contentForm = c => c?.contentForm || "short";
const currentCard = () => visibleCards.find(card => card.id === $("theme").value);
const guideName = () => currentCard()?.name ?? "";
const RECENT_KEY = "studio-recent-styles";
function recentStyles() {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(ids) ? ids.filter(id => visibleCards.some(card => card.id === id)) : [];
  } catch { return []; }
}

function styleTile(c) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "tile"; b.dataset.id = c.id; b.dataset.form = contentForm(c);
  b.innerHTML = `<span class="pv"><img src="/examples/${c.id}.jpg" alt="" onerror="this.remove()"><i class="fmt">${c.format}</i><span class="tile-check" aria-hidden="true">✓</span></span><span class="nm">${c.name}</span><span class="tile-description">${c.text}</span>`;
  b.title = c.name + " — " + c.text;
  b.onmouseenter = () => {
    showStyleInfo(c);
    const v = document.createElement("video");
    Object.assign(v, { src: `/examples/${c.id}.mp4`, muted: true, loop: true, playsInline: true, autoplay: true });
    b.querySelector(".pv").appendChild(v);
  };
  b.onmouseleave = () => { b.querySelector("video")?.remove(); showStyleInfo(currentCard()); };
  b.onclick = () => pickStyle(c);
  return b;
}
let defaultMusicByTheme = {}, musicByTheme = {};
function applyStyleMusic(theme) {
  const music = $("music");
  const track = musicByTheme[theme] ?? defaultMusicByTheme[theme];
  music.value = [...music.options].some(option => option.value === track) ? track : "";
}
function initStyleMusic(defaults) {
  defaultMusicByTheme = defaults || {};
  const theme = $("theme").value;
  const music = $("music");
  const storageKey = "motion-music-overrides";
  const persist = () => {
    try { localStorage.setItem(storageKey, JSON.stringify(musicByTheme)); } catch {}
  };
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      musicByTheme = JSON.parse(saved) || {};
    } else {
      const previous = localStorage.getItem("motion-style-music");
      musicByTheme = JSON.parse(previous) || {};
      // The first per-style picker also saved the automatic drums-only default.
      if (previous === null && music.value) musicByTheme[theme] = music.value;
      if (previous !== null && musicByTheme.anime === "Rep Pocket - Drums and Bass.mp3") delete musicByTheme.anime;
      persist();
    }
  } catch {}
  applyStyleMusic(theme);
  music.addEventListener("change", () => {
    musicByTheme[$("theme").value] = music.value;
    persist();
  });
}
function setStyleFields(c) {
  $("theme").value = c.id;
  $("format").value = c.format;
}
function pickStyle(c) {
  const wasStory = $("theme").value === "secondlook";
  const isStory = c.id === "secondlook";
  if (wasStory !== isStory) {
    const quality = $("quality");
    const preferred = isStory ? "1080" : "720";
    let next = preferred;
    try {
      localStorage.setItem(wasStory ? "motion-story-quality" : "motion-general-quality", quality.value);
      next = localStorage.getItem(isStory ? "motion-story-quality" : "motion-general-quality") || preferred;
    } catch {}
    quality.value = [...quality.options].some(option => option.value === next) ? next : preferred;
  }
  setStyleFields(c);
  applyStyleMusic(c.id);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([c.id, ...recentStyles().filter((id) => id !== c.id)].slice(0, 4))); } catch { /* нет хранилища — без недавних */ }
  refreshUi();
}
const showStyleInfo = (c) => { $("styleInfo").innerHTML = c ? `<b>${c.name}</b> — ${c.text}` : ""; };
/** Шаг 1 раскрыт (плитки) или свёрнут в строку «Стиль · ниша · 9:16» (сворачивается, как остальные, — ui/js/steps.js). */
function setStyleOpen(open) {
  $("stepStyle").classList.toggle("collapsed", !open);
  if (open) sizeStyleInfo();
}
/** Описание под плитками — постоянной высоты, по самому длинному (плитки не прыгают при наведении); на скрытом шаге не мерится. */
function sizeStyleInfo() {
  const box = $("styleInfo");
  if (!visibleCards.length || !box.offsetParent) return;
  const keep = box.innerHTML;
  box.style.minHeight = "";
  let max = 0;
  for (const c of visibleCards) { showStyleInfo(c); max = Math.max(max, box.offsetHeight); }
  box.innerHTML = keep;
  box.style.minHeight = `${max}px`;
}
let sizeTimer = 0;
addEventListener("resize", () => { clearTimeout(sizeTimer); sizeTimer = setTimeout(sizeStyleInfo, 150); });

function renderStyles(themes, limits = {}, fallback = 600) {
  styleLimits = limits;
  defaultLimit = fallback;
  for (const b of $("contentForms").querySelectorAll("button")) {
    const group = themes.filter(c => contentForm(c) === b.dataset.form);
    b.disabled = !group.length;
    b.onclick = () => {
      const previous = contentForm(currentCard());
      if (previous === b.dataset.form) return;
      const key = form => "motion-form-" + form;
      let saved;
      try {
        localStorage.setItem(key(previous), JSON.stringify(values()));
        saved = JSON.parse(localStorage.getItem(key(b.dataset.form)));
      } catch {}
      const next = group.find(c => c.id === saved?.theme) || group[0];
      for (const field of FIELDS) {
        const el = $(field);
        const initial = el.tagName === "SELECT" ? [...el.options].find(o => o.defaultSelected)?.value ?? el.options[0]?.value : el.defaultValue;
        el.value = saved?.[field] ?? initial ?? "";
      }
      if (!saved) {
        $("voiceMode").value = defaultVoiceMode;
        $("durationSeconds").value = next.defaultSeconds || 30;
        applyStyleMusic(next.id);
      }
      $("theme").value = next.id;
      if (!saved) $("format").value = next.format;
      refreshUi();
      sizeStyleInfo();
    };
  }
  visibleCards = themes;
  const box = $("styles");
  box.innerHTML = "";
  const grid = document.createElement("div"); grid.className = "tiles";
  for (const c of visibleCards) grid.appendChild(styleTile(c));
  box.appendChild(grid);
  setStyleOpen(true); // свёрнут ли — как у остальных шагов, по нажатию на заголовок (ui/js/steps.js)
  markStyle();
}

/** Отметка выбранного стиля, строка-итог в заголовке и недавние стили (зовёт refreshUi). */
function markStyle() {
  const c = currentCard();
  const group = contentForm(c);
  $("contentForms").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.form === group)));
  document.querySelectorAll("#styles .tile").forEach(tile => {
    tile.hidden = tile.dataset.form !== group;
  });
  maxSeconds = styleLimits[c?.id] ?? defaultLimit;
  $("durationSeconds").max = maxSeconds;
  $("durationSeconds").min = c?.minSeconds ?? 3;
  $("format").disabled = group === "long";
  $("fps").disabled = !!c?.fps;
  if (group === "long") $("format").value = c.format;
  if (c?.fps) $("fps").value = c.fps;
  const preview = $("stylePreview");
  if (c && preview.dataset.style !== c.id) { preview.dataset.style = c.id; preview.pause(); preview.src = `/examples/${c.id}.mp4`; preview.poster = `/examples/${c.id}.jpg`; }
  $("selectedStyleLabel").textContent = c?.name || "Выберите стиль";
  document.querySelectorAll(".tile").forEach((t) => (t.classList.toggle("on", t.dataset.id === c?.id), t.setAttribute("aria-pressed", String(t.dataset.id === c?.id))));
  $("styleSum").textContent = c ? [c.name, c.format].join(" · ") : "";
  if (!document.querySelector(".tile:hover")) showStyleInfo(c);
  const recent = recentStyles().map((id) => visibleCards.find((x) => x.id === id)).filter((x) => x && contentForm(x) === group && x.id !== c?.id).slice(0, 3);
  const box = $("styleRecent");
  box.innerHTML = recent.length ? "<span>Недавние:</span>" : "";
  for (const r of recent) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = r.name;
    b.onclick = () => pickStyle(r);
    box.appendChild(b);
  }
}
