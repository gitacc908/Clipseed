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
  youtubeView,
} from './views.js';

const base = '/api/long-form';
const request = (path, data) => api(base + path, data);
const key = 'clipseed.long-form.';
const ui = { checked: new Set(), index: 0, cut: -1, search: '', filter: 'all', tab: 'Plan' };
const tabs = {
  Plan: ['plan', planView],
  Capture: ['camera', captureView],
  Footage: ['folder', footageView],
  Edit: ['sliders', editView],
  YouTube: ['type', youtubeView],
};
const names = {
  test: 'Sound & picture test',
  check: 'Media check',
  record: 'OBS recording',
  shoot: 'Automated take',
  produce: 'Production',
  edit: 'Auto-edit',
  export: 'Video export',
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
      `<p class="hint">The local planner matches vehicle and obstacle names to a six-chapter shoot. You can adjust each setup before filming.</p>` +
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
          `<div class="row"><strong>${names[j.kind]}</strong><span class="${j.status === 'failed' ? 'warn' : 'badge'}">${j.status}</span></div>
    <p>${esc(j.name)}<span class="sub">${localTime(j.created)}</span></p><p class="hint">${esc(j.message)}</p>
    ${j.verified && j.kind === 'produce' && !j.applied && ['paused', 'failed'].includes(j.status) ? button('recover:' + j.id, 'Open ' + j.verified + ' verified takes as a new draft', 'folder', 'mini') : ''}
    <div class="row">${button('project:' + j.project, 'Open episode', null, 'mini')}
    ${
      j.status === 'running'
        ? button('pause:' + j.id, 'Pause', 'pause')
        : ['failed', 'paused'].includes(j.status)
          ? button('resume:' + j.id, 'Resume', 'play', 'btn', running() ? 'disabled' : '')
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
      button('export', 'Export locally', 'download', 'action wide', blocked || running() ? 'disabled' : ''),
  );
}
function status() {
  const j = running() || ui.state.jobs[0];
  $('jobCount').textContent = running() ? '1' : '';
  $('activity').textContent = !j
    ? 'Production history'
    : j.status === 'running'
      ? j.message + ' ↗'
      : names[j.kind] + ' · ' + j.status + ' ↗';
  $('activity').title = j?.message || '';
  if (modal === 'jobs') history();
}
function paintPanel(reset = false) {
  const prev = reset ? 0 : $('panel').scrollTop;
  $('tabs').innerHTML = Object.entries(tabs)
    .map(([tab, [symbol]]) => button('tab:' + tab, tab, symbol, '', ui.tab === tab ? 'aria-current="step"' : ''))
    .join('');
  $('panel').innerHTML = tabs[ui.tab][1](ui);
  $('panel').scrollTop = prev;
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
    paint();
  }
}
async function job(kind, extra = {}) {
  await flush();
  const { id } = await request('/jobs', { kind, project: ui.p.id, index: ui.index, ...extra });
  close();
  ui.state.jobs = await request('/jobs');
  status();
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
    if (['produce', 'export'].includes(j.kind)) episode();
    if (['shoot', 'record'].includes(j.kind)) watch(j.result);
    if (j.kind === 'edit') {
      ui.checked.clear();
      ui.cut = -1;
      tab('Edit');
      if (!master() && first()) previewClip(first());
    }
  }
  if (j.status !== 'running' && !modal) notify(j.message);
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
async function act(action) {
  const [op, arg] = action.split(':'),
    n = Number(arg);
  const p = ui.p,
    c = current(),
    k = c.clips[ui.cut];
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

$('panel').addEventListener('input', (e) => {
  const el = e.target,
    field = el.dataset.key;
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
  activate(read(key + 'active', ''));
  if (ui.state.warning) notify(ui.state.warning);
  setInterval(poll, 1800);
}
boot().catch((e) => {
  $('saved').textContent = 'Studio unavailable';
  error(e);
});
