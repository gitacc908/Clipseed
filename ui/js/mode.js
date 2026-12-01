// Окно студии — режим: «Просто» (по умолчанию) — стиль, текст, звук и одна кнопка «Сделать ролик»; «Вручную» — все шаги:
// внешний чат, код сцены, сборка своим кодом, склейка. Сервер и сборка одни и те же: «Сделать ролик» нажимает «Написать через
// Claude» (со сборкой и правками) для короткого текста или «Сделать ролик целиком» для длинного / с заголовками разделов.
// Демо (ui/js/demo.js) — свой вид, режимы не трогает.
const MODE_KEY = "studio-mode";
const MAKE_SPLIT = 150; // секунд речи: длиннее — «Ролик целиком» (части по ~2 мин и склейка)
const getMode = () => { try { return localStorage.getItem(MODE_KEY) === "manual" ? "manual" : "simple"; } catch { return "simple"; } };
const MODE_TEXT = {
  simple: {
    answer: ["Текст ролика", "Текст или сценарий целиком — абзацы через пустую строку; заголовок раздела — отдельной строкой ЗАГЛАВНЫМИ. Длинный сценарий студия разделит на части сама."],
    make: ["Сделайте ролик", "ИИ напишет сцены, студия соберёт видео и сама исправит замечания (до 2 раз). Ход сборки — ниже."],
    build: ["Ход сборки и видео", "Здесь видно, как идёт сборка, и появится готовое видео. Не понравилось — «✨ Исправить через ИИ»: ИИ посмотрит кадры и поправит ролик."],
  },
  manual: {
    answer: ["Вставьте ответ ИИ", "Текст озвучки — абзацами (пустая строка между ними), код — целиком, как прислал ИИ."],
    make: ["Напишите через ИИ", "Без внешнего чата: ИИ в фоне, по вашему аккаунту, напишет абзацы и код сцены по тексту из «Ответа ИИ»."],
    build: ["Соберите видео", "После сборки — контактный лист и замечания студии: «✨ Исправить через ИИ» отдаст их ИИ в фоне (до 2 правок со сборкой), или скопируйте их в свой чат с ИИ."],
  },
};
/** Секунд речи в тексте (как оценка под полем текста) и есть ли заголовки разделов (строка ЗАГЛАВНЫМИ или TITLE:). */
const speechSec = (t) => Math.round(t.trim().length / 14);
const hasSections = (t) => /^TITLE:/m.test(t) || t.split(/\n\s*\n/).some((p) => {
  const x = p.trim();
  return x && !x.includes("\n") && x.length <= 80 && /\p{Lu}/u.test(x) && x === x.toUpperCase();
});
/** Каким путём пойдёт текст: "claude" — одна часть, "batch" — «Ролик целиком», "" — текста нет. */
const makeRoute = () => {
  if ($("theme").value === "secondlook") return (activeTopic() || ($("secondLookSource").value === "script" && $("text").value.trim())) ? "claude" : "";
  if (activeTopic()) return "claude"; const t = $("text").value; return !t.trim() ? "" : speechSec(t) > MAKE_SPLIT || hasSections(t) ? "batch" : "claude"; };
/** Строка под кнопкой: сколько речи и каким путём (зовёт меню шагов раз в секунду). */
function updateMakeRoute() {
  if (hasLanguageOutputs()) {
    $("makeRoute").textContent = `Отдельных языковых версий: ${languageValues().outputLanguages.length}. Каждая — со своим голосом и временем сцен.`;
    return;
  }
  if ($("theme").value === "secondlook" && $("secondLookSource").value === "premise" && !activeTopic()) {
    $("makeRoute").textContent = "Введите завязку истории в шаге «Текст ролика».";
    return;
  }
  if (activeTopic()) { $("makeRoute").textContent = "ИИ напишет озвучку и сцены по теме."; return; }
  const r = makeRoute(), sec = speechSec($("text").value);
  $("makeRoute").textContent = !r ? "Вставьте текст в шаге «Текст ролика»."
    : r === "claude" ? `≈ ${mmss(sec)} речи — одной частью.`
    : `≈ ${mmss(sec)} речи — «Ролик целиком»: части по ~2 мин (≈ ${Math.max(1, Math.round(sec / 120))}), потом склейка.`;
}

function applyMode(m) {
  if (document.body.classList.contains("demo")) return;
  document.body.classList.toggle("simple", m === "simple");
  $("modeSwitch").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
  stepEl("answer").querySelector(".ttl").textContent = MODE_TEXT[m].answer[0];
  $("answerLead").textContent = MODE_TEXT[m].answer[1];
  stepEl("make").querySelector(".ttl").textContent = MODE_TEXT[m].make[0];
  $("makeLead").textContent = MODE_TEXT[m].make[1];
  stepEl("build").querySelector(".ttl").textContent = MODE_TEXT[m].build[0];
  $("buildLead").textContent = MODE_TEXT[m].build[1];
  updateMakeRoute();
  renderNav();
}

$("modeSwitch").onclick = (e) => {
  const b = e.target.closest("button[data-m]");
  if (!b) return;
  try { localStorage.setItem(MODE_KEY, b.dataset.m); } catch { /* нет хранилища — до закрытия окна */ }
  applyMode(b.dataset.m);
};
$("makeBtn").onclick = () => {
  if (hasLanguageOutputs()) return startLanguageOutputs();
  const r = makeRoute();
  if (!r && $("theme").value === "secondlook" && $("secondLookSource").value === "premise") {
    setFolded("answer", false, { save: false });
    $("secondLookTopic").focus();
    $("secondLookTopic").scrollIntoView({block:"center"});
    return;
  }
  if (!r) {
    claudeSt("Вставьте текст ролика в шаге «Текст ролика»", true);
    stepEl("answer").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (r === "batch") {
    // длинный текст — тем же путём, что «Сделать ролик целиком»: сценарий — из поля текста; ход — в шаге «Ролик целиком»
    $("script").value = $("text").value;
    saveScript();
    stepEl("batch").classList.remove("batch-idle");
    renderNav();
    setFolded("batch", false, { save: false });
    $("batchBtn").click();
    stepEl("batch").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  // короткий — «Написать через Claude» со сборкой и правками (галочка ручного режима не меняется)
  const was = $("claudeAuto").checked;
  $("claudeAuto").checked = true;
  $("claudeBtn").onclick();
  $("claudeAuto").checked = was;
};
