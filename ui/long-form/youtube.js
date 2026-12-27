import { read, save } from '/clipseed/common.js';
import { stamp, total, shootList, reviewEdit, vehicles, obstacles, angles } from './model.js';
import { esc, button, heading, wrap, youtubeView } from './views.js';
import { actingEditor } from './acting.js';
import {
  actingSeconds,
  commentaryModes,
  deliveries,
  deliveryNotes,
  directionNote,
  episodeVoice,
  lukeName,
} from './commentary.js';

const actingKey = 'clipseed.long-form.youtube.acting';
const commentaryKey = 'clipseed.long-form.youtube.commentary';
const profileKey = 'clipseed.long-form.youtube.voice';
const soundKey = 'clipseed.long-form.youtube.original';
const preference = (ui, key) => (ui.p?.lukeTemplate ? key + '.' + ui.p.id : key);

// The saved template was verified when the owner chose the default.
// Only fetch the rest of the account if they ask to see other voices.
function voicesFor(ui) {
  const voices = ui.voices || [];
  const id = ui.p?.lukeTemplate;
  if (!id || voices.some((v) => v.id === id)) return voices;
  return [{ id, name: lukeName, canAct: true }, ...voices];
}
export const modes = {
  plan: 'Plan a video',
  package: 'Package an export',
  finish: 'Finish the edit',
  produce: 'Film & finish',
  short: 'Vertical clip',
  voice: 'Narrate a saved cut',
};
const hints = {
  plan: 'Choose a hook, title and shot plan before filming. Your draft stays intact until you apply a choice.',
  package:
    'Check the finished video, prepare three thumbnails and find Shorts. The original audio and picture stay intact.',
  finish:
    'Render the timeline with automatic sound leveling. Then check the video and prepare its release files.',
  produce:
    'Record the missing takes, edit, level the sound and prepare the release files. Verified takes are saved as you go.',
};
const note = (s, css = '') => `<p class="hint ${css}">${esc(s)}</p>`;
const date = (t) =>
  new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const selector = (k, label, options, value) =>
  `<label>${esc(label)}<select data-yt="${k}">${options.map(([v, text]) => `<option value="${esc(v)}" ${String(v) === value ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
const field = (k, label, val, limit, placeholder = '') =>
  `<label>${esc(label)}<input data-yt="${k}" value="${esc(val)}" maxlength="${limit}" placeholder="${esc(placeholder)}"></label>`;
const flag = (k, label, on) =>
  `<label class="flag"><input type="checkbox" data-yt="${k}" ${on ? 'checked' : ''}>${esc(label)}</label>`;
const section = (key, title, body, opened = false) =>
  `<details class="yt-section" data-section="${key}" ${opened ? 'open' : ''}><summary>${esc(title)}</summary><div class="stack">${body}</div></details>`;
const upload = (yt, k, label, accept) =>
  yt[k]
    ? `<div class="row"><span class="growing">${esc(yt.files[k])}</span>${button('ytRemove:' + k, 'Remove', null, 'mini')}</div>`
    : `<label>${esc(label)}<input data-upload="${k}" type="file" accept="${accept}"></label>`;
const exportsFor = (ui) => ui.state.renders.filter((r) => r.project === ui.p.id);
export const kitsFor = (ui) =>
  ui.state.jobs.filter((j) => j.kit && j.status === 'done' && j.project === ui.p.id);
export const kitUrl = (id, file) =>
  '/api/long-form/youtube/' + encodeURIComponent(id) + '/files/' + encodeURIComponent(file);
const download = (r, name, label = name, css = 'mini') =>
  r.assets.includes(name)
    ? `<a class="${css}" href="${kitUrl(r.id, name)}" download="${esc(name)}">${esc(label)}</a>`
    : '';
const jump = (at, label = stamp(at)) => button('ytJump:' + at, label, 'play', 'mini');
const copy = (which, label = 'Copy') => button('ytCopy:' + which, label, 'type', 'mini');
const formButtons = {
  plan: 'Create production plan',
  package: 'Build YouTube kit',
  produce: 'Review shoot & start',
  finish: 'Render & build kit',
};

export function resetYouTube(ui) {
  const current = exportsFor(ui)[0],
    prev = ui.yt;
  if (prev?.project === ui.p.id) return;
  const kits = kitsFor(ui);
  const plan = kits.find((j) => j.id === ui.p.youtubePlan?.id);
  ui.yt = {
    project: ui.p.id,
    source: current?.ref || '',
    mode: current ? 'package' : plan ? (total(ui.p.chapters) ? 'finish' : 'produce') : 'plan',
    plan: plan?.id || '',
    writer: read('clipseed.long-form.youtube.writer', 'local'),
    commentary: read(preference(ui, commentaryKey), 'streamer'),
    acting: read(preference(ui, actingKey), true),
    capture: ui.state.youtube?.windows ? 'windows' : 'native',
    graphics: !!ui.state.youtube?.windows && !total(ui.p.chapters),
    highlight: true,
    teaser: true,
    template: ui.p.lukeTemplate && !read(preference(ui, soundKey), false) ? undefined : '',
    reviewVoice: true,
    axis: 'auto',
    history: true,
    files: {},
    idea: !ui.p.concept.trim() && !total(ui.p.chapters),
    voice: read(profileKey, ''),
    open: !kits.length,
    selected: kits.find((k) => k.mode !== 'short')?.id || kits[0]?.id || '',
  };
}
export function inputsFor(ui) {
  const y = ui.yt;
  const cut = ['finish', 'produce'].includes(y.mode);
  const pkg = y.mode === 'package';
  const idea = (y.mode === 'plan' || y.mode === 'produce') && !total(ui.p.chapters) && !!y.idea;
  const template = cut ? (y.template ?? episodeVoice(ui.p, ui.state.renders)) : '';
  return {
    mode: y.mode,
    source: pkg ? y.source : undefined,
    writer: y.writer,
    commentary: pkg ? 'classic' : y.commentary,
    voice: y.writer === 'studio' ? y.voice : '',
    acting: !!(
      y.acting &&
      template &&
      y.commentary === 'streamer' &&
      voicesFor(ui).some((v) => v.id === template && v.canAct)
    ),
    reviewVoice: !!y.reviewVoice,
    history: y.history,
    handles: ui.state.youtube?.research ? y.handles : '',
    videos: y.videos,
    transcribe: !template && !y.transcript && y.mode !== 'plan' && !!y.transcribe,
    transcript: !template && y.mode !== 'plan' ? y.transcript : undefined,
    csv: pkg ? y.csv : undefined,
    axis: y.axis,
    originalCover: pkg ? y.originalCover : '',
    idea,
    capture: y.capture,
    template,
    graphics: cut && !!y.graphics,
    highlight: !!y.highlight,
    teaser: y.mode === 'produce' && !total(ui.p.chapters) && !y.transcript && !!y.teaser,
    plan: cut && !idea ? y.plan : undefined,
  };
}

export async function youtubeInput(ui, el, paint, fetchReport) {
  const y = ui.yt;
  if (el.dataset.upload) {
    const k = el.dataset.upload,
      file = el.files[0];
    if (!file) return;
    const limit = { csv: 500000, videos: 2500000, transcript: 1000000 }[k];
    if (file.size > limit) {
      el.value = '';
      throw Error('Choose a file under ' + limit / 1000 + ' KB.');
    }
    const data = await file.text();
    if (!data.trim()) throw Error('The file is empty.');
    if (k === 'videos') {
      try {
        JSON.parse(data);
      } catch {
        throw Error('Choose a JSON list of videos.');
      }
    }
    y[k] = data;
    y.files[k] = file.name;
    if (y === ui.yt) paint();
    return;
  }
  const k = el.dataset.yt;
  if (!k) return;
  y[k] = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'voice') save(profileKey, y.voice);
  if (k === 'commentary') save(preference(ui, commentaryKey), y.commentary);
  if (k === 'acting') save(preference(ui, actingKey), y.acting);
  if (k === 'template' && ui.p.lukeTemplate) save(preference(ui, soundKey), !y.template);
  if (k === 'writer') save('clipseed.long-form.youtube.writer', y.writer);
  if (k === 'selected') {
    y.preview = y.selected;
    return fetchReport(y.selected);
  }
  if (k === 'source') {
    for (const field of ['csv', 'transcript', 'originalCover']) delete y[field];
  }
  if (k === 'mode') {
    y.open = true;
    if (!ui.p.lukeTemplate) y.template = '';
    y.plan = ui.p.youtubePlan?.id || '';
    y.transcript = '';
    y.csv = '';
  }
  if (['mode', 'writer', 'template', 'capture', 'idea', 'source', 'commentary'].includes(k)) paint();
}

