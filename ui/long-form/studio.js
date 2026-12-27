import { bowlers } from './bowling.js';
import { readActing, updateActing, selectWord } from './acting.js';
import { byId as $, api, icon, notify, read, save } from '/clipseed/common.js';
import {
  types,
  plan,
  stamp,
  total,
  timeline,
  chapter,
  youtube,
  vehicles,
  angles,
  reviewEdit,
  shootList,
  length,
} from './model.js';
import { preview, position } from './player.js';
import {
  esc,
  button,
  select,
  input,
  heading,
  controls,
  flag,
  wrap,
  strip,
  planView,
  captureView,
  shotLabel,
  reviewLinks,
  footageView,
  editView,
} from './views.js';
import {
  productionView,
  progressInfo,
  resetYouTube,
  youtubeInput,
  inputsFor,
  kitUrl,
  kitsFor,
  modes,
  resumeButton,
  lineEditor,
  reviewSpeech,
} from './youtube.js';

const base = '/api/long-form';
const request = (path, data) => api(base + path, data);
const key = 'clipseed.long-form.';
const ui = { checked: new Set(), index: 0, cut: -1, search: '', filter: 'all', tab: 'Plan' };
const tabs = {
  Plan: ['plan', planView],
  Capture: ['camera', captureView],
  Footage: ['folder', footageView],
  Edit: ['sliders', editView],
  YouTube: ['type', productionView],
};
const names = {
  test: 'Sound & picture test',
  check: 'Media check',
  record: 'OBS recording',
  shoot: 'Automated take',
  produce: 'Production',
  edit: 'Auto-edit',
  export: 'Video export',
  youtube: 'YouTube production',
};
const localTime = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const running = () => ui.state.jobs.find((j) => j.status === 'running');
const renders = () => ui.state.renders.filter((r) => r.project === ui.p.id);
const master = () => renders()[0]?.ref;
const current = () => ui.p.chapters[ui.index];
const first = () => current().clips[0];
let dirty = false,
  saving,
  timer,
  modal,
  polling = false;
