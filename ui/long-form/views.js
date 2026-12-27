import { racks, bowlers } from './bowling.js';
import {
  vehicles,
  angles,
  obstacles,
  timeline,
  stamp,
  total,
  length,
  youtube,
  audible,
  reviewEdit,
  setupFor,
  shootList,
} from './model.js';
import { icon } from '/clipseed/common.js';

export const esc = (text) =>
  String(text ?? '').replace(
    /[&<>'"]/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
export const svg = (name) => icon(name).outerHTML;
export const button = (action, text, symbol, cls = 'btn', extra = '') =>
  `<button class="${cls}" data-do="${action}" ${extra}>${symbol ? svg(symbol) : ''}${esc(text)}</button>`;
export const select = (key, label, options, chosen) =>
  `<label>${label}<select data-key="${key}">${Object.entries(options)
    .map(([k, v]) => `<option value="${esc(k)}" ${String(chosen) === k ? 'selected' : ''}>${esc(v)}</option>`)
    .join('')}</select></label>`;
export const input = (key, label, value, attrs = '') =>
  `<label>${esc(label)}<input data-key="${key}" value="${esc(value)}" ${attrs}></label>`;
const area = (key, label, value, rows = 3) =>
  `<label>${label}<textarea data-key="${key}" rows="${rows}" maxlength="5000">${esc(value)}</textarea></label>`;
export const flag = (key, label, on) =>
  `<label class="flag"><input type="checkbox" data-key="${key}" ${on ? 'checked' : ''}>${label}</label>`;
export const heading = (icon, title, action = '') =>
  `<div class="row"><h2>${svg(icon)}${title}</h2>${action}</div>`;
export const wrap = (html) => `<section class="box stack">${html}</section>`;
const cols = (a, b) => `<div class="cols">${a}${b}</div>`;
const pad = (i) => String(i + 1).padStart(2, '0');
const note = (s) => `<p class="hint">${esc(s)}</p>`;
export const controls = (p) =>
  cols(
    select(
      'target',
      'Target length',
      {
        60: '1 min',
        300: '5 min',
        480: '8 min',
        504: '8 min 24 s',
        540: '8–10 min',
        600: '10 min',
        900: '15 min',
        1200: '20 min',
      },
      p.target,
    ),
    select('fps', '1080p · 16:9', { 30: '30 fps', 60: '60 fps' }, p.fps),
  );
const selected = (p, i) =>
  select('index', 'Chapter', Object.fromEntries(p.chapters.map((c, n) => [n, pad(n) + '   ' + c.name])), i);
function setup(c) {
  const bowling = c.obstacle === 'bowling';
  return (
    cols(
      select(
        'c.vehicle',
        bowling ? 'First vehicle' : 'Vehicle',
        bowling ? Object.fromEntries(bowlers.map((k) => [k, vehicles[k]])) : vehicles,
        c.vehicle,
      ),
      select('c.obstacle', 'Obstacle', obstacles, c.obstacle),
    ) +
    cols(
      select('c.angle', 'Opening camera', angles, c.angle),
      input('c.speed', 'Launch speed (m/s)', c.speed, 'type="number" min="10" max="50" step="0.01"'),
    ) +
    (bowling
      ? select('c.pins', 'Bowling pins', racks, c.pins || 'drums') +
        '<p class="hint">Choose YouTube → Film &amp; finish on Windows. Each turn rotates to the next of six vehicles. One point per pin moved a meter in four seconds of footage.</p>'
      : c.obstacle === 'bus'
        ? select(
            'c.buses',
            'Buses on the ramp',
            { 0: 'Cycle 1–3 during a full shoot', 1: '1 bus', 2: '2 buses', 3: '3 buses' },
            c.buses || 0,
          )
        : '')
  );
}
export function still(ref, time) {
  return ref
    ? `<img class="still" loading="lazy" src="/api/long-form/still/${encodeURIComponent(ref)}?time=${time.toFixed(2)}" alt="">`
    : `<span class="still">${svg('camera')}</span>`;
}
export function cover(c) {
  const clip = c.clips[Math.floor(c.clips.length * 0.6)];
  return clip ? still(clip.ref, (clip.start + clip.end) / 2) : still();
}
export function strip(p, index) {
  return timeline(p.chapters)
    .map(
      (c, i) => `<button data-do="chapter:${i}" aria-pressed="${i === index}" title="${esc(c.name)}">
    ${cover(c)}<small>${c.duration ? stamp(c.start) : 'CH ' + pad(i)}</small><strong>${esc(c.name)}</strong></button>`,
    )
    .join('');
}
export function planView({ p, index, expanded }) {
  const c = p.chapters[index];
  const rows = timeline(p.chapters)
    .map(
      (part, i) => `<button class="line" data-do="open:${i}" aria-pressed="${index === i}">
    <span class="ordinal">${pad(i)}</span>${cover(part)}
    <span class="growing"><strong>${esc(part.name || 'Untitled chapter')}</strong><span class="sub">${
      part.clips.length ? part.clips.length + ' cuts' : esc(vehicles[part.vehicle])
    } · ${esc(angles[part.angle])}</span></span>
    <span class="time">${part.duration ? stamp(part.duration) : 'Plan'}</span>${svg('sliders')}</button>
    ${
      index === i && expanded
        ? `<div class="stack details">${input('c.name', 'Chapter name', c.name, 'maxlength="200"')}
      ${setup(c)}<div class="row">${button('up', 'Move up', null, 'mini', !i ? 'disabled' : '')}
      ${button('down', 'Move down', null, 'mini', i === p.chapters.length - 1 ? 'disabled' : '')}
      ${button('remove', 'Remove', null, 'danger', p.chapters.length === 1 ? 'disabled' : '')}</div></div>`
        : ''
    }`,
    )
    .join('');
  return (
    wrap(
      heading('plan', 'Episode plan', button('template', 'Save template', 'folder', 'mini')) +
        area('concept', 'Video concept', p.concept, 4) +
        controls(p) +
        `<div class="row">${button('rename', 'Rename episode', null, 'mini')}${button('replan', 'Plan from concept', 'wand', 'mini')}</div>`,
    ) +
    `<section class="box lines">${heading(
      'grid',
      `Chapters <span class="counter">${p.chapters.length}</span>`,
      button('add', 'Add chapter', 'plus', 'mini'),
    )}${rows}</section>`
  );
}
export function shotLabel(c, pass = 0) {
  const { vehicle, angle, buses, obstacle, speed, pins } = setupFor(c, pass);
  const obstacleLabel = pins
    ? '10 ' + racks[pins].toLowerCase()
    : buses
      ? buses + (buses === 1 ? ' bus' : ' buses')
      : obstacles[obstacle];
  return [vehicles[vehicle], obstacleLabel, angles[angle], speed + ' m/s'].join(' · ');
}
export function captureView({ p, index, health, checking, state, seconds = 18 }) {
  const c = p.chapters[index],
    takes = shootList(p);
  const test = state.jobs.find((j) => j.project === p.id && j.kind === 'test');
  const testRef = test?.rejected || test?.result;
  const busy = checking || state.jobs.some((j) => j.status === 'running');
  const obs = health?.canRecord && !busy ? '' : 'disabled';
  const pilot = health?.ready && !busy ? '' : 'disabled';
  const coverage = p.chapters
    .map((part, i) => {
      const remaining = takes.filter((t) => t.index === i);
      return `<div class="row"><span class="growing">${pad(i)} · ${esc(part.name)}</span><strong>${remaining.length ? remaining.length + ' takes' : 'Covered'}</strong></div>`;
    })
    .join('');
  return (
    wrap(
      heading(
        'camera',
        'Recording setup',
        button('health', checking ? 'Checking…' : 'Check now', 'restart', 'mini', busy ? 'disabled' : ''),
      ) +
        note(
          'Open West Coast, USA in Freeroam. Keep the window size fixed and select the BeamNG profile and Gameplay scene in OBS.',
        ) +
        (health
          ? `<div class="checks">${health.checks.map((check) => `<div class="row"><strong>${esc(check.name)}</strong><span class="hint ${check.ok ? 'ok' : 'warn'}">${esc(check.detail)}</span></div>`).join('')}</div>` +
            (!health.installed
              ? button('install', 'Set up archived Lua pilot', 'folder', 'mini', busy ? 'disabled' : '')
              : '')
          : '') +
        note(
          'Test with the engine running and the car moving. Audio ports alone cannot confirm sound. Mute other apps and in-game music.',
        ) +
        button('test', 'Test sound & picture · 5s', 'volume', 'btn wide', obs) +
        (test
          ? `<div class="box"><div class="row"><strong>Last test · ${esc(test.status)}</strong>${testRef ? button('watch:' + testRef, 'Preview', 'play', 'mini') : ''}</div><p class="sub ${test.status === 'failed' ? 'warn' : ''}">${esc(test.message)}</p></div>`
          : ''),
    ) +
    wrap(
      heading('wand', 'Stage one take', '<span class="badge">18 seconds</span>') +
        selected(p, index) +
        setup(c) +
        flag('replay', 'Include half-speed replays', p.replay) +
        button('shoot', 'Stage & record this take', 'camera', 'action wide', pilot) +
        note(
          'Adds a checked highlight to this chapter. A full shoot varies the angle and speed on later passes.',
        ),
    ) +
    wrap(
      heading(
        'frame',
        'Full episode',
        `<span class="badge">${stamp(total(p.chapters))} / ${stamp(p.target)}</span>`,
      ) +
        `<div class="checks">${coverage}</div>` +
        (takes.length
          ? note(
              takes.length +
                ' more takes planned. First up is ' +
                shotLabel(p.chapters[takes[0].index], takes[0].pass) +
                '.',
            ) + button('produce', 'Record remaining takes & export', 'wand', 'action wide', pilot)
          : note('The edit covers the target length. Use Export to review it.')) +
        (pilot && !busy && takes.length ? note('Run Check now and fix any setup issues to enable staging.') : ''),
    ) +
    wrap(
      heading('timer', 'OBS only') +
        input('seconds', 'Recording length in seconds', seconds, 'type="number" min="3" max="120"') +
        button('record', 'Start timed recording', 'camera', 'btn', obs) +
        note('Record the current scene without staging. Pause the job to stop early.'),
    )
  );
}
export function reviewLinks(p, issues) {
  return issues
    .map(
      ({ index, cut, warning, message }) =>
        `<button class="review" data-do="fix:${index},${cut}"><strong class="${warning ? '' : 'warn'}">${esc(p.chapters[index].name || 'Chapter ' + (index + 1))}${cut >= 0 ? ' · Cut ' + (cut + 1) : ''} ↗</strong><span class="sub">${esc(message)}</span></button>`,
    )
    .join('');
}

export function footageView({ p, index, state, checked, search, filter }) {
  const library = state.library.filter((r) => r.group !== 'master');
  const shown = library.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === 'all' ||
        (filter === 'ready' && r.report && !r.report.issues.length) ||
        (filter === 'issues' && r.report?.issues.length) ||
        (filter === 'unchecked' && !r.report)),
  );
  return (
    wrap(
      heading('folder', 'Raw footage', button('scan', 'Rescan', 'restart', 'mini')) +
        note('Linked from BeamNG / Recordings and Bridge / takes. Select takes in playback order.') +
        selected(p, index) +
        cols(
          input('search', 'Find footage', search, 'placeholder="Search takes" type="search"'),
          select(
            'filter',
            'Health',
            { all: 'All takes', ready: 'Ready', issues: 'Needs review', unchecked: 'Unchecked' },
            filter,
          ),
        ) +
        flag('replay', 'Include half-speed replays', p.replay) +
        `<div class="row">${button('check', checked.size ? 'Check selected' : 'Check all', 'volume')}
    ${button('edit', 'Auto-edit' + (checked.size ? ' (' + checked.size + ')' : ''), 'wand', 'action', checked.size ? '' : 'disabled')}</div>` +
        (checked.size ? button('clear', 'Clear selection', null, 'mini') : ''),
    ) +
    `<section class="box lines">${heading('camera', shown.length + ' takes', '<span class="hint">+ Add full clip</span>')}
    ${shown
      .map((r) => {
        const q = r.report;
        const status = !q ? 'Unchecked' : q.issues.length ? q.issues.join(' · ') : 'Ready · ' + q.peak + ' dB';
        return `<div class="line"><input aria-label="Select ${esc(r.name)}" type="checkbox" data-take="${r.ref}" ${checked.has(r.ref) ? 'checked' : ''}>
        <button data-do="watch:${r.ref}" aria-label="Preview ${esc(r.name)}">${still(r.ref, q?.moment ?? 0.25)}</button>
        <button class="growing" data-do="watch:${r.ref}"><strong>${esc(r.name)}</strong>
          <span class="sub ${q ? (q.issues.length ? 'warn' : 'ok') : ''}">${esc(status)}${q?.event === 'Impact' ? ' · Impact near ' + q.moment.toFixed(1) + 's' : ''}</span></button>
        <span class="time">${q?.duration ? stamp(q.duration) : ''}</span>
        ${button('insert:' + r.ref, '', 'plus', 'mini', 'aria-label="Add clip"')}</div>`;
      })
      .join('')}</section>`
  );
}
export function editView({ p, index, cut, state }) {
  const c = p.chapters[index],
    clip = c.clips[cut];
  const original = (k) => k?.ref === 'bridge' && state.bridgeCuts[k.start];
  const label = (k) => original(k)?.name || state.library.find((r) => r.ref === k.ref)?.name || 'Offline source';
  const audio = Object.fromEntries(state.library.filter((r) => audible(r.report)).map((r) => [r.ref, r.name]));
  if (clip?.audioRef && !audio[clip.audioRef]) audio[clip.audioRef] = 'Unavailable sound take';
  const issues = clip ? reviewEdit({ chapters: [{ ...c, clips: [clip] }] }, state.library) : [];
  const active =
    clip &&
    `<div class="details stack">
    ${original(clip) ? button('rawSource', 'Preview raw take · ' + original(clip).name, 'camera', 'mini') : ''}
    ${cols(input('k.start', 'In (s)', clip.start, 'type="number" min="0" step=".001"'), input('k.end', 'Out (s)', clip.end, 'type="number" min="0" step=".001"'))}
    ${cols(select('k.speed', 'Playback', { 1: 'Normal', 0.5: '0.5× replay' }, clip.speed), input('k.offset', 'Audio offset (ms)', clip.offset, 'type="number" min="-5000" max="5000"'))}
    ${select('k.audioRef', 'Synchronized audio', { '': 'Original sound', ...audio }, clip.audioRef || '')}
    ${clip.audioRef ? input('k.audioStart', 'Sound in (s)', clip.audioStart, 'type="number" min="0" step=".001"') : ''}
    <div id="cutIssues">${issues.map((x) => `<p class="hint warn">${esc(x.message)}</p>`).join('')}</div>
    ${note('Positive offsets delay sound. Play cut checks your timing with the selected audio.')}
    <div class="row">${button('previewCut', 'Play cut', 'play', 'mini')}${button('replayCut', 'Add ½× replay', 'restart', 'mini')}</div>
    <div class="row">${button('earlier', 'Earlier', null, 'mini', cut ? '' : 'disabled')}${button('later', 'Later', null, 'mini', cut === c.clips.length - 1 ? 'disabled' : '')}
    ${button('deleteCut', 'Remove cut', null, 'danger')}</div></div>`;
  return (
    wrap(
      heading('sliders', 'Edit timeline', button('footage', 'Add footage', 'plus', 'mini')) +
        selected(p, index) +
        note('Select a cut to trim it or repair sound. Play cut previews your changes before export.'),
    ) +
    `<section class="box lines">${heading('frame', c.clips.length + ' cuts', '<span class="badge">' + stamp(total([c])) + '</span>')}
      ${c.clips
        .map(
          (k, i) => `<button class="line" data-do="cut:${i}" aria-pressed="${cut === i}">
        <span class="ordinal">${pad(i)}</span>${still(k.ref, (k.start + k.end) / 2)}
        <span class="growing"><strong>${esc(label(k))}</strong><span class="sub">${k.start}s – ${k.end}s · ${k.speed}×</span></span>
        <span class="time">${length(k)}s</span>${svg('sliders')}</button>${i === cut ? active : ''}`,
        )
        .join('')}</section>`
  );
}
export function youtubeView({ p, state }) {
  const thumb = state.thumbs[p.id];
  return (
    wrap(
      heading(
        'palette',
        'Thumbnail',
        thumb ? `<a class="mini" href="/api/long-form/thumb/${thumb}" download="Thumbnail.jpg">Save JPG</a>` : '',
      ) +
        (thumb ? `<img id="thumbnail" alt="Episode thumbnail" src="/api/long-form/thumb/${thumb}">` : '') +
        button('thumbnail', 'Use current frame', 'camera'),
    ) +
    wrap(
      heading('type', 'YouTube details', button('generate', 'From plan', 'wand', 'mini')) +
        input('title', 'Video title', p.title, 'maxlength="100"') +
        area('description', 'Description', p.description, 5) +
        input('tags', 'Hashtags', p.tags, 'maxlength="500"') +
        area(
          'timestamps',
          'Chapters from the timeline',
          timeline(p.chapters)
            .filter((c) => c.duration)
            .map((c) => stamp(c.start) + ' ' + c.name)
            .join('\n'),
          6,
        ).replace('textarea ', 'textarea readonly ') +
        `<div class="row">${button('copy', 'Copy details', 'type')}<a class="mini" id="txt" download="YouTube.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(youtube(p))}">Save text</a></div>`,
    )
  );
}
