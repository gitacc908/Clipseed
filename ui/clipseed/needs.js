// "This style needs setup": what the chosen style uses on this machine (server/requirements.js) and what is missing,
// e.g. Wan 2.2 for GainScan Variation 0 when the MuAPI key is absent or local ComfyUI is not running.
// Shown when a style is picked, and before a render starts (with "Make anyway" for a check that is wrong).
import { api, byId } from './common.js';

let pending = null;
const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : '');

function paint(result, blocking) {
  const n = result.missing.length;
  byId('needsHeading').textContent = `${result.label} needs setup`;
  byId('needsIntro').textContent =
    `${result.label} uses these on this machine. ${n === 1 ? 'One of them is' : `${n} of them are`} not ready, so a video in this style cannot be made yet.`;
  byId('needsList').replaceChildren(
    ...result.missing.map((need) => {
      const item = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = need.label;
      const role = document.createElement('div');
      role.textContent = sentence(need.role);
      item.append(name, role);
      for (const [cls, text] of [['needs-problem', need.problem], ['needs-fix', need.fix && 'Fix: ' + need.fix]]) {
        if (!text) continue;
        const line = document.createElement('div');
        line.className = cls;
        line.textContent = text;
        item.append(line);
      }
      return item;
    }),
  );
  byId('needsAnyway').hidden = !blocking;
}

const settle = (value) => {
  const resolve = pending;
  pending = null;
  resolve?.(value);
};

/**
 * Check the style's requirements. Returns true when everything is ready (or the check itself failed, so a broken check
 * never blocks work). A blocking check waits for the dialog: true for "Make anyway" or a passing re-check.
 */
export async function checkStyleNeeds(theme, voiceMode, { blocking = false, fresh = false } = {}) {
  let result;
  try {
    const query = new URLSearchParams({ theme, voiceMode: voiceMode || 'chatterbox', ...(fresh ? { fresh: '1' } : {}) });
    result = await api('/api/requirements?' + query);
  } catch {
    return true;
  }
  const dialog = byId('needsDialog');
  if (result.ok) {
    // A render waiting on this dialog goes ahead once everything is ready.
    settle(true);
    if (dialog.open) dialog.close();
    return true;
  }
  paint(result, blocking || !!pending);
  if (!dialog.open) dialog.showModal();
  if (!blocking) return false;
  settle(false);
  return new Promise((resolve) => (pending = resolve));
}

export function bindNeedsDialog(current) {
  const dialog = byId('needsDialog');
  dialog.addEventListener('close', () => settle(false));
  byId('needsAnyway').onclick = () => {
    settle(true);
    dialog.close();
  };
  byId('needsRecheck').onclick = async () => {
    const button = byId('needsRecheck');
    button.disabled = true;
    try {
      const { theme, voiceMode } = current();
      await checkStyleNeeds(theme, voiceMode, { fresh: true });
    } finally {
      button.disabled = false;
    }
  };
}
