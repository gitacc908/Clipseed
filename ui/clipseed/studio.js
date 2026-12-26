import './locale.js';
import './updates.js';
import { api, byId, clock, icon, notify, pane, read, save, view } from './common.js';
import { loadExports, stylePreview } from './player.js';
import { bindStylePicker, formOf } from './style-picker.js';
import { bindNeedsDialog, checkStyleNeeds } from './needs.js';
import { bindTools } from './tools.js';
import { bindSceneEditor, sceneFor } from './scene-editor.js';
import { currentTask, resetTask, restoreTask, routeFor, sceneKey, start } from './tasks.js';
const activeKey = 'clipseed.form';
const draftKey = form => 'clipseed.draft.' + form;
const catalogStyle = id => options?.themes.find(style => style.id === id);
const formFor = id => formOf(catalogStyle(id));
let form = 'short';
const drafts = {};
function fresh(group = form) {
  const style = catalogStyle(group === 'short' ? 'anime' : 'whatif') || options?.themes.find(s => formOf(s) === group);
  return {
    mode: 'auto',
    input: 'topic',
    briefs: { topic: '', premise: '', script: '' },
    theme: style?.id || 'anime',
    cast: 'mira',
    palette: 'amber',
    camera: 'dynamic',
    muscles: 'on',
    cueText: '',
    plot: '',
    title: '',
    subtitle: '',
    introSeconds: 3,
    format: style?.format || '9:16',
    quality: '720',
    fps: String(style?.fps || 30),
    durationMode: 'auto',
    durationSeconds: style?.defaultSeconds || 30,
    voiceMode: 'chatterbox',
    edgeVoice: 'en-US-AriaNeural',
    voiceLanguage: 'en',
    sourceLanguage: 'en',
    outputLanguages: [],
    languageVoices: {},
    voiceAudio: '',
    voiceTiming: '',
    voiceFileName: '',
    lumeanTemplate: '',
    elevenVoice: '',
    rate: 0,
    pitch: 0,
    plotMode: 'auto',
    customVoice: '',
    musicTrack: null,
    musicLevel: 12,
    effectsLevel: 2,
  };
}
let options,
  lumeanTemplates = [],
  lumeanByStyle = {},
  lumeanVoices = {};
/** The narrator's name: the voice picked for a style (without its tagline), else the template's name. */
function lumeanVoiceName() {
  const style = Object.keys(lumeanByStyle).find((s) => lumeanByStyle[s] === draft.lumeanTemplate);
  if (style && lumeanVoices[style]) return lumeanVoices[style].name.split(' - ')[0];
  return lumeanTemplates.find((t) => t.id === draft.lumeanTemplate)?.name || 'Lumean';
}
let draft = fresh(),
  syncStylePicker,
  samplePlayer,
  plotPending = false,
  initialized = false;
