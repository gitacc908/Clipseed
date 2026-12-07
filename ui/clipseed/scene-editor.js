import { byId } from './common.js';
import { showExport } from './player.js';
import { generatedScene, sceneKey, start, studioFull, taskForScene } from './tasks.js';

export function sceneFor(draft, p) {
  const generated = generatedScene(p);
  const saved = draft.scene?.key === sceneKey(p) ? draft.scene : null;
  if (saved && (!generated || saved.source === generated.source)) return saved;
  return generated;
}

export function bindSceneEditor({ payload, getDraft, persist }) {
  const dialog = byId('sceneDialog');
  const code = byId('sceneCode');
  const narration = byId('sceneText');
  let key, scene, status, dirty;

  function paint() {
    // Other productions may run meanwhile: this dialog follows the render of its own scene.
    const task = taskForScene(key);
    const rendering = Boolean(task);
    const busy = rendering && (task.launching || task.status === 'running');
    const renderStatus = rendering ? task.error || task.detail : '';
    byId('sceneStatus').textContent = (busy && renderStatus) || status || renderStatus || '';
    const log = rendering && task.log;
    byId('sceneLogBox').hidden = !log;
    if (log && byId('sceneLog').textContent !== log) byId('sceneLog').textContent = log;
    if (rendering && task.status === 'error' && log) byId('sceneLogBox').open = true;
    byId('sceneWatch').hidden = !(rendering && task.result);
    byId('sceneRender').disabled = busy || studioFull() || !code.value.trim() || !narration.value.trim();
    byId('sceneSave').disabled = !dirty;
  }

  function saveScene() {
    getDraft().scene = {
      key, source: scene?.source, code: code.value, text: narration.value, plot: scene?.plot,
    };
    persist();
    dirty = false;
    status = 'Scene code saved.';
    byId('sceneOrigin').textContent = 'Saved to this draft';
    paint();
  }

  byId('openScene').onclick = () => {
    const p = payload();
    const next = sceneFor(getDraft(), p);
    const nextKey = sceneKey(p);
    if (key !== nextKey || !dirty || next?.source !== scene?.source) {
      scene = next;
      key = nextKey;
      code.value = scene?.code || '';
      narration.value = scene?.text ?? (p.fromTopic ? '' : p.text);
      dirty = false;
      dialog.querySelector('.scene-narration').open = !narration.value;
      byId('sceneLogBox').open = false;
    }
    byId('sceneContext').textContent = byId('projectName').textContent;
    byId('sceneOrigin').textContent = dirty ? 'Unsaved changes' :
      scene?.key === key && scene === getDraft().scene ? 'Saved to this draft' :
        scene?.code ? 'Generated scene' : 'New scene';
    status = !scene?.code && !dirty ? 'Paste scene code here, or use Make video to generate a scene.' : '';
    byId('cuesDialog').close();
    dialog.showModal();
    paint();
  };
  dialog.addEventListener('close', () => byId('cueEdit').focus({ preventScroll: true }));
  const changed = () => {
    dirty = true;
    status = '';
    byId('sceneOrigin').textContent = 'Unsaved changes';
    paint();
  };
  code.addEventListener('input', changed);
  narration.addEventListener('input', changed);
  byId('sceneSave').onclick = saveScene;
  dialog.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (dirty) saveScene();
    }
  });
  byId('sceneRender').onclick = () => {
    if (dirty) saveScene();
    status = '';
    const p = payload();
    start({ ...p, text: narration.value, code: code.value, fromTopic: false }, key);
  };
  byId('sceneWatch').onclick = () => {
    const result = taskForScene(key)?.result;
    if (result) {
      dialog.close();
      showExport(result);
    }
  };
  document.addEventListener('clipseed:task', () => {
    if (dialog.open) paint();
  });
}
