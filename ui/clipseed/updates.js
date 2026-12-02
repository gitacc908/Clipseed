import { api, byId } from './common.js';

const dialog = byId('updatesDialog');
const check = byId('checkUpdate'), install = byId('installUpdate'), message = byId('updateMessage');
let info, monitoring = false;

async function refresh() {
  if (monitoring) return;
  check.disabled = true;
  install.hidden = true;
  message.textContent = 'Checking for updates…';
  try {
    info = await api('/api/version?check=1');
    byId('updateVersion').textContent = 'Clipseed ' + info.current;
    const notes = byId('updateNotes');
    notes.replaceChildren(...(info.notes || []).map(text => {
      const li = document.createElement('li'); li.textContent = text; return li;
    }));
    notes.hidden = !info.available || !notes.childElementCount;
    if (info.installation && !info.recoveryRequired || info.state?.stage && !info.state.error) {
      monitor(info.last?.at);
      return;
    }
    message.textContent = info.reason || (info.recoveryRequired ? 'An interrupted installation needs recovery.'
      : info.error || (info.noRelease ? 'No release has been published yet.'
      : info.available ? 'Available on GitHub: ' + info.latest : 'You have the latest version.'));
    if (info.last?.ok === false && !info.recoveryRequired)
      message.textContent += ' ' + (info.last.notes || []).join(' ');
    install.hidden = !info.available || info.disabled || info.dev;
    install.textContent = info.recoveryRequired ? 'Restore previous version' : 'Install and restart';
    install.disabled = false;
  } catch (e) { message.textContent = e.message; }
  finally { check.disabled = monitoring; }
}

async function monitor(previous) {
  monitoring = true;
  check.disabled = true;
  install.hidden = true;
  while (monitoring) {
    try {
      const status = await api('/api/update/status');
      if (status.error) {
        message.textContent = status.error;
        break;
      }
      if (status.installation?.recoveryRequired) {
        monitoring = false;
        await refresh();
        return;
      }
      if (!status.installation && status.last?.at && status.last.at !== previous) {
        if (status.last.ok) { location.reload(); return; }
        monitoring = false;
        await refresh();
        return;
      }
      message.textContent = status.stage || 'Installing and checking Clipseed…';
      if (status.progress) message.textContent += ' ' + status.progress + '%';
    } catch { message.textContent = 'Waiting for Clipseed to restart…'; }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  monitoring = false;
  check.disabled = false;
}

byId('openUpdates').onclick = () => {
  dialog.showModal();
  if (!monitoring) refresh();
};
check.onclick = refresh;
install.onclick = async () => {
  install.disabled = check.disabled = true;
  try {
    await api(info.recoveryRequired ? '/api/update/recover' : '/api/update', { version: info.latest });
    await monitor(info.last?.at);
  } catch (e) {
    message.textContent = e.message;
    install.disabled = check.disabled = false;
  }
};