function productionForm(ui, busy) {
  const y = ui.yt,
    p = ui.p,
    settings = ui.state.youtube || {};
  const mode = y.mode,
    pkg = mode === 'package',
    plan = mode === 'plan',
    film = mode === 'produce';
  const cut = film || mode === 'finish',
    hasClips = !!total(p.chapters);
  const offers = exportsFor(ui),
    saved = kitsFor(ui).filter((j) => j.mode === 'plan');
  const errors = cut ? reviewEdit(p, ui.state.library, film).filter((e) => !e.warning) : [];
  const picked = inputsFor(ui);
  const lock = busy || (pkg && !offers.length) || errors.length;
  const writer = selector(
    'writer',
    'Writer',
    [
      ['local', 'Local templates'],
      ['studio', 'Studio · ' + settings.writer],
    ],
    y.writer,
  );
  let setup = '';
  if (pkg)
    setup += offers.length
      ? selector(
          'source',
          'Finished video',
          offers.map((v) => [v.ref, date(v.created) + ' · ' + stamp(v.duration) + ' · ' + v.name]),
          y.source,
        )
      : note('Finish an edit first to make a release kit.', 'warn');
  if ((plan || film) && !hasClips) setup += flag('idea', 'Choose a fresh BeamNG challenge', y.idea);
  if (picked.idea && y.writer === 'studio')
    setup += note(
      'Studio will design a new challenge first, then write the episode. Use Plan a video to inspect the setup before filming.',
    );
  if (film || (plan && picked.idea))
    setup += selector(
      'capture',
      'Filming setup',
      [
        ['native', 'BeamNG & OBS pilot'],
        ...(settings.windows ? [['windows', 'Windows · Steam & portable OBS']] : []),
      ],
      y.capture,
    );
  if (film && !picked.idea && p.chapters.some((c) => c.obstacle === 'bowling')) {
    setup += note(
      y.capture === 'windows'
        ? 'Car bowling rotates through six vehicles. The pin display and standings use the recorded movement of each object. Turn on round labels to include them.'
        : 'Choose the Windows profile to film car bowling.',
      y.capture === 'windows' ? '' : 'warn',
    );
  }
  if (cut && saved.length && !picked.idea)
    setup += selector(
      'plan',
      'Production plan',
      [['', 'Write for this edit'], ...saved.map((j) => [j.id, 'Use ' + date(j.created) + ' · ' + j.name])],
      y.plan,
    );
  if (film)
    setup += note(
      picked.idea
        ? 'The chosen challenge will replace empty chapters before filming.'
        : shootList(p).length + ' new takes for a ' + stamp(p.target) + ' target.',
    );
  if (!plan) setup += flag('highlight', 'Also render the first recommended Short', y.highlight);
  if (film && !hasClips && !y.transcript)
    setup += flag('teaser', 'Open on the action before the first run', y.teaser);
  if (!pkg) {
    setup += selector('commentary', 'Commentary style', Object.entries(commentaryModes), y.commentary);
    if (y.commentary === 'streamer')
      setup += note(
        'First-person reactions, running jokes and pauses for game sound. The timed script includes a delivery for each line.',
      );
  }
  if (cut) {
    setup += flag('graphics', 'Show round labels and available run results on gameplay', y.graphics);
    const voices = voicesFor(ui);
    if (voices.length)
      setup += selector(
        'template',
        'Narration',
        [['', 'Keep original audio'], ...voices.map((v) => [v.id, v.name])],
        picked.template,
      );
    if (settings.narration && !ui.voices?.length) {
      setup += button(
        'ytVoices',
        ui.fetchingVoices ? 'Loading voices…' : voices.length ? 'Show other voices' : 'Choose a Lumean voice',
        'volume',
        'btn',
        ui.fetchingVoices ? 'disabled' : '',
      );
      if (!voices.length) setup += note('Original audio is kept unless you select a voice.');
    } else if (!settings.narration)
      setup += note(
        picked.template
          ? 'Add a Lumean key or choose Keep original audio.'
          : 'Using original audio. Studio needs a Lumean key for new narration.',
      );
    if (
      picked.template &&
      y.commentary === 'streamer' &&
      voices.some((v) => v.id === picked.template && v.canAct)
    )
      setup +=
        flag('acting', 'Vocal acting · reactions and word intonation', y.acting) +
        note(
          'Uses Eleven v4 with this voice for the episode. Review speech lets you place laughs and breaths and adjust individual words. New takes use credits.',
        );
    if (picked.template)
      setup +=
        flag('reviewVoice', 'Pause before charging for speech so I can review lines', y.reviewVoice) +
        note(
          'Adds English speech and lowers game sound during each line. Lumean credits may apply. Use unvoiced footage.',
          'warn',
        );
  }
  const data =
    (y.writer === 'studio'
      ? `<label>Channel writing style<textarea data-yt="voice" rows="3" maxlength="900" placeholder="Playful English commentary. Let the landing breathe.">${esc(y.voice)}</textarea></label>` +
        note('This brief is saved in this browser.')
      : '') +
    flag('history', 'Use recent concepts, YouTube tests and retention feedback', y.history) +
    (pkg ? field('originalCover', 'Words on current thumbnail', y.originalCover, 60, 'Optional') : '') +
    (settings.research
      ? field('handles', 'Compare up to five channels', y.handles, 300, '@channel @channel')
      : '') +
    upload(y, 'videos', 'Comparable uploads · JSON', '.json,application/json') +
    note(
      'Use a list of videos with channel, title and views. Use four or more per channel. ' +
        (settings.research
          ? 'Channel lookup uses the YouTube Data API.'
          : 'Add YOUTUBE_API_KEY to enable channel lookup.'),
    ) +
    (!plan && !picked.template
      ? upload(y, 'transcript', 'Timed English captions · SRT or VTT', '.srt,.vtt') +
        (!y.transcript ? flag('transcribe', 'Use local Whisper if captions are missing', y.transcribe) : '') +
        note('An export’s own captions are used automatically. A supplied transcript takes priority.')
      : '') +
    (pkg
      ? upload(y, 'csv', 'Audience retention · CSV', '.csv,text/csv') +
        (y.csv
          ? selector(
              'axis',
              'Time column',
              [
                ['auto', 'Detect units'],
                ['seconds', 'Seconds'],
                ['percent', 'Percent of video'],
                ['ratio', 'Fraction from 0 to 1'],
              ],
              y.axis,
            )
          : '') +
        note(
          'Use time and audience remaining from the same upload. Drops are matched to the edit and available dialogue.',
        )
      : '');
  return `<details class="box yt-form" data-section="form" ${y.open ? 'open' : ''}><summary>${y.open ? 'YouTube production' : 'New production'}<span class="sub">${esc(modes[mode])} · ${esc(p.name)}</span></summary>
    <div class="stack"><div class="cols">${selector(
      'mode',
      'Workflow',
      Object.entries(modes).filter(([k]) => k !== 'short' && k !== 'voice'),
      mode,
    )}${writer}</div>
    ${note(hints[mode])}${setup}
    ${section('inputs', pkg ? 'Research, captions & retention' : 'Research & writing options', data)}
    ${y.writer === 'studio' ? note('Studio sends the brief, shot information and available dialogue to the selected writer. Model usage may apply.') : ''}
    ${errors.length ? note(p.chapters[errors[0].index].name + ' · ' + errors[0].message, 'warn') + button('tab:Edit', 'Review edit', 'sliders', 'mini') : ''}
    ${button('ytStart', formButtons[mode], 'wand', 'action wide', lock ? 'disabled' : '')}
    ${note('Saved locally. Nothing is published.')}
    </div></details>`;
}

