// Окно студии — режим демо (киоск для гостей, сервер запущен с STUDIO_DEMO=1, server/demo.js).
// Сервер сам закрывает служебное; здесь окно прячет лишние кнопки и шаги, показывает плашку и считает знаки текста.
let demoMax = 0;
const isDemo = () => demoMax > 0;

function applyDemo(o) {
  if (!o?.demo) return;
  demoMax = o.demoMaxChars || 900;
  document.body.classList.add("demo");
  const hide = (el) => el?.classList.add("hidden");
  const banner = document.createElement("div");
  banner.className = "demo-banner";
  banner.innerHTML = "🎬 <b>Демо-версия</b> · ролик до ~1 минуты (" + demoMax + " знаков) · " +
    "ролики с водяным знаком DEMO — только для ознакомления: озвучка (Microsoft) и ролики <b>нельзя использовать в коммерческих целях</b>";
  banner.insertAdjacentHTML("beforeend", ' <button type="button" id="nextGuest">👋 Следующий гость</button>');
  document.querySelector("header").after(banner);
  $("nextGuest").onclick = nextGuest;
  // пример текста — у поля «Текст озвучки»; форма отзыва — под готовым видео
  $("clrText").insertAdjacentHTML("afterend", ' <button type="button" class="mini" id="demoExample">💡 Пример текста</button>');
  $("demoExample").onclick = demoExample;
  demoReviewBox();
  // «Последние видео» (там ролики прошлых гостей) и подсказки про внешний чат под замечаниями — не нужны
  const hist = $("history");
  hide(hist); hide(hist?.previousElementSibling);
  document.querySelectorAll("#feedback .hint, #sheetLink, #sheetMore").forEach(hide);
  const fbTitle = document.querySelector("#feedback h3");
  if (fbTitle) fbTitle.textContent = "Замечания студии";
  // служебное: обновления, панель ИИ-аккаунта, ручной код и сборка, копирование для внешнего чата, фабрика, свои голоса, шаги 5–6
  for (const id of ["aiSide", "guideBtn", "matExport", "matImportBtn", "renderBtn", "clrStep4", "copySheetBtn", "copyNotesBtn",
    "copyShotsBtn", "copyLogBtn", "vmFile", "vmLumean", "vmEleven", "vmChatterbox", "modeSwitch"]) hide($(id));
  // «Инструкция ИИ» в демо пустая (внешний чат и варианты закрыты) — шаг не нужен; кнопка Claude — в шаге «Сделать ролик»
  hide(document.querySelector('section.step[data-step="ai"]'));
  hide($("updBtn")?.closest(".upd"));
  hide($("claudeAuto")?.closest("label"));
  hide($("code")?.closest(".grid2 > div"));
  hide(document.querySelector(".claude-box .hint"));
  hide($("mtGo")?.closest("section"));
  hide($("batchBtn")?.closest("section"));
  $("claudeAuto").checked = true;
  // надписи — для гостя, без «внешнего чата» и «Claude»
  $("claudeBtn").textContent = "✨ Написать и собрать ролик";
  $("claudeFixBtn").textContent = "✨ Исправить ещё раз";
  $("claudeFixErrBtn").textContent = "✨ Исправить ещё раз";
  // шаги — по именам (section.step[data-step], как в ui/js/steps.js), не по порядку: порядок меняется
  const h2 = (k) => document.querySelector(`section.step[data-step="${k}"] h2`);
  const setH2 = (k, t) => { const h = h2(k); if (h) h.lastChild.textContent = t; };
  setH2("make", "Напишите ролик");
  setH2("answer", "Текст ролика");
  // кнопки «📂 Папка …» (открывают папки на этом ПК, в демо закрыто сервером) прячет style.css: body.demo button[data-dir]
  const leadOf = (k) => { const l = h2(k)?.nextElementSibling; return l?.classList.contains("lead") ? l : null; };
  const l3 = leadOf("answer"), l4 = leadOf("build");
  if (l3) l3.textContent = "Текст, который прочитает диктор: абзацы — через пустую строку, каждый абзац станет сценой. Голос и музыка — на следующем шаге.";
  if (l4) l4.textContent = "Здесь видно, как идёт сборка, и появится готовое видео. Не понравилось — «✨ Исправить ещё раз»: ИИ посмотрит кадры и поправит ролик.";
  const lead = h2("make")?.nextElementSibling;
  if (lead?.classList.contains("lead"))
    lead.textContent = `Вставьте текст в шаге «Текст ролика» (до ${demoMax} знаков, абзацы — через пустую строку) и нажмите кнопку: ИИ напишет ролик, студия соберёт видео — обычно 5–10 минут.`;
}

