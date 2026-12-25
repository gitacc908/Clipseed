const toolName = document.documentElement.dataset.tool;
const voiceFields = [
  "voiceMode", "voice", "customVoice", "rate", "pitch", "chatterboxLanguage",
  "lumeanTemplate", "elevenVoice", "voiceAudio", "voiceTiming",
];
const voiceContext = ["theme", "animeCharacter", "text"];
const tellClipseed = (type, detail) => parent.postMessage({ type, tool: toolName, detail }, location.origin);
const toolVoicePayload = () => {
  const p = Object.fromEntries([...voiceFields, ...voiceContext].map(id => [id, $(id).value]));
  return { ...p, voice: p.customVoice.trim() || p.voice };
};
let voiceReady = false;

function refreshToolVoice() {
  refreshVoice();
  $("rateV").textContent = $("rate").value + "%";
  $("pitchV").textContent = $("pitch").value + " Гц";
  if (!voiceReady) return;
  const detail = Object.fromEntries(voiceFields.map(id => [id, $(id).value]));
  detail.voiceFileName = vfInfo.voiceAudio?.name || "";
  tellClipseed("clipseed:voice", detail);
}

async function initEmbeddedTool() {
  const mount = $("embeddedTool");
  mount.hidden = false;
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      tellClipseed("clipseed:close");
    }
  });
  window.addEventListener("message", e => {
    if (e.source !== parent || e.origin !== location.origin) return;
    if (e.data?.type !== "clipseed:tool-state" || e.data.tool !== toolName) return;
    if (e.data.paused) {
      if (toolName === "audio") $("previewAudio").pause();
      return;
    }
    document.documentElement.dataset.theme = e.data.theme;
    // окно материалов каждый раз открывается на стиле, выбранном в студии
    if (toolName === "materials") showAssetStyle(e.data.voice?.theme);
    if (toolName === "audio") {
      voiceReady = false;
      for (const id of [...voiceFields, ...voiceContext]) {
        const value = e.data.voice[id] ?? "";
        if ($(id).tagName === "SELECT" && ![...$(id).options].some(o => o.value === value)) {
          $(id).dataset.initialVoice = value;
        } else {
          $(id).value = value;
        }
      }
      const { voiceFileName, voiceAudio } = e.data.voice;
      if (voiceAudio && voiceFileName) vfInfo.voiceAudio = { ...vfInfo.voiceAudio, name: voiceFileName };
      refreshToolVoice();
      voiceReady = true;
      if (["lumean", "eleven"].includes($("voiceMode").value)) loadVoiceApi();
    }
  });
  try {
    if (toolName === "account") {
      mount.append($("aiSide"));
      mount.querySelector("h3").remove();
      $("claudeAcc").setAttribute("role", "status");
      await claudeCheck();
    } else if (toolName === "materials") {
      const mats = $("matsBox");
      mats.open = true;
      mats.querySelector("summary").hidden = true;
      mount.append(mats);
      await loadAssets();
      await initStyleAssets();
    } else {
      const o = await api("/api/options");
      fill($("voice"), o.voices, "id", "label");
      fill($("theme"), o.themes, "id", "name");
      fill($("animeCharacter"), o.animeCharacters || [], "id", "name");
      const sound = document.querySelector('[data-step="sound"]');
      const first = $("vmTts").parentElement;
      while (first.nextElementSibling && first.nextElementSibling.id !== "previewStatus") {
        mount.append(first.nextElementSibling);
      }
      mount.append($("previewStatus"));
      mount.prepend(first);
      for (const id of ["voice", "customVoice", "rate", "pitch", "chatterboxLanguage", "lumeanTemplate", "elevenVoice"]) {
        $(id).addEventListener("input", refreshToolVoice);
      }
      // The same drop targets also act as keyboard upload buttons.
      for (const [id, input] of [["dropAudio", "fileAudio"], ["dropTiming", "fileTiming"]]) {
        $(id).tabIndex = 0;
        $(id).setAttribute("role", "button");
        $(id).onkeydown = e => {
          if (e.target === $(id) && ["Enter", " "].includes(e.key)) {
            e.preventDefault();
            $(input).click();
          }
        };
      }
      $("previewBtn").onclick = preview;
      $("apiStatus").setAttribute("role", "status");
      bindVoiceControls();
      sound.hidden = true;
    }
  } catch (error) {
    mount.textContent = error.message;
  }
  tellClipseed("clipseed:ready");
}
