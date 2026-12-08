import { api, byId, notify, read, save, view } from './common.js';
import { activity, compositionViews } from './progress.js';
import { loadExports, showExport } from './player.js';
// Studio runs several productions at once (server: MAX_PARALLEL_TASKS); renders still take turns in the render queue.
// This window follows every production it started or found running. The progress panel shows the focused one;
// the list under it switches focus, stops a production or clears a finished one.
const legacyKey = 'clipseed.task.v1';
const key = 'clipseed.tasks.v2';
const routes = {
  writer: '/api/claude/write/',
  write: '/api/claude/write/',
  batch: '/api/batch/',
  languages: '/api/languages/',
  render: '/api/jobs/',
};
const KEEP_FINISHED = 6;
const transient = ['launching', 'timer'];
let tasks = [],
  task = null, // the focused production
  limit = 3,
  starting = false; // a Make click is being sent: stops a double click from starting two videos
let uid = 0;
const localId = () => Date.now().toString(36) + '-' + ++uid;
const isBusy = (t) => Boolean(t && (t.launching || t.status === 'running'));
const busyTasks = () => tasks.filter(isBusy);
(function restore() {
  const saved = read(key, null);
  if (saved && Array.isArray(saved.tasks)) {
    tasks = saved.tasks.filter((t) => t && typeof t === 'object');
    task = tasks.find((t) => t.localId === saved.focus) || null;
  } else {
    const legacy = read(legacyKey, null);
    if (legacy && typeof legacy === 'object') {
      legacy.localId = localId();
      tasks = [legacy];
      task = legacy;
    }
    save(legacyKey, null);
  }
  for (const t of tasks) t.localId ??= localId();
})();
const persist = () => {
  save(key, {
    focus: task?.localId,
    tasks: tasks.filter((t) => !t.observed).map((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !transient.includes(k)))),
  });
};
const tracked = (t) => tasks.includes(t);
/** Keep every running production and the few most recent finished ones. */
function prune() {
  const finished = tasks.filter((t) => !isBusy(t) && t !== task);
  const drop = new Set(finished.slice(0, Math.max(0, finished.length - KEEP_FINISHED)));
  if (drop.size) tasks = tasks.filter((t) => !drop.has(t));
}
const generatedKey = 'clipseed.generated-scene.v1';
export const sceneKey = (p) => JSON.stringify([p.theme, p.text, p.fromTopic, p.animeCharacter]);
/** The focused production is still being sent or made. */
export const taskBusy = () => isBusy(task);
/** Studio cannot take another production from this window right now. */
export const studioFull = () => starting || busyTasks().length >= limit;
export function generatedScene(p) {
  const generated = read(generatedKey, null);
  if (generated?.key === sceneKey(p)) return generated;
  const owner = [...tasks].reverse().find((t) => t.scene && t.brief && briefSceneKey(t.brief) === sceneKey(p));
  return owner ? { ...owner.scene, source: owner.id } : null;
}
const briefSceneKey = (brief) => sceneKey({ ...brief, animeCharacter: brief.cast });
const hasSections = (text) =>
  /^TITLE:/m.test(text) ||
  text.split(/\n\s*\n/).some((p) => {
    const s = p.trim();
    return (
      s.length > 0 &&
      s.length <= 80 &&
      !s.includes('\n') &&
      /\p{Lu}/u.test(s) &&
      s === s.toUpperCase()
    );
  });
export function routeFor(p) {
  if (p.outputLanguages.length) return 'languages';
  if (
    !p.fromTopic &&
    p.theme !== 'secondlook' &&
    (Math.round(p.text.length / 14) > 150 || hasSections(p.text))
  )
    return 'batch';
  return 'writer';
}
function recordActivity(t, title) {
  t.history ??= [];
  if (t.history.at(-1) !== title) t.history = [...t.history.slice(-4), title];
}