function persist() {
  drafts[form] = draft;
  save(draftKey(form), draft);
  save(activeKey, form);
}
function openDraft(group) {
  form = group;
  const saved = drafts[group] || read(draftKey(group), {});
  draft = { ...fresh(), ...saved };
  if (!catalogStyle(draft.theme) || formFor(draft.theme) !== form) draft.theme = fresh().theme;
  if (form === 'long' && draft.input === 'premise') draft.input = 'topic';
  if (draft.lumeanTemplate && ![...byId('lumeanTemplate').options].some(o => o.value === draft.lumeanTemplate))
    addOption('lumeanTemplate', draft.lumeanTemplate, 'Saved template');
  const track = options.defaultMusicByTheme[draft.theme] || '';
  if (!draft.musicPicked && draft.musicTrack && draft.musicTrack !== track) draft.musicPicked = true;
  if (!draft.musicPicked) draft.musicTrack = track;
  if (saved.musicLevel == null) draft.musicLevel = options.defaultMusicLevelByTheme?.[draft.theme] ?? 12;
  styleVoice(draft.theme);
}
function switchForm(group) {
  if (!initialized || form === group) return;
  persist();
  samplePlayer?.pause();
  openDraft(group);
  persist();
  byId('plotStatus').textContent = '';
  sync();
  stylePreview(draft.theme, true);
  view('preview', false);
  setStep('topic');
}
function syncForm() {
  const long = form === 'long', style = catalogStyle(draft.theme);
  if (document.body.dataset.form !== form) {
    document.body.dataset.form = form;
    document.querySelector('.productions').hidden = !long;
    const url = new URL(location.href);
    if (long) url.searchParams.set('form', 'long');
    else url.searchParams.delete('form');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  for (const b of document.querySelectorAll('[data-form]:is(button)')) {
    b.setAttribute('aria-pressed', String(b.dataset.form === form));
    b.disabled = !options.themes.some(s => formOf(s) === b.dataset.form);
  }
  document.querySelector('[data-input="premise"]').hidden = long;
  document.querySelector('[data-dialog="titleDialog"]').hidden = long;
  byId('newHeading').textContent = long ? 'Start a new video?' : 'Start a new reel?';
  byId('confirmNew').textContent = long ? 'New video' : 'New reel';
  byId('targetField').hidden = !long || draft.input === 'script';
  byId('longHint').hidden = !long;
  byId('whatIfCheck').hidden=draft.theme!=='whatif';
  byId('fps').disabled = !!style.fps;
  byId('durationSeconds').min = style.minSeconds ?? 3;
  if (!long) return;
  draft.format = style.format;
  draft.fps = String(style.fps || draft.fps);
  const manual = draft.durationMode === 'manual';
  const seconds = manual ? Number(draft.durationSeconds) : style.defaultSeconds;
  const length = byId('targetLength');
  const max = options.maxSecondsByTheme?.[style.id] ?? options.maxSeconds;
  if (length.dataset.style !== style.id) {
    length.dataset.style = style.id;
    length.replaceChildren();
    const suffix = document.documentElement.lang === 'ru' ? ' мин' : ' min';
    for (const n of [1, 1.5, 3, 5, 8, 10, 15, 20, 25, 30])
      if (n * 60 <= max) length.add(new Option(n + suffix, String(n * 60)));
    length.add(new Option('Custom…', 'custom'));
  }
  length.value = String(seconds);
  if (!length.value) length.value = 'custom';
  byId('longHint').textContent = draft.input === 'script' ? 'Match script'
    : seconds > 360 ? 'Chapter outline' : 'Continuous story';
}
const fields = [
  'cast',
  'palette',
  'camera',
  'muscles',
  'cueText',
  'plot',
  'title',
  'subtitle',
  'introSeconds',
  'format',
  'quality',
  'fps',
  'durationMode',
  'durationSeconds',
  'voiceMode',
  'edgeVoice',
  'voiceLanguage',
  'lumeanTemplate',
  'sourceLanguage',
  'musicTrack',
  'musicLevel',
  'effectsLevel',
];
const labels = { topic: 'Topic prompt', premise: 'Story premise', script: 'Narration script' };
const placeholders = {
  topic: 'What should this reel teach or show?',
  premise: 'Where does the story begin, and what feels out of place?',
  script: 'Paste the narration, with a blank line between passages.',
};
const languages = new Intl.DisplayNames(['en'], { type: 'language' });
const voiceLangs = 'ar da de el en es fi fr he hi it ja ko ms nl no pl pt ru sv sw tr zh'.split(
  ' ',
);
const addOption = (id, value, label) => byId(id).add(new Option(label, value));
const coachNames = { gymmotion: 'Dex', gymcomic: 'Coach Goro', stickstory: 'Daniel', chronicle: 'Storyteller' };
const selectedName = () =>
  draft.theme === 'anime'
    ? options.animeCharacters.find((c) => c.id === draft.cast)?.name || 'Narrator'
    : coachNames[draft.theme] || 'Narrator';
const selectedText = () => String(draft.briefs[draft.input] || '').trim();
function payload() {
  const p = {
    theme: draft.theme,
    text: selectedText(),
    fromTopic: draft.input !== 'script',
    title: draft.title,
    subtitle: draft.subtitle,
    introSeconds: Number(draft.introSeconds),
    idea: draft.mode === 'manual' ? draft.cueText : '',
    plot: draft.plot,
    plotMode: draft.plotMode,
    format: form === 'long' ? catalogStyle(draft.theme).format : ['secondlook', 'gymmotion', 'gymcomic', 'stickstory'].includes(draft.theme) || /^gainscan\d?$/.test(draft.theme) ? '9:16' : draft.format,
    quality: draft.quality,
    fps: Number(draft.fps),
    durationMode: draft.durationMode,
    durationSeconds: Number(draft.durationSeconds),
    voiceMode: draft.voiceMode,
    voice: draft.customVoice || draft.edgeVoice,
    rate: draft.rate,
    pitch: draft.pitch,
    lumeanTemplate: draft.lumeanTemplate,
    elevenVoice: draft.elevenVoice,
    voiceTiming: draft.voiceTiming,
    chatterboxLanguage: draft.voiceLanguage,
    voiceAudio: draft.voiceAudio,
    sourceLanguage: draft.sourceLanguage,
    outputLanguages: draft.outputLanguages,
    languageVoices: draft.languageVoices,
    music: draft.musicTrack || '',
    musicVolume: Number(draft.musicLevel),
    sfx: Number(draft.effectsLevel) ? 'on' : 'off',
    sfxVolume: [1, 0.5, 1, 1.5][Number(draft.effectsLevel)],
  };
  if (draft.theme === 'anime')
    Object.assign(p, {
      animeCharacter: draft.cast,
      animePalette: draft.palette,
      animeMotion: draft.camera,
    });
  if (draft.theme === 'chalkgym')
    Object.assign(p, { gymMotion: draft.camera, gymAnatomy: draft.muscles });
  return p;
}
function sync() {
  if (!options || !syncStylePicker) return;
  syncForm();
  const story = draft.theme === 'secondlook',
    anime = draft.theme === 'anime',
    p = payload();
  for (const id of fields)
    if (byId(id).value !== String(draft[id] ?? '')) byId(id).value = draft[id] ?? '';
  const brief = draft.briefs[draft.input] || '';
  if (byId('brief').value !== brief) byId('brief').value = brief;
  byId('brief').placeholder = form === 'long' && draft.input === 'topic' ? 'What story should this video tell?' : placeholders[draft.input];
  byId('brief').setAttribute('aria-label', labels[draft.input]);
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === draft.mode)));
  document
    .querySelectorAll('[data-input]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.input === draft.input)));
  syncStylePicker(draft.theme);
  byId('modeNote').textContent =
    draft.mode === 'manual'
      ? 'Direct the writer with your own shot and pacing notes'
      : 'AI-assisted writing, pacing and scene selection';
  byId('cueEdit').hidden = draft.mode !== 'manual';
  byId('castField').hidden = !anime;
  byId('paletteField').hidden = !anime;
  byId('muscleField').hidden = draft.theme !== 'chalkgym';
  byId('cameraField').hidden = !anime && draft.theme !== 'chalkgym';
  byId('storyHint').hidden = !story;
  byId('voiceName').textContent =
    {
      chatterbox: selectedName(),
      tts: draft.edgeVoice.split('-').at(-1).replace('Neural', ''),
      file: draft.voiceFileName,
      lumean: lumeanVoiceName(),
      eleven: 'ElevenLabs',
      silent: 'No narration',
    }[draft.voiceMode] || 'Narrator';
  byId('voiceInfo').textContent = {
    chatterbox: languages.of(draft.voiceLanguage) + ' · Chatterbox',
    tts: 'Edge TTS',
    file: 'Uploaded narration',
    lumean: 'Lumean · ElevenLabs voice',
    eleven: 'Full Studio voice',
    silent: 'Music and sound effects only',
  }[draft.voiceMode];
  const mira = anime && draft.cast === 'mira' && draft.voiceMode === 'chatterbox';
  byId('avatar').src = mira
    ? '/clipseed/mira-avatar.webp'
    : draft.voiceMode === 'chatterbox'
      ? '/examples/' + draft.theme + '.jpg'
      : '/clipseed/icon.png';
  byId('lumeanOption').hidden = !draft.lumeanTemplate && !lumeanTemplates.length;
  byId('lumeanField').hidden = draft.voiceMode !== 'lumean';
  byId('elevenOption').hidden = !draft.elevenVoice;
  byId('fileOption').disabled = !draft.voiceAudio;
  byId('sample').disabled = !['chatterbox', 'tts'].includes(draft.voiceMode);
  byId('edgeField').hidden = draft.voiceMode !== 'tts';
  byId('chatterField').hidden = draft.voiceMode !== 'chatterbox';
  byId('lumeanTemplate').value = draft.lumeanTemplate;
  byId('secondsField').hidden = draft.durationMode !== 'manual';
  if (options) byId('durationSeconds').max = options.maxSecondsByTheme?.[draft.theme] ?? options.maxSeconds;
  byId('format').disabled = story || form === 'long';
  if (story) byId('format').value = '9:16';
  byId('framingNote').hidden = !story && form !== 'long';
  byId('framingNote').textContent = story ? 'Clue & Choice renders in portrait.' : 'The style sets the frame and frame rate.';
  byId('langChip').textContent =
    (draft.sourceLanguage === 'auto' ? 'Auto' : languages.of(draft.sourceLanguage)) +
    (draft.outputLanguages.length ? ' +' + draft.outputLanguages.length : '');
  document.querySelectorAll('#languageList input').forEach((c) => {
    c.checked = draft.outputLanguages.includes(c.value);
    c.disabled = !['chatterbox', 'tts', 'lumean', 'silent'].includes(draft.voiceMode);
  });
  byId('musicPicker').textContent = draft.musicTrack
    ? draft.musicTrack.replace(/\.[^.]+$/, '')
    : 'Music · None';
  byId('musicPicker').title = 'Choose music track';
  byId('musicValue').textContent = draft.musicLevel + '%';
  byId('effectsValue').textContent = ['Off', 'Low', 'Normal', 'High'][Number(draft.effectsLevel)];
  byId('formatChip').textContent =
    p.format + ({ '9:16': ' Reel', '16:9': ' Wide', '1:1': ' Square' }[p.format] || '');
  byId('qualityChip').textContent =
    (draft.quality === '2160' ? '4K' : draft.quality + 'p') + ' · ' + draft.fps + ' fps';
  byId('projectName').textContent = draft.title || selectedText().split('\n')[0] || (form === 'long' ? (document.documentElement.lang === 'ru' ? 'Видео без названия' : 'Untitled video') : 'Untitled reel');
  const seconds = Math.round(selectedText().length / 14);
  byId('inputInfo').replaceChildren(
    icon('timer'),
    document.createTextNode(
      draft.input === 'script' && seconds ? '~' + clock(seconds) + ' voice' :
        form === 'long' && draft.input === 'topic' ? clock(draft.durationMode === 'manual' ? Number(draft.durationSeconds) : catalogStyle(draft.theme).defaultSeconds) : 'Auto length',
    ),
  );
  byId('makeMode').textContent = p.outputLanguages.length
    ? p.outputLanguages.length + ' editions'
    : routeFor(p) === 'batch'
      ? 'Long script'
      : draft.mode === 'manual'
        ? 'Manual cues'
        : 'Autopilot';
  byId('draftState').textContent = selectedText() ? 'Draft saved' : 'New draft';
}
function chooseStyle(style) {
  if (!catalogStyle(style) || formFor(style) !== form) return;
  const previous = draft.theme;
  draft.theme = style;
  if (
    previous !== style &&
    (!draft.musicPicked || draft.musicTrack === (options.defaultMusicByTheme[previous] || ''))
  )
    draft.musicTrack = options.defaultMusicByTheme[style] || '';
  // A beat reel's soundtrack carries it (loud); other styles keep music under the voice. A level the user set stays.
  const levels = options.defaultMusicLevelByTheme || {};
  if (previous !== style && Number(draft.musicLevel) === (levels[previous] ?? 12)) draft.musicLevel = levels[style] ?? 12;
  if (previous !== style) styleVoice(previous);
  if (form === 'long') {
    if (draft.durationMode === 'auto') draft.durationSeconds = catalogStyle(style).defaultSeconds;
    else draft.durationSeconds = Math.min(Number(draft.durationSeconds), options.maxSecondsByTheme?.[style] ?? options.maxSeconds);
  }
  if (draft.input === 'premise' && style !== 'secondlook') draft.input = 'topic';
  if (draft.input === 'topic' && style === 'secondlook') draft.input = 'premise';
  stylePreview(style, true);
  view('preview', false);
  persist();
  sync();
  if (previous !== style) checkStyleNeeds(style, draft.voiceMode);
}
function chooseInput(type) {
  if (type === 'premise' && form !== 'short') return;
  if (type === 'premise' && draft.theme !== 'secondlook') chooseStyle('secondlook');
  if (type === 'topic' && draft.theme === 'secondlook') chooseStyle('anime');
  draft.input = type;
  persist();
  sync();
  byId('brief').focus();
}
function switchMode(mode) {
  draft.mode = mode;
  persist();
  sync();
  if (mode === 'manual') byId('cuesDialog').showModal();
}
function initOptions() {
  options.animeCharacters.forEach((c) => addOption('cast', c.id, c.name));
  options.voices.forEach((v) => addOption('edgeVoice', v.id, v.id));
  addOption('musicTrack', '', 'No music');
  options.music.forEach((file) => addOption('musicTrack', file, file.replace(/\.[^.]+$/, '')));
  voiceLangs.forEach((id) => addOption('voiceLanguage', id, languages.of(id)));
  addOption('sourceLanguage', 'auto', 'Detect automatically');
  options.outputLanguages.forEach((l) => {
    addOption('sourceLanguage', l.id, languages.of(l.id));
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.value = l.id;
    const label = document.createElement('label');
    label.append(c, document.createTextNode(' ' + languages.of(l.id)));
    byId('languageList').append(label);
  });
  byId('durationSeconds').max = options.maxSecondsByTheme?.[draft.theme] ?? options.maxSeconds;
}
function toStudio() {
  const p = payload();
  const task = currentTask();
  const scene = sceneFor(draft, p);
  const text = scene?.text || (p.fromTopic ? '' : p.text);
  save('motion-studio', {
    ...p,
    text,
    code: scene?.code || '',
    plot: draft.plot || scene?.plot || '',
    secondLookSource: scene || draft.input === 'script' ? 'script' : 'premise',
    secondLookTopic: draft.input === 'premise' ? p.text : '',
    animeTopic: draft.input === 'topic' && draft.theme === 'anime' ? p.text : '',
    gymTopic: draft.input === 'topic' && draft.theme === 'chalkgym' ? p.text : '',
    longTopic: form === 'long' && draft.input === 'topic' ? p.text : '',
    animeCharacter: draft.cast,
    animePalette: draft.palette,
    animeMotion: draft.camera,
    gymMotion: draft.camera,
    gymAnatomy: draft.muscles,
    languageSource: 'generate',
    voice: draft.edgeVoice,
    customVoice: draft.customVoice,
    voiceTiming: draft.voiceTiming,
  });
  save('motion-language-options', {
    ...read('motion-language-options', {}),
    outputLanguages: p.outputLanguages,
    languageVoices: draft.languageVoices,
  });
  if (draft.voiceAudio)
    save('motion-voicefiles', {
      ...read('motion-voicefiles', {}),
      voiceAudio: { id: draft.voiceAudio, name: draft.voiceFileName },
    });
  if (task?.result && task.jobId)
    save('motion-last', {
      video: task.result.name,
      job: task.jobId,
      theme: task.result.style || task.brief?.theme,
    });
  if (task?.status === 'running' && task.kind !== 'render')
    localStorage.setItem(
      { writer: 'motion-claude', batch: 'motion-batch', languages: 'motion-language-batch' }[
        task.kind
      ],
      task.id,
    );
  sessionStorage.setItem(
    'clipseed.handoff',
    JSON.stringify({
      theme: p.theme,
      input: draft.input,
      text,
      topic: p.fromTopic ? p.text : '',
      generated: scene?.text,
      generatedPlot: scene?.plot,
      code: scene?.code || '',
      sceneSource: scene?.source,
    }),
  );
}
function fromStudio() {
  const saved = sessionStorage.getItem('clipseed.handoff');
  if (!saved) return;
  const handoff = JSON.parse(saved);
  sessionStorage.removeItem('clipseed.handoff');
  const p = read('motion-studio', null);
  if (!p || !options.themes.some(style => style.id === p.theme)) return;
  if (formFor(p.theme) !== form) openDraft(formFor(p.theme));
  draft.theme = p.theme;
  const story = p.theme === 'secondlook';
  const studioTopic = form === 'long' ? p.longTopic : story ? p.secondLookTopic : p.theme === 'anime' ? p.animeTopic : p.gymTopic;
  const sameBrief = handoff.theme === p.theme &&
    handoff.text === p.text && handoff.topic === studioTopic &&
    (!story || (p.secondLookSource === 'premise') === (handoff.input === 'premise' && !handoff.generated));
  if (!sameBrief && !(handoff.generated && handoff.generated === p.text && handoff.theme === p.theme)) {
    draft.input =
      story && p.secondLookSource === 'premise' ? 'premise' : p.text || story ? 'script' : 'topic';
    draft.briefs[draft.input] =
      draft.input === 'script'
        ? p.text || ''
        : draft.input === 'premise'
          ? p.secondLookTopic || ''
          : studioTopic || '';
  }
  for (const id of [
    'title',
    'subtitle',
    'introSeconds',
    'plot',
    'format',
    'quality',
    'fps',
    'durationMode',
    'durationSeconds',
    'sourceLanguage',
    'rate',
    'pitch',
    'lumeanTemplate',
    'elevenVoice',
    'voiceTiming',
    'plotMode',
    'customVoice',
  ])
    if (
      p[id] != null &&
      !(id === 'plot' && handoff.generatedPlot && p.plot === handoff.generatedPlot && !draft.plot)
    )
      draft[id] = p[id];
  for (const [field, old] of Object.entries({
    cast: 'animeCharacter',
    palette: 'animePalette',
    camera: p.theme === 'chalkgym' ? 'gymMotion' : 'animeMotion',
    muscles: 'gymAnatomy',
    musicTrack: 'music',
    musicLevel: 'musicVolume',
    edgeVoice: 'voice',
    voiceLanguage: 'chatterboxLanguage',
    voiceAudio: 'voiceAudio',
  }))
    if (p[old] != null) draft[field] = p[old];
  // A reel made without music does not switch the style's soundtrack off for the next one.
  if (!draft.musicTrack && !draft.musicPicked) draft.musicTrack = options.defaultMusicByTheme[draft.theme] || '';
  if (['chatterbox', 'tts', 'file', 'silent', 'lumean', 'eleven'].includes(p.voiceMode))
    draft.voiceMode = p.voiceMode;
  draft.voiceFileName = read('motion-voicefiles', {}).voiceAudio?.name || draft.voiceFileName;
  draft.effectsLevel =
    p.sfx === 'off' ? 0 : Number(p.sfxVolume) === 0.5 ? 1 : Number(p.sfxVolume) === 1.5 ? 3 : 2;
  const editions = read('motion-language-options', {});
  draft.languageVoices = editions.languageVoices || {};
  draft.outputLanguages = ['chatterbox', 'tts', 'lumean', 'silent'].includes(draft.voiceMode)
    ? editions.outputLanguages || []
    : [];
  if (p.idea) {
    draft.cueText = p.idea;
    draft.mode = 'manual';
  }
  if (p.code !== handoff.code || (p.code && p.text !== handoff.text)) {
    draft.scene = {
      key: sceneKey(payload()),
      source: handoff.sceneSource,
      code: p.code || '',
      text: p.text,
      plot: p.plot,
    };
  }
  persist();
}
async function providerStatus() {
  try {
    const s = await api('/api/claude/status');
    const ready = ['sonnet', 'opus'].includes(s.model) ? s.loggedIn : s[s.model]?.ok;
    paintProvider({ model: s.model, ready });
  } catch {
    byId('provider').title = 'Writer connection unavailable';
  }
}
function paintProvider({ model, ready }) {
  const names = {
    codex: 'Codex',
    sonnet: 'Claude Sonnet',
    opus: 'Claude Opus',
    local: 'Ollama',
    deepseek: 'DeepSeek',
    grok: 'Grok',
    gemini: 'Gemini',
  };
  const el = byId('provider');
  el.classList.toggle('ready', !!ready);
  el.querySelector('span').textContent = names[model] || 'Writer';
  el.title = (ready ? 'Connected to ' : 'Set up ') + (names[model] || 'writer');
}
function setStep(step) {
  for (const b of document.querySelectorAll('[data-step]')) {
    if (b.dataset.step === step) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  }
}
document.querySelectorAll('[data-icon]').forEach((el) => el.replaceWith(icon(el.dataset.icon)));
document.querySelectorAll('.close').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
document
  .querySelectorAll('[data-dialog]')
  .forEach((b) => (b.onclick = () => byId(b.dataset.dialog).showModal()));
