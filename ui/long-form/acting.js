import { directionNote, isWord, reactions, shapes, strengths, tokens, wordName } from './commentary.js';
import { esc } from './views.js';

const options = (list, selected) =>
  list
    .map(
      ([key, label]) =>
        `<option value="${esc(key)}" ${String(key) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`,
    )
    .join('');

const symbol = { accent: '◆', rise: '↗', fall: '↘', higher: '↑', lower: '↓', soften: '◌' };
const signature = (line) =>
  tokens(line)
    .map((t) => wordName(t).toLowerCase())
    .join(' ');

export function actingEditor(line, acting, open = false) {
  const text = tokens(line);
  const spots = text.flatMap((t, i) => (isWord(t) ? [[i, wordName(t)]] : []));
  const first = acting?.words?.[0] || { at: spots[0]?.[0], shape: '', strength: 2 };
  const positions = spots.map(([i, t], n) => [i, n ? 'Before ' + (i + 1) + ' · ' + t : 'Start of line']);
  positions.push([text.length, 'End of line']);
  const chips = spots
    .map(([at, name]) => {
      const { shape = '', strength = 2 } = acting?.words?.find((c) => c.at === at) || {};
      return `<button type="button" data-at="${at}" data-shape="${esc(shape)}" data-strength="${strength}"
      aria-pressed="${at === first.at}" aria-label="${esc(at + 1 + ' · ' + name + ' · ' + (shapes[shape] || 'Natural'))}"><span>${esc(name)}</span><b aria-hidden="true">${symbol[shape] || ''}</b></button>`;
    })
    .join('');
  return `<details data-acting data-text="${esc(signature(line))}" ${open ? 'open' : ''} ${spots.length ? '' : 'hidden'}>
    <summary>Vocal acting<span data-act-summary>${esc(directionNote(line, acting, true) || 'Add a cue')}</span></summary>
    <div class="yt-actor">
      <div class="cols">
        <label>Reaction<select data-reaction>${options([['', 'None'], ...Object.entries(reactions)], acting?.reaction?.kind || '')}</select></label>
        <label>Place it<select data-before ${acting?.reaction ? '' : 'disabled'}>${options(positions, acting?.reaction?.at)}</select></label>
      </div>
      <div class="yt-words-title">Word intonation</div>
      <div data-words role="group" aria-label="Select a word">${chips}</div>
      <div class="cols">
        <label>Pitch and stress<select data-contour>${options([['', 'Natural'], ...Object.entries(shapes)], first.shape)}</select></label>
        <label>Strength<select data-amount ${first.shape ? '' : 'disabled'}>${options(Object.entries(strengths), first.strength)}</select></label>
      </div>
      <div class="yt-actor-foot"><span class="sub" data-act-note aria-live="polite">${esc(directionNote(line, acting) || 'Select a word to shape its delivery.')}</span>
      <button type="button" class="mini" data-clear-acting>Clear cues</button></div>
    </div>
  </details>`;
}

export function readActing(row) {
  const panel = row.querySelector('[data-acting]');
  if (!panel) return;
  if (panel.hidden) return null;
  const kind = panel.querySelector('[data-reaction]').value;
  const words = [...panel.querySelectorAll('[data-at]')].flatMap(({ dataset: d }) =>
    d.shape ? [{ at: Number(d.at), shape: d.shape, strength: Number(d.strength) }] : [],
  );
  if (!kind && !words.length) return null;
  return {
    ...(kind ? { reaction: { kind, at: Number(panel.querySelector('[data-before]').value) } } : {}),
    words,
  };
}

// Choosing a word merely focuses its controls. It is safe to move between
// repeated words while a preview is playing. Editing a cue invalidates it.
export function selectWord(el) {
  const panel = el.closest('[data-acting]');
  panel.querySelector('[data-at][aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  el.setAttribute('aria-pressed', 'true');
  panel.querySelector('[data-contour]').value = el.dataset.shape;
  const amount = panel.querySelector('[data-amount]');
  amount.value = el.dataset.strength;
  amount.disabled = !el.dataset.shape;
}

export function updateActing(row, el) {
  const panel = row.querySelector('[data-acting]');
  if (!panel) return;
  const line = row.querySelector('textarea').value;
  if (el.hasAttribute('data-clear-acting') || signature(line) !== panel.dataset.text) {
    // Never transfer a pitch mark onto another word when the text changes.
    panel.outerHTML = actingEditor(line, null, panel.open);
    return;
  }
  const picked = panel.querySelector('[data-at][aria-pressed="true"]');
  if (!picked) return;
  const shape = panel.querySelector('[data-contour]').value;
  const amount = panel.querySelector('[data-amount]');
  amount.disabled = !shape;
  picked.dataset.shape = shape;
  picked.dataset.strength = amount.value;
  picked.querySelector('b').textContent = symbol[shape] || '';
  picked.setAttribute(
    'aria-label',
    Number(picked.dataset.at) +
      1 +
      ' · ' +
      picked.querySelector('span').textContent +
      ' · ' +
      (shapes[shape] || 'Natural'),
  );
  panel.querySelector('[data-before]').disabled = !panel.querySelector('[data-reaction]').value;
  const current = readActing(row);
  panel.querySelector('[data-act-summary]').textContent = directionNote(line, current, true) || 'Add a cue';
  panel.querySelector('[data-act-note]').textContent =
    directionNote(line, current) || 'Select a word to shape its delivery.';
}
