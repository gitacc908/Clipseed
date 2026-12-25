import { byId } from './common.js';

const titles = { account: 'Writer account', materials: 'Asset library', audio: 'All voice providers' };
const voiceMapping = {
  voiceMode: 'voiceMode', voice: 'edgeVoice', customVoice: 'customVoice', rate: 'rate',
  pitch: 'pitch', chatterboxLanguage: 'voiceLanguage', lumeanTemplate: 'lumeanTemplate',
  elevenVoice: 'elevenVoice', voiceAudio: 'voiceAudio', voiceTiming: 'voiceTiming',
  voiceFileName: 'voiceFileName',
};

export function bindTools({ getDraft, payload, persist, sync, paintProvider }) {
  const dialog = byId('toolsDialog');
  const frames = new Map();
  let returnFocus;
  function sendState(tool, paused = false) {
    const frame = frames.get(tool);
    if (!frame?.ready) return;
    const draft = getDraft();
    const voice = Object.fromEntries(Object.entries(voiceMapping).map(([id, key]) => [id, draft[key]]));
    Object.assign(voice, { theme: draft.theme, animeCharacter: draft.cast, text: payload().text });
    frame.el.contentWindow.postMessage(
      { type: 'clipseed:tool-state', tool, theme: document.documentElement.dataset.theme, voice, paused },
      location.origin,
    );
  }

  for (const opener of document.querySelectorAll('[data-tool]')) {
    opener.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const tool = opener.dataset.tool;
      const previous = opener.closest('dialog');
      returnFocus = previous ? document.querySelector(`[data-dialog="${previous.id}"]`) : opener;
      previous?.close();
      dialog.dataset.tool = tool;
      byId('toolTitle').textContent = titles[tool];
      if (!frames.has(tool)) {
        const el = document.createElement('iframe');
        el.title = titles[tool];
        el.src = '/studio/?tool=' + tool;
        frames.set(tool, { el, ready: false });
        byId('toolContent').append(el);
      }
      for (const [name, frame] of frames) frame.el.hidden = name !== tool;
      dialog.showModal();
      sendState(tool);
    });
  }
  dialog.addEventListener('close', () => {
    sendState(dialog.dataset.tool, true);
    returnFocus?.focus({ preventScroll: true });
  });

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    const { type, tool, detail } = event.data || {};
    const frame = frames.get(tool);
    if (!frame || event.source !== frame.el.contentWindow) return;
    if (type === 'clipseed:ready') {
      frame.ready = true;
      if (dialog.open && dialog.dataset.tool === tool) sendState(tool);
    } else if (type === 'clipseed:close' && dialog.open && dialog.dataset.tool === tool) {
      dialog.close();
    } else if (type === 'clipseed:account' && tool === 'account') {
      paintProvider(detail);
    } else if (type === 'clipseed:voice' && tool === 'audio' && dialog.open && dialog.dataset.tool === tool) {
      const draft = getDraft();
      const pending =
        (detail.voiceMode === 'file' && !detail.voiceAudio) ||
        (detail.voiceMode === 'lumean' && !detail.lumeanTemplate) ||
        (detail.voiceMode === 'eleven' && !detail.elevenVoice);
      for (const [id, key] of Object.entries(voiceMapping)) {
        if (id !== 'voiceMode' || !pending) draft[key] = detail[id];
      }
      if (!pending && detail.voiceMode === 'file') draft.input = 'script';
      if (!['chatterbox', 'tts', 'lumean', 'silent'].includes(draft.voiceMode)) draft.outputLanguages = [];
      persist();
      sync();
    }
  });
}