const unavailableImages = new Set();
let previewOwner;
function paintComposition(busy) {
  const figure = byId('compositionPreview');
  const frame = byId('renderFrame');
  figure.hidden = !busy;
  if (!busy) {
    frame.onload = frame.onerror = null;
    frame.hidden = true;
    frame.removeAttribute('src');
    return;
  }
  if (previewOwner !== task) {
    previewOwner = task;
    unavailableImages.clear();
  }
  const view = compositionViews(task).find(v => !v.url || !unavailableImages.has(v.url));
  byId('compositionKind').textContent = view.label;
  byId('compositionShot').textContent = view.shot ? 'Scene ' + view.shot + ' / ' + view.total : '';
  byId('compositionLine').textContent = (view.line || '').split(/\n/).find(line => line.trim()) || '';
  frame.hidden = !view.url;
  const cell = frame.parentElement;
  const strip = view.frames > 1 && view.size?.[0] > 0 && view.size?.[1] > 0;
  cell.classList.toggle('strip', Boolean(strip));
  if (!view.url) {
    frame.removeAttribute('src');
    return;
  }
  if (frame.getAttribute('src') === view.url) return;
  frame.getAnimations().forEach(animation => animation.cancel());
  if (strip) {
    cell.style.setProperty('--cels', view.frames);
    cell.style.setProperty('--cel-ratio', view.size[0] / view.size[1]);
  }
  frame.onload = () => {
    if (strip && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (100 / view.frames - 100) + '%)' }],
        { duration: 1600, easing: 'steps(' + (view.frames - 1) + ', end)', fill: 'forwards' });
    }
  };
  frame.onerror = () => {
    if (!taskBusy() || frame.getAttribute('src') !== view.url) return;
    unavailableImages.add(view.url);
    paintComposition(taskBusy());
  };
  frame.src = view.url;
}

/** The frame review's objections travel with a finished video: it is published, and marked for a look. */
const flagged = (t) => t?.status === 'done' && t.review?.status === 'flagged';
const unreviewed = (t) => t?.status === 'done' && t.review?.status === 'unreviewed';
const statusLabel = (t) => t?.waiting ? 'Needs input' : t?.launching
  ? 'Starting'
  : flagged(t) ? 'Complete · flagged' : {
      running: 'In progress',
      done: 'Complete',
      error: 'Failed',
      cancelled: 'Stopped',
      interrupted: 'Interrupted',
      waiting: 'Needs input',
    }[t?.status] || 'Idle';
const dotClass = (t) => 'dot ' + (isBusy(t) ? 'active-dot' : flagged(t) ? 'flagged-dot' : t?.status === 'done' ? 'completed-dot' : t?.error ? 'error-dot' : '');
const canStop = (t) => !t.observed && (t.status === 'running' || Boolean(t.launching && t.voiceId));
const taskName = (t) => {
  const text = (t.brief?.text || t.previewContext?.text || t.previewLine || '').trim().split(/\n/)[0];
  return text ? (text.length > 64 ? text.slice(0, 63) + '…' : text) : 'Video ' + (tasks.indexOf(t) + 1);
};

function paintList() {
  const list = byId('productionList');
  list.hidden = tasks.length < 2;
  const running = busyTasks().length;
  byId('productionCount').textContent = running
    ? running + ' running' + (running >= limit ? ' · Studio is full' : '')
    : tasks.length + ' recent';
  const rows = byId('productionRows');
  const signature = JSON.stringify(tasks.map((t) => [t.localId, t === task, taskName(t), statusLabel(t), t.history?.at(-1), t.progress, canStop(t), isBusy(t), t.status, t.error, t.review?.status]));
  if (rows.dataset.signature === signature) return;
  rows.dataset.signature = signature;
  rows.replaceChildren(...[...tasks].reverse().map((t) => {
    const li = document.createElement('li');
    li.className = 'production' + (t === task ? ' focused' : '');
    const open = document.createElement('button');
    open.className = 'production-open';
    open.setAttribute('aria-current', String(t === task));
    const dot = document.createElement('i');
    dot.className = dotClass(t);
    const name = document.createElement('strong');
    name.textContent = taskName(t);
    name.dir = 'auto';
    const stage = document.createElement('small');
    const percent = isBusy(t) && Number.isFinite(t.progress) ? ' · ' + Math.round(t.progress) + '%' : '';
    stage.textContent = (flagged(t) ? 'Export ready · flagged' : t.result ? 'Export ready' : isBusy(t) ? t.history?.at(-1) || statusLabel(t) : statusLabel(t)) + percent;
    open.append(dot, name, stage);
    open.onclick = () => focus(t);
    li.append(open);
    if (canStop(t)) {
      const stop = document.createElement('button');
      stop.className = 'btn production-stop';
      stop.textContent = 'Stop';
      stop.setAttribute('aria-label', 'Stop ' + taskName(t));
      stop.onclick = () => stopTask(t, stop);
      li.append(stop);
    } else if (!isBusy(t)) {
      const clear = document.createElement('button');
      clear.className = 'production-clear';
      clear.textContent = '×';
      clear.setAttribute('aria-label', 'Remove ' + taskName(t) + ' from the list');
      clear.onclick = () => dismiss(t);
      li.append(clear);
    }
    return li;
  }));
}

