import { byId, read, save, styleNames } from './common.js';

const batchSize = 24;
export const formOf = style => style?.contentForm === 'long' ? 'long' : 'short';

function styleTile(style, activeId, select) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'style-tile';
  tile.dataset.style = style.id;
  tile.setAttribute('aria-pressed', String(style.id === activeId));
  tile.title = styleNames[style.id];

  const sample = document.createElement('div');
  sample.className = 'style-sample';
  const image = document.createElement('img');
  const media = '/examples/' + encodeURIComponent(style.id);
  // Leave the tile's placeholder visible when this style has no poster yet.
  image.onerror = () => { image.hidden = true; };
  image.src = media + '.jpg';
  image.alt = '';
  image.loading = 'lazy';
  sample.append(image);

  const caption = document.createElement('div');
  caption.className = 'style-caption';
  const name = document.createElement('strong');
  name.textContent = styleNames[style.id];
  caption.append(name);
  if (style.format) {
    const format = document.createElement('small');
    format.textContent = style.format;
    caption.append(format);
  }
  tile.append(sample, caption);
  tile.onpointerenter = (event) => {
    if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const clip = document.createElement('video');
    Object.assign(clip, { src: media + '.mp4', muted: true, loop: true, playsInline: true });
    clip.setAttribute('aria-hidden', 'true');
    sample.append(clip);
    clip.play().catch(() => clip.remove());
  };
  tile.onpointerleave = () => sample.querySelector('video')?.remove();
  tile.onclick = () => select(style.id);
  return tile;
}

export function bindStylePicker(themes, chooseStyle) {
  const rail = byId('styleCards'), library = byId('styleLibrary');
  const dialog = byId('styleDialog'), search = byId('styleSearch');
  const russian = document.documentElement.lang === 'ru';
  for (const style of themes) {
    styleNames[style.id] ??= (russian ? style.name : style.label) || style.label || style.name || style.id;
  }
  let activeId, matches = [], shown = 0;
  let catalog, form, recentKey;
  const entries = themes.map(style => ({
    style,
    keywords: [styleNames[style.id], style.label, style.name, style.id, style.format].join(' ').toLocaleLowerCase(),
  }));


  function select(id) {
    const recent = read(recentKey, []);
    save(recentKey, [id, ...(Array.isArray(recent) ? recent.filter(other => other !== id) : [])].slice(0, 4));
    if (dialog.open) dialog.close();
    chooseStyle(id);
  }
  function appendBatch() {
    const batch = matches.slice(shown, shown + batchSize);
    library.append(...batch.map(({ style }) => styleTile(style, activeId, select)));
    shown += batch.length;
    byId('moreStyles').hidden = shown >= matches.length;
  }
  function filterLibrary() {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/);
    matches = entries.filter(entry => formOf(entry.style) === form && words.every(word => entry.keywords.includes(word)));
    shown = 0;
    library.replaceChildren();
    byId('noStyles').hidden = matches.length > 0;
    byId('styleResults').textContent = matches.length + ' / ' + catalog.length;
    library.parentElement.scrollTop = 0;
    appendBatch();
  }


  byId('browseStyles').onclick = () => {
    search.value = '';
    dialog.showModal();
    filterLibrary();
    search.focus();
  };
  dialog.addEventListener('close', () => library.replaceChildren());
  search.oninput = filterLibrary;
  byId('moreStyles').onclick = () => {
    const firstNew = shown;
    appendBatch();
    library.children[firstNew]?.focus();
  };

  let renderedSlots = 0;
  function renderRail(id) {
    if (!id) return;
    const next = formOf(themes.find(style => style.id === id));
    if (next !== form) {
      form = next;
      recentKey = form === 'long' ? 'studio-recent-long-styles' : 'studio-recent-styles';
      catalog = themes.filter(style => formOf(style) === form);
      byId('styleCount').textContent = catalog.length.toLocaleString(document.documentElement.lang);
      byId('browseStyles').disabled = !catalog.length;
      rail.replaceChildren();
    }
    const slots = Math.min(catalog.length, Number(getComputedStyle(rail).getPropertyValue('--style-slots')));
    if (activeId === id && slots === renderedSlots) return;
    renderedSlots = slots;
    activeId = id;
    const recent = read(recentKey, []);
    const ids = Array.isArray(recent) ? recent : [];
    const preferred = [id, ...ids].filter(key => catalog.some(style => style.id === key));
    const choices = [...new Set([...preferred, ...catalog.slice(0, slots).map(style => style.id)])].slice(0, slots);
    const quick = catalog.filter(style => choices.includes(style.id));
    // Keep the focused tile in place when selecting another of the visible styles.
    quick.forEach((style, index) => {
      const tile = rail.children[index];
      if (tile?.dataset.style === style.id) tile.setAttribute('aria-pressed', String(style.id === id));
      else {
        const next = styleTile(style, id, select);
        if (tile) tile.replaceWith(next);
        else rail.append(next);
      }
    });
    while (rail.children.length > slots) rail.lastElementChild.remove();
  }

  new ResizeObserver(() => renderRail(activeId)).observe(rail);
  return renderRail;
}