const draftKey = () => key + 'pending.' + ui.p.id;
function remember() {
  if (!ui.p) return;
  save(key + 'active', ui.p.id);
  save(key + 'view.' + ui.p.id, {
    tab: ui.tab,
    index: ui.index,
    cut: ui.cut,
    checked: [...ui.checked],
    ...position(),
  });
}
function change() {
  dirty = true;
  save(draftKey(), ui.p);
  $('saved').textContent = 'Saving…';
  clearTimeout(timer);
  timer = setTimeout(() => flush().catch(error), 450);
}
async function flush() {
  clearTimeout(timer);
  if (saving) await saving;
  if (!dirty) return;
  dirty = false;
  saving = request('/projects/' + ui.p.id, ui.p)
    .then((saved) => {
      ui.p.version = saved.version;
      if (ui.p.youtubePlan && !saved.youtubePlan) {
        if (ui.yt?.plan === ui.p.youtubePlan.id) ui.yt.plan = '';
        delete ui.p.youtubePlan;
      }
      save(draftKey(), dirty ? ui.p : null);
      if (!dirty) $('saved').textContent = '✓ Draft saved';
    })
    .catch((e) => {
      dirty = true;
      $('saved').textContent = 'Unsaved changes';
      throw e;
    })
    .finally(() => (saving = null));
  await saving;
  if (dirty) await flush();
}
function error(e) {
  const message = e.message || String(e);
  if ($('modal').open) {
    $('dialogError')?.remove();
    const el = document.createElement('p');
    el.className = 'warn hint';
    el.id = 'dialogError';
    el.textContent = message;
    $('dialogBody').prepend(el);
  } else notify(message);
}
$('modal').addEventListener('close', () => {
  $('dialogBody')
    .querySelectorAll('audio')
    .forEach((audio) => audio.pause());
});
const close = () => {
  $('modal').close();
  modal = '';
};
function dialog(id, title, html) {
  modal = id;
  $('dialogTitle').textContent = title;
  $('dialogBody').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
}
function fields() {
  return Object.fromEntries(
    [...$('dialogBody').querySelectorAll('[data-key]')].map((el) => [
      el.dataset.key,
      el.type === 'checkbox'
        ? el.checked
        : ['target', 'fps'].includes(el.dataset.key)
          ? Number(el.value)
          : el.value,
    ]),
  );
}
function newEpisode() {
  const templates = Object.fromEntries(ui.state.templates.map((t) => [t.id, t.name]));
  dialog(
    'new',
    'New episode',
    select('type', 'Production', types, 'beamng') +
      `<label>Video concept<textarea data-key="concept" rows="4" maxlength="5000" placeholder="Can a pickup clear three buses?"></textarea></label>` +
      select(
        'template',
        'Plan',
        { '': 'Build chapters from concept', 'bridge-plan': 'Tipping bridge · 5 camera setups', ...templates },
        '',
      ) +
      `<p class="hint">The local planner matches vehicle and obstacle names to six rounds. Type “car bowling” for six vehicles and six racks on the Windows filming profile.</p>` +
      button('create', 'Create episode', 'plus', 'action wide'),
  );
}
function history() {
  dialog(
    'jobs',
    'Long-form jobs',
    ui.state.jobs
      .map((j) =>
        wrap(
          `<div class="row"><strong>${j.kind === 'youtube' ? 'YouTube · ' + modes[j.mode] : names[j.kind]}</strong><span class="${j.status === 'failed' ? 'warn' : 'badge'}">${j.status}</span></div>
    <p>${esc(j.name)}<span class="sub">${localTime(j.created)}</span></p>${j.kind === 'youtube' ? progressInfo(j) : `<p class="hint">${esc(j.message)}</p>`}
    ${j.verified && (j.kind === 'produce' || j.mode === 'produce') && !j.applied && ['paused', 'failed'].includes(j.status) ? button('recover:' + j.id, 'Open ' + j.verified + ' verified takes as a new draft', 'folder', 'mini') : ''}
    <div class="row">${button('project:' + j.project, 'Open episode', null, 'mini')}
    ${j.kit ? button('ytKit:' + j.id, 'Show results', 'folder', 'mini') : ''}
    ${j.retake && !running() ? button('ytRetake:' + j.id, 'Refilm last round', 'camera', 'mini') : ''}
    ${
      j.status === 'running'
        ? button('pause:' + j.id, 'Pause', 'pause')
        : ['failed', 'paused'].includes(j.status)
          ? resumeButton(j, !!running())
          : ''
    }</div>`,
        ),
      )
      .join('') || '<p class="hint">Your recordings, checks and exports will appear here.</p>',
  );
}
function outputs() {
  dialog(
    'outputs',
    'Export history',
    renders()
      .map((r) =>
        wrap(
          `<strong>${esc(r.name)}</strong><p class="hint">${r.imported ? 'Imported · ' : ''}${localTime(r.created)} · ${stamp(r.duration)} · ${r.width} × ${r.height}</p>
    <div class="row">${button('watch:' + r.ref, 'Preview', 'play')}
    <a download href="${base}/original/${r.ref}">MP4</a><a href="${base}/thumb/${r.ref}" download="Thumbnail.jpg">JPG</a>
    <a download="YouTube.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(r.youtube)}">YouTube text</a></div>`,
        ),
      )
      .join('') || '<p class="hint">Completed exports for this episode will appear here.</p>',
  );
}
function settings() {
  const s = ui.state.settings;
  dialog(
    'settings',
    'Long-form defaults',
    controls(s) +
      select('vehicle', 'Lead vehicle', vehicles, s.vehicle) +
      select('angle', 'Starting camera', angles, s.angle) +
      flag('replay', 'Add slow-motion replays', s.replay) +
      (ui.state.youtube?.narration || s.lukeTemplate
        ? flag('defaultLuke', 'Luke with vocal acting for new BeamNG videos', !!s.lukeTemplate) +
          '<p class="hint">Film &amp; finish and Finish the edit start with Live streamer and pause for speech review. Saving this setting orders no speech.</p>'
        : '') +
      '<p class="hint">Defaults apply to new episodes. Templates keep their own chapter setups and timing.</p>' +
      button('defaults', 'Save defaults', 'check', 'action wide'),
  );
}
function showExport() {
  const p = ui.p,
    issues = reviewEdit(p, ui.state.library);
  const blocked = issues.some((x) => !x.warning);
  dialog(
    'export',
    'Export episode',
    wrap(
      heading('frame', esc(p.name)) +
        `<p>${stamp(total(p.chapters))} · 1920 × 1080 · ${p.fps} fps · MP4</p>
    <p class="hint">Includes the current edit, synchronized audio, chapter markers, a thumbnail and YouTube text. Saved locally under .long-form/exports.</p>`,
    ) +
      reviewLinks(p, issues) +
      (running() ? '<p class="hint">Wait for the current job to finish.</p>' : '') +
      button('ytFinish', 'Open YouTube production', 'wand', 'btn') +
      button('export', 'Export locally', 'download', 'action wide', blocked || running() ? 'disabled' : ''),
  );
}
function showVerifiedTake(j) {
  const button = $('verifiedTake');
  const available =
    j?.project === ui.p.id &&
    j.mode === 'produce' &&
    j.verified &&
    !j.exported &&
    j.status !== 'done' &&
    !master() &&
    !first() &&
    j.result &&
    /^[a-f0-9]{24}$/.test(j.result);
  if (!available) {
    button.hidden = true;
    delete button.dataset.ref;
    return;
  }
  if (button.dataset.ref === j.result || j.pending || !$('preview').hidden) return;
  button.hidden = false;
  button.dataset.ref = j.result;
  const at = Math.max(0, (j.impact || 7) - 0.28);
  button.querySelector('img').src = base + '/still/' + j.result + '?time=' + at.toFixed(2) + '&size=preview';
  button.querySelector('span').textContent = 'Play verified take ' + j.verified;
  button.onclick = () => {
    preview(j.result, 'Verified take ' + j.verified, Math.max(0, at - 3.5), { master: true });
    $('preview').play().catch(error);
  };
}
function status() {
  const j = running() || ui.state.jobs[0];
  showVerifiedTake(j);
  $('jobCount').textContent = running() ? '1' : '';
  $('activity').textContent = !j
    ? 'Production history'
    : j.status === 'running'
      ? j.message + ' ↗'
      : names[j.kind] + ' · ' + j.status + ' ↗';
  $('activity').title = j?.message || '';
  const progress = $('ytProgress');
  if (progress && j?.kind === 'youtube') {
    const markup = progressInfo(j);
    if (progress.innerHTML !== markup) progress.innerHTML = markup;
  }
  if (modal === 'jobs') history();
}
function paintPanel(reset = false) {
  const prev = reset ? 0 : $('panel').scrollTop;
  $('tabs').innerHTML = Object.entries(tabs)
    .map(([tab, [symbol]]) => button('tab:' + tab, tab, symbol, '', ui.tab === tab ? 'aria-current="step"' : ''))
    .join('');
  const keep = reset
    ? []
    : [...$('panel').querySelectorAll('details[open][data-section]')].map((el) => el.dataset.section);
  $('panel').innerHTML = tabs[ui.tab][1](ui);
  for (const el of $('panel').querySelectorAll('details[data-section]')) {
    if (keep.includes(el.dataset.section) && el.dataset.section !== 'form') el.open = true;
  }
  $('panel').scrollTop = prev;
  if (ui.tab === 'YouTube') {
    const y = ui.yt;
    if (y.selected && y.selected !== y.report?.id && y.loading !== y.selected && !y.loadError)
      loadReport(y.selected);
  }
}
function paintTimeline() {
  const p = ui.p;
  $('total').textContent = p.chapters.length + ' chapters  ·  ' + stamp(total(p.chapters));
  const scroll = $('strip').scrollLeft;
  $('strip').innerHTML = strip(p, ui.index);
  $('strip').scrollLeft = scroll;
}
function paint() {
  const p = ui.p;
  $('projects').innerHTML = ui.state.projects
    .map((item) => `<option value="${item.id}">${esc(item.name || 'Untitled episode')}</option>`)
    .join('');
  $('projects').value = p.id;
  $('production').textContent = types[p.type];
  $('saved').textContent = dirty || saving ? 'Saving…' : '✓ Draft saved';
  const latest = renders()[0];
  $('latest').textContent = latest
    ? (latest.imported ? 'Imported' : 'Latest') + ' · ' + stamp(latest.duration) + ' · ' + latest.name
    : 'No exports yet';
  $('download').hidden = !latest;
  if (latest) $('download').href = base + '/original/' + latest.ref;
  paintTimeline();
  paintPanel();
  status();
}
function episode(at = 0) {
  const r = renders()[0];
  if (r)
    preview(r.ref, r.imported ? 'Imported episode' : 'Latest export', at, {
      poster: r.ref,
      chapters: r.chapters,
      episode: true,
      format: '16:9  ·  1080p  ·  ' + r.fps + ' fps',
    });
  else if (first()) previewClip(first());
  else preview(null, 'Episode preview', 0, { format: '16:9  ·  1080p  ·  ' + ui.p.fps + ' fps' });
}
function watch(ref, time = 0) {
  const row = ui.state.library.find((r) => r.ref === ref);
  if (row) preview(ref, row.name, time, { master: master() });
}
function previewClip(k) {
  preview(k.ref, 'Source cut · ' + k.speed + '×', k.start, { clip: k, master: master() });
}
function activate(id) {
  const p = ui.state.projects.find((p) => p.id === id) || ui.state.projects[0];
  ui.p = p;
  resetYouTube(ui);
  const pending = read(draftKey(), null);
  if (pending && pending.version === p.version) {
    Object.assign(p, pending);
    change();
  }
  const v = read(key + 'view.' + p.id, {});
  ui.tab = Object.hasOwn(tabs, v.tab) ? v.tab : 'Plan';
  ui.index = p.chapters[v.index] ? v.index : 0;
  ui.cut = current().clips[v.cut] ? v.cut : -1;
  ui.expanded = false;
  ui.checked = new Set((v.checked ?? []).filter((ref) => ui.state.library.some((r) => r.ref === ref)));
  paint();
  $('panel').scrollTop = 0;
  if (v.ref && v.ref !== master() && ui.state.library.some((r) => r.ref === v.ref)) watch(v.ref, v.time);
  else episode(v.ref === master() ? v.time : 0);
  remember();
}
async function reload() {
  await flush();
  const data = await request('/state');
  if (dirty || saving) return;
  ui.state = data;
  if (ui.p) {
    ui.p = data.projects.find((p) => p.id === ui.p.id);
    if (!current()) ui.index = 0;
    if (!renders().some((r) => r.ref === ui.yt.source)) ui.yt.source = master() || '';
    paint();
  }
}
async function job(kind, extra = {}) {
  await flush();
  const { id } = await request('/jobs', { kind, project: ui.p.id, index: ui.index, ...extra });
  close();
  ui.state.jobs = await request('/jobs');
  status();
  if (kind === 'youtube') paintPanel(true);
  if (['test', 'record', 'shoot', 'produce', 'export'].includes(kind)) history();
  const started = ui.state.jobs.find((j) => j.id === id);
  if (started && started.status !== 'running') {
    await reload();
    completed(started);
  }
}
function completed(j) {
  if (j.kind === 'test' && j.project === ui.p.id && j.status !== 'running') {
    if (modal === 'jobs') close();
    if (j.rejected || j.result) watch(j.rejected || j.result);
  }
  if (j.status === 'done' && j.project === ui.p.id) {
    if (j.kit) {
      ui.yt.open = false;
      ui.yt.loadError = '';
      ui.yt.selected = j.id;
      if (j.mode === 'short') ui.yt.preview = j.id;
      if (!ui.p.lukeTemplate) ui.yt.template = '';
      if (['finish', 'produce', 'voice'].includes(j.mode)) {
        ui.yt.mode = 'package';
        ui.yt.source = j.result;
        ui.yt.csv = ui.yt.transcript = '';
        episode();
      }
      if (ui.tab === 'YouTube') paintPanel(true);
    }
    if (['produce', 'export'].includes(j.kind)) {
      ui.yt.mode = 'package';
      ui.yt.source = j.result;
      ui.yt.csv = ui.yt.transcript = '';
      episode();
    }
    if (['shoot', 'record'].includes(j.kind)) watch(j.result);
    if (j.kind === 'edit') {
      ui.checked.clear();
      ui.cut = -1;
      tab('Edit');
      if (!master() && first()) previewClip(first());
    }
  }
  if (
    j.mode === 'voice' &&
    j.status === 'paused' &&
    j.awaitingReview &&
    j.project === ui.p.id &&
    ui.tab === 'YouTube' &&
    !modal
  ) {
    youtubeAction('ytLines', j.id).catch(error);
  } else if (j.status !== 'running' && !modal) notify(j.message);
}
async function poll() {
  if (polling || !ui.state || !ui.p) return;
  polling = true;
  try {
    const before = running()?.id;
    const jobs = await request('/jobs');
    if (
      (before && !jobs.some((j) => j.id === before && j.status === 'running')) ||
      jobs[0]?.id !== ui.state.jobs[0]?.id ||
      jobs[0]?.status !== ui.state.jobs[0]?.status
    ) {
      await reload();
      const j = jobs[0];
      if (j) completed(j);
    } else {
      ui.state.jobs = jobs;
      status();
    }
  } catch (e) {
    $('activity').textContent = 'Reconnecting to Studio…';
  } finally {
    polling = false;
  }
}
function tab(name) {
  ui.tab = name;
  paintPanel(true);
  remember();
}
function selectChapter(i) {
  ui.index = i;
  ui.cut = -1;
  ui.expanded = false;
  const part = timeline(ui.p.chapters)[i];
  const exported = renders()[0]?.chapters[i];
  if (exported && exported.name === part.name && exported.start === part.start) episode(part.start);
  else if (first()) previewClip(first());
  else episode();
  paintTimeline();
  remember();
}
function swap(list, from, to) {
  [list[from], list[to]] = [list[to], list[from]];
  return to;
}
function update() {
  change();
  paint();
  remember();
}
function confirmAction(name, title, description, action) {
  dialog(name, title, `<p>${esc(description)}</p>` + button(action, title, null, 'action wide'));
}
function revealPlayer() {
  if (window.matchMedia('(max-width: 760px)').matches) $('monitor').scrollIntoView({ block: 'start' });
}
function playYouTubePreview() {
  revealPlayer();
  return $('preview').play();
}