function paint() {
  const busy = taskBusy();
  const anyBusy = busyTasks().length > 0;
  const full = studioFull();
  byId('make').disabled = full;
  byId('make').querySelector('span').textContent = starting
    ? 'Sending…'
    : full ? 'Studio is busy' : anyBusy ? 'Make another video' : 'Make video';
  byId('make').title = full && !starting
    ? 'Studio is already making ' + busyTasks().length + ' videos. Wait for one to finish or stop one.'
    : '';
  byId('renderStatus').textContent = statusLabel(task);
  byId('renderDetail').textContent =
    task?.detail || (task?.launching ? 'Sending to Studio…' : 'Your next render will appear here.');
  byId('renderError').textContent = task?.error || '';
  byId('renderError').hidden = !task?.error;
  paintFlag();
  byId('progressTab').hidden = !tasks.length;
  const history = task?.history || [];
  const title = task?.result ? 'Export ready' : history.at(-1) || 'Render status';
  const heading = byId('activityTitle');
  if (heading.dataset.title !== title) {
    heading.dataset.title = title;
    heading.textContent = title;
  }
  const recent = byId('activityHistory');
  recent.hidden = history.length < 2;
  if (recent.dataset.history !== JSON.stringify(history)) {
    recent.dataset.history = JSON.stringify(history);
    recent.replaceChildren(...history.map(label => {
      const li = document.createElement('li');
      li.textContent = label;
      return li;
    }));
  }
  const reading = byId('renderReading');
  reading.textContent = task?.reading || '';
  reading.hidden = !reading.textContent;
  const bar = byId('renderProgress');
  bar.hidden = !busy && !task?.result;
  if (Number.isFinite(task?.progress)) bar.value = task.progress;
  else bar.removeAttribute('value');
  paintComposition(busy);
  byId('cancelTask').hidden = !task || !canStop(task);
  byId('watchResult').hidden = !task?.result;
  byId('jobLab').hidden = !task?.jobId;
  // The review's evidence frames, kept with the render's job.
  byId('reviewEvidence').hidden = !(task?.jobId && (flagged(task) || unreviewed(task) || task?.review?.notes?.length));
  if (task?.jobId) byId('reviewEvidence').href = '/motion-lab/?review=' + encodeURIComponent(task.jobId);
  if (task?.jobId) byId('jobLab').href = '/motion-lab/?job=' + encodeURIComponent(task.jobId);
  paintList();
  document.dispatchEvent(new CustomEvent('clipseed:task', { detail: task }));
  // The tray dot shows the whole studio: amber while anything runs, otherwise the focused result.
  byId('renderDot').className = anyBusy ? 'dot active-dot' : dotClass(task);
}
function paintFlag() {
  const box = byId('renderFlag'), review = task?.status === 'done' ? task.review : null;
  const rows = review?.status === 'flagged' ? review.issues || [] : review?.notes || [];
  box.hidden = !review || (review.status === 'verified' && !rows.length);
  if (box.hidden) return;
  box.className = review.status === 'verified' ? 'review-notes' : 'review-flag';
  byId('renderFlagTitle').textContent = review.status === 'flagged'
    ? 'The frame review flagged this video. It is saved; check it before posting.'
    : review.status === 'unreviewed' ? 'The frame review could not run. The video is saved unchecked.'
    : 'The frame review passed, with points it could not confirm:';
  const lines = rows.length ? rows.map((row) => (row.passage ? 'Passage ' + row.passage + ': ' : row.view ? row.view + ': ' : '') + row.reason)
    : review.reason ? [review.reason] : [];
  byId('renderFlagList').replaceChildren(...lines.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    li.dir = 'auto';
    return li;
  }));
}
function update(t) {
  if (!tracked(t)) return;
  persist();
  paint();
}
function focus(t) {
  if (!tracked(t)) return;
  task = t;
  persist();
  paint();
  view('render');
}
function dismiss(t) {
  if (isBusy(t)) return;
  clearTimeout(t.timer);
  tasks = tasks.filter((x) => x !== t);
  if (task === t) task = busyTasks().at(-1) || tasks.at(-1) || null;
  persist();
  paint();
}
async function complete(t, result, jobId, review) {
  const rows = await loadExports().catch(() => []);
  if (!tracked(t)) return;
  const row = rows.find(r => result ? r.url === result : jobId && r.jobId === jobId);
  if (!result && !row) {
    t.status = 'error';
    t.error = 'Studio finished without a published MP4.';
    update(t);
    return;
  }
  t.status = 'done';
  t.progress = 100;
  t.reading = '';
  recordActivity(t, 'Export ready');
  t.review = review?.status ? { status: review.status, reason: review.reason, issues: review.issues, notes: review.notes } : undefined;
  t.detail = flagged(t) ? 'The video is saved. The frame review flagged it: check it before posting.' : 'The video is ready to play or download.';
  t.result = row || { name: decodeURIComponent(result.split('/').at(-1)), url: result, jobId };
  t.jobId = jobId || row?.jobId;
  t.error = '';
  update(t);
}
async function poll(t) {
  const id = t?.id;
  if (!id || t.status !== 'running' || !tracked(t)) return;
  clearTimeout(t.timer);
  const current = () => tracked(t) && t.id === id;
  try {
    const state = await api(routes[t.kind] + encodeURIComponent(id));
    if (!current()) return;
    if (t.kind !== 'render') t.jobId = state.jobId;
    if (t.kind === 'writer' && t.brief && state.code && state.text && state.status !== 'running') {
      t.scene = { text: state.text, code: state.code, plot: state.plot };
      save(generatedKey, { ...t.scene, key: briefSceneKey(t.brief), source: id });
    }
    t.detail = state.stage || 'Working…';
    t.error = '';
    t.waiting = Boolean(state.waiting && state.status === 'running');
    let result = state.final?.url,
      status = state.status;
    const childId = state.jobId;
    let job = t.kind === 'render' ? state : null;
    if (childId && (t.kind === 'writer' || (status === 'running' && !state.waiting && state.phase !== 'montage'))) {
      job = await api('/api/jobs/' + encodeURIComponent(childId)).catch(() => null);
      if (!current()) return;
    }
    const liveJob = ['running', 'queued'].includes(job?.status);
    const info = activity(state, job);
    if (status === 'running' || status === 'queued') recordActivity(t, info.title);
    t.progress = info.percent;
    t.reading = info.reading;
    t.artworkPreview = state.artworkPreview;
    t.previewLine = state.text?.split(/\n/).find(line => line.trim())?.slice(0, 220);
    t.previewTheme = state.theme || job?.theme;
    t.preview = liveJob ? job.previewUrl || job.screenshots?.at(-1) || '' : '';
    if (liveJob && job.stage) {
      t.detail = ['batch', 'languages'].includes(t.kind) && state.stage
        ? state.stage + ' · ' + job.stage : job.stage;
    }
    // Another production is rendering: say where this one waits in the render queue.
    if (job?.status === 'queued' && job.queuePos > 0)
      t.detail = 'Waiting for the renderer · ' + (job.queuePos === 1 ? 'next in line' : 'position ' + job.queuePos);
    if (t.kind === 'writer') {
      result = job?.videoUrl;
    } else if (t.kind === 'render') {
      result = state.videoUrl;
      t.log = state.log?.join('\n') || '';
      if (status === 'queued') status = 'running';
    } else if (t.kind === 'languages') {
      if (t.editedScene) t.log = state.log?.join('\n') || '';
      const edition = state.outputs?.find((o) => o.status === 'done' && o.videoUrl);
      result = edition?.videoUrl;
      if (status === 'done') t.jobId = edition?.jobId || t.jobId;
      if (status === 'error')
        t.error = state.outputs
          ?.filter((o) => o.error)
          .map((o) => o.label + ' — ' + o.error)
          .join('\n');
    }
    if (status === 'done' && t.kind === 'write') {
      t.status = 'done';
      recordActivity(t, 'Scene ready');
      update(t);
      return;
    }
    if (status === 'done') {
      await complete(t, result, t.jobId, state.review ?? job?.review);
      return;
    }
    if (t.waiting) t.detail += ' · Open Full Studio to review the batch.';
    if (status !== 'running') {
      await loadExports().catch(() => {});
      if (!current()) return;
      t.status = status;
      t.error = t.error || state.error || '';
    }
    update(t);
  } catch (error) {
    if (!current()) return;
    if (error.status === 404) {
      let row;
      if (t.jobId && ['writer', 'render'].includes(t.kind))
        row = (await loadExports().catch(() => [])).find((r) => r.jobId === t.jobId);
      if (!current()) return;
      if (row) {
        await complete(t, row.url, row.jobId);
        return;
      }
      t.status = 'interrupted';
      t.error = 'Studio no longer has this task. Check Exports and Full Studio for saved work.';
    } else {
      t.detail = 'Reconnecting to Studio…';
      t.error = error.message;
    }
    update(t);
  }
  if (current() && t.status === 'running') t.timer = setTimeout(() => poll(t), 2000);
}
async function followPreparation(submission, recovering = false) {
  if (!tracked(submission) || !submission.launching) return;
  clearTimeout(submission.timer);
  try {
    const voice = await api('/api/batch/voice-status?requestId=' + encodeURIComponent(submission.voiceRequestId));
    if (!tracked(submission) || !submission.launching) return;
    const matches = voice.requestId === submission.voiceRequestId;
    if (matches && voice.status === 'running') {
      recordActivity(submission, 'Preparing narration');
      submission.voiceId = voice.id;
      submission.detail = voice.line || 'Preparing narration';
      submission.error = '';
    } else if (recovering) {
      if (matches && voice.batchId) {
        Object.assign(submission, { id: voice.batchId, status: 'running', launching: false });
        update(submission);
        poll(submission);
        return;
      }
      if (matches || Date.now() - submission.submittedAt > 10000) {
        submission.status = matches && ['error', 'cancelled'].includes(voice.status) ? voice.status : 'interrupted';
        submission.detail = voice.error || 'Studio no longer has this task. Check Exports and Full Studio for saved work.';
        submission.error = voice.error;
        submission.launching = false;
      }
    }
  } catch {
    if (!tracked(submission) || !submission.launching) return;
    submission.detail = 'Reconnecting to Studio…';
  }
  update(submission);
  if (submission.launching) submission.timer = setTimeout(() => followPreparation(submission, recovering), 2000);
}

