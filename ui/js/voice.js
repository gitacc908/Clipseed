// Окно студии — шаг «Звук»: озвучка (голос edge-tts или своя запись), очистка шага 3.
function refreshVoice() {
  const mode = $("voiceMode").value, file = mode === "file", silent = mode === "silent", lumean = mode === "lumean", eleven = mode === "eleven";
  const providerButtons = {
    tts: "vmTts", file: "vmFile", silent: "vmSilent", lumean: "vmLumean",
    eleven: "vmEleven", chatterbox: "vmChatterbox",
  };
  for (const [name, id] of Object.entries(providerButtons)) {
    $(id).setAttribute("aria-pressed", String(name === mode));
  }
  const chatterbox = mode === "chatterbox";
  $("vmChatterbox").classList.toggle("on", chatterbox);
  $("chatterboxBox").classList.toggle("hidden", !chatterbox);
  $("storyChatterboxVoice").classList.toggle("hidden", !chatterbox || $("theme").value !== "secondlook");
  $("miraChatterboxVoice").classList.toggle("hidden", !chatterbox || $("theme").value !== "anime" || $("animeCharacter").value !== "mira");
  if (!chatterbox) $("previewStatus").classList.add("hidden");
  const viaApi = lumean || eleven; // озвучка сервисом: Lumean или ElevenLabs
  $("vmTts").classList.toggle("on", !file && !silent && !viaApi && !chatterbox);
  $("vmLumean").classList.toggle("on", lumean);
  $("vmEleven").classList.toggle("on", eleven);
  $("lumeanBox").classList.toggle("hidden", !lumean);
  $("elevenBox").classList.toggle("hidden", !eleven);
  $("apiBox").classList.toggle("hidden", !viaApi);
  $("vmFile").classList.toggle("on", file);
  $("vmSilent").classList.toggle("on", silent);
  $("silentHint").classList.toggle("hidden", !silent);
  $("fileBox").classList.toggle("hidden", !file);
  $("voiceBox").classList.toggle("hidden", file || viaApi || chatterbox);
  $("previewRow").classList.toggle("hidden", file || silent || viaApi);
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
  for (const [key, st, drop] of [["voiceAudio", "stAudio", "dropAudio"], ["voiceTiming", "stTiming", "dropTiming"]]) {
    const inf = vfInfo[key], ok = !!($(key).value && inf);
    $(drop).classList.toggle("ok", ok);
    if (ok) $(st).textContent = `✔ ${inf.name}` + (Number.isFinite(inf.seconds) ? ` · ${mm(inf.seconds)}` : "") + (inf.words ? ` · ${inf.words} слов` : "");
    else if (!$(st).dataset.busy) $(st).textContent = "нажмите или перетащите файл";
  }
  // подсказка: нет таймингов — лучше добавить; тайминги не той длины — похоже, от другой записи
  const a = $("voiceAudio").value && vfInfo.voiceAudio, t = $("voiceTiming").value && vfInfo.voiceTiming, h = $("timingHint");
  let msg = "";
  if (a && !t) msg = "⏱ Тайминги не загружены — студия распознает слова сама. Если сервис озвучки дал файл таймингов (json, srt), добавьте его: части ролика найдутся точнее.";
  else if (a && t && (t.seconds > a.seconds + 3 || t.seconds < a.seconds - Math.max(15, a.seconds * 0.05)))
    msg = `⚠ Тайминги заканчиваются на ${mm(t.seconds)}, а озвучка длится ${mm(a.seconds)} — похоже, они от другой записи.`;
  h.textContent = msg;
  h.classList.toggle("hidden", !msg);
  h.classList.toggle("err-box", msg.startsWith("⚠"));
}
/** Несколько файлов разом (mp3 + json): звук — в «Озвучку», json / srt / vtt — в «Тайминги». */
async function uploadVoiceFiles(files) {
  for (const f of [...files]) {
    const timing = /\.(json|srt|vtt)$/i.test(f.name);
    await uploadVoice(f, timing ? "voiceTiming" : "voiceAudio", timing ? "stTiming" : "stAudio");
  }
}
async function uploadVoice(file, key, st) {
  $(st).dataset.busy = "1";
  $(st).textContent = `Загрузка ${file.name}…`;
  try {
    const r = await fetch("/api/upload-voice?name=" + encodeURIComponent(file.name), { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || r.statusText);
    $(key).value = j.id;
    vfInfo[key] = { name: j.name, seconds: j.seconds, words: j.words };
    saveVf();
  } catch (e) { $(key).value = ""; delete vfInfo[key]; alert("Не удалось загрузить: " + e.message); }
  delete $(st).dataset.busy;
  refreshUi();
}

// ───────── очистка шагов 3 и 4 ─────────
const clearVoiceFiles = () => {
  $("voiceAudio").value = ""; $("voiceTiming").value = "";
  delete vfInfo.voiceAudio; delete vfInfo.voiceTiming; saveVf();
  $("previewAudio").pause(); $("previewAudio").removeAttribute("src"); $("previewAudio").classList.add("hidden");
};
$("clrText").onclick = (e) => { e.preventDefault(); $("text").value = ""; refreshUi(); };
$("clrCode").onclick = (e) => { e.preventDefault(); $("code").value = ""; refreshUi(); };
$("clrVoice").onclick = () => { clearVoiceFiles(); refreshUi(); };
$("clrStep3").onclick = () => { $("text").value = ""; $("code").value = ""; $("title").value = ""; clearVoiceFiles(); refreshUi(); };

// озвучка сервисом: выбранные голоса сохраняются вместе с шагом 3 (при открытии окна списки ещё пусты — restore их пропускает,
// поэтому выбор берётся из сохранённого шага 3)
const savedStep3 = () => { try { return JSON.parse(localStorage.getItem("motion-studio") || "{}"); } catch { return {}; } };
function fillVoices(id, items) {
  const sel = $(id), keep = sel.value || sel.dataset.initialVoice || savedStep3()[id];
  sel.innerHTML = items.map((t) => `<option value="${t.id}">${escHtml(t.label)}</option>`).join("");
  if (keep && items.some((t) => t.id === keep)) sel.value = keep;
  refreshUi(); // сохранить выбор вместе с шагом 3
}

// Lumean: голоса = шаблоны озвучки из кабинета (GET /api/lumean/templates)
async function loadLumean() {
  const st = $("apiStatus");
  st.textContent = "Загружаю голоса Lumean…";
  try {
    const r = await (await fetch("/api/lumean/templates")).json();
    if ($("voiceMode").value !== "lumean") return;
    $("lumeanKeyInput").classList.toggle("hidden", !!r.key && !r.error);
    $("lumeanKeySave").classList.toggle("hidden", !!r.key && !r.error);
    if (!r.key) { st.textContent = "Вставьте ключ API Lumean и нажмите «Сохранить ключ»."; return; }
    if (r.error) { st.textContent = "⚠ " + r.error; return; }
    fillVoices("lumeanTemplate", r.templates.map((t) => ({ id: t.id, label: `${t.name} · ${t.service}` })));
    st.textContent = r.templates.length ? `Голосов: ${r.templates.length}` : "В кабинете Lumean нет шаблонов озвучки — создайте шаблон с нужным голосом.";
  } catch (e) { st.textContent = "⚠ " + e.message; }
}

// ElevenLabs: голоса = свои голоса аккаунта (GET /api/eleven/voices)
async function loadEleven() {
  const st = $("apiStatus");
  st.textContent = "Загружаю голоса ElevenLabs…";
  try {
    const r = await (await fetch("/api/eleven/voices")).json();
    if ($("voiceMode").value !== "eleven") return;
    $("elevenKeyInput").classList.toggle("hidden", !!r.key && !r.error);
    $("elevenKeySave").classList.toggle("hidden", !!r.key && !r.error);
    if (!r.key) { st.textContent = "Вставьте ключ API ElevenLabs и нажмите «Сохранить ключ»."; return; }
    if (r.error) { st.textContent = "⚠ " + r.error; return; }
    fillVoices("elevenVoice", r.voices.map((v) => ({ id: v.id, label: v.info ? `${v.name} · ${v.info}` : v.name })));
    st.textContent = r.voices.length ? `Голосов: ${r.voices.length}` : "В аккаунте ElevenLabs нет голосов — возьмите голос из каталога.";
  } catch (e) { st.textContent = "⚠ " + e.message; }
}
const loadVoiceApi = () => ($("voiceMode").value === "eleven" ? loadEleven() : loadLumean());

const escHtml = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
async function findApiVoices() {
  const list = $("apiList"), st = $("apiStatus"), eleven = $("voiceMode").value === "eleven";
  list.innerHTML = "";
  st.textContent = "Ищу голоса…";
  try {
    const q = new URLSearchParams({ q: $("apiQ").value.trim(), gender: $("apiGender").value, lang: "ru" });
    const r = await (await fetch((eleven ? "/api/eleven/library?" : "/api/lumean/voices?") + q)).json();
    if ($("voiceMode").value !== (eleven ? "eleven" : "lumean")) return;
    if (r.error) { st.textContent = "⚠ " + r.error; return; }
    st.textContent = r.voices.length ? `Найдено голосов: ${r.voices.length}` : "Ничего не нашлось — попробуйте другой запрос.";
    for (const v of r.voices) {
      const row = document.createElement("div");
      row.className = "lv";
      const info = [v.gender, v.age, v.accent].filter(Boolean).join(", ") + (v.desc ? " · " + v.desc : "");
      row.innerHTML = `<div class="nm">${escHtml(v.name)}<small>${escHtml(info)}</small></div>`;
      if (v.preview) {
        const play = document.createElement("button");
        play.type = "button"; play.className = "mini"; play.textContent = "▶";
        play.onclick = () => { const a = $("previewAudio"); a.src = v.preview; a.classList.remove("hidden"); a.play(); };
        row.appendChild(play);
      }
      const take = document.createElement("button");
      take.type = "button"; take.className = "mini"; take.textContent = "Взять";
      take.onclick = async () => {
        take.disabled = true;
        st.textContent = eleven ? `Добавляю голос «${v.name}» в аккаунт ElevenLabs…` : `Создаю шаблон с голосом «${v.name}»…`;
        try {
          const t = eleven ? await api("/api/eleven/add", { voice: v.id, owner: v.owner, name: v.name }) : await api("/api/lumean/template", { voice: v.id, name: v.name });
          await loadVoiceApi();
          $(eleven ? "elevenVoice" : "lumeanTemplate").value = t.id;
          refreshUi();
          st.textContent = `Голос «${v.name}» добавлен и выбран.`;
        } catch (e) { st.textContent = "⚠ " + e.message; take.disabled = false; }
      };
      row.appendChild(take);
      list.appendChild(row);
    }
  } catch (e) { st.textContent = "⚠ " + e.message; }
}

function bindVoiceControls() {
  $("vmTts").onclick = () => { $("voiceMode").value = "tts"; refreshUi(); };
  $("vmFile").onclick = () => { $("voiceMode").value = "file"; refreshUi(); };
  $("vmSilent").onclick = () => { $("voiceMode").value = "silent"; refreshUi(); };
  // озвучка сервисом (Lumean, ElevenLabs): при смене сервиса каталог закрывается — в нём голоса другого сервиса
  const useApi = (mode) => { $("voiceMode").value = mode; $("apiCat").classList.add("hidden"); $("apiList").innerHTML = ""; refreshUi(); loadVoiceApi(); };
  $("vmLumean").onclick = () => useApi("lumean");
  $("vmEleven").onclick = () => useApi("eleven");
  $("vmChatterbox").onclick = () => { $("voiceMode").value = "chatterbox"; refreshUi(); };
  $("lumeanReload").onclick = loadLumean;
  $("elevenReload").onclick = loadEleven;
  const openCatalog = () => {
    $("apiCat").classList.toggle("hidden");
    if (!$("apiCat").classList.contains("hidden") && !$("apiList").children.length) findApiVoices();
  };
  $("lumeanCatalog").onclick = openCatalog;
  $("elevenCatalog").onclick = openCatalog;
  $("apiFind").onclick = findApiVoices;
  $("apiQ").addEventListener("keydown", (e) => { if (e.key === "Enter") findApiVoices(); });
  for (const [svc, load] of [["lumean", loadLumean], ["eleven", loadEleven]]) {
    $(svc + "KeySave").onclick = async () => {
      const key = $(svc + "KeyInput").value.trim();
      if (!key) return;
      try { await api(`/api/${svc}/key`, { key }); $(svc + "KeyInput").value = ""; load(); }
      catch (e) { $("apiStatus").textContent = "⚠ " + e.message; }
    };
  }

  // в любое из двух полей можно бросить и mp3, и тайминги, и оба сразу — файлы раскладываются по расширению
  for (const [inp, drop] of [["fileAudio", "dropAudio"], ["fileTiming", "dropTiming"]]) {
    $(inp).onchange = () => { if ($(inp).files.length) uploadVoiceFiles($(inp).files).finally(() => ($(inp).value = "")); };
    dropZone($(drop), uploadVoiceFiles);
  }
}