// Keep all three candidates visible at a glance, even in the narrow editor.
function smallCovers(r) {
  const pairs = r.creative.variants;
  if (pairs.length !== 3 || pairs.some((v) => !v.file)) return '';
  const cards = pairs.map(
    (
      v,
      i,
    ) => `<button data-do="ytCompare:${i}" aria-label="Show option ${'ABC'[i]} · ${esc(v.title)}" title="${esc(v.title)}">
      <img src="${kitUrl(r.id, v.file)}" alt="${esc(v.thumb)}" width="1920" height="1080">
      <span>${'ABC'[i]}</span></button>`,
  );
  return `<div class="yt-comparison" role="group" aria-label="Compare small thumbnails">${cards.join('')}</div>`;
}

function variant(r, v, i, busy) {
  const letter = 'ABC'[i];
  const checks = (v.issues || []).map((row) => row[1]);
  const visual = v.file
    ? `<a href="${kitUrl(r.id, v.file)}" target="_blank" rel="noopener">
    <img class="yt-cover" src="${kitUrl(r.id, v.file)}" alt="${esc(v.thumb)}" width="1920" height="1080"></a>`
    : `<div class="yt-brief"><strong>${esc(v.thumb)}</strong>${note(v.brief)}</div>`;
  return `<article class="yt-option stack" tabindex="-1">
    <div class="row"><span class="yt-index">${letter}</span><strong class="yt-title">${esc(v.title)}</strong></div>
    ${visual}
    <div class="yt-checks"><span class="badge">${v.score}/100</span> ${v.chars} characters ${v.file ? ' · frame ' + stamp(v.at) : ''}</div>
    ${checks.length ? note(checks.join(' '), 'warn') : ''}
    <div class="row">${button('ytApply:' + i, r.plan ? 'Use plan ' + letter : 'Apply ' + letter + ' to draft', 'check', 'btn', busy ? 'disabled' : '')}
      ${copy('title' + i, 'Copy title')}${v.file ? download(r, v.file, 'JPG') : ''}${download(r, 'YouTube-' + letter + '.txt', 'Text')}</div></article>`;
}