export async function start(p, editedScene = false) {
  if (studioFull()) return;
  starting = true;
  // Keep the last generated scene for the next draft even after its production leaves the list.
  if (task?.scene && task.brief && !read(generatedKey, null)) {
    save(generatedKey, { ...task.scene, source: task.id, key: briefSceneKey(task.brief) });
  }
  const kind = editedScene ? (p.outputLanguages.length ? 'languages' : 'render') : routeFor(p);
  const t = {
    localId: localId(), kind, editedScene, detail: 'Sending to Studio…', launching: true,
    brief: {
      theme: p.theme,
      text: p.text,
      fromTopic: p.fromTopic,
      cast: p.animeCharacter,
      idea: p.idea,
      plot: p.plot,
    },
  };
  if (kind === 'batch') Object.assign(t, {
    status: 'submitting', voiceRequestId: crypto.randomUUID(), submittedAt: Date.now(),
  });
  recordActivity(t, 'Starting');
  tasks.push(t);
  task = t;
  prune();
  persist();
  paint();
  view('render', !editedScene);
  if (kind === 'batch') {
    t.timer = setTimeout(() => followPreparation(t), 1000);
    // Preparing a long script's narration keeps this request open for minutes: let the next video start meanwhile.
    setTimeout(() => {
      starting = false;
      paint();
    }, 1500);
  }
  try {
    const url = {
      writer: '/api/claude/auto',
      batch: '/api/batch',
      languages: '/api/languages',
      render: '/api/render',
    }[kind];
    const body =
      kind === 'writer'
        ? { ...p, write: true }
        : kind === 'batch'
          ? { ...p, script: p.text, voiceRequestId: t.voiceRequestId }
          : kind === 'languages'
            ? { ...p, languageSource: editedScene ? 'existing' : 'generate' }
            : p;
    const state = await api(url, body);
    clearTimeout(t.timer);
    Object.assign(t, {
      id: state.id,
      jobId: kind === 'render' ? state.id : undefined,
      status: 'running',
      launching: false,
      detail: state.stage || 'Submitted to Studio.',
    });
    persist();
    poll(t);
  } catch (error) {
    clearTimeout(t.timer);
    const voice = t.voiceRequestId
      ? await api('/api/batch/voice-status?requestId=' + encodeURIComponent(t.voiceRequestId)).catch(() => null)
      : null;
    if (voice?.requestId === t.voiceRequestId && voice?.status === 'cancelled') {
      Object.assign(t, { status: 'cancelled', detail: 'Stopped', error: '' });
    } else {
      Object.assign(t, { status: 'error', detail: 'Studio could not start this video.', error: error.message });
    }
    t.launching = false;
    persist();
  } finally {
    starting = false;
    paint();
  }
}
/** The same production as one this window already follows. */
const sameProduction = (t, p) =>
  (p.id && t.id === p.id) || (p.voiceRequestId && t.voiceRequestId === p.voiceRequestId) || (p.jobId && t.kind === 'render' && t.id === p.jobId);
