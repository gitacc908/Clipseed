// Окно студии — шаг 6: ролик целиком.
// ── шаг 6: ролик целиком (server/batch.js) ──
let voiceRequestId = "";
const batchBody = () => ({ ...payload(), script: $("script").value, voiceRequestId });
const saveScript = () => { try { localStorage.setItem("motion-script", $("script").value); } catch {} };
try { $("script").value = localStorage.getItem("motion-script") || ""; } catch {}
$("script").addEventListener("input", saveScript);
$("fileScript").onchange = async () => {
  const f = $("fileScript").files[0];
  if (!f) return;
  $("script").value = (await f.text()).replace(/\r/g, ""); saveScript();
  $("stScript").textContent = `${f.name} — ${$("script").value.split(/\s+/).filter(Boolean).length} слов`;
};
dropZone($("dropScript"), async (files) => { $("script").value = (await files[0].text()).replace(/\r/g, ""); saveScript(); $("stScript").textContent = files[0].name; });
/** Запрос, перед которым сервер озвучивает весь сценарий (Lumean, голос студии, распознавание своей озвучки) — минутами:
 *  кнопки заблокированы, под ними — что происходит (повторное нажатие заказывало бы озвучку второй раз). */
async function withVoicing(fn, box = false) {
  voiceRequestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const requestId = voiceRequestId;
  let stopping = false, active = true;
  const stop = document.createElement("button");
  stop.type = "button"; stop.textContent = "■ Остановить озвучку"; stop.disabled = true;
  $("batchParts").after(stop);
  const btns = [$("splitBtn"), $("batchBtn")];
  btns.forEach((b) => (b.disabled = true));
  const svc = { lumean: "Lumean", eleven: "ElevenLabs", chatterbox: "Chatterbox" }[$("voiceMode").value];
  const base = svc
    ? `⏳ Озвучиваю сценарий в ${svc} (без названия и подзаголовков) — несколько минут, второй раз нажимать не нужно…`
    : "⏳ Готовлю озвучку сценария — для длинного ролика это несколько минут…";
  $("batchParts").textContent = base;
  const showVoice = (pct) => {
    $("batchBox").classList.remove("hidden");
    $("batchList").innerHTML = ""; $("batchLog").classList.add("hidden"); $("batchDone").classList.add("hidden"); $("batchWait").classList.add("hidden");
    $("batchStage").textContent = "⏳ Озвучка сценария"; $("batchTime").textContent = "";
    batchSteps({ phase: "voice", voicePct: pct, n: 0, written: 0, built: 0, stickman: $("theme").value === "stickman" });
  };
  if (box) showVoice(0);
  const tick = setInterval(async () => {
    try {
      const s = await (await fetch("/api/batch/voice-status")).json();
      if (!active || s.requestId !== requestId || s.status !== "running") return;
      stop.disabled = stopping;
      stop.onclick = async () => {
        stop.disabled = true;
        stopping = true;
        try { await api(`/api/claude/write/${s.id}/cancel`, {}); stop.textContent = "Останавливаю…"; }
        catch (e) { stopping = false; stop.disabled = false; $("batchParts").textContent = "❌ " + e.message; }
      };
      if (!s.line) return;
      $("batchParts").textContent = base + " " + s.line;
      const m = /(\d+)%/.exec(s.line);
      if (m && box) showVoice(Number(m[1]));
    } catch {}
  }, 3000);
  try { return await fn(); } finally { active = false; clearInterval(tick); stop.remove(); voiceRequestId = ""; btns.forEach((b) => (b.disabled = false)); }
}
$("splitBtn").onclick = async () => {
  try {
    const { parts } = await withVoicing(() => api("/api/batch/split", batchBody()));
    // заголовок раздела — заставкой в начале своей части
    $("batchParts").textContent = `Частей: ${parts.length} — ` + parts.map((p) => `${p.index}: ${mmss(p.seconds)}${p.heading ? ` «${p.heading}»` : ""}`).join(" · ");
  } catch (e) { $("batchParts").textContent = "❌ " + e.message; }
};
/**
 * Этапы «Ролика целиком» и общий процент: озвучка 10%, код частей 25%, сборка частей 55% (с ходом текущей), склейка 10%.
 * s: { phase: "voice"|"write"|"images"|"render"|"montage"|"done", voicePct, n, written, built, jobPct, montagePct, stickman, failed }
 */