function review(r) {
  const c = r.creative;
  const scriptLabel = r.planned ? 'Proposed script' : r.voice ? 'Recorded script' : 'Suggested commentary';
  const check = c.original.pair;
  const speech = c.original.hook;
  const first = r.runs?.[0];
  const firstResult = Number.isFinite(first?.show)
    ? note(
        'First recorded outcome · ' +
          Number(first.show).toFixed(1) +
          's · ' +
          first.vehicle +
          ' · ' +
          first.result +
          (first.aligned ? '' : ' · Timing estimated'),
      )
    : '';
  const text =
    `<strong>${esc(check.title)}</strong>${note(check.score + '/100 on the title and supplied cover words.')}` +
    (check.issues || []).map((i) => note(i[1], 'warn')).join('') +
    (speech ? note('Spoken opening · ' + speech.score + '/100 · “' + speech.text + '”') : '') +
    firstResult +
    (r.retention?.after30 != null
      ? note('Audience at 30s · ' + r.retention.after30 + '% from the imported report')
      : '');
  const hooks = c.hooks
    .map(
      (h) =>
        `<div class="yt-item"><strong>${esc(h.text)}</strong>${note(h.score + '/100 · ' + h.formula)}</div>`,
    )
    .join('');
  const script = c.script
    .map(
      (b) =>
        `<div class="yt-item"><span class="sub">${stamp(b.start)} · ${esc(b.role)}${b.tone && b.line ? ' · ' + esc(deliveries[b.tone]) : ''} · ${esc(b.visual)}</span>${esc(b.line || 'Game sound')}${b.acting ? note(directionNote(b.line, b.acting)) : ''}</div>`,
    )
    .join('');
  const scores = [...c.candidates]
    .sort((a, b) => b.score - a.score)
    .map(
      (v) =>
        `<div class="yt-item"><strong>${esc(v.title)}</strong>${note(v.score + '/100 · ' + v.thumb)}${v.issues.map((i) => note(i[1], 'warn')).join('')}</div>`,
    )
    .join('');
  return (
    section('original', 'Current title & opening', text) +
    section('hooks', c.hooks.length + ' opening lines', hooks) +
    (script
      ? section(
          'script',
          scriptLabel + ' · ' + c.words + ' words',
          note('Estimated speech · ' + stamp(c.speakingSeconds)) + script + download(r, 'Production.txt'),
        )
      : '') +
    section('rankings', 'All ' + c.candidates.length + ' title options', scores)
  );
}
function shorts(r, busy) {
  const clips = r.creative.shorts;
  if (!r.source) return '';
  return section(
    'shorts',
    'Shorts · ' + clips.length + ' possible cuts',
    note(
      clips.length
        ? 'Preview a cut before rendering. The vertical video keeps the original sound, the full frame and available captions.'
        : 'No complete 20–55 second moments were found in this transcript.',
    ) +
      clips
        .map(
          (c, i) => `<article class="yt-item stack">
      <div class="row"><strong>${esc(c.overlay)}</strong>${jump(c.start, stamp(c.start) + ' – ' + stamp(c.end)).replace('ytJump:' + c.start, 'ytSpan:' + i)}</div>
      <p>${esc(c.first)}</p>${note(c.reason + ' ' + c.last)}${note('Optional new opening · ' + c.hook)}
      ${section(
        'shortOptions' + i,
        'Edit headline or opening picture',
        '<label>Headline · up to three words<input id="ytHeadline' +
          i +
          '" maxlength="32" value="' +
          esc(c.overlay) +
          '"></label>' +
          '<label>Start on action · seconds into this cut<input id="ytLead' +
          i +
          '" type="number" min="2.4" max="' +
          Math.floor((c.end - c.start - 2.4) * 10) / 10 +
          '" step="0.1" placeholder="Keep the original opening"></label>' +
          note(
            'Optional. Open with about 2.4 seconds of later action over the original audio. Clipseed matches a nearby camera cut.',
          ),
      )}
      ${button('ytShort:' + i, 'Render vertical clip · ' + Math.round(c.end - c.start) + 's', 'frame', 'btn', busy ? 'disabled' : '')}</article>`,
        )
        .join(''),
  );
}
function audience(r) {
  if (!r.retention) return '';
  const t = r.retention;
  const y = Math.max(100, ...t.samples.map((row) => row[1]));
  const points = t.samples
    .map(([x, v]) => [((x / r.duration) * 330).toFixed(2), (92 - (v / y) * 86).toFixed(2)].join(','))
    .join(' ');
  const graph = `<svg class="yt-curve" viewBox="0 0 330 96" role="img" aria-label="Audience remaining over time">
    <path d="M0 6H330 M0 49H330 M0 92H330" fill="none" stroke="var(--line)"/>
    <polyline points="${points}" stroke="currentColor" stroke-width="2.5" fill="none" /></svg>`;
  const rows = t.cliffs
    .map(
      (c) =>
        `<div class="yt-item"><div class="row">${jump(c.at)}<span class="warn">−${c.lost} pts</span></div>${note(c.chapter + ' · ' + c.text)}</div>`,
    )
    .join('');
  return section(
    'retention',
    'Audience retention · ' + t.points + ' samples',
    graph +
      note(
        t.start +
          '% at the start' +
          (t.after30 != null ? ' · ' + t.after30 + '% at 30 seconds' : '') +
          ' · ' +
          t.end +
          '% at the last sample',
      ) +
      `<strong>${esc(t.change)}</strong>` +
      rows,
    true,
  );
}
function research(r) {
  const data = r.research;
  if (!data) return '';
  return section(
    'research',
    'Channel research · ' + data.size + ' videos',
    note(
      'Compared with each channel’s median for this sample. Videos at twice that median or higher appear here.',
    ) +
      data.outliers
        .map(
          (x) =>
            `<div class="yt-item"><strong>${esc(x.multiple)}× · ${esc(x.title)}</strong>${note(x.channel + ' · ' + x.formula)}${x.url ? `<a class="mini" href="${esc(x.url)}" target="_blank" rel="noreferrer">Watch on YouTube</a>` : ''}</div>`,
        )
        .join('') +
      (!data.outliers.length ? note('No qualifying videos in this sample.') : '') +
      data.thin.map(([name, n]) => note(name + ' · ' + n + ' examples, too few to compare.')).join('') +
      download(r, 'Research.txt'),
  );
}
function shotList(r) {
  if (!r.plan) return '';
  const rows = r.plan.chapters.map((c, i) => {
    const setup = [
      vehicles[c.vehicle],
      c.buses ? c.buses + (c.buses === 1 ? ' bus' : ' buses') : obstacles[c.obstacle],
      angles[c.angle] + ' camera',
      Math.round(c.speed * 3.6) + ' km/h target on first run',
    ];
    return `<div class="yt-item"><strong>${i + 1}. ${esc(c.name)}</strong>${note(setup.join(' · '))}</div>`;
  });
  return section('setups', 'Shot plan · ' + rows.length + ' rounds', note(r.plan.concept) + rows.join(''));
}
function runTable(r) {
  if (!r.runs?.length) return '';
  const results = r.standings?.length
    ? r.standings
        .map((t) =>
          note(
            t.vehicle +
              ' · ' +
              t.points +
              ' / ' +
              t.turns * 10 +
              ' points · ' +
              t.strikes +
              (t.strikes === 1 ? ' strike' : ' strikes'),
          ),
        )
        .join('')
    : (r.results || [])
        .map((g) =>
          g.bowling
            ? note(
                g.vehicle +
                  ' · ' +
                  g.bowling.name +
                  ' · ' +
                  g.bowling.points +
                  ' / ' +
                  g.attempts * 10 +
                  ' points',
              )
            : note(
                'Round ' +
                  (g.chapter + 1) +
                  ' · ' +
                  g.vehicle +
                  ' · ' +
                  g.passed +
                  '/' +
                  g.attempts +
                  ' passed' +
                  (g.passed ? ' · Lowest successful approach ' + g.minSuccessfulKmh + ' km/h' : '') +
                  (g.uncertain ? ' · ' + g.uncertain + ' to review' : ''),
              ),
        )
        .join('');
  return section(
    'telemetry',
    'Measured results · ' + r.runs.length + ' runs',
    download(r, 'Runs.txt') +
      results +
      r.runs
        .map(
          (x) =>
            `<div class="yt-item"><div class="row">${jump(x.at)}<strong>${esc(x.vehicle)} · ${esc(x.entry)} km/h</strong></div>${note(x.chapter + ' · ' + x.result)}</div>`,
        )
        .join(''),
  );
}
function experiment(r) {
  if (!r.source) return '';
  const record = r.experiment;
  const outcomes = [
    ['', 'No result saved'],
    ['A', 'A won'],
    ['B', 'B won'],
    ['C', 'C won'],
    ['same', 'Performed the same'],
    ['inconclusive', 'Inconclusive'],
  ];
  const current = outcomes.find(([k]) => k === record?.outcome)?.[1];
  return section(
    'experiment',
    'YouTube A/B test' + (record?.outcome ? ' · ' + current : ''),
    note(
      'For eligible long videos, test the pairs in YouTube Studio on desktop. Match the winning upload to the Clipseed letter. Leave the result empty until YouTube reports it.',
    ) +
      selector(
        'testKind',
        'What did you test?',
        [
          ['pair', 'Title and thumbnail'],
          ['title', 'Title only'],
          ['thumbnail', 'Thumbnail only'],
        ],
        record?.kind || 'pair',
      ) +
      selector('testOutcome', 'Result from YouTube Studio', outcomes, record?.outcome || '') +
      '<div class="row">' +
      button('ytTest:' + r.id, 'Save result', 'check', 'btn') +
      '<a class="mini" href="https://support.google.com/youtube/answer/16391400" target="_blank" rel="noreferrer">YouTube guide</a></div>' +
      note(
        'Saved locally. The Studio writer can use completed results for later briefs. Inconclusive and tied results have no winner.',
      ),
  );
}
function priorTests(tests) {
  if (!tests?.length) return '';
  return section(
    'past',
    'Audience tests in this brief',
    tests
      .map((t) =>
        note(
          t.outcome === 'winner'
            ? [t.title, t.coverWords].filter(Boolean).join(' · ')
            : t.outcome === 'same'
              ? 'Performed the same'
              : 'Inconclusive',
        ),
      )
      .join(''),
  );
}
function reportView(ui, r, busy) {
  if (r.mode === 'short')
    return wrap(
      heading('frame', 'Vertical clip', '<span class="badge">1080 × 1920</span>') +
        `<strong>${esc(r.choice.overlay)}</strong>${note(stamp(r.choice.start) + ' – ' + stamp(r.choice.end) + ' · ' + r.name)}` +
        `<div class="row">${button('ytPlay', 'Preview', 'play')}${download(r, 'Short.mp4', 'Save MP4', 'action')}${button('ytKit:' + r.parent, 'Source kit', null, 'mini')}</div>`,
    );
  const c = r.creative,
    q = r.qa;
  const summary = wrap(
    heading(
      'check',
      r.plan ? 'Production plan' : 'Release kit',
      `<span class="badge">${stamp(r.duration)}${r.plan ? ' target' : ''}</span>`,
    ) +
      `<strong>${esc(r.name)}</strong>` +
      note(
        [
          q?.width ? q.width + ' × ' + q.height + ' · ' + Number(q.fps?.toFixed(2)) + ' fps' : '',
          q?.integrated != null ? q.integrated + ' LUFS · ' + q.peak + ' dBTP' : '',
          r.voice || '',
          r.captions.count ? r.captions.count + ' captions' : '',
          c.writer,
        ]
          .filter(Boolean)
          .join(' · '),
      ) +
      `<div class="row">${download(r, 'YouTube-kit.zip', r.plan ? 'Download plan ZIP' : 'Download kit ZIP', 'action')}
     ${r.source ? button('ytWatch', 'Play episode', 'play', 'mini') + `<a class="mini" href="/api/long-form/original/${esc(r.source)}" download>MP4</a>` : ''}
     ${download(r, 'English.srt', 'SRT')}${download(r, 'Review.txt', 'Review')}</div>` +
      (r.source && r.duration >= 30 ? button('ytIntro', 'Preview first 30 seconds', 'play', 'btn') : '') +
      (r.vertical
        ? `<div class="row">${button('ytPlay', 'Preview Short · ' + Math.round(r.vertical.duration) + 's', 'play', 'btn')}${download(r, 'Short.mp4', 'Save vertical MP4')}</div>`
        : '') +
      (r.source === r.id &&
      ['finish', 'produce'].includes(r.mode) &&
      !r.voice &&
      !r.captions.count &&
      c.script.some((b) => b.line)
        ? ui.state.youtube?.narration
          ? button(
              'ytVoiceCut:' + r.id,
              ui.fetchingVoices ? 'Loading voices…' : 'Add Lumean to this cut',
              'volume',
              'btn',
              busy || ui.fetchingVoices ? 'disabled' : '',
            ) + note('Keep the same picture. Review the saved script or ask Studio for a rewrite.')
          : note('To voice this script, add a Lumean key in Studio.')
        : '') +
      (r.originalCut ? button('ytKit:' + r.originalCut, 'Original cut', 'folder', 'mini') : '') +
      (r.warnings.length
        ? section(
            'warnings',
            'Review ' + r.warnings.length + (r.warnings.length === 1 ? ' item' : ' items'),
            r.warnings.map((x) => note(x, 'warn')).join(''),
            true,
          )
        : '') +
      (r.ideas?.length
        ? section('alternatives', 'Other ideas considered', r.ideas.map((x) => note(x)).join(''))
        : '') +
      (c.lessons?.change ? note('Editing note · ' + c.lessons.change) : ''),
  );
  const meta = `<label>Description & timestamps<textarea rows="7" readonly>${esc(r.meta.text)}</textarea></label>
    <div class="row">${copy('meta', 'Copy description')}${download(r, 'Description.txt', 'Save text')}</div>
    <strong>Search phrases</strong>${r.meta.searches.map((s) => note(s.query + (s.missing.length ? ' · Missing from option A and the first lines — ' + s.missing.join(', ') : ' · In the title or opening'))).join('')}
    ${note(c.tags.join(', '))}${download(r, 'Search.txt')}`;
  const cuts = r.cuts
    .map(
      (row) => `<div class="row">${jump(Math.max(0, row.start - 1), stamp(row.start))}${note(row.why)}</div>`,
    )
    .join('');
  return (
    summary +
    shotList(r) +
    priorTests(c.lessons?.tests) +
    audience(r) +
    (r.plan
      ? wrap(
          selector(
            'opening',
            'Spoken opening for this plan',
            c.hooks.map((h, i) => [i, h.text]),
            String(ui.yt.opening ?? 0),
          ) +
            note(
              'Apply a title below to save the opening with the shot plan. Commentary will follow the recorded action.',
            ),
        )
      : '') +
    wrap(
      heading('palette', 'Title & thumbnail') +
        note(
          'Scores check wording. The shortlist also considers the challenge and variety. Compare watch time after release.',
        ) +
        smallCovers(r) +
        c.variants.map((v, i) => variant(r, v, i, busy)).join('') +
        experiment(r),
    ) +
    wrap(
      heading('type', 'Writing & release') +
        section('metadata', 'Description, chapters & search', meta) +
        review(r) +
        shorts(r, busy) +
        runTable(r) +
        (r.cutCount
          ? section(
              'pauses',
              r.cutCount + ' speech edits to review',
              note(
                'A break in speech can be useful engine or impact sound. No footage was removed. Showing up to 120 suggestions.',
              ) + cuts,
            )
          : '') +
        research(r) +
        note(
          'YouTube Agent skills · ' + r.revision.slice(0, 8) + ' · Editorial checks cannot predict views.',
        ),
    )
  );
}

