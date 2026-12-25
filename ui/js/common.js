// Окно студии — общее для всех шагов: $, api, поля окна, сохранение в localStorage, refreshUi, payload.
const $ = (id) => document.getElementById(id);
/** Поле «нажмите или перетащите файл»: подсветка при наведении, onFiles(FileList) при броске. */
function dropZone(el, onFiles) {
  el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("over"); });
  el.addEventListener("dragleave", () => el.classList.remove("over"));
  el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("over"); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); });
}
const FIELDS = ["code","text","title","subtitle","introSeconds","voice","customVoice","rate","pitch","format","quality","fps","durationMode","durationSeconds","music","musicVolume","theme","voiceMode","chatterboxLanguage","voiceAudio","voiceTiming","lumeanTemplate","elevenVoice","sfx","sfxVolume","idea","plot","plotMode","secondLookSource","secondLookTopic","longTopic","gymTopic","gymMotion","gymAnatomy","animeTopic","animeCharacter","animePalette","animeMotion","sourceLanguage","languageSource"];
// подписи загруженных файлов своей озвучки (что показывать после перезагрузки окна)
const vfInfo = (() => { try { return JSON.parse(localStorage.getItem("motion-voicefiles") || "{}"); } catch { return {}; } })();
const saveVf = () => { try { localStorage.setItem("motion-voicefiles", JSON.stringify(vfInfo)); } catch {} };
let currentJob = null, timer = null, maxSeconds = 600, lastLog = "", lastNotes = [], assets = null, lastVideo = null;

const mmss = (x) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, "0")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Плавно свернуть / развернуть блок el: apply(fold) ставит классы, высота идёт от прежней к новой за 0.25 с. При сворачивании
 *  содержимое видно, пока блок сжимается (класс — в конце); повторное нажатие посреди анимации идёт от текущей высоты.
 *  Анимации отключены в системе — сразу. */
function animateFold(el, fold, apply) {
  const from = el.offsetHeight;
  el.getAnimations().forEach((a) => a.cancel());
  apply(fold);
  el.dataset.fold = fold ? "1" : "0"; // куда идёт блок — класс при сворачивании ставится только в конце анимации
  const to = el.offsetHeight;
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (fold) apply(false);
  el.style.overflow = "hidden";
  // fill — держит конечную высоту до события конца (оно приходит с задержкой кадра — иначе блок мигнёт полной высотой)
  const a = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 250, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" });
  a.finished
    .then(() => { if (fold && el.dataset.fold === "1") apply(true); a.cancel(); el.style.overflow = ""; })
    .catch(() => { el.style.overflow = ""; }); // прервана следующим нажатием — та продолжит от текущей высоты
}

async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || r.statusText);
  return j;
}
const fill = (sel, items, val, label) => {
  sel.innerHTML = "";
  for (const it of items) { const o = document.createElement("option"); o.value = it[val]; o.textContent = it[label]; sel.appendChild(o); }
};
const values = () => Object.fromEntries(FIELDS.map((f) => [f, $(f).value]));
let defaultVoiceMode;
const save = () => { try { localStorage.setItem("motion-studio", JSON.stringify({ ...values(), defaultVoiceMode })); } catch {} };
const restore = (defaultMode) => {
  defaultVoiceMode = defaultMode;
  $("voiceMode").value = defaultMode;
  try {
    const v = JSON.parse(localStorage.getItem("motion-studio") || "{}");
    // Earlier versions saved the old default on every refresh, even without a voice selection.
    if (v.voiceMode === (v.defaultVoiceMode || "tts") || (isDemo() && v.voiceMode === "chatterbox")) delete v.voiceMode;
    for (const f of FIELDS) {
      const el = $(f);
      if (v[f] == null) continue;
      if (el.tagName === "SELECT" && ![...el.options].some((o) => o.value === v[f])) continue;
      el.value = v[f];
    }
  } catch {}
  if (!currentCard() && visibleCards.length) setStyleFields(visibleCards[0]);
};
const flash = (btn, text, back, ms = 2200) => {
  btn.textContent = text; btn.classList.add("done");
  clearTimeout(btn._flash);
  btn._flash = setTimeout(() => { btn.textContent = back; btn.classList.remove("done"); }, ms);
};
/** Кнопка копирования: сразу «Копирую…», потом «Скопировано» (зелёная) или сообщение об ошибке. */
const copyBtn = (btn, back, work, okText = "✅ Скопировано", ms = 2200) => async () => {
  if (btn._busy) return;
  btn._busy = true; clearTimeout(btn._flash); btn.classList.remove("done");
  btn.textContent = "⏳ Копирую…";
  try { await work(); flash(btn, okText, back, ms); }
  catch (e) { btn.textContent = back; alert("Не удалось скопировать: " + e.message); }
  btn._busy = false;
};
// контактный лист готовим к копированию заранее (PNG), чтобы кнопка срабатывала мгновенно
let sheetPng = null;
const prepareSheet = () => {
  const img = $("sheet");
  sheetPng = new Promise((res, rej) => {
    const go = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0);
        c.toBlob((b) => (b ? res(b) : rej(new Error("картинка не готова"))), "image/png");
      } catch (e) { rej(e); }
    };
    if (img.complete && img.naturalWidth) go(); else { img.onload = go; img.onerror = () => rej(new Error("картинка не загрузилась")); }
  });
  sheetPng.catch(() => {});
};