async function discoverProductions() {
  try {
    if (document.hidden) return;
    const { productions = [], limit: max } = await api('/api/productions');
    if (Number.isFinite(max) && max > 0) limit = max;
    let found = null;
    for (const production of productions) {
      if (tasks.some((t) => sameProduction(t, production))) continue;
      const t = { ...production, localId: localId(), observed: true, submittedAt: Date.now() };
      t.launching = t.status === 'submitting';
      tasks.push(t);
      found ??= t;
      if (t.launching) followPreparation(t, true);
      else poll(t);
    }
    // A production started elsewhere (another window, an agent) takes the panel only when nothing here is running.
    if (found && !taskBusy()) {
      task = found;
      view('render');
    }
    paint();
  } catch {
    // Studio can restart while this tab is open.
  } finally {
    setTimeout(discoverProductions, 2000);
  }
}

export function restoreTask() {
  for (const t of tasks) {
    t.launching = t.kind === 'batch' && t.status === 'submitting';
    if (t.launching) followPreparation(t, true);
    else if (t.status === 'running') poll(t);
  }
  discoverProductions();
  paint();
  if (taskBusy()) view('render');
}
/** A new project: running productions keep going in the list; finished ones and the focus are cleared. */
export function resetTask() {
  for (const t of tasks) if (!isBusy(t)) clearTimeout(t.timer);
  tasks = tasks.filter(isBusy);
  task = null;
  save(generatedKey, null);
  persist();
  paint();
}
export const currentTask = () => task;
/** The latest production that renders this edited scene. */
export const taskForScene = (sceneId) => [...tasks].reverse().find((t) => t.editedScene === sceneId) || null;
async function stopTask(t, button) {
  if (!canStop(t)) return;
  const preparing = t.launching && t.voiceId;
  button.disabled = true;
  try {
    await api(
      preparing ? routes.writer + encodeURIComponent(t.voiceId) + '/cancel' : routes[t.kind] +
        encodeURIComponent(t.id) +
        (t.kind === 'batch' ? '/stop' : '/cancel'),
      {},
    );
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
  }
}
byId('watchResult').onclick = () => {
  if (task?.result) showExport(task.result);
};
byId('cancelTask').onclick = () => {
  if (task) stopTask(task, byId('cancelTask'));
};
