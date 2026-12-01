// Presentation controls only: all workflow actions use the existing steps and provider settings.
(() => {
  const dialog = $("accountDialog");
  $("accountOpen").onclick = () => dialog.showModal();
  $("accountClose").onclick = () => dialog.close();
  dialog.addEventListener("click", e => { if (e.target === dialog && (e.clientX < dialog.getBoundingClientRect().left || e.clientX > dialog.getBoundingClientRect().right || e.clientY < dialog.getBoundingClientRect().top || e.clientY > dialog.getBoundingClientRect().bottom)) dialog.close(); });
  document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.go;
    setFolded(key, false);
    stepEl(key).scrollIntoView({behavior:"smooth", block:"start"});
  }));
  $("previewStyleBtn").onclick = () => {
    setFolded("style", false);
    $("stylePreview").scrollIntoView({behavior:"smooth", block:"center"});
    $("stylePreview").play().catch(() => {});
  };
  const updateSummary = () => {
    const model = (window.StudioI18n ? window.StudioI18n.sourceText($("claudeModel").selectedOptions[0] || document.createTextNode("")) : $("claudeModel").selectedOptions[0]?.textContent)?.split(" — ")[0] || "ИИ-аккаунт";
    $("engineLabel").textContent = model;
    $("accountOpen").title = window.StudioI18n ? window.StudioI18n.sourceText($("claudeAccTxt")) : $("claudeAccTxt").textContent;
    $("selectedModeLabel").textContent = document.body.classList.contains("simple") ? "Автопилот" : "Вручную";
    $("modeSwitch").querySelectorAll("button[data-m]").forEach(b => b.setAttribute("aria-pressed",String(b.classList.contains("on"))));
  };
  new MutationObserver(updateSummary).observe($("claudeAccTxt"), {childList:true,subtree:true,characterData:true});
  new MutationObserver(updateSummary).observe(document.body, {attributes:true,attributeFilter:["class"]});
  $("claudeModel").addEventListener("change", updateSummary);
  $("updVer").addEventListener("keydown", e => { if (["Enter"," "].includes(e.key)) { e.preventDefault(); $("updVer").click(); } });
  updateSummary();
})();

function syncWorkspaceAccount(s) {
  const provider = ["codex","grok","gemini","deepseek","local"].includes(s.model) ? s[s.model] : {ok:s.loggedIn};
  $("accountOpen").classList.toggle("connected", !!provider?.ok);
  if (document.documentElement.dataset.tool === "account") {
    tellClipseed("clipseed:account", { model: s.model, ready: !!provider?.ok });
  }
}
