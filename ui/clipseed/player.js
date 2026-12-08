import { api, byId, clock, icon, notify, styleNames, view } from './common.js';
const video = byId('player');
const previewKey = 'clipseed.preview.v1';
let selected,
  style,
  resumeAt,
  history = [];
const friendly = (row) => row.name.replace(/\.mp4$/i, '').replace(/_/g, ' ');
function syncLatestCut() {
  const last = history[0];
  byId('cutReady').hidden = !selected || last?.url !== selected.url;
  if (last) {
    byId('lastCut').textContent = friendly(last);
    byId('lastDownload').href = last.url;
  }
}
function playback() {
  const duration = video.duration;
  byId('timecode').textContent =
    clock(video.currentTime) + ' / ' + (Number.isFinite(duration) ? clock(duration) : '–:––');
  byId('scrub').value = duration ? Math.round((1000 * video.currentTime) / duration) : 0;
  byId('play').replaceChildren(icon(video.paused ? 'play' : 'pause'));
  byId('play').setAttribute('aria-label', video.paused ? 'Play video' : 'Pause video');
  byId('mute').replaceChildren(icon(video.muted ? 'muted' : 'volume'));
  byId('mute').setAttribute('aria-label', video.muted ? 'Unmute video' : 'Mute video');
}
function setVideo(url, poster, label, time = 0) {
  resumeAt = time;
  video.pause();
  if (poster) video.poster = poster;
  else video.removeAttribute('poster');
  video.src = url;
  video.load();
  byId('previewLabel').textContent = label;
  byId('previewKind').textContent = selected ? 'Rendered video' : 'Style preview';
  byId('mediaKind').textContent = selected ? 'Final' : 'Preview';
  byId('mediaSize').hidden = true;
  byId('previewRatio').textContent = '';
  syncLatestCut();
  byId('monitor').style.setProperty('--video-ratio', 9 / 16);
  byId('playerLab').hidden = !selected?.jobId;
  if (selected?.jobId)
    byId('playerLab').href = '/motion-lab/?job=' + encodeURIComponent(selected.jobId);
  byId('movieDownload').hidden = !selected;
  if (selected) byId('movieDownload').href = selected.url;
  playback();
}
function rememberPreview() {
  try {
    if (selected) {
      sessionStorage.setItem(previewKey, JSON.stringify({
        style, row: selected, time: video.currentTime, muted: video.muted,
      }));
    } else sessionStorage.removeItem(previewKey);
  } catch {
    // Preview playback still works if session storage is unavailable.
  }
}
function savedPreview() {
  try {
    return JSON.parse(sessionStorage.getItem(previewKey));
  } catch {
    return null;
  }
}
export function stylePreview(next, force = false) {
  if (next === style && !force) return;
  const previous = !style && !force && savedPreview();
  style = next;
  if (previous?.style === next && previous.row?.url) {
    selected = previous.row;
    video.muted = previous.muted;
    setVideo(selected.url, '', friendly(selected) + ' · Export', previous.time);
    return;
  }
  selected = null;
  rememberPreview();
  setVideo(
    '/examples/' + style + '.mp4',
    '/examples/' + style + '.jpg',
    styleNames[style],
    0.1, // Display the sample's opening frame as soon as its metadata is available.
  );
}
export function showExport(row) {
  selected = row;
  setVideo(row.url, '', friendly(row) + ' · Export');
  rememberPreview();
  view('preview');
}
window.addEventListener('pagehide', rememberPreview);
video.addEventListener('seeked', rememberPreview);
video.addEventListener('error', () => {
  if (selected) {
    stylePreview(style, true);
    notify('This export is no longer available.');
  }
});
function exportCard(row) {
  const el = document.createElement('article');
  el.className = 'export-card';
  const button = document.createElement('button');
  button.type = 'button';
  button.title = 'Play ' + row.name;
  const img = document.createElement('img');
  img.alt = '';
  const fallback = styleNames[row.style] ? '/examples/' + row.style + '.jpg' : '/clipseed/icon.png';
  img.onerror = () => {
    img.onerror = null;
    img.src = fallback;
  };
  img.src = row.jobId
    ? '/screenshots/jobs/' + encodeURIComponent(row.jobId) + '/frame_001.jpg'
    : fallback;
  const label = document.createElement('span'),
    title = document.createElement('strong'),
    info = document.createElement('small');
  title.textContent = friendly(row);
  info.textContent =
    (styleNames[row.style] || row.style || 'MP4') + ' · ' + (row.size / 1048576).toFixed(1) + ' MB';
  label.append(title, info);
  if (row.review) {
    // The frame review objected to this reel (or could not run); it was published for a person to judge.
    const flag = document.createElement('small');
    flag.className = 'export-flag';
    flag.textContent = row.review.status === 'flagged' ? 'Flagged by the frame review' : 'Not checked by the frame review';
    flag.title = row.review.reason || '';
    label.append(flag);
  }
  button.append(img, label);
  button.onclick = () => showExport(row);
  const a = document.createElement('a');
  a.href = row.url;
  a.download = row.name;
  a.title = 'Download ' + row.name;
  a.setAttribute('aria-label', a.title);
  a.append(icon('download'));
  el.append(button, a);
  if (row.jobId) {
    const lab = document.createElement('a');
    lab.href = '/motion-lab/?job=' + encodeURIComponent(row.jobId);
    lab.title = 'Open ' + row.name + ' in Motion Lab';
    lab.setAttribute('aria-label', lab.title);
    lab.append(icon('upRight'));
    el.append(lab);
  }
  return el;
}
export async function loadExports() {
  history = await api('/api/history');
  byId('trayCount').textContent = history.length + (history.length === 1 ? ' video' : ' videos');
  for (const [id, rows] of [
    ['recent', history.slice(0, 3)],
    ['exportList', history],
  ]) {
    const el = byId(id);
    el.replaceChildren(...rows.map(exportCard));
    if (!rows.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Completed videos will appear here.';
      el.append(p);
    }
  }
  syncLatestCut();
  return history;
}
for (const event of ['timeupdate', 'play', 'pause', 'loadedmetadata', 'volumechange', 'emptied'])
  video.addEventListener(event, playback);