// The selected kit may be older than the project's most recent export.
function showKitVideo(r, at = 0) {
  if (r.mode === 'short') {
    preview(r.id, 'Vertical clip', 0, {
      url: kitUrl(r.id, 'Short.mp4'),
      master: master(),
      format: '9:16 · 1080 × 1920',
    });
    return;
  }
  const source = renders().find((v) => v.ref === r.source);
  if (source)
    preview(source.ref, 'Selected export', at, {
      master: master(),
      chapters: source.chapters,
      episode: source.ref === master(),
      poster: source.ref,
      format: '16:9  ·  1080p  ·  ' + source.fps + ' fps',
    });
}
async function loadReport(id) {
  const y = ui.yt;
  if (!kitsFor(ui).some((j) => j.id === id)) return;
  y.selected = id;
  y.loading = id;
  y.loadError = '';
  try {
    const report = await request('/youtube/' + id);
    if (y.selected === id) {
      y.report = report;
      if (ui.yt === y && y.preview === id && ui.tab === 'YouTube') showKitVideo(report);
      delete y.preview;
      y.opening =
        ui.p.youtubePlan?.id === id
          ? ui.p.youtubePlan.opening
          : Math.max(0, report.creative?.hooks.findIndex((h) => h.text === report.creative.hook.text) ?? 0);
    }
  } catch (e) {
    if (y.selected === id) y.loadError = e.message;
  } finally {
    if (y.loading === id) delete y.loading;
    if (ui.yt === y && y.selected === id && ui.tab === 'YouTube') paintPanel();
  }
}
function startYouTube() {
  const input = inputsFor(ui);
  const count = shootList(ui.p).length;
  const lines = [];
  if (input.mode === 'produce' && (input.idea || count))
    lines.push(
      (input.idea ? 'Film a new challenge.' : count + ' takes to record.') +
        (input.capture === 'windows'
          ? ' Start BeamNG and portable OBS in the dedicated filming profile.'
          : ' The pilot takes camera control. Clear the drag strip and mute other desktop audio.'),
    );
  if (input.template)
    lines.push(
      input.reviewVoice
        ? 'Pause before ordering Lumean speech to review the script. Make sure the clips have no existing speech.'
        : 'Use the selected Lumean voice for new English narration. This uses credits. Make sure these clips have no existing speech.',
    );
  if (input.acting)
    lines.push('Vocal acting uses Eleven v4 on this cut and keeps the saved voice template unchanged.');
  if (lines.length) return confirmAction('yt', 'Start production', lines.join(' '), 'ytRun');
  return job('youtube', { youtube: input });
}
async function youtubeAction(op, arg) {
  const y = ui.yt,
    r = y.report,
    n = Number(arg);
  switch (op) {
    case 'ytRetake': {
      const redo = ui.state.jobs.find((j) => j.id === arg)?.retake;
      if (!redo) return;
      return confirmAction(
        'retake',
        'Mark round for retake',
        'Remove ' +
          redo.count +
          ' new takes of ' +
          redo.chapter +
          ' from this paused edit. The recordings stay in Footage. Choose Resume when ready to refilm.',
        'ytReset:' + arg + ',' + redo.last,
      );
    }
    case 'ytReset': {
      const [id, last] = arg.split(',');
      await request('/jobs/' + id + '/retake', { last });
      await reload();
      return history();
    }
    case 'ytLines': {
      const draft = await request('/youtube/' + arg + '/lines');
      dialog('speech', 'Review narration', lineEditor(arg, draft));
      reviewSpeech($('dialogBody'));
      $('modal').scrollTop = 0;
      return;
    }
    case 'ytSample': {
      const [id, rev, index] = arg.split(',');
      const root = $('dialogBody');
      const row = root.querySelector('[data-read="' + index + '"]');
      if (modal !== 'speech' || !row || root.dataset.sampling) return;
      const line = row.querySelector('textarea').value.trim().replace(/\s+/g, ' ');
      const tone = row.querySelector('[data-tone]').value;
      const acting = readActing(row);
      const sample = row.querySelector('[data-listen]');
      if (
        !line ||
        !window.confirm(
          'Try this line with Lumean? ' +
            line.length +
            ' spoken characters. A new take uses credits. Matching cached speech is free. ' +
            (acting !== undefined
              ? 'Changing a reaction can require another take. Word intonation uses the same take. '
              : '') +
            'This does not approve the episode.',
        )
      )
        return;
      root.dataset.sampling = id;
      reviewSpeech(root);
      root.querySelectorAll('audio').forEach((audio) => audio.pause());
      sample.hidden = false;
      sample.textContent = 'Preparing this line…';
      try {
        const response = await request('/youtube/' + id + '/sample', {
          revision: Number(rev),
          index: Number(index),
          line,
          tone,
          acting,
          confirmed: true,
        });
        if (!sample.isConnected || sample.hidden || !$('modal').open) return;
        const player = document.createElement('audio');
        player.controls = true;
        player.src = 'data:audio/wav;base64,' + response.audio;
        sample.replaceChildren(player);
        sample.toggleAttribute('data-overrun', !!response.overrun);
        for (const note of response.notes || []) {
          const warning = document.createElement('p');
          warning.className = 'hint warn';
          warning.textContent = note;
          sample.append(warning);
        }
        await player.play().catch(() => {});
      } catch (e) {
        sample.textContent = e.message;
      } finally {
        delete root.dataset.sampling;
        if (modal === 'speech') reviewSpeech(root);
      }
      return;
    }
    case 'ytSave':
    case 'ytApprove': {
      if (modal !== 'speech' || $('dialogBody').dataset.sampling) return;
      const saveOnly = op === 'ytSave';
      const [id, rev] = arg.split(',');
      const lines = [...$('dialogBody').querySelectorAll('[data-speech]')].map((el, i) => {
        if (
          el.value.trim().split(/\s+/).filter(Boolean).length > Number(el.dataset.speech) ||
          /[{}<>]/.test(el.value)
        ) {
          el.focus();
          throw Error('Use up to ' + el.dataset.speech + ' plain words on line ' + (i + 1) + '.');
        }
        return el.value;
      });
      const tones = [...$('dialogBody').querySelectorAll('[data-tone]')].map((el) => el.value);
      const acting = $('dialogBody').querySelector('[data-acting]')
        ? [...$('dialogBody').querySelectorAll('[data-read]')].map(readActing)
        : undefined;
      await request('/youtube/' + id + (saveOnly ? '/review' : '/lines'), {
        acting,
        lines,
        revision: Number(rev),
        ...(tones.length ? { tones } : {}),
      });
      close();
      if (saveOnly) notify('Saved for later in Jobs → Review speech. No speech ordered.');
      return poll();
    }
    case 'ytTest': {
      if (arg !== r.id) throw Error('Reopen the kit first.');
      const kind = $('panel').querySelector('[data-yt=testKind]').value;
      const outcome = $('panel').querySelector('[data-yt=testOutcome]').value;
      const result = await request('/youtube/' + arg + '/test', {
        kind,
        outcome,
        revision: r.experiment?.revision || 0,
      });
      if (ui.yt === y && y.report === r) {
        r.experiment = result;
        paintPanel();
        notify(outcome ? 'Test result saved.' : 'Test result cleared.');
      }
      return;
    }
    case 'ytStart':
      return startYouTube();
    case 'ytRun':
      return job('youtube', { youtube: inputsFor(ui) });
    case 'ytFinish':
      close();
      y.mode = 'finish';
      y.open = true;
      return tab('YouTube');
    case 'ytVoiceCut':
    case 'ytVoices': {
      if (ui.fetchingVoices) return;
      ui.fetchingVoices = true;
      paintPanel();
      try {
        if (!ui.voices?.length) ui.voices = await request('/youtube-voices', {});
        if (!ui.voices.length) throw Error('Create a Lumean voice template in Studio first.');
        if (ui.yt !== y) return;
        const preferred =
          ui.voices.find((v) => /BeamNG.*\bLuke\b/i.test(v.name))?.id ||
          ui.voices.find((v) => /BeamNG/i.test(v.name))?.id;
        if (op === 'ytVoices') {
          if (!ui.p.lukeTemplate) y.template = preferred || '';
        } else if (r?.id === arg && y.selected === arg) {
          dialog(
            'voiceCut',
            'Narrate this cut',
            `<strong>${esc(r.name)}</strong><p class="hint">${stamp(r.duration)} · ${r.creative.words} words. Keep the exact picture from this cut. Check that its soundtrack has no speech. The original stays available.</p>` +
              select(
                'template',
                'English narration',
                Object.fromEntries(ui.voices.map((v) => [v.id, v.name])),
                preferred || ui.voices[0].id,
              ) +
              select(
                'performance',
                'Script and delivery',
                {
                  streamer: 'Saved lines · Live streamer',
                  classic: 'Saved lines · Classic',
                  rewrite: 'Rewrite as a live streamer · Studio',
                },
                y.commentary,
              ) +
              '<p class="hint">Live streamer varies pitch, pace and emphasis by line. Only Rewrite sends this script and run data to the Studio writer. Model usage may apply.</p>' +
              '<div data-voice-acting>' +
              flag('acting', 'Vocal acting · reactions and word intonation', y.acting) +
              '<p class="hint">Use the selected voice with Eleven v4 for this cut. Check individual reactions and words before ordering.</p></div>' +
              flag('highlight', 'Also make a Short with the new voice', true) +
              '<p class="hint">You can edit the script and review delivery next. Lumean credits apply only when you approve a sample or the full order.</p>' +
              button('ytPrepareSpeech:' + arg, 'Prepare for review', 'type', 'action wide'),
          );
          showActingOption();
        }
      } finally {
        ui.fetchingVoices = false;
        paintPanel();
      }
      return;
    }
    case 'ytPrepareSpeech': {
      if (modal !== 'voiceCut' || r?.id !== arg || y.selected !== arg)
        throw Error('Reopen the original kit.');
      const { performance, ...input } = fields();
      const rewrite = performance === 'rewrite';
      return job('youtube', {
        youtube: {
          mode: 'voice',
          source: arg,
          ...input,
          commentary: rewrite ? 'streamer' : performance,
          acting: !!(
            input.acting &&
            performance !== 'classic' &&
            ui.voices.some((v) => v.id === input.template && v.canAct)
          ),
          rewrite,
        },
      });
    }
    case 'ytRemove':
      delete y[arg];
      delete y.files[arg];
      return paintPanel();
    case 'ytKit': {
      const job = ui.state.jobs.find((j) => j.kit === arg);
      if (!job) return;
      if (job.project !== ui.p.id) await act('project:' + job.project);
      close();
      ui.yt.selected = arg;
      if (ui.yt.report?.id === arg) showKitVideo(ui.yt.report);
      else ui.yt.preview = arg;
      ui.yt.loadError = '';
      ui.yt.open = false;
      return tab('YouTube');
    }
    case 'ytCopy':
      await navigator.clipboard.writeText(
        arg === 'meta' ? r.meta.text : r.creative.variants[Number(arg.slice(5))].title,
      );
      return notify('Copied to clipboard.');
    case 'ytApply':
      return confirmAction(
        'choose',
        'Apply option ' + 'ABC'[n],
        (r.plan
          ? 'Use the selected plan and title. An empty episode can take on the new challenge. '
          : 'Update the current draft’s title, description, hashtags and cover. ') +
          'Saved videos and earlier release files stay intact.',
        'ytUse:' + r.id + ',' + n,
      );
    case 'ytUse': {
      const [id, index] = arg.split(',');
      if (id !== r.id) throw Error('Reopen your chosen option.');
      await flush();
      const updated = await request('/youtube/' + r.id + '/apply', {
        index: Number(index),
        version: ui.p.version,
        opening: r.plan ? Number(y.opening) : undefined,
      });
      if (updated.id !== ui.p.id) return;
      close();
      const planned = !!r.plan;
      if (planned) {
        y.idea = false;
        y.plan = r.id;
        y.mode = total(updated.chapters) ? 'finish' : 'produce';
        y.open = true;
        ui.index = 0;
        ui.cut = -1;
      }
      await reload();
      if (planned) tab('Plan');
      return notify('Draft updated.');
    }
    case 'ytCompare': {
      const option = $('panel').querySelectorAll('.yt-option')[n];
      if (option) {
        option.focus({ preventScroll: true });
        option.scrollIntoView({ block: 'start' });
      }
      return;
    }
    case 'ytIntro':
      preview(r.source, 'Opening · first 30 seconds', 0, { clip: { end: 30, speed: 1 }, master: master() });
      return playYouTubePreview();
    case 'ytWatch':
      showKitVideo(r);
      return playYouTubePreview();
    case 'ytJump':
      showKitVideo(r, n);
      revealPlayer();
      return;
    case 'ytSpan': {
      const clip = r.creative.shorts[n];
      preview(r.source, 'Short preview', clip.start, { clip: { end: clip.end, speed: 1 }, master: master() });
      return playYouTubePreview();
    }
    case 'ytShort': {
      const when = $('ytLead' + n);
      if (!when.reportValidity()) return;
      return job('youtube', {
        youtube: {
          mode: 'short',
          parent: r.id,
          index: n,
          source: r.source,
          headline: $('ytHeadline' + n).value,
          leadAt: when.value ? Number(when.value) : undefined,
        },
      });
    }
    case 'ytPlay':
      preview(r.id, 'Vertical clip', 0, {
        url: kitUrl(r.id, 'Short.mp4'),
        master: master(),
        format: '9:16 · 1080 × 1920',
      });
      return playYouTubePreview();
  }
}
async function act(action) {
  const [op, arg] = action.split(':'),
    n = Number(arg);
  const p = ui.p,
    c = current(),
    k = c.clips[ui.cut];
  if (op.startsWith('yt')) return youtubeAction(op, arg);
  switch (op) {
    case 'tab':
      return tab(arg);
    case 'project':
      remember();
      await flush();
      close();
      return activate(arg);
    case 'create': {
      remember();
      await flush();
      const item = await request('/projects', fields());
      close();
      ui.state.projects.unshift(item);
      return activate(item.id);
    }
    case 'defaults':
      ui.state.settings = await request('/settings', fields());
      close();
      return notify('Defaults saved.');
    case 'template':
      return dialog(
        'template',
        'Save production template',
        input('name', 'Template name', p.name, 'maxlength="80"') +
          '<p class="hint">Includes chapter names, vehicles, obstacles, cameras and timing. Footage stays with this episode.</p>' +
          button('saveTemplate', 'Save template', 'check', 'action wide'),
      );
    case 'saveTemplate':
      await flush();
      await request('/templates', { ...fields(), project: p.id });
      await reload();
      close();
      return notify('Template saved.');
    case 'rename':
      return dialog(
        'name',
        'Rename episode',
        input('name', 'Project name', p.name, 'maxlength="200"') +
          button('name', 'Save name', 'check', 'action wide'),
      );
    case 'name':
      p.name = fields().name.trim() || 'Untitled episode';
      close();
      return update();
    case 'replan':
      return confirmAction(
        'plan',
        'Build a new plan',
        'Replace chapter setups and cuts in this draft? Recordings and past exports stay available.',
        'plan',
      );
    case 'plan':
      p.chapters = plan(p.concept, ui.state.settings);
      ui.index = 0;
      ui.cut = -1;
      close();
      return update();
    case 'chapter':
      selectChapter(n);
      return paintPanel();
    case 'open': {
      const show = !(n === ui.index && ui.expanded);
      selectChapter(n);
      ui.expanded = show;
      paintPanel();
      $('panel').querySelector('.details')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    case 'add':
      if (p.chapters.length >= 40) throw Error('Use up to 40 chapters.');
      p.chapters.push(chapter(ui.state.settings, 'bus', p.chapters.length));
      ui.index = p.chapters.length - 1;
      ui.expanded = true;
      ui.cut = -1;
      update();
      $('panel').scrollTop = $('panel').scrollHeight;
      return;
    case 'remove':
      return confirmAction(
        'remove',
        'Remove chapter',
        'Remove this chapter and its cuts from the draft? The source recordings will stay available.',
        'removeNow',
      );
    case 'removeNow':
      p.chapters.splice(ui.index, 1);
      ui.index = 0;
      ui.expanded = false;
      close();
      return update();
    case 'up':
    case 'down':
      ui.index = swap(p.chapters, ui.index, ui.index + (op === 'up' ? -1 : 1));
      return update();
    case 'health':
      if (ui.checking || running()) return;
      ui.checking = true;
      ui.health = null;
      paintPanel();
      try {
        ui.health = await request('/health', {});
      } finally {
        ui.checking = false;
        if (ui.tab === 'Capture') paintPanel();
      }
      return;
    case 'install':
      return confirmAction(
        'setup',
        'Install pilot',
        'Close BeamNG first. Copy the existing pilot ZIP and film.lua from Bridge into the local BeamNG mods folder, then restart the game. Existing files will be preserved.',
        'copyPilot',
      );
    case 'copyPilot':
      await request('/install', {});
      close();
      notify('Pilot installed. Start Freeroam and run Check now.');
      return act('health');
    case 'test':
    case 'shoot':
    case 'record':
    case 'produce': {
      const seconds = op === 'record' ? (ui.seconds ?? 18) : op === 'test' ? 5 : 18;
      if (op === 'produce') {
        const issues = reviewEdit(p, ui.state.library, true);
        if (issues.some((x) => !x.warning))
          return dialog('review', 'Review the current edit', reviewLinks(p, issues));
      }
      const description =
        op === 'test'
          ? 'Record five seconds of moving gameplay and check for silence and frozen frames. The test stays in Footage and leaves your edit unchanged.'
          : op === 'record'
            ? 'Record the current Gameplay scene for ' + seconds + ' seconds.'
            : (op === 'produce'
                ? shootList(p).length + ' more 18-second takes, then a local export. '
                : shotLabel(c) + '. ') +
              'Clear the West Coast drag strip. Clipseed will stage vehicles and take camera control.';
      return confirmAction(
        'capture',
        op === 'produce' ? 'Start full production' : op === 'test' ? 'Run 5-second test' : 'Start recording',
        description + ' OBS records desktop sound. Close other audio and keep the game window fixed.',
        'start:' + op + ',' + seconds,
      );
    }
    case 'start':
      return job(arg.split(',')[0], { seconds: Number(arg.split(',')[1]) });
    case 'export':
      return job('export');
    case 'recover': {
      await flush();
      const item = await request('/jobs/' + arg + '/recover', {});
      ui.state.projects.unshift(item);
      close();
      return activate(item.id);
    }
    case 'fix': {
      const [index, cut] = arg.split(',').map(Number);
      close();
      selectChapter(index);
      ui.cut = cut;
      if (cut >= 0) {
        tab('Edit');
        previewClip(current().clips[cut]);
      } else if (!current().name.trim()) {
        ui.expanded = true;
        tab('Plan');
      } else tab('Footage');
      $('panel').querySelector('.details')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    case 'pause':
    case 'resume':
      await request('/jobs/' + arg + '/' + op, {});
      return poll();
    case 'scan':
      await request('/scan', {});
      await reload();
      return notify('Library refreshed.');
    case 'check':
    case 'edit':
      return job(op, {
        refs: ui.checked.size
          ? [...ui.checked]
          : ui.state.library.filter((r) => r.group !== 'master').map((r) => r.ref),
      });
    case 'clear':
      ui.checked.clear();
      return paintPanel();
    case 'watch':
      close();
      watch(arg);
      return;
    case 'insert': {
      const r = ui.state.library.find((r) => r.ref === arg);
      if (!r.report?.duration) throw Error('Check this take before adding it.');
      if (c.clips.length >= 120) throw Error('Use another chapter for additional cuts.');
      if (r.report.issues.length)
        notify(r.report.issues.join(' · ') + '. Review the cut and choose replacement audio if needed.');
      c.clips.push({ ref: r.ref, start: 0, end: r.report.duration, speed: 1, offset: 0 });
      ui.cut = c.clips.length - 1;
      update();
      tab('Edit');
      previewClip(c.clips[ui.cut]);
      $('panel').scrollTop = $('panel').scrollHeight;
      return;
    }
    case 'footage':
      return tab('Footage');
    case 'cut':
      ui.cut = ui.cut === n ? -1 : n;
      if (ui.cut >= 0) previewClip(c.clips[n]);
      paintPanel();
      $('panel').querySelector('.details')?.scrollIntoView({ block: 'nearest' });
      return;
    case 'previewCut': {
      if (k.audioRef || k.offset) {
        if (running()) throw Error('Finish the current job before previewing a mix.');
        const issue = reviewEdit({ chapters: [{ ...c, clips: [k] }] }, ui.state.library).find((x) => !x.warning);
        if (issue) throw Error(issue.message);
        await flush();
        if (k !== current().clips[ui.cut]) return;
        const url = base + '/mix/' + p.id + '/' + ui.index + '/' + ui.cut + '?version=' + p.version;
        preview(k.ref, 'Edited cut · ' + k.speed + '×', 0, { url, mix: { ...k }, master: master() });
      } else previewClip(k);
      return $('preview').play();
    }
    case 'rawSource': {
      const raw = ui.state.bridgeCuts[k.start];
      watch(raw.ref, raw.start);
      return;
    }
    case 'earlier':
    case 'later':
      ui.cut = swap(c.clips, ui.cut, ui.cut + (op === 'earlier' ? -1 : 1));
      return update();
    case 'replayCut':
      if (c.clips.length >= 120) throw Error('Use another chapter for additional cuts.');
      c.clips.splice(++ui.cut, 0, { ...k, speed: 0.5 });
      previewClip(c.clips[ui.cut]);
      return update();
    case 'deleteCut':
      c.clips.splice(ui.cut, 1);
      ui.cut = -1;
      return update();
    case 'thumbnail':
      if (!position().ref) throw Error('Open a preview first.');
      ui.state.thumbs[p.id] = (await request('/thumb', { project: p.id, ...position() })).id;
      paintPanel();
      return notify('Thumbnail saved.');
    case 'generate':
      return confirmAction(
        'generate',
        'Generate details',
        'Replace title, description and hashtags using this concept and its chapters?',
        'newDetails',
      );
    case 'newDetails':
      p.title = (p.name.slice(0, 68) + ' | ' + p.chapters.length + ' challenges · BeamNG.drive').slice(0, 100);
      p.description = (
        p.concept +
        '\n\n' +
        p.chapters.map((c) => vehicles[c.vehicle] + ' — ' + c.name).join('\n')
      ).slice(0, 5000);
      p.tags = '#BeamNGDrive #CrashTest';
      close();
      return update();
    case 'copy':
      await navigator.clipboard.writeText(youtube(p));
      return notify('YouTube details copied.');
  }
}

$('panel').addEventListener(
  'toggle',
  (e) => {
    if (e.target.dataset.section === 'form' && e.target.isConnected && ui.yt) ui.yt.open = e.target.open;
  },
  true,
);
function showActingOption() {
  const panel = $('dialogBody').querySelector('[data-voice-acting]');
  if (!panel) return;
  const { template, performance } = fields();
  panel.hidden = performance === 'classic' || !ui.voices.some((v) => v.id === template && v.canAct);
}
function reviseRead(row, el) {
  updateActing(row, el);
  const sample = row.querySelector('[data-listen]');
  sample.querySelector('audio')?.pause();
  sample.hidden = true;
  sample.removeAttribute('data-overrun');
  sample.replaceChildren();
  reviewSpeech($('dialogBody'));
}
$('dialogBody').addEventListener('click', (e) => {
  const word = e.target.closest('[data-acting] [data-at]');
  if (word) selectWord(word);
  const clear = e.target.closest('[data-clear-acting]');
  if (clear) reviseRead(clear.closest('[data-read]'), clear);
});
$('dialogBody').addEventListener('input', (e) => {
  if (modal === 'voiceCut') showActingOption();
  if (e.target.matches('[data-speech], [data-tone], [data-acting] select')) {
    const row = e.target.closest('[data-read]');
    if (row) reviseRead(row, e.target);
    else reviewSpeech($('dialogBody'));
  }
});
$('panel').addEventListener('input', (e) => {
  const el = e.target,
    field = el.dataset.key;
  if (el.dataset.yt || el.dataset.upload) {
    youtubeInput(ui, el, paintPanel, loadReport).catch(error);
    return;
  }
  if (el.dataset.take) {
    if (el.checked) ui.checked.add(el.dataset.take);
    else ui.checked.delete(el.dataset.take);
    paintPanel();
    return;
  }
  if (!field) return;
  if (field === 'seconds') {
    ui.seconds = Number(el.value);
    return;
  }
  const p = ui.p;
  let value = el.type === 'checkbox' ? el.checked : el.value;
  if (field === 'index') {
    selectChapter(Number(value));
    paintPanel();
    return;
  }
  if (field === 'filter' || field === 'search') {
    ui[field] = value;
    paintPanel();
    if (field === 'search') {
      const search = document.querySelector('[data-key=search]');
      search.focus();
      search.setSelectionRange(value.length, value.length);
    }
    return;
  }
  const [prefix, name] = field.split('.');
  const obj = prefix === 'c' ? current() : prefix === 'k' ? current().clips[ui.cut] : p;
  if (typeof obj[name || field] === 'number' || name === 'audioStart' || name === 'buses') {
    if (!el.validity.valid || value === '') return;
    value = Number(value);
    if (name === 'start' || name === 'end') {
      const valid = name === 'start' ? obj.end - value >= 0.09999 : value - obj.start >= 0.09999;
      if (!valid) {
        el.setCustomValidity('Out must be at least 0.1s after In.');
        el.reportValidity();
        el.setCustomValidity('');
        return;
      }
    }
  }
  obj[name || field] = value;
  if (name === 'obstacle' && value === 'bowling') {
    if (!bowlers.includes(obj.vehicle)) obj.vehicle = bowlers[0];
    obj.pins ??= 'drums';
  }
  if (name === 'audioRef') obj.audioStart = 0;
  if (el.tagName === 'SELECT' || field === 'replay') paintPanel();
  else if (prefix === 'k') {
    const active = $('panel').querySelector('.line[aria-pressed=true]');
    active.querySelector('.sub').textContent = obj.start + 's – ' + obj.end + 's · ' + obj.speed + '×';
    active.querySelector('.time').textContent = length(obj) + 's';
    $('panel').querySelector('.badge').textContent = stamp(total([current()]));
    $('cutIssues').textContent = reviewEdit({ chapters: [{ ...current(), clips: [obj] }] }, ui.state.library)
      .map((x) => x.message)
      .join(' ');
    $('cutIssues').className = 'hint warn';
  } else if (field === 'c.name') {
    $('panel').querySelector('.line[aria-pressed=true] strong').textContent = obj.name || 'Untitled chapter';
  }
  change();
  if (ui.tab === 'YouTube') $('txt').href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(youtube(p));
  if (field === 'fps' || ['name', 'speed', 'start', 'end'].includes(name)) paintTimeline();
});
// Avoid replacing buttons on input blur between pointerdown and click.
$('panel').addEventListener('focusout', (e) => {
  const el = e.target,
    field = el.dataset.key;
  if (el.type !== 'number' || !field || !field.includes('.')) return;
  const [prefix, name] = field.split('.');
  const obj = prefix === 'k' ? current().clips[ui.cut] : current();
  if (obj && obj[name] != null) el.value = obj[name];
});
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-do]');
  if (target) act(target.dataset.do).catch(error);
});
$('projects').onchange = () => act('project:' + $('projects').value).catch(error);
$('return').onclick = () => episode();
$('edit').onclick = () => tab('Edit');
$('new').onclick = newEpisode;
$('close').onclick = close;
$('modal').oncancel = () => {
  modal = '';
};
$('history').onclick = $('activity').onclick = history;
$('renders').onclick = outputs;
$('settings').onclick = settings;
$('export').onclick = showExport;
const appearance = read(key + 'appearance', 'light');
document.documentElement.dataset.theme = appearance;
$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  save(key + 'appearance', next);
  document.documentElement.dataset.theme = next;
};
document.querySelectorAll('[data-icon]').forEach((el) => el.replaceWith(icon(el.dataset.icon)));
for (const link of document.querySelectorAll('.workspaces a, .productions a')) {
  link.onclick = async (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    remember();
    try {
      await flush();
      location.assign(link.href);
    } catch (e) {
      error(e);
    }
  };
}
window.addEventListener('pagehide', remember);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) poll();
});

async function boot() {
  await reload();
  if (!ui.state.projects.length) {
    const p = await request('/projects', { concept: '' });
    ui.state.projects.push(p);
  }
  const params = new URLSearchParams(location.search);
  const kit = ui.state.jobs.find((j) => j.kit && j.kit === params.get('kit'));
  const review = ui.state.jobs.find(
    (j) =>
      j.voiceReady && !j.exported && j.id === params.get('review') && ['paused', 'failed'].includes(j.status),
  );
  activate(review?.project || kit?.project || params.get('project') || read(key + 'active', ''));
  if (review) {
    tab('YouTube');
    await youtubeAction('ytLines', review.id);
  } else if (kit) await act('ytKit:' + kit.kit);
  else if (params.get('tab') === 'YouTube') tab('YouTube');
  if (ui.state.warning) notify(ui.state.warning);
  setInterval(poll, 1800);
}
boot().catch((e) => {
  $('saved').textContent = 'Studio unavailable';
  error(e);
});
