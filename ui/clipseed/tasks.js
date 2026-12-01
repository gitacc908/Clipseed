import { api, byId, notify, read, save, view } from './common.js';
import { loadExports, showExport } from './player.js';
const key = 'clipseed.task.v1';
const routes = {
  writer: '/api/claude/write/',
  batch: '/api/batch/',
  languages: '/api/languages/',
  render: '/api/jobs/',
};
let task = read(key, null),
  launching = false,
  timer;
const active = () => task?.status === 'running';
const persist = () => save(key, task);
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
function paint() {
  const busy = taskBusy();
  byId('make').disabled = busy;
  byId('newProject').disabled = busy;
  byId('make').querySelector('span').textContent = busy ? 'Making video…' : 'Make video';
  byId('renderStatus').textContent = launching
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
  const bar = byId('renderProgress');
  bar.hidden = !busy && task?.status !== 'done';
  if (Number.isFinite(task?.progress)) bar.value = task.progress;
  else bar.removeAttribute('value');
  const frame = byId('renderFrame');
  frame.hidden = !active() || !task?.preview;
  if (!frame.hidden && frame.getAttribute('src') !== task.preview) frame.src = task.preview;
  byId('cancelTask').hidden = !active();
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
  const row = rows.find((r) => r.url === result || (jobId && r.jobId === jobId));
  if (!result && !row) {
    task.status = 'error';
    task.error = 'Studio finished without a published MP4.';
    persist();
    paint();
    return;
  }
  task.status = 'done';
  task.progress = 100;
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
    task.jobId = state.jobId || task.jobId;
    if (task.kind === 'writer' && state.code && state.text && state.status !== 'running') {
      task.scene = { text: state.text, code: state.code, plot: state.plot };
      save(generatedKey, { ...task.scene, key: briefSceneKey(task.brief), source: id });
    }
    task.detail = state.stage || 'Working…';
    task.error = '';
    task.progress = state.progress ?? state.montagePct ?? state.jobPct ?? null;
    let result = state.final?.url,
      status = state.status;
    if (task.kind === 'writer' && task.jobId) {
      const job = await api('/api/jobs/' + encodeURIComponent(task.jobId)).catch(() => null);
      if (job) {
        task.preview = job.previewUrl || '';
        task.progress = job.progress;
        if (job.status === 'running') task.detail = job.stage || task.detail;
        result = job.videoUrl;
      }
    } else if (task.kind === 'render') {
      result = state.videoUrl;
      task.log = state.log?.join('\n') || '';
      task.preview = state.previewUrl || '';
      if (status === 'queued') {
        status = 'running';
        task.detail = 'In the render queue';
      }
    } else if (task.kind === 'languages') {
      if (task.editedScene) task.log = state.log?.join('\n') || '';
      const edition = state.outputs?.find((o) => o.status === 'done' && o.videoUrl);
      result = edition?.videoUrl;
      task.jobId = edition?.jobId || task.jobId;
      if (status === 'error')
        task.error = state.outputs
          ?.filter((o) => o.error)
          .map((o) => o.label + ' — ' + o.error)
          .join('\n');
    }
    if (status === 'done') {
      await complete(result, task.jobId);
      return;
    }
    if (status !== 'running') {
      task.status = status;
      task.error = task.error || state.error || '';
      if (state.waiting) task.detail += ' · Open Full Studio to review the batch.';
      await loadExports().catch(() => {});
    }
    persist();
    paint();
  } catch (error) {
    if (task?.id !== id) return;
    if (error.status === 404) {
      let row;
      if (task.jobId)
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
export async function start(p, editedScene = false) {
  if (active() || launching) return;
  const original = task?.scene;
  if (original && task.brief && !read(generatedKey, null)) {
    save(generatedKey, { ...original, source: task.id, key: briefSceneKey(task.brief) });
  }
  launching = true;
  task = editedScene ? { editedScene, detail: 'Sending to Studio…' } : null;
  persist();
  paint();
  if (!editedScene) view('render');
  const kind = editedScene ? (p.outputLanguages.length ? 'languages' : 'render') : routeFor(p);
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
          ? { ...p, script: p.text, voiceRequestId: crypto.randomUUID() }
          : kind === 'languages'
            ? { ...p, languageSource: editedScene ? 'existing' : 'generate' }
            : p;
    const state = await api(url, body);
    task = {
      id: state.id,
      kind,
      editedScene,
      jobId: kind === 'render' ? state.id : undefined,
      status: 'running',
      detail: state.stage || 'Submitted to Studio.',
      brief: {
        theme: p.theme,
        text: p.text,
        fromTopic: p.fromTopic,
        cast: p.animeCharacter,
        idea: p.idea,
        plot: p.plot,
      },
    };
    persist();
    poll();
  } catch (error) {
    task = { editedScene, status: 'error', detail: 'Studio could not start this video.', error: error.message };
    persist();
  } finally {
    launching = false;
    paint();
  }
}
export function restoreTask() {
  paint();
  if (active()) poll();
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
  if (!active()) return;
  byId('cancelTask').disabled = true;
  try {
    await api(
      routes[task.kind] +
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
