// Окно студии — шаг «Сборка»: сборка, видео, замечания, история; очистка шага 4.
// ── шаг 4: рендер ──
function motionMoment(jobId, theme) {
  const button = $("openMotionMoment");
  button.classList.toggle("hidden", !jobId || !["chalkgym","anime","secondlook","gymmotion","gymcomic","stickstory","chronicle","ifyou","gainscan"].includes(theme) || isDemo());
  button.onclick = () => {
    const video = $("video");
    video.pause();
    location.assign("/motion-lab/?" + new URLSearchParams({ job:jobId, t:String(video.currentTime) }));
  };
}
function showComposition(j) {
  const active = j?.status === "running";
  const count = $("frameCount");
  count.classList.toggle("hidden", !active || !j.totalFrames);
  if (active && j.totalFrames) count.textContent = `Готово кадров: ${j.rendered} / ${j.totalFrames}`;
  const image = $("composingPreview");
  if (active && j.previewUrl) {
    if (image.getAttribute("src") !== j.previewUrl) {
      image.onload = () => image.classList.remove("hidden");
      image.onerror = () => image.classList.add("hidden");
      image.src = j.previewUrl;
    }
  } else {
    image.onload = null;
    image.onerror = null;
    image.classList.add("hidden");
    image.removeAttribute("src");
  }
}

function showJob(j) {
  showComposition(j);
  showMetrics("jobMetrics", j.metrics);
  $("stage").textContent = j.status === "queued" ? `В очереди (${j.queuePos})` : j.stage;
  $("pct").textContent = j.status === "running" || j.status === "done" ? j.progress + "%" : "";
  const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  let timing = "";
  if (j.elapsed != null) {
    if (j.status === "running") timing = `прошло ${mmss(j.elapsed)}` + (j.eta != null ? ` · осталось ≈ ${mmss(j.eta)}` : "") + " ·";
    else if (j.status === "done") timing = `готово за ${mmss(j.elapsed)}` + (j.duration ? ` · видео ${mmss(Math.round(j.duration))}` : "") + " ·";
  }
  $("timing").textContent = timing;
  $("fill").style.width = j.progress + "%";
  const lines = j.log.slice();
  if (j.error) lines.push("", "ОШИБКА:", j.error);
  const pre = $("log");
  pre.textContent = lines.join("\n") || "…";
  pre.classList.remove("hidden");
  pre.classList.toggle("err", j.status === "error");
  pre.scrollTop = pre.scrollHeight;
  lastLog = lines.join("\n");
  $("artworkIssue").classList.toggle("hidden", !j.artworkIssue || isDemo());
  if(j.artworkIssue) $("artworkIssue").href="/motion-lab/?review="+encodeURIComponent(j.id);
  $("copyLogBtn").classList.toggle("hidden", j.status !== "error");
  $("claudeFixErrBtn").classList.toggle("hidden", j.status !== "error");
  if (j.status === "done" && j.videoUrl) {
    pre.classList.add("hidden");
    motionMoment(j.id || j.jobId, j.theme || j.style);
    $("video").src = j.videoUrl + "?t=" + Date.now();
    $("video").classList.remove("hidden");
    $("download").href = j.videoUrl;
    lastVideo = j.videoUrl.split("/").pop();
    try { localStorage.setItem("motion-last", JSON.stringify({ job: j.id || j.jobId, theme:j.theme || j.style, video: lastVideo })); } catch {}
    $("download").setAttribute("download", "");
    $("download").classList.remove("hidden");
    demoReview(j); // демо: форма отзыва гостя (ui/js/demo.js)
    // «Хроника»: авторы и лицензии стоков — для описания ролика
    $("sources").classList.toggle("hidden", !j.sourcesUrl);
    if (j.sourcesUrl) $("sources").href = j.sourcesUrl;
    const warns = j.warnings || [];
    $("warnings").innerHTML = "";
    // The frame review flags a published video instead of failing it: its objections lead the list, as text only.
    const review = j.review || {};
    const flags = review.status === "flagged" ? (review.issues || []).map((r) => "🚩 Frame review" + (r.passage ? " · passage " + r.passage : r.view ? " · " + r.view : "") + ": " + r.reason)
      : review.status === "unreviewed" ? ["⚠ Frame review did not run: " + (review.reason || "")] : [];
    for (const w of [...flags, ...warns]) { const li = document.createElement("li"); li.textContent = w; $("warnings").appendChild(li); }
    if (!warns.length && !flags.length) $("warnings").innerHTML = '<li class="ok">Автопроверка замечаний не нашла — посмотрите контактный лист глазами.</li>';
    lastNotes = warns;
    const sh = j.shots;
    $("shotsBox").classList.toggle("hidden", !sh);
    if (sh) {
      $("shotsText").textContent = sh.text;
      $("shotsHint").textContent = "Пока на их месте запасные картинки. Сгенерируйте, загрузите под этими именами в «Мои материалы» (под стилями) и соберите ещё раз — озвучка возьмётся из прошлого раза." +
        (sh.auto.length ? ` Промпты для ${sh.auto.join(", ")} составлены студией по имени — при желании уточните.` : "");
    }
    $("feedback").classList.toggle("hidden", !j.sheetUrl);
    if (j.sheetUrl) { $("sheet").src = j.sheetUrl + "?t=" + Date.now(); $("sheetLink").href = j.sheetUrl; prepareSheet(); }
    // по кадру на сцену: длинная часть — несколько листов по 20 кадров
    const more = (j.sheets || []).slice(1);
    $("sheetMore").innerHTML = more.length ? "Ещё листы (по кадру на сцену): " + more.map((u, i) => `<a href="${u}" target="_blank">лист ${i + 2}</a>`).join(" · ") : "";
  }
}