/** Строка счётчика под текстом: «420 / 900 знаков»; больше лимита — предупреждение, кнопка сборки неактивна. */
function demoCount(len) {
  if (!isDemo()) return "";
  const over = len > demoMax;
  $("claudeBtn").disabled = over;
  return ` · ${len} / ${demoMax} знаков${over ? " — сократите текст, в демо до минуты" : ""}`;
}

// ── пример текста для выбранного стиля (ui/js/demo-examples.js) ──
function demoExample() {
  const card = currentCard();
  const ex = DEMO_EXAMPLES[card?.id];
  if (!ex) return;
  if ($("text").value.trim() && !confirm("Заменить ваш текст примером?")) return;
  if (card.id === "secondlook") $("secondLookSource").value = "script";
  $("text").value = ex.text;
  $("title").value = ex.title;
  if ([...$("voice").options].some((o) => o.value === ex.voice)) $("voice").value = ex.voice;
  for (const f of ["text", "title", "voice"]) $(f).dispatchEvent(new Event("input"));
  $("text").scrollIntoView({ behavior: "smooth", block: "center" });
}

// ── отзыв гостя под готовым видео (server/routes/feedback.js) ──
const reviewed = new Set(); // ролики, по которым отзыв уже отправлен (до «Следующего гостя»)
let reviewStars = 0;
function demoReviewBox() {
  $("guestReview")?.remove(); // новая форма на каждый ролик (прошлая могла остаться со «Спасибо»)
  reviewStars = 0;
  const box = document.createElement("div");
  box.id = "guestReview";
  box.className = "notes guest-review hidden";
  box.innerHTML = `<h3>Как вам ролик? Оставьте отзыв — это займёт минуту</h3>
    <div class="stars" id="grStars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" title="${n} из 5">★</button>`).join("")}</div>
    <label>Что понравилось?<textarea id="grLiked" rows="2"></textarea></label>
    <label>Что улучшить или чего не хватило?<textarea id="grImprove" rows="2"></textarea></label>
    <label>Контакт — если хотите узнать о полной версии (телефон, Telegram или почта, необязательно)<input id="grContact" autocomplete="off"></label>
    <div class="row-actions"><button type="button" class="big" id="grSend">Отправить отзыв</button><span class="st" id="grSt"></span></div>`;
  $("download").closest(".row-actions").after(box);
  box.querySelectorAll("#grStars button").forEach((b) => (b.onclick = () => {
    reviewStars = Number(b.dataset.n);
    box.querySelectorAll("#grStars button").forEach((x) => x.classList.toggle("on", Number(x.dataset.n) <= reviewStars));
  }));
  $("grSend").onclick = async () => {
    if (!reviewStars) { $("grSt").textContent = "Поставьте оценку звёздами"; return; }
    $("grSend").disabled = true;
    try {
      await api("/api/feedback", { rating: reviewStars, liked: $("grLiked").value, improve: $("grImprove").value, contact: $("grContact").value,
        theme: $("theme").value, video: lastVideo, model: "gemini" });
      reviewed.add(lastVideo);
      box.innerHTML = "<h3>Спасибо за отзыв! 🙌</h3><div class=\"hint\">Можно собрать ещё один ролик в другом стиле или нажать «👋 Следующий гость» вверху.</div>";
    } catch (e) { $("grSt").textContent = e.message; $("grSend").disabled = false; }
  };
}
/** Показать форму отзыва, когда видео готово (зовёт showJob в render.js). */
function demoReview(j) {
  if (!isDemo() || j.status !== "done" || !j.videoUrl || !$("guestReview")) return;
  if (reviewed.has(j.videoUrl.split("/").pop())) return;
  if (!$("grSend")) demoReviewBox(); // после отзыва на прошлый ролик в форме осталось «Спасибо»
  $("guestReview").classList.remove("hidden");
}

// ── «Следующий гость»: очистить экран (ролики остаются в папке на рабочем столе) ──
async function nextGuest() {
  try { if ((await api("/api/busy")).busy) { alert("Ролик ещё собирается — дождитесь конца или нажмите «Отменить»."); return; } } catch {}
  const pending = $("guestReview") && !$("guestReview").classList.contains("hidden") && !reviewed.has(lastVideo);
  if (!confirm(pending ? "Гость не оставил отзыв. Всё равно начать заново для следующего гостя?" : "Начать заново для следующего гостя? Текст и видео на экране очистятся, ролики останутся в папке на рабочем столе.")) return;
  for (const k of ["motion-studio", "motion-last", "motion-claude", "motion-voicefiles", "motion-batch"]) { try { localStorage.removeItem(k); } catch {} }
  location.reload();
}