document.querySelectorAll('dialog').forEach((d) =>
  d.addEventListener('click', (e) => {
    const r = d.getBoundingClientRect();
    if (
      e.target === d &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      d.close();
  }),
);
document
  .querySelectorAll('.mobile-tabs button')
  .forEach((b) => (b.onclick = () => pane(b.dataset.pane)));
document
  .querySelectorAll('[data-mode]')
  .forEach((b) => (b.onclick = () => switchMode(b.dataset.mode)));
document
  .querySelectorAll('[data-input]')
  .forEach((b) => (b.onclick = () => chooseInput(b.dataset.input)));
document.querySelectorAll('[data-step]').forEach(
  (b) =>
    (b.onclick = () => {
      setStep(b.dataset.step);
      if (b.dataset.step === 'render') view('render');
      else {
        pane('create');
        (b.dataset.step === 'topic'
          ? byId('brief')
          : document.querySelector('.style-tile[aria-pressed=true]')
        ).focus();
      }
    }),
);
document
  .querySelector('.controls')
  .addEventListener('focusin', (e) =>
    setStep(
      e.target.closest('.style-card,.audio-card')
        ? 'creative'
        : e.target.closest('.make-footer')
          ? 'render'
          : 'topic',
    ),
  );
document.querySelector('.stage').addEventListener('focusin', () => setStep('render'));
document.querySelectorAll('a[href="/studio/"]').forEach((a) =>
  a.addEventListener('click', (event) => {
    if (initialized && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) toStudio();
  }),
);
bindTools({ payload, getDraft: () => draft, persist, sync, paintProvider });
bindSceneEditor({ payload, getDraft: () => draft, persist });
document.querySelectorAll('button[data-form]').forEach(b => b.onclick = () => switchForm(b.dataset.form));
byId('targetLength').onchange = e => {
  const custom = e.target.value === 'custom';
  if (!custom) draft.durationSeconds = Number(e.target.value);
  else if (draft.durationMode === 'auto') draft.durationSeconds = catalogStyle(draft.theme).defaultSeconds;
  draft.durationMode = 'manual';
  persist();
  sync();
  if (custom) {
    byId('renderDialog').showModal();
    byId('durationSeconds').select();
  }
};
byId('cueEdit').onclick = () => byId('cuesDialog').showModal();
byId('themeToggle').onclick = () => {
  const night = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = night ? 'dark' : 'light';
  save('clipseed.appearance', night ? 'dark' : 'light');
};
const appearance = read('clipseed.appearance', 'light');
document.documentElement.dataset.theme = appearance === 'system'
  ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : appearance;
byId('brief').oninput = () => {
  draft.briefs[draft.input] = byId('brief').value;
  persist();
  sync();
};
for (const id of fields) {
  const el = byId(id);
  el.addEventListener('input', () => {
    draft[id] = el.value;
    if (id === 'sourceLanguage' && voiceLangs.includes(el.value)) draft.voiceLanguage = el.value;
    if (id === 'edgeVoice') draft.customVoice = '';
    if (id === 'voiceMode' || id === 'lumeanTemplate') draft.voicePicked = true;
    if (id === 'musicTrack') draft.musicPicked = true;
    if (id === 'voiceMode' && el.value === 'lumean' && !draft.lumeanTemplate)
      draft.lumeanTemplate = lumeanByStyle[draft.theme] || lumeanTemplates[0]?.id || '';
    if (id === 'plot' && el.value) draft.plotMode = 'auto';
    if (id === 'voiceMode' && !['chatterbox', 'tts', 'lumean', 'silent'].includes(el.value))
      draft.outputLanguages = [];
    persist();
    sync();
  });
}
byId('languageList').onchange = () => {
  draft.outputLanguages = Array.from(
    byId('languageList').querySelectorAll('input:checked'),
    (c) => c.value,
  );
  persist();
  sync();
};
byId('newProject').onclick = () => byId('newDialog').showModal();
byId('confirmNew').onclick = () => {
  draft = fresh();
  draft.musicTrack = options.defaultMusicByTheme[draft.theme] || '';
  draft.musicLevel = (options.defaultMusicLevelByTheme || {})[draft.theme] ?? 12;
  styleVoice(draft.theme);
  persist();
  sync();
  resetTask();
  stylePreview(draft.theme, true);
  byId('newDialog').close();
  view('preview');
  pane('create');
  byId('brief').focus();
};
byId('upload').onclick = () => byId('voiceFile').click();
byId('voiceFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const owner = draft;
  byId('upload').disabled = true;
  try {
    const r = await api('/api/upload-voice?name=' + encodeURIComponent(file.name), file, true);
    if (draft !== owner) return notify('Upload finished for an earlier draft.');
    if (r.kind !== 'audio') throw new Error('Choose a narration audio file.');
    draft.voiceAudio = r.id;
    draft.voiceTiming = '';
    draft.voiceFileName = r.name;
    draft.voiceMode = 'file';
    draft.input = 'script';
    draft.outputLanguages = [];
    persist();
    sync();
    notify('Narration uploaded. Use its matching script.');
  } catch (error) {
    notify(error.message);
  } finally {
    byId('upload').disabled = false;
    e.target.value = '';
  }
};
byId('sample').onclick = async () => {
  const b = byId('sample');
  b.disabled = true;
  b.textContent = 'Loading…';
  try {
    samplePlayer?.pause();
    const p = payload();
    const text =
      selectedText().slice(0, 145) || 'Welcome to Clipseed. This is your narration sample.';
    const data = await api('/api/voice-preview', { ...p, text });
    if (p.theme !== draft.theme) return;
    samplePlayer = new Audio(data.url);
    await samplePlayer.play();
  } catch (error) {
    notify(error.message);
  } finally {
    b.replaceChildren(icon('volume'), document.createTextNode('Sample'));
    sync();
  }
};
byId('writePlot').onclick = async () => {
  if (plotPending) return;
  const p = payload(),
    original = draft.plot;
  if (!p.text) {
    byId('plotStatus').textContent = 'Add a topic, premise or script first.';
    return;
  }
  plotPending = true;
  byId('writePlot').disabled = true;
  byId('plotStatus').textContent = 'Writing scene plan…';
  try {
    const t = await api('/api/plot', p);
    for (;;) {
      const state = await api('/api/claude/write/' + encodeURIComponent(t.id));
      if (state.status === 'done') {
        if (draft.theme === p.theme && draft.plot === original && selectedText() === p.text) {
          draft.plot = state.plot;
          persist();
          sync();
          byId('plotStatus').textContent = 'Scene plan saved.';
        } else {
          byId('plotStatus').textContent =
            'A plan was generated for an earlier brief. ' + state.plot;
        }
        break;
      }
      if (state.status !== 'running') throw new Error(state.error || state.status);
      await new Promise((resolve) => setTimeout(resolve, 1800));
    }
  } catch (error) {
    byId('plotStatus').textContent = error.message;
  } finally {
    plotPending = false;
    byId('writePlot').disabled = false;
  }
};
byId('headerRender').onclick = () => {
  if (byId('make').disabled) view('render');
  else byId('make').click();
};
byId('make').onclick = async () => {
  if (!initialized) return;
  if (!selectedText()) {
    pane('create');
    byId('brief').focus();
    notify(form === 'long' ? 'Add a topic or script to make a video.' : 'Add a topic, premise or script to make a video.');
    return;
  }
  if (draft.voiceMode === 'file' && draft.input !== 'script') {
    chooseInput('script');
    notify('Paste the script matching your uploaded narration.');
    return;
  }
  if (draft.durationMode === 'manual' && !byId('durationSeconds').checkValidity()) {
    byId('renderDialog').showModal();
    byId('durationSeconds').reportValidity();
    return;
  }
  const owner = draft;
  if (!(await checkStyleNeeds(draft.theme, draft.voiceMode, { blocking: true })) || owner !== draft) return;
  setStep('render');
  await start(payload());
};
/**
 * Each style narrates with its own Lumean voice (server/style-voices.js) unless the user picked a voice: then the choice
 * stays, except that a style's default voice follows the style when the style changes.
 */
function styleVoice(previous) {
  const voice = lumeanByStyle[draft.theme];
  if (!voice) return;
  const followed = draft.voiceMode === 'lumean' && (!draft.lumeanTemplate || draft.lumeanTemplate === lumeanByStyle[previous]);
  if (!draft.voicePicked || followed) {
    draft.voiceMode = 'lumean';
    draft.lumeanTemplate = voice;
  }
}
/** Lumean voice templates (the key lives in voice-keys.json on this machine); without a key Lumean stays hidden. */
async function loadLumean() {
  const r = await api('/api/lumean/templates');
  if (r.error) notify(r.error);
  lumeanTemplates = r.templates || [];
  lumeanByStyle = r.byStyle || {};
  lumeanVoices = r.voices || {};
  const select = byId('lumeanTemplate');
  select.replaceChildren();
  lumeanTemplates.forEach((t) => addOption('lumeanTemplate', t.id, t.name));
  if (draft.lumeanTemplate && !lumeanTemplates.some((t) => t.id === draft.lumeanTemplate))
    addOption('lumeanTemplate', draft.lumeanTemplate, 'Saved template');
  styleVoice(draft.theme);
  if (draft.voiceMode === 'lumean' && !draft.lumeanTemplate && lumeanTemplates[0])
    draft.lumeanTemplate = lumeanTemplates[0].id;
  persist();
  sync();
}
async function init() {
  options = await api('/api/options');
  if (!options.themes.length) throw new Error('No visual styles are available.');
  const legacy = read('clipseed.draft.v1', null);
  if (legacy && !read(draftKey(formFor(legacy.theme)), null)) drafts[formFor(legacy.theme)] = legacy;
  // Links from the episode editor must override the last active Studio form.
  const requested = new URLSearchParams(location.search).get('form');
  const preferred = ['short', 'long'].includes(requested) ? requested : read(activeKey, formFor(legacy?.theme));
  openDraft(options.themes.some(s => formOf(s) === preferred) ? preferred : formOf(options.themes[0]));
  syncStylePicker = bindStylePicker(options.themes, chooseStyle);
  bindNeedsDialog(() => ({ theme: draft.theme, voiceMode: draft.voiceMode }));
  fromStudio();
  initOptions();
  persist();
  sync();
  stylePreview(draft.theme);
  initialized = true;
  restoreTask();
  loadExports().catch((error) => notify(error.message));
  providerStatus();
  loadLumean().catch((error) => notify('Lumean: ' + error.message));
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted && initialized) {
    fromStudio();
    sync();
    stylePreview(draft.theme);
    loadExports().catch((error) => notify(error.message));
    providerStatus();
  }
});
init().catch((error) => {
  byId('make').disabled = true;
  notify('Studio could not load: ' + error.message);
});