async function poll(id) {
  try {
    const j = await api("/api/jobs/" + id);
    if (currentJob !== id) return;
    showJob(j);
    if (["done", "error", "cancelled"].includes(j.status)) {
      $("renderBtn").disabled = false;
      $("cancelBtn").classList.add("hidden");
      loadHistory();
    } else {
      timer = setTimeout(() => poll(id), 1000);
    }
  } catch (e) {
    if (currentJob !== id) return;
    showComposition(null);
    $("log").textContent = "Нет связи с сервером: " + e.message;
    $("log").classList.remove("hidden");
    $("renderBtn").disabled = false;
  }
}

/** Шаг 4 следит за сборкой: прогресс, лог, потом видео и замечания. */
function watchJob(id) {
  showComposition(null);
  showMetrics("jobMetrics", null);
  $("renderBtn").disabled = true;
  for (const el of ["video", "openMotionMoment", "download", "sources", "feedback", "shotsBox", "copyLogBtn"]) $(el).classList.add("hidden");
  $("fill").style.width = "0";
  $("log").classList.remove("err");
  currentJob = id;
  $("cancelBtn").classList.remove("hidden");
  clearTimeout(timer);
  poll(id);
}

async function startRender() {
  if (hasLanguageOutputs()) return startLanguageOutputs({ languageSource: "existing" });
  $("renderBtn").disabled = true;
  try {
    const { id } = await api("/api/render", payload());
    watchJob(id);
  } catch (e) {
    $("log").textContent = "Ошибка: " + e.message;
    $("log").classList.remove("hidden");
    $("log").classList.add("err");
    $("renderBtn").disabled = false;
  }
}

async function preview() {
  const b = $("previewBtn"), status = $("previewStatus");
  const p = document.documentElement.dataset.tool === "audio" ? toolVoicePayload() : payload();
  status.classList.add("hidden");
  b.disabled = true; b.textContent = window.StudioI18n.translate("Генерация…");
  try {
    const { url } = await api("/api/voice-preview", { text: p.text || "This is how the voice sounds.", voice: p.voice, rate: p.rate, pitch: p.pitch, voiceMode: p.voiceMode, chatterboxLanguage: p.chatterboxLanguage, theme: p.theme, animeCharacter: p.animeCharacter });
    const a = $("previewAudio");
    a.src = url; a.classList.remove("hidden"); a.play();
  } catch (e) {
    if (p.voiceMode === "chatterbox") {
      status.textContent = e.message.trim();
      status.classList.remove("hidden");
    } else {
      alert("Не удалось: " + e.message);
    }
  } finally {
    b.disabled = false;
    b.textContent = window.StudioI18n.translate("▶ Прослушать голос");
  }
}

