// UI localization only. Scripts, code, filenames and generated output retain their original values.
(() => {
  const KEY = 'studio-ui-language';
  const textRecords = new WeakMap(), attributeRecords = new WeakMap();
  const normalize = text => String(text).replace(/\s+/g,' ').trim();
  const dictionary = new Map(Object.entries(window.STUDIO_EN || {}).map(([ru,en]) => [normalize(ru),en]));
  const ignored = 'script,style,textarea,pre,code,figcaption,[contenteditable="true"],[data-no-i18n]';
  let language, preference, observer;
  try { preference = localStorage.getItem(KEY) || 'auto'; } catch { preference = 'auto'; }
  if (!['auto','en','ru'].includes(preference)) preference = 'auto';
  const browserLanguage = () => (navigator.languages?.[0] || navigator.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
  const rules = [
    [/^Готово кадров: (\d+) \/ (\d+)$/, (_,done,total) => `Frames rendered: ${done} / ${total}`],
    [/^Голосов: (\d+)$/, (_,n) => `Voices: ${n}`],
    [/^Найдено голосов: (\d+)$/, (_,n) => `Voices found: ${n}`],
    [/^Загрузка (.+)…$/, (_,name) => `Uploading ${name}…`],
    [/^Не удалось скопировать: (.+)$/, (_,error) => `Could not copy: ${translate(error)}`],
    [/^Имя для «(.+)» \(как назовёт диктор\):$/, (_,name) => `Name for “${name}” (as used in narration):`],
    [/^Имя для «(.+)» \(по нему ИИ будет звать его в сцене\):$/, (_,name) => `Name for “${name}” (AI uses this name in scenes):`],
    [/^Загружаю и проверяю «(.+)»…$/, (_,name) => `Uploading and checking “${name}”…`],
    [/^Голос «(.+)» добавлен и выбран\.$/, (_,name) => `Voice “${name}” added and selected.`],
    [/^Добавляю голос «(.+)» в аккаунт ElevenLabs…$/, (_,name) => `Adding “${name}” to your ElevenLabs account…`],
    [/^Создаю шаблон с голосом «(.+)»…$/, (_,name) => `Creating a template for “${name}”…`],
    [/^Скачиваю версию (.+)…$/, (_,version) => `Downloading version ${version}…`],
    [/^(\d+(?:[.,]\d+)?) с$/, (_,n) => `${n} sec`],
    [/^(\d+) мин (\d+) с$/, (_,m,n) => `${m} min ${n} sec`],
    [/^(\d+)\. (.+)$/, (_,n,label) => `${n}. ${translate(label)}`],
    [/^версия ([\d.]+)(.*)$/, (_,v,tail) => `version ${v}${translate(tail)}`],
    [/^Обновить до ([\d.]+)$/, (_,v) => `Update to ${v}`],
    [/^Повторить обновление (.+)$/, (_,v) => `Retry update ${v}`],
    [/^Восстановить студию$/, () => 'Restore studio'],
    [/^Написать через (.+)$/, (_,p) => `Write with ${p}`],
    [/^Исправить ошибку через (.+)$/, (_,p) => `Fix error with ${p}`],
    [/^Исправить через (.+) \(до 2 правок\)$/, (_,p) => `Fix with ${p} (up to 2 revisions)`],
    [/^Ключ xAI сохранён · модель (.+)$/, (_,m) => `xAI key saved · model ${m}`],
    [/^≈ (.+) речи — одной частью\.$/, (_,n) => `≈ ${n} of narration — one part.`],
    [/^Отдельных языковых версий: (\d+)\. Каждая — со своим голосом и временем сцен\.$/, (_,n) => `${n} language versions, each with its own voice and scene timing.`],
    [/^В очереди \((\d+)\)$/, (_,n) => `Queued (${n})`],
    [/^Папка (.+)$/, (_,p) => `${p} folder`],
    [/^([+-]?\d+) Гц$/, (_,n) => `${n} Hz`],
  ];
  function translate(value) {
    const raw = String(value), key = normalize(raw);
    if (!key || !/[\p{L}\p{N}]/u.test(key)) return raw;
    let result = dictionary.get(key);
    if (result == null) {
      for (const [pattern,replace] of rules) if (pattern.test(key)) { result = key.replace(pattern,replace); break; }
    }
    if (result == null) {
      const prefix = key.match(/^([^\p{L}\p{N}]+)([\s\S]+)$/u);
      if (prefix) { const inner = translate(prefix[2]); if (inner !== prefix[2]) result = prefix[1] + inner; }
    }
    if (result == null) {
      // Retain decorative icons and punctuation around independently translated labels.
      const wrapped = key.match(/^([^\p{L}\p{N}]*)([\s\S]+?)([^\p{L}\p{N}]*)$/u);
      if (wrapped && (wrapped[1] || wrapped[3])) {
        const core = wrapped[2], translated = dictionary.get(core);
        if (translated != null) result = wrapped[1] + translated + wrapped[3];
        else if (wrapped[1] && core !== key) { const inner = translate(core); if (inner !== core) result = wrapped[1] + inner + wrapped[3]; }
      }
    }
    if (result == null && /[✓⌘◇↓]| · | — |: /.test(key)) {
      const chunks = key.split(/(\s*[✓⌘◇↓]\s*| · | — |: )/);
      if (chunks.length > 1) result = chunks.map(chunk => translate(chunk)).join('');
    }
    if (result == null && /\((муж|жен)\.\)$/.test(key)) result = key.replace(/\(муж\.\)/g,'(male)').replace(/\(жен\.\)/g,'(female)');
    if (result == null && /^\d+(?:[.,]\d+)? МБ/.test(key)) result = key.replace('МБ','MB');
    if (result == null) return raw;
    return (raw.match(/^\s*/)?.[0] || '') + result + (raw.match(/\s*$/)?.[0] || '');
  }
  function sourceText(node) {
    if (node.nodeType === Node.TEXT_NODE) { const record = textRecords.get(node); return record && node.nodeValue === record.rendered ? record.original : node.nodeValue; }
    if (node.nodeType === Node.ELEMENT_NODE && node.matches('.num,.style-sum,.fold-ic')) return '';
    return [...node.childNodes].map(sourceText).join('');
  }
  function renderText(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(ignored)) return;
    let record = textRecords.get(node);
    if (!record || node.nodeValue !== record.rendered) record = {original:node.nodeValue};
    // Options without an explicit value must keep the original submission value.
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.value = parent.textContent;
    const rendered = language === 'en' ? translate(record.original) : record.original;
    record.rendered = rendered; textRecords.set(node,record);
    if (node.nodeValue !== rendered) node.nodeValue = rendered;
  }
  function renderElement(element) {
    if (element.matches(ignored) || element.closest('[data-no-i18n]')) return;
    let records = attributeRecords.get(element);
    if (!records) { records = {}; attributeRecords.set(element,records); }
    for (const attribute of ['title','placeholder','aria-label','alt']) {
      const current = element.getAttribute(attribute); if (current == null) continue;
      let record = records[attribute];
      if (!record || current !== record.rendered) record = {original:current};
      record.rendered = language === 'en' ? translate(record.original) : record.original;
      records[attribute] = record;
      if (current !== record.rendered) element.setAttribute(attribute,record.rendered);
    }
  }
  function render(root = document.body) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) return renderText(root);
    if (root.nodeType !== Node.ELEMENT_NODE || root.matches(ignored)) return;
    renderElement(root);
    const walker = document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) { if (node.nodeType === Node.TEXT_NODE) renderText(node); else renderElement(node); }
  }
  const observe = () => observer?.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label','alt']});
  function apply() {
    language = preference === 'auto' ? browserLanguage() : preference;
    document.documentElement.lang = language;
    observer?.disconnect(); render(); observe();
    const select = document.getElementById('uiLanguage'); if (select) select.value = preference;
    const flag = document.getElementById('uiLanguageFlag');
    if (flag) {
      flag.src = `/icons/flag-${language}.svg`;
      flag.closest('label').title = language === 'en' ? 'English' : 'Русский';
    }
  }
  window.StudioI18n = {translate: value => language === 'en' ? translate(value) : value, sourceText, get language(){return language;},setLanguage(value){
    preference = ['auto','en','ru'].includes(value) ? value : 'auto';
    try { localStorage.setItem(KEY,preference); } catch {}
    apply();
  }};
  language = preference === 'auto' ? browserLanguage() : preference;
  document.documentElement.lang = language;
  // Native UI dialogs are translated too; no network translation or user-content uploads.
  for (const name of ['alert','confirm','prompt']) {
    const original = window[name].bind(window);
    window[name] = (message,...args) => original(window.StudioI18n.translate(message),...args);
  }
  document.addEventListener('DOMContentLoaded',() => {
    document.getElementById('uiLanguage')?.addEventListener('change',event => window.StudioI18n.setLanguage(event.target.value));
    observer = new MutationObserver(mutations => {
      observer.disconnect();
      const roots = new Set();
      for (const mutation of mutations) {
        if (mutation.type === 'childList') for (const child of mutation.addedNodes) roots.add(child);
        else roots.add(mutation.target);
      }
      for (const root of roots) if (root.isConnected) render(root);
      observe();
    });
    apply();
  });
  window.addEventListener('languagechange',() => { if(preference === 'auto') apply(); });
})();