// Optional silent blocking preview. Keep the checked board when the user chooses Render.
const staging=byId('whatIfDialog');
let stopPreview,planning,previewScene;
staging.addEventListener('close',()=>{
  stopPreview?.();
  stopPreview=undefined;
  if(planning?.id) api('/api/claude/write/'+planning.id+'/cancel',{}).catch(()=>{});
  planning=undefined;
});
byId('whatIfCheck').onclick=async()=>{
  const p=payload(),message=byId('whatIfStatus'),render=byId('whatIfRender');
  const request={};
  planning=request;
  previewScene=null;
  staging.showModal();
  byId('whatIfPlayer').hidden=byId('whatIfControls').hidden=true;
  render.disabled=true;
  message.textContent='Preparing the storyboard…';
  try {
    let scene=sceneFor(draft,p);
    if(!scene?.code) {
      if(!p.text)throw Error('Add a topic or script to plan a preview.');
      scene=await api('/api/claude/write',p);
      if(request!==planning) { await api('/api/claude/write/'+scene.id+'/cancel',{});return; }
      request.id=scene.id;
      while(scene.status==='running'){
        message.textContent=scene.stage;
        await new Promise(resolve=>setTimeout(resolve,1200));
        if(request!==planning)return;
        scene=await api('/api/claude/write/'+request.id);
        if(request!==planning)return;
      }
      request.id=null;
      if(scene.status!=='done')throw Error(scene.error||'Planning stopped.');
    }
    const data=await api('/api/whatif/preview',{code:scene.code,text:scene.text});
    const {play}=await import('/whatif-stage.js');
    if(request!==planning)return;
    byId('whatIfPlayer').hidden=byId('whatIfControls').hidden=false;
    stopPreview=play(byId('whatIfPlayer'),data,byId('whatIfAction'),byId('whatIfToggle'),byId('whatIfSeek'));
    const count=scene.whatIfPlan?.newDrawings??0;
    const places=data.places.map(name=>name[0].toUpperCase()+name.slice(1));
    const cast=data.assets.production==='ensemble'?data.assets.cast.map(name=>name[0].toUpperCase()+name.slice(1)).join(' + '):data.assets.cast.length===2?'Hero + Sister':'Hero';
    const plan=scene.whatIfPlan;
    const check=plan?.review?.length
      ? plan.review.map(item=>'Check passage '+item.n+' — '+item.why).join(' · ')
      : plan?.actionsChecked ? plan.actionsChecked+' passages checked' : 'All moves available';
    const price=Number.isFinite(plan?.textEstimateUsd)?['Writing this run ~$'+plan.textEstimateUsd.toFixed(2)+' at API rates']:[];
    message.textContent=[cast,...places,'Estimated timing',check,count+(count===1?' new drawing':' new drawings'),...price].join(' · ');
    previewScene={...p,fromTopic:false,text:scene.text,code:scene.code};
    render.disabled=false;
  } catch(e){if(request===planning)message.textContent=e.message}
};
byId('whatIfRender').onclick=()=>{
  if(!previewScene)return;
  staging.close();
  setStep('render');
  start(previewScene,sceneKey(payload()));
};