function refreshUi() {
  if (document.documentElement.dataset.tool === "audio") return refreshToolVoice();
  const th = $("theme").value;
  $("longControls").hidden = currentCard()?.contentForm !== "long";
  $("chalkGymControls").hidden = th !== "chalkgym";
  $("secondLookPremise").hidden = $("secondLookSource").value !== "premise";
  $("secondLookControls").hidden = th !== "secondlook";
  $("animeControls").hidden = th !== "anime";
  refreshVoice();
  markStyle();
  $("guideBtn").textContent = `📋 Скопировать инструкцию: «${guideName()}»`;
  $("rateV").textContent = $("rate").value + "%";
  $("pitchV").textContent = $("pitch").value + " Гц";
  $("musicVolumeV").textContent = $("musicVolume").value + "%";
  $("manualBox").classList.toggle("hidden", $("durationMode").value !== "manual");
  const text = $("text").value.trim();
  const paras = text ? text.split(/\n\s*\n/).filter((x) => x.trim()).length : 0;
  const est = Math.round(text.length / 14);
  $("estimate").textContent = text ? `${paras} абз. · ${text.length} символов · ≈ ${Math.floor(est / 60)}:${String(est % 60).padStart(2, "0")} речи` + demoCount(text.length) : "";
  $("estimate").classList.toggle("err", isDemo() && text.length > demoMax);
  if ($("durationMode").value === "manual") {
    const d = Number($("durationSeconds").value) || 0;
    $("durHint").textContent = (text && d < est * 0.9 ? "⚠ голос может не уместиться. " : "") + `Максимум ${maxSeconds} с.`;
  }
  save();
}

function activeTopic() {
  if ($("theme").value === "secondlook") return $("secondLookSource").value === "premise" ? $("secondLookTopic").value.trim() : "";
  if ($("text").value.trim()) return "";
  const field = currentCard()?.contentForm === "long" ? "longTopic" : { chalkgym: "gymTopic", anime: "animeTopic" }[$("theme").value];
  return field ? $(field).value.trim() : "";
}

function writerPayload() {
  const p = payload();
  const topic = activeTopic();
  if (p.theme === "secondlook" && $("secondLookSource").value === "premise") return { ...p, text:topic, fromTopic:true };
  return topic ? { ...p, text: topic, fromTopic: true } : p;
}

function payload() {
  const { secondLookSource, secondLookTopic, longTopic, gymTopic, gymMotion, gymAnatomy, animeTopic, animeCharacter, animePalette, animeMotion, ...v } = values();
  return { ...v, ...(v.theme === "chalkgym" ? { gymMotion, gymAnatomy } : {}), ...(v.theme === "anime" ? { animeCharacter, animePalette, animeMotion } : {}), voice: v.customVoice.trim() || v.voice, ...languageValues() };
}