video.addEventListener('loadedmetadata', () => {
  if (resumeAt > 0 && Number.isFinite(video.duration)) video.currentTime = Math.min(resumeAt, video.duration);
  resumeAt = 0;
  if (video.videoWidth && video.videoHeight) {
    const ratio = video.videoWidth / video.videoHeight;
    byId('monitor').style.setProperty('--video-ratio', ratio);
    byId('mediaSize').textContent = video.videoWidth + ' × ' + video.videoHeight;
    byId('mediaSize').hidden = false;
    const aspect = [[9, 16], [16, 9], [1, 1]].find(([w, h]) => Math.abs(ratio - w / h) < .01);
    byId('previewRatio').textContent = aspect ? aspect.join(':') : '';
  }
});
byId('playerLab').onclick = () => {
  if (selected?.jobId)
    byId('playerLab').href =
      '/motion-lab/?' + new URLSearchParams({ job: selected.jobId, t: String(video.currentTime) });
};
byId('play').onclick = async () => {
  try {
    if (video.paused) await video.play();
    else video.pause();
  } catch (error) {
    notify(error.message);
  }
};
byId('mute').onclick = () => {
  video.muted = !video.muted;
};
byId('restart').onclick = () => {
  if (video.readyState >= 1) video.currentTime = 0;
};
byId('scrub').oninput = () => {
  if (Number.isFinite(video.duration))
    video.currentTime = (video.duration * Number(byId('scrub').value)) / 1000;
};
byId('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await byId('stage').requestFullscreen();
  } catch (error) {
    notify(error.message);
  }
};
document.querySelectorAll('[data-view]').forEach((button) => {
  button.onclick = () => {
    view(button.dataset.view);
    if (button.dataset.view === 'exports') loadExports().catch((error) => notify(error.message));
  };
});
