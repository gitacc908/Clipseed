import { api, byId, notify, read, save, view } from './common.js';
import { activity, compositionViews } from './progress.js';
import { loadExports, showExport } from './player.js';
const key = 'clipseed.task.v1';
const routes = {
  writer: '/api/claude/write/',
  write: '/api/claude/write/',
  batch: '/api/batch/',
  languages: '/api/languages/',
  render: '/api/jobs/',
};
let task = read(key, null),
  launching = false,
  timer;
const active = () => task?.status === 'running';
const persist = () => {
  if (!task?.observed) save(key, task);
};
const generatedKey = 'clipseed.generated-scene.v1';
export const sceneKey = (p) => JSON.stringify([p.theme, p.text, p.fromTopic, p.animeCharacter]);
export const taskBusy = () => launching || active();
export function generatedScene(p) {
  const generated = read(generatedKey, null);
  if (generated?.key === sceneKey(p)) return generated;
  if (task?.scene && task.brief && briefSceneKey(task.brief) === sceneKey(p)) {
    return { ...task.scene, source: task.id };
  }
  return null;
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
function recordActivity(title) {
  task.history ??= [];
  if (task.history.at(-1) !== title) task.history = [...task.history.slice(-4), title];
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

function paint() {
  const busy = taskBusy();
  byId('make').disabled = busy;
  byId('newProject').disabled = busy;
  byId('make').querySelector('span').textContent = busy ? 'Making video…' : 'Make video';
  byId('renderStatus').textContent = task?.waiting ? 'Needs input' : launching
    ? 'Starting'
    : {
        running: 'In progress',
        done: 'Complete',
        error: 'Failed',
        cancelled: 'Stopped',
        interrupted: 'Interrupted',
        waiting: 'Needs input',
      }[task?.status] || 'Idle';
  byId('renderDetail').textContent =
    task?.detail || (launching ? 'Sending to Studio…' : 'Your next render will appear here.');
  byId('renderError').textContent = task?.error || '';
  byId('renderError').hidden = !task?.error;
  byId('progressTab').hidden = !busy && !task;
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
  byId('cancelTask').hidden = task?.observed || (!active() && !(launching && task?.voiceId));
  byId('watchResult').hidden = !task?.result;
  byId('jobLab').hidden = !task?.jobId;
  if (task?.jobId) byId('jobLab').href = '/motion-lab/?job=' + encodeURIComponent(task.jobId);
  document.dispatchEvent(new CustomEvent('clipseed:task', { detail: task }));
  byId('renderDot').className =
    'dot ' +
    (busy
      ? 'active-dot'
      : task?.status === 'done'
        ? 'completed-dot'
        : task?.error
          ? 'error-dot'
          : '');
}
async function complete(result, jobId) {
  const rows = await loadExports().catch(() => []);
  const row = rows.find(r => result ? r.url === result : jobId && r.jobId === jobId);
  if (!result && !row) {
    task.status = 'error';
    task.error = 'Studio finished without a published MP4.';
    persist();
    paint();
    return;
  }
  task.status = 'done';
  task.progress = 100;
  task.reading = '';
  recordActivity('Export ready');
  task.detail = 'The video is ready to play or download.';
  task.result = row || { name: decodeURIComponent(result.split('/').at(-1)), url: result, jobId };
  task.jobId = jobId || row?.jobId;
  task.error = '';
  persist();
  paint();
}
async function poll() {
  const id = task?.id;
  if (!id || !active()) return;
  try {
    const state = await api(routes[task.kind] + encodeURIComponent(id));
    if (task?.id !== id) return;
    if (task.kind !== 'render') task.jobId = state.jobId;
    if (task.kind === 'writer' && task.brief && state.code && state.text && state.status !== 'running') {
      task.scene = { text: state.text, code: state.code, plot: state.plot };
      save(generatedKey, { ...task.scene, key: briefSceneKey(task.brief), source: id });
    }
    task.detail = state.stage || 'Working…';
    task.error = '';
    task.waiting = Boolean(state.waiting && state.status === 'running');
    let result = state.final?.url,
      status = state.status;
    const childId = state.jobId;
    let job = task.kind === 'render' ? state : null;
    if (childId && (task.kind === 'writer' || (status === 'running' && !state.waiting && state.phase !== 'montage'))) {
      job = await api('/api/jobs/' + encodeURIComponent(childId)).catch(() => null);
      if (task?.id !== id) return;
    }
    const liveJob = ['running', 'queued'].includes(job?.status);
    const info = activity(state, job);
    if (status === 'running' || status === 'queued') recordActivity(info.title);
    task.progress = info.percent;
    task.reading = info.reading;
    task.artworkPreview = state.artworkPreview;
    task.previewLine = state.text?.split(/\n/).find(line => line.trim())?.slice(0, 220);
    task.previewTheme = state.theme || job?.theme;
    task.preview = liveJob ? job.previewUrl || job.screenshots?.at(-1) || '' : '';
    if (liveJob && job.stage) {
      task.detail = ['batch', 'languages'].includes(task.kind) && state.stage
        ? state.stage + ' · ' + job.stage : job.stage;
    }
    if (task.kind === 'writer') {
      result = job?.videoUrl;
    } else if (task.kind === 'render') {
      result = state.videoUrl;
      task.log = state.log?.join('\n') || '';
      if (status === 'queued') {
        status = 'running';
        task.detail = 'In the render queue';
      }
    } else if (task.kind === 'languages') {
      if (task.editedScene) task.log = state.log?.join('\n') || '';
      const edition = state.outputs?.find((o) => o.status === 'done' && o.videoUrl);
      result = edition?.videoUrl;
      if (status === 'done') task.jobId = edition?.jobId || task.jobId;
      if (status === 'error')
        task.error = state.outputs
          ?.filter((o) => o.error)
          .map((o) => o.label + ' — ' + o.error)
          .join('\n');
    }
    if (status === 'done' && task.kind === 'write') {
      task.status = 'done';
      recordActivity('Scene ready');
      persist();
      paint();
      return;
    }
    if (status === 'done') {
      await complete(result, task.jobId);
      return;
    }
    if (task.waiting) task.detail += ' · Open Full Studio to review the batch.';
    if (status !== 'running') {
      await loadExports().catch(() => {});
      task.status = status;
      task.error = task.error || state.error || '';
    }
    persist();
    paint();
  } catch (error) {
    if (task?.id !== id) return;
    if (error.status === 404) {
      let row;
      if (task.jobId && ['writer', 'render'].includes(task.kind))
        row = (await loadExports().catch(() => [])).find((r) => r.jobId === task.jobId);
      if (row) {
        await complete(row.url, row.jobId);
        return;
      }
      task.status = 'interrupted';
      task.error = 'Studio no longer has this task. Check Exports and Full Studio for saved work.';
    } else {
      task.detail = 'Reconnecting to Studio…';
      task.error = error.message;
    }
    persist();
    paint();
  }
  if (active()) timer = setTimeout(poll, 2000);
}
async function followPreparation(submission, recovering = false) {
  if (task !== submission || !launching) return;
  try {
    const voice = await api('/api/batch/voice-status?requestId=' + encodeURIComponent(submission.voiceRequestId));
    if (task !== submission || !launching) return;
    const matches = voice.requestId === submission.voiceRequestId;
    if (matches && voice.status === 'running') {
      recordActivity('Preparing narration');
      task.voiceId = voice.id;
      task.detail = voice.line || 'Preparing narration';
      task.error = '';
    } else if (recovering) {
      if (matches && voice.batchId) {
        Object.assign(task, { id: voice.batchId, status: 'running' });
        launching = false;
        persist();
        paint();
        poll();
        return;
      }
      if (matches || Date.now() - submission.submittedAt > 10000) {
        task.status = matches && ['error', 'cancelled'].includes(voice.status) ? voice.status : 'interrupted';
        task.detail = voice.error || 'Studio no longer has this task. Check Exports and Full Studio for saved work.';
        task.error = voice.error;
        launching = false;
      }
    }
  } catch (error) {
    if (task !== submission || !launching) return;
    task.detail = 'Reconnecting to Studio…';
  }
  persist();
  paint();
  if (launching) timer = setTimeout(() => followPreparation(submission, recovering), 2000);
}

export async function start(p, editedScene = false) {
  if (active() || launching) return;
  const original = task?.scene;
  if (original && task.brief && !read(generatedKey, null)) {
    save(generatedKey, { ...original, source: task.id, key: briefSceneKey(task.brief) });
  }
  launching = true;
  const kind = editedScene ? (p.outputLanguages.length ? 'languages' : 'render') : routeFor(p);
  task = {
    kind, editedScene, detail: 'Sending to Studio…',
    brief: {
      theme: p.theme,
      text: p.text,
      fromTopic: p.fromTopic,
      cast: p.animeCharacter,
      idea: p.idea,
      plot: p.plot,
    },
  };
  if (kind === 'batch') Object.assign(task, {
    status: 'submitting', voiceRequestId: crypto.randomUUID(), submittedAt: Date.now(),
  });
  recordActivity('Starting');
  persist();
  paint();
  view('render', !editedScene);
  if (kind === 'batch') {
    const submission = task;
    timer = setTimeout(() => followPreparation(submission), 1000);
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
          ? { ...p, script: p.text, voiceRequestId: task.voiceRequestId }
          : kind === 'languages'
            ? { ...p, languageSource: editedScene ? 'existing' : 'generate' }
            : p;
    const state = await api(url, body);
    task = {
      ...task,
      id: state.id,
      jobId: kind === 'render' ? state.id : undefined,
      status: 'running',
      detail: state.stage || 'Submitted to Studio.',
    };
    persist();
    poll();
  } catch (error) {
    const voice = task.voiceRequestId
      ? await api('/api/batch/voice-status?requestId=' + encodeURIComponent(task.voiceRequestId)).catch(() => null)
      : null;
    if (voice?.requestId === task.voiceRequestId && voice?.status === 'cancelled') {
      task = { ...task, status: 'cancelled', detail: 'Stopped', error: '' };
    } else {
      task = { ...task, status: 'error', detail: 'Studio could not start this video.', error: error.message };
    }
    persist();
  } finally {
    launching = false;
    paint();
  }
}
async function discoverProduction() {
  try {
    if (taskBusy() || document.hidden) return;
    const previous = task;
    const production = await api('/api/production/active');
    if (!production || taskBusy() || task !== previous || document.hidden) return;
    task = { ...production, observed: true, submittedAt: Date.now() };
    launching = task.status === 'submitting';
    view('render');
    paint();
    if (launching) followPreparation(task, true);
    else poll();
  } catch {
    // Studio can restart while this tab is open.
  } finally {
    setTimeout(discoverProduction, 2000);
  }
}

export function restoreTask() {
  discoverProduction();
  launching = task?.kind === 'batch' && task.status === 'submitting';
  paint();
  if (launching) {
    view('render');
    followPreparation(task, true);
  } else if (active()) {
    view('render');
    poll();
  }
}
export function resetTask() {
  clearTimeout(timer);
  task = null;
  save(generatedKey, null);
  persist();
  paint();
}
export const currentTask = () => task;
byId('watchResult').onclick = () => {
  if (task?.result) showExport(task.result);
};
byId('cancelTask').onclick = async () => {
  const preparing = launching && task?.voiceId;
  if (task?.observed || (!active() && !preparing)) return;
  byId('cancelTask').disabled = true;
  try {
    await api(
      preparing ? routes.writer + encodeURIComponent(task.voiceId) + '/cancel' : routes[task.kind] +
        encodeURIComponent(task.id) +
        (task.kind === 'batch' ? '/stop' : '/cancel'),
      {},
    );
  } catch (error) {
    notify(error.message);
  } finally {
    byId('cancelTask').disabled = false;
  }
};
