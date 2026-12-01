// Окно студии — кнопки «✨ … через Claude» и панель «🤖 ИИ-аккаунт».
// ── шаг «Сделать ролик»: фоновый Claude пишет абзацы и код по тексту из шага 3 (server/writer.js) ──
const claudeSt = (t, err) => { $("claudeSt").textContent = t; $("claudeSt").classList.toggle("err", !!err); };
const claudeBusy = (on) => { $("claudeBtn").disabled = on; $("claudeCancel").classList.toggle("hidden", !on); };
// панель «ИИ-аккаунт» справа: кто вошёл и как платит, «Войти» / «Сменить аккаунт» / «Выйти»
function claudeAccount(s) {
  const show = (id, on) => $(id).classList.toggle("hidden", !on);
  if (typeof syncWorkspaceAccount === "function") syncWorkspaceAccount(s);
  const codex = s.model === "codex", grok = s.model === "grok";
  const claude = ["sonnet", "opus"].includes(s.model);
  const plan = { pro: "Pro", max: "Max", team: "Team", enterprise: "Enterprise" }[s.plan] || s.plan || "";
  const how = s.method === "api_key" ? "оплата по использованию"
    : s.method === "console" ? "без подписки, оплата по использованию" : plan ? "подписка " + plan : "";
  const who = s.method === "api_key" ? "свой ключ API" : s.account || "аккаунт подключён";
  $("claudeAccTxt").innerHTML = grok ? (s.grok?.ok ? "Grok: <b>ключ xAI сохранён</b>" : "Grok: добавьте ключ xAI ниже") : codex ? (s.codex?.ok ? `Codex: <b>${s.codex.method === "chatgpt" ? "аккаунт ChatGPT подключён" : "вход подключён"}</b>` : "Codex не подключён — выполните codex login в терминале")
    : !claude ? ({ gemini: "Gemini", local: "Ollama", deepseek: "DeepSeek" })[s.model] || ""
    : !s.installed ? "Claude Code не установлен: npm install -g @anthropic-ai/claude-code"
    : s.loggedIn ? `Claude: <b>${esc(who)}</b>${how ? `<span class="how">${esc(how)}</span>` : ""}`
    : "Claude не подключён — войдите в свой аккаунт, чтобы работали кнопки «✨ … через Claude»";
  show("claudeLogin", claude && s.installed && !s.loggedIn);
  show("claudeSwitch", claude && s.installed && s.loggedIn);
  show("claudeLogout", claude && s.installed && s.loggedIn);
  if (!claude && !$("claudeLoginBox").classList.contains("hidden")) loginBox(null);
  const ai = grok ? "Grok" : codex ? "Codex" : s.model === "gemini" ? "Gemini" : s.model === "deepseek" ? "DeepSeek" : "Claude";
  $("claudeBtn").textContent = `✨ Написать через ${ai}`;
  $("claudeFixBtn").textContent = `✨ Исправить через ${ai} (до 2 правок)`;
  $("claudeFixErrBtn").textContent = `✨ Исправить ошибку через ${ai}`;
  // выбор модели виден и без входа и даже без Claude Code: локальной модели и Gemini аккаунт Claude не нужен
  show("claudeModelRow", true);
  if (s.model && document.activeElement !== $("claudeModel")) $("claudeModel").value = s.model;
  const loc = s.model === "local", ds = s.model === "deepseek", gm = s.model === "gemini";
  show("claudeLocalSt", loc || ds || gm || codex || grok);
  show("dsKeyRow", ds);
  show("gmKeyRow", gm);
  show("grokKeyRow", grok);
  if (grok) $("claudeLocalSt").textContent = s.grok?.ok ? `Ключ xAI сохранён · модель ${s.grok.model}` : "Добавьте API-ключ из console.x.ai";
  if (codex) $("claudeLocalSt").textContent = s.codex?.ok
    ? "✅ Codex готов: использует ваш вход в ChatGPT и лимиты Codex. Ключ Claude не нужен."
    : `⚠ ${s.codex?.error || "Войдите через codex login"}`;
  if (gm) $("claudeLocalSt").textContent = s.gemini?.ok
    ? `✅ Ключ Gemini сохранён · модель ${s.gemini.model}${s.gemini.usage?.requests ? ` · запросов с запуска: ${s.gemini.usage.requests}` : ""} — бесплатный уровень, лимит запросов в минуту и в день`
    : `⚠ Gemini: ${s.gemini?.error || "нет ключа"} — вставьте ключ ниже`;
  if (loc) $("claudeLocalSt").textContent = s.local?.ok ? `✅ ${s.local.name} в Ollama — код пишется на этом компьютере (5–10 мин на часть)`
    : `⚠ ${s.local?.error || "Ollama недоступна"} — запустите Ollama`;
  if (ds) $("claudeLocalSt").textContent = s.deepseek?.ok
    ? `✅ Ключ DeepSeek сохранён${s.deepseek.balance ? ` · баланс ${s.deepseek.balance}` : ""}${s.deepseek.available === false ? " — баланса не хватает, пополните" : ""}`
    : `⚠ DeepSeek: ${s.deepseek?.error || "нет ключа"} — вставьте ключ ниже`;
}
const localReady = (s) => (s.model === "grok" && s.grok?.ok) || (s.model === "local" && s.local?.ok) || (s.model === "deepseek" && s.deepseek?.ok) || (s.model === "gemini" && s.gemini?.ok) || (s.model === "codex" && s.codex?.ok);
$("grokKeyBtn").onclick = async () => {
  $("grokKeyBtn").disabled = true;
  try { await api("/api/claude/grok-key", {key:$("grokKey").value}); $("grokKey").value = ""; }
  catch(e) { alert(e.message); }
  finally { $("grokKeyBtn").disabled = false; }
  claudeCheck();
};
$("grokKey").onkeydown = e => { if (e.key === "Enter") $("grokKeyBtn").click(); };
$("gmKeyBtn").onclick = async () => {
  try { await api("/api/claude/gemini-key", { key: $("gmKey").value }); $("gmKey").value = ""; }
  catch (e) { alert(e.message); }
  claudeCheck();
};
$("gmKey").onkeydown = (e) => { if (e.key === "Enter") $("gmKeyBtn").onclick(); };
$("dsKeyBtn").onclick = async () => {
  try { await api("/api/claude/deepseek-key", { key: $("dsKey").value }); $("dsKey").value = ""; }
  catch (e) { alert(e.message); }
  claudeCheck();
};
$("dsKey").onkeydown = (e) => { if (e.key === "Enter") $("dsKeyBtn").onclick(); };
// модель фонового Claude: Sonnet (по умолчанию) или Opus — запоминает сервер
$("claudeModel").onchange = async () => {
  try { await api("/api/claude/model", { model: $("claudeModel").value }); } catch (e) { alert(e.message); }
  claudeCheck();
};
async function claudeCheck() {
  try {
    const s = await api("/api/claude/status");
    claudeAccount(s);
    if (s.model === "grok") {
      if (!s.grok?.ok) claudeSt("Grok: добавьте ключ xAI в настройках ИИ-аккаунта", true);
      else if ($("claudeSt").classList.contains("err")) claudeSt("");
      return !!s.grok?.ok;
    }
    if (s.model === "codex") {
      if (!s.codex?.ok) claudeSt(`Codex: ${s.codex?.error || "Войдите через codex login"}`, true);
      else if ($("claudeSt").classList.contains("err")) claudeSt("");
      return !!s.codex?.ok;
    }
    if (s.model === "gemini") {
      // Gemini работает без Claude Code: прямые запросы в Gemini API
      if (!s.gemini?.ok) claudeSt(`Gemini: ${s.gemini?.error || "нет ключа"} — вставьте ключ в панели «🤖 ИИ-аккаунт»`, true);
      else if ($("claudeSt").classList.contains("err")) claudeSt("");
      return !!s.gemini?.ok;
    }
    if (!s.installed) claudeSt("Claude Code не установлен: npm install -g @anthropic-ai/claude-code", true);
    else if (s.model === "local" && !s.local?.ok) claudeSt(`Локальная модель: ${s.local?.error || "Ollama недоступна"} — запустите Ollama`, true);
    else if (s.model === "deepseek" && !s.deepseek?.ok) claudeSt(`DeepSeek: ${s.deepseek?.error || "нет ключа"} — вставьте ключ в панели «🤖 ИИ-аккаунт»`, true);
    else if (!s.loggedIn && !localReady(s)) claudeSt("Сначала войдите в Claude — панель «🤖 ИИ-аккаунт»", true);
    else if ($("claudeSt").classList.contains("err") && /войдите|не вошёл|Ollama/i.test(window.StudioI18n ? window.StudioI18n.sourceText($("claudeSt")) : $("claudeSt").textContent)) claudeSt("");
    if (["waiting", "checking"].includes(s.login?.status) && !loginWatching) loginWatch();
    return s.installed && (s.loggedIn || localReady(s));
  } catch { return false; }
}
// ── вход в свой аккаунт Claude (server/claude.js: startLogin) ──
let loginWatching = false;
const loginSt = (t) => { $("claudeLoginSt").textContent = t; };
// окошко входа: choose — выбор способа (подписка / без подписки / ключ), wait — ждём вход в браузере
function loginBox(view) {
  $("claudeLoginBox").classList.toggle("hidden", !view);
  document.querySelector(".ai-btns").classList.toggle("hidden", !!view); // пока идёт вход — без «Войти» / «Выйти»
  $("claudeChoose").classList.toggle("hidden", view !== "choose");
  $("claudeWait").classList.toggle("hidden", view !== "wait");
}
async function loginWatch() {
  loginWatching = true;
  loginBox("wait");
  for (;;) {
    let l;
    try { l = await api("/api/claude/login"); } catch { l = {}; }
    if (l.url) $("claudeLoginUrl").href = l.url;
    if (l.status === "waiting" || l.status === "checking") {
      loginSt(l.status === "checking" ? "Проверяю код…" : "");
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    if (l.status === "error") { loginBox("choose"); loginSt("❌ " + l.error); break; }
    loginBox(null);
    break;
  }
  loginWatching = false;
  $("claudeCode").value = "";
  await claudeCheck();
}
async function loginStart(mode) {
  try {
    loginSt(""); $("claudeCode").value = "";
    $("claudeWaitWhat").textContent = mode === "console" ? "Anthropic Console" : "Claude с подпиской";
    const l = await api("/api/claude/login", { mode });
    if (l.url) $("claudeLoginUrl").href = l.url;
    if (!loginWatching) loginWatch();
  } catch (e) { loginSt("❌ " + e.message); }
}
const loginChoose = () => { loginSt(""); $("claudeKeyRow").classList.add("hidden"); loginBox("choose"); };
$("claudeLogin").onclick = loginChoose;
$("claudeSwitch").onclick = loginChoose; // прежний аккаунт остаётся, пока новый вход не закончен
for (const b of document.querySelectorAll("#claudeChoose [data-mode]")) b.onclick = () => loginStart(b.dataset.mode);
$("claudeModeKey").onclick = () => { $("claudeKeyRow").classList.remove("hidden"); $("claudeKey").focus(); };
$("claudeKeyBtn").onclick = async () => {
  loginSt("Проверяю ключ…");
  try { await api("/api/claude/key", { key: $("claudeKey").value }); $("claudeKey").value = ""; loginSt(""); loginBox(null); claudeCheck(); }
  catch (e) { loginSt("❌ " + e.message); }
};
$("claudeKey").onkeydown = (e) => { if (e.key === "Enter") $("claudeKeyBtn").onclick(); };
$("claudeCodeBtn").onclick = async () => {
  try { await api("/api/claude/login/code", { code: $("claudeCode").value }); loginSt("Проверяю код…"); }
  catch (e) { loginSt("❌ " + e.message); }
};
$("claudeCode").onkeydown = (e) => { if (e.key === "Enter") $("claudeCodeBtn").onclick(); };
for (const b of document.querySelectorAll(".js-login-cancel")) b.onclick = async () => { await api("/api/claude/login/cancel", {}).catch(() => {}); loginBox(null); };
$("claudeLogout").onclick = async () => {
  if (!confirm("Выйти из аккаунта Claude на этом компьютере?")) return;
  try { await api("/api/claude/logout", {}); } catch (e) { claudeSt(e.message, true); }
  claudeCheck();
};
async function claudePoll(id) {
  claudeBusy(true); $("claudeFixBtn").disabled = $("claudeFixErrBtn").disabled = true;
  try { localStorage.setItem("motion-claude", id); } catch {}
  let filled = false;
  for (;;) {
    let t;
    try { t = await api("/api/claude/write/" + id); }
    catch { claudeSt(""); break; } // сервер перезапущен — задачи больше нет
    if (t.plot && !$("plot").value.trim()) { $("plot").value = t.plot; save(); }
    // автосборка: код от Claude — сразу в шаг 3, каждую сборку показывает шаг 4
    if (t.kind === "auto" && t.code && !filled && t.text) { $("text").value = t.text; $("code").value = t.code; refreshUi(); filled = true; }
    if (t.jobId && t.jobId !== currentJob) watchJob(t.jobId);
    if (t.status === "running") { claudeSt(`⏳ ${t.stage} · ${mmss(t.seconds)}`); await new Promise((r) => setTimeout(r, 2000)); continue; }
    if (t.status === "done") {
      if (t.text) $("text").value = t.text;
      if (t.code) $("code").value = t.code;
      refreshUi();
      if (t.kind === "auto") { claudeSt(`✅ ${t.stage} · ${mmss(t.seconds)}` + (t.log?.length ? " · " + t.log.join("; ") : "")); if (t.jobId) watchJob(t.jobId); }
      else { claudeSt(`✅ Готово за ${t.seconds} с (${t.model}) — проверьте шаг 3 и соберите видео`); $("text").scrollIntoView({ behavior: "smooth", block: "center" }); }
    } else claudeSt(t.status === "cancelled" ? "Отменено" : "Ошибка: " + t.error, t.status !== "cancelled");
    break;
  }
  try { localStorage.removeItem("motion-claude"); } catch {}
  claudeBusy(false); $("claudeFixBtn").disabled = $("claudeFixErrBtn").disabled = false;
}
async function claudeStart(url, body) {
  if (!(await claudeCheck())) return;
  try { claudePoll((await api(url, body)).id); }
  catch (e) { claudeSt(e.message, true); }
}
$("claudeBtn").onclick = () => $("claudeAuto").checked && hasLanguageOutputs() ? startLanguageOutputs() : $("claudeAuto").checked
  ? claudeStart("/api/claude/auto", { ...writerPayload(), write: true })
  : claudeStart("/api/claude/write", writerPayload());
$("claudeFixErrBtn").onclick = () => $("claudeFixBtn").onclick();
$("claudeFixBtn").onclick = () => { $("claudeSt").scrollIntoView({ behavior: "smooth", block: "center" }); claudeStart("/api/claude/auto", { ...payload(), fromJob: currentJob }); };
try { $("claudeAuto").checked = localStorage.getItem("motion-claude-auto") !== "0"; } catch {}
$("claudeAuto").onchange = () => { try { localStorage.setItem("motion-claude-auto", $("claudeAuto").checked ? "1" : "0"); } catch {} };
$("claudeCancel").onclick = () => { const id = localStorage.getItem("motion-claude"); if (id) api("/api/claude/write/" + id + "/cancel", {}).catch(() => {}); };