async function loadHistory() {
  try {
    const list = await api("/api/history");
    $("history").innerHTML = "";
    if (!list.length) { $("history").innerHTML = '<span class="empty">Пока пусто</span>'; return; }
    for (const it of list) {
      const d = document.createElement("div");
      const a = document.createElement("a");
      a.href = it.url; a.target = "_blank"; a.textContent = it.name;
      a.draggable = true; a.title = "Перетащите в склейку (шаг 5) или нажмите «➕»";
      a.ondragstart = (e) => e.dataTransfer.setData("text/mt-ref", it.name);
      const s = document.createElement("span");
      s.textContent = `${(it.size / 1048576).toFixed(1)} МБ · ${new Date(it.time).toLocaleString("ru-RU")}`;
      const add = document.createElement("button");
      add.className = "add"; add.textContent = "➕"; add.title = "В склейку";
      add.onclick = () => mtAdd(it.name).catch((e) => alert(e.message));
      if (it.jobId) {
        const open = document.createElement("button");
        open.textContent = "Open reel";
        open.onclick = () => {
          currentJob = it.jobId;
          showJob({id:it.jobId,theme:it.style,status:"done",stage:it.name,progress:100,log:[],warnings:[],videoUrl:it.url});
          $("video").scrollIntoView({block:"center"});
        };
        s.appendChild(open);
      }
      s.appendChild(add);
      d.append(a, s); $("history").appendChild(d);
    }
  } catch {}
}
// шаг 4: убрать результат с экрана; если видео собрано — удалить его и с диска (в Корзину), спросив прямо в шаге
const clearResult = () => {
  showComposition(null);
  showMetrics("jobMetrics", null);
  for (const id of ["video", "openMotionMoment", "download", "sources", "feedback", "shotsBox", "copyLogBtn", "log"]) $(id).classList.add("hidden");
  $("video").pause(); $("video").removeAttribute("src");
  $("log").textContent = ""; $("warnings").innerHTML = "";
  $("stage").textContent = "Ожидание"; $("pct").textContent = ""; $("timing").textContent = ""; $("fill").style.width = "0";
  lastLog = ""; lastNotes = []; lastVideo = null;
  try { localStorage.removeItem("motion-last"); } catch {}
};
$("clrStep4").onclick = () => {
  const b = $("clrStep4"), say = (txt) => { b.textContent = txt; setTimeout(() => (b.textContent = "🧹 Очистить"), 1800); };
  if ($("renderBtn").disabled) return say("⏳ Идёт сборка"); // во время сборки не трогаем
  if (!lastVideo) {
    const empty = $("video").classList.contains("hidden") && $("log").classList.contains("hidden");
    clearResult();
    return say(empty ? "Очищать нечего" : "✔ Очищено");
  }
  $("delName").textContent = lastVideo;
  $("delAsk").classList.remove("hidden");
};
$("delNo").onclick = () => $("delAsk").classList.add("hidden");
$("delYes").onclick = async () => {
  const name = lastVideo;
  $("delYes").disabled = true;
  try {
    $("video").pause(); $("video").removeAttribute("src"); $("video").load(); // отпустить файл, иначе Windows не даст удалить
    await api("/api/delete-render", { name });
    mt = mt.filter((x) => x.ref !== name); mtSave(); mtRender();
    clearResult(); loadHistory();
  } catch (e) { alert("Не удалось удалить: " + e.message); }
  $("delYes").disabled = false;
  $("delAsk").classList.add("hidden");
};