function batchSteps(s) {
  const order = ["voice", "write", ...(s.stickman ? ["images"] : []), "render", "montage", "done"];
  const cur = order.indexOf(s.phase);
  const label = { voice: "🎙 Озвучка", write: `✍ Код частей ${s.written}/${s.n || "?"}`, images: "🎨 Картинки",
    render: `🎬 Сборка частей ${s.built}/${s.n || "?"}`, montage: "🧩 Склейка", done: "✅ Готово" };
  // у всех стилей, кроме стикманов, код и сборка идут одновременно — «сейчас» могут быть оба
  const now = (k) => k === s.phase || (!s.stickman && s.phase === "write" && k === "render" && s.built + (s.jobPct ? 1 : 0) > 0);
  $("batchSteps").innerHTML = order.map((k, i) => {
    const st = s.phase === "done" || i < cur && !now(k) ? "done" : now(k) && !s.failed ? "now" : "";
    return `<span class="${st}">${label[k]}</span>`;
  }).join("");
  const n = Math.max(1, s.n || 1);
  const pct = s.phase === "done" ? 100 : s.phase === "voice" ? 10 * (s.voicePct ?? 0) / 100
    : 10 + 25 * s.written / n + 55 * Math.min(n, s.built + (s.jobPct ?? 0) / 100) / n + 10 * (s.phase === "montage" ? (s.montagePct ?? 0) / 100 : 0);
  $("batchFill").style.width = Math.max(1, Math.min(100, pct)).toFixed(1) + "%";
  $("batchPct").textContent = Math.round(pct) + "%";
}
function batchShow(t) {
  $("batchBox").classList.remove("hidden");
  const built = t.parts.filter((p) => p.video).length;
  batchSteps({ phase: t.status === "done" ? "done" : t.phase, n: t.parts.length, written: t.parts.filter((p) => p.written).length, built,
    jobPct: t.phase === "render" || t.phase === "write" ? (built < t.parts.length ? t.jobPct : null) : null, montagePct: t.montagePct,
    stickman: t.theme === "stickman", failed: t.status !== "running" && t.status !== "done" });
  $("batchStage").textContent = (t.status === "running" ? "⏳ " : t.status === "done" ? "✅ " : "⚠ ") + t.stage;
  $("batchTime").textContent = mmss(t.seconds);
  const now = t.status === "running" ? (t.phase === "write" ? t.parts.findIndex((p) => !p.written) : t.phase === "render" ? t.parts.findIndex((p) => !p.video) : -1) : -1;
  $("batchList").innerHTML = "";
  for (const [i, p] of t.parts.entries()) {
    const li = document.createElement("li");
    if (i === now) li.className = "now";
    const st = p.video ? `✅ ${p.video}` + (p.rounds ? ` · правок ${p.rounds}` : "") + (p.left ? ` · замечаний осталось ${p.left}` : "")
      : p.written ? "✍ код написан" : "· ждёт";
    li.innerHTML = `<span></span><span class="hint"></span>`;
    li.firstChild.textContent = `Часть ${p.index} · ${mmss(p.seconds)} · ${p.words} слов` + (p.heading ? ` · «${p.heading}»` : "");
    li.lastChild.textContent = st;
    $("batchList").appendChild(li);
  }
  $("batchWait").classList.toggle("hidden", !(t.status === "running" && t.phase === "images" && t.waiting));
  if (t.waiting) {
    $("batchShots").textContent = t.waiting.text;
    $("batchWaitHint").textContent = `Сгенерируйте ${t.waiting.names.length} картинок во Flow по этим шотам и сохраните под теми же именами в папки — студия сама увидит их и продолжит. Нужны: ${t.waiting.names.join(", ")}.`;
  }
  const log = (t.log || []).join("\n") + (t.error ? "\n\nОШИБКА:\n" + t.error : "");
  $("batchLog").textContent = log; $("batchLog").classList.toggle("hidden", !log); $("batchLog").classList.toggle("err", t.status === "error");
  $("batchDone").classList.toggle("hidden", !t.final);
  if (t.final && $("batchVideo").dataset.src !== t.final.url) { $("batchVideo").src = t.final.url + "?t=" + Date.now(); $("batchVideo").dataset.src = t.final.url; $("batchDownload").href = t.final.url; }
  $("batchSources").classList.toggle("hidden", !t.final?.sources); if (t.final?.sources) $("batchSources").href = t.final.sources;
  if (t.jobId && t.status === "running" && t.jobId !== currentJob) watchJob(t.jobId); // ход сборки части — на шаге 4
}
async function batchPoll(id) {
  $("batchBtn").disabled = true; $("batchStop").classList.remove("hidden"); $("batchResume").classList.add("hidden");
  try { localStorage.setItem("motion-batch", id); } catch {}
  for (;;) {
    let t;
    try { t = await api("/api/batch/" + id); } catch { break; } // сервер перезапущен — пакет предложится продолжить
    batchShow(t);
    if (t.status !== "running") break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  try { localStorage.removeItem("motion-batch"); } catch {}
  $("batchBtn").disabled = false; $("batchStop").classList.add("hidden");
  batchCheckResume();
}
async function batchCheckResume() {
  try {
    const list = await api("/api/batches");
    const box = $("batchResume");
    box.innerHTML = "";
    box.classList.toggle("hidden", !list.length);
    const del = async (ids) => {
      for (const id of ids) { try { await api(`/api/batch/${id}/delete`, {}); } catch (e) { alert(e.message); } }
      batchCheckResume();
    };
    if (list.length > 1) {
      const all = document.createElement("div");
      all.className = "row-actions";
      all.innerHTML = `<button type="button">🗑 Удалить все незаконченные (${list.length})</button>`;
      all.firstChild.onclick = () => confirm(`Удалить все незаконченные (${list.length})?`) && del(list.map((b) => b.id));
      box.appendChild(all);
    }
    for (const b of list) {
      const card = visibleCards.find(c => c.id === b.theme)?.name ?? (b.niche || b.theme);
      const row = document.createElement("div");
      row.className = "row-actions"; row.style.alignItems = "center";
      row.innerHTML = `<span></span><button>▶ Продолжить</button><button type="button" title="Убрать из списка">🗑 Удалить</button>`;
      row.firstChild.textContent = b.broken ? `Не удалось открыть сохранённый ролик ${b.id}: ${b.error}`
        : `Незаконченный ролик (${card}, ${new Date(b.created).toLocaleString()}): частей ${b.parts}, написано ${b.written}, собрано ${b.built} — ${b.stage || ""}` +
          (b.error ? `. Причина: ${b.error.split("\n")[0].slice(0, 200)}` : "") + (b.recovery ? ` ⚠ ${b.recovery}` : "");
      row.children[1].disabled = !!b.broken;
      row.children[2].onclick = () => del([b.id]); // без вопроса: это только запись в списке, собранные части остаются
      row.children[1].onclick = async () => {
        if (!(await claudeCheck())) return;
        try { batchPoll((await api(`/api/batch/${b.id}/resume`, {})).id); } catch (e) { alert(e.message); }
      };
      box.appendChild(row);
    }
  } catch {}
}
$("batchBtn").onclick = async () => {
  if (!(await claudeCheck())) { $("batchParts").textContent = "❌ " + $("claudeSt").textContent; return; }
  try { const { id } = await withVoicing(() => api("/api/batch", batchBody()), true); $("batchParts").textContent = ""; batchPoll(id); }
  catch (e) { $("batchParts").textContent = "❌ " + e.message; $("batchBox").classList.add("hidden"); }
};
$("batchStop").onclick = () => { const id = localStorage.getItem("motion-batch"); if (id) api(`/api/batch/${id}/stop`, {}).catch(() => {}); };
$("batchSkip").onclick = () => { const id = localStorage.getItem("motion-batch"); if (id) api(`/api/batch/${id}/skip-images`, {}).catch(() => {}); };
$("batchCopyShots").onclick = copyBtn($("batchCopyShots"), "📋 Скопировать шоты", () => navigator.clipboard.writeText($("batchShots").textContent));