export function progressInfo(job) {
  const count = Number(job.verified) || 0;
  const total = Number(job.totalTakes) || 0;
  const message = note(job.message, ['failed', 'paused'].includes(job.status) ? 'warn' : '');
  if (!total && !count) return message;
  const details = [
    (total ? count + ' of ' + total : count) + ' takes verified',
    job.retryCount ? 'Automatic retries · ' + job.retryCount : '',
    job.retakeCount ? job.retakeCount + ' earlier takes kept' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const progress =
    total && count < total
      ? `<progress class="yt-progress" aria-label="Takes verified" value="${count}" max="${total}"></progress>`
      : '';
  return message + progress + note(details);
}

export function productionView(ui) {
  const y = ui.yt;
  const kits = kitsFor(ui);
  const job = ui.state.jobs.find((j) => j.status === 'running');
  const recent = ui.state.jobs.find((j) => j.project === ui.p.id && j.kind === 'youtube');
  const active = job?.project === ui.p.id && job.kind === 'youtube';
  const last = !active && recent && ['paused', 'failed'].includes(recent.status) ? recent : null;
  const status = active
    ? wrap(
        heading('timer', modes[job.mode], button('pause:' + job.id, 'Pause', 'pause', 'mini')) +
          `<div id="ytProgress" role="status">${progressInfo(job)}</div>`,
      )
    : last
      ? wrap(
          heading('timer', modes[last.mode] + ' · ' + last.status, resumeButton(last, !!job)) +
            progressInfo(last),
        )
      : '';
  const source = kits.length
    ? selector(
        'selected',
        'Production history',
        kits.map((v) => [
          v.id,
          date(v.created) + ' · ' + modes[v.mode] + (v.hasRetention ? ' · Retention' : ''),
        ]),
        y.selected,
      )
    : '';
  const report =
    y.report?.id === y.selected
      ? reportView(ui, y.report, !!job)
      : y.selected
        ? note(y.loadError || 'Opening results…')
        : '';
  return `<div class="yt stack">${status}${productionForm(ui, !!job)}${source}${report}
   <details class="yt-manual" data-section="manual" ${!kits.length && total(ui.p.chapters) ? 'open' : ''}><summary>Manual thumbnail & description</summary><div class="stack">${youtubeView(ui)}</div></details></div>`;
}
export function resumeButton(job, busy) {
  const check = job.voiceReady && !job.exported;
  return button(
    (check ? 'ytLines:' : 'resume:') + job.id,
    check ? 'Review speech' : 'Resume',
    check ? 'type' : 'play',
    'btn',
    busy ? 'disabled' : '',
  );
}
export function reviewSpeech(root) {
  const fields = root.querySelectorAll('[data-speech]');
  let count = 0,
    words = 0,
    chars = 0,
    invalid = 0;
  for (const field of fields) {
    const line = field.value.trim().replace(/\s+/g, ' ');
    const n = line ? line.split(' ').length : 0;
    if (n) count++;
    words += n;
    chars += line.length;
    const limit = Number(field.dataset.speech);
    const item = field.closest('[data-read]');
    const bad = n > limit || /[{}<>]/.test(line) || (!!item && /[\[\]]/.test(line));
    if (item) {
      const tone = item.querySelector('[data-tone]');
      const risk = item.querySelector('[data-timing-risk]');
      if (risk) {
        const kind = item.querySelector('[data-reaction]').value;
        const room = Number(risk.dataset.timingRisk);
        const estimate = actingSeconds(
          line,
          tone.value,
          kind,
          Number(item.querySelector('[data-before]').value),
        );
        risk.hidden = !kind || !n || estimate <= room || !!item.querySelector('[data-listen] audio');
        risk.textContent = risk.hidden
          ? ''
          : 'This may take about ' +
            estimate.toFixed(1) +
            ' s in a ' +
            room.toFixed(1) +
            ' s shot. Shorten the line or try a sample.';
      }
      tone.disabled = !n;
      item.querySelector('[data-delivery-note]').textContent = n ? deliveryNotes[tone.value] : '';
      item.querySelector('[data-do^="ytSample:"]').disabled = !n || bad || !!root.dataset.sampling;
    }
    const caption = field.nextElementSibling;
    const status = n ? n + ' / ' + limit + ' words' : 'Game audio only';
    caption.textContent = status + (bad ? (n > limit ? ' · Shorten this line' : ' · Plain words only') : '');
    caption.classList.toggle('warn', bad);
    field.setAttribute('aria-invalid', String(bad));
    if (bad) invalid++;
  }
  const summary = root.querySelector('[data-speech-total]');
  const outOfRange = count < 1 || count > 200;
  const overrun = root.querySelector('[data-listen][data-overrun]')?.closest('[data-read]');
  summary.textContent =
    count +
    ' spoken lines  ·  ' +
    words +
    ' words  ·  ' +
    chars +
    ' characters' +
    (invalid
      ? '  ·  Fix ' + invalid + (invalid === 1 ? ' line' : ' lines') + ' before ordering.'
      : outOfRange
        ? '  ·  Choose 1 to 200 spoken lines.'
        : overrun
          ? ' · Shorten line ' + (Number(overrun.dataset.read) + 1) + ' before ordering.'
          : ' before cache reuse');
  summary.classList.toggle('warn', Boolean(invalid || outOfRange || overrun));
  for (const button of root.querySelectorAll('[data-do^="ytApprove:"], [data-do^="ytSave:"]'))
    button.disabled = Boolean(
      invalid ||
      outOfRange ||
      root.dataset.sampling ||
      (overrun && button.dataset.do.startsWith('ytApprove:')),
    );
}

export function lineEditor(id, draft) {
  const directed = draft.commentary === 'streamer';
  const title = note(
    'Voice · ' +
      draft.voice +
      '. Leave a line empty for game sound. New words or delivery settings can cost credits. Matching takes are reused.',
  );
  const rows = draft.lines
    .map(
      (
        b,
        i,
      ) => `<div class="yt-item stack${directed ? ' yt-read' : ''}" ${directed ? 'data-read="' + i + '"' : ''}>
    <label>${i + 1} · ${stamp(b.start)} – ${stamp(b.end)} · ${esc(b.role)} · up to ${b.cap} words
      <span class="sub">${esc(b.visual)}</span>
      <textarea rows="2" maxlength="320" data-speech="${b.cap}" aria-describedby="speech-count-${i}">${esc(b.line)}</textarea>
      <span id="speech-count-${i}" class="sub"></span>
    </label>
    ${b.retained ? note('Kept the saved line after a timing or fact check.', 'warn') : ''}
    ${
      directed
        ? `<div class="yt-delivery">
      <label>Delivery<select data-tone aria-label="Delivery for line ${i + 1}">${Object.entries(deliveries)
        .map(([v, label]) => `<option value="${v}" ${b.tone === v ? 'selected' : ''}>${esc(label)}</option>`)
        .join('')}</select></label>
      ${button('ytSample:' + id + ',' + draft.revision + ',' + i, 'Try line', 'volume', 'btn')}
    </div><span data-delivery-note class="sub"></span>${draft.acting ? actingEditor(b.line, b.acting) + `<p class="hint warn" data-timing-risk="${b.end - b.start}" hidden></p>` : ''}<div data-listen aria-live="polite" hidden></div>`
        : ''
    }
    </div>`,
    )
    .join('');
  const summary = '<p data-speech-total role="status" class="hint"></p>';
  return (
    title +
    (directed
      ? note(
          (draft.rewritten ? 'Studio rewrote the saved commentary. ' : '') +
            'Delivery adjusts pitch, pace, emphasis and the pause before a line. Try line asks before ordering one sample. The episode stays paused.',
        )
      : '') +
    (directed && draft.acting
      ? note(
          'Vocal acting uses Eleven v4. Open a line to place a reaction or select individual words. Changing the words clears that line’s cues. Reaction changes can cost credits. Pitch edits reuse the same recording.',
        )
      : '') +
    (directed
      ? '<div class="yt-save">' +
        summary +
        button('ytSave:' + id + ',' + draft.revision, 'Save for later', 'check', 'btn') +
        '</div>'
      : '') +
    rows +
    (directed ? '' : summary) +
    button('ytApprove:' + id + ',' + draft.revision, 'Approve speech & resume', 'volume', 'action wide')
  );
}
