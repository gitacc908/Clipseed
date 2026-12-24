import { byId as $, icon, notify } from '/clipseed/common.js';
import { stamp } from './model.js';

const video = $('preview'),
  scrub = $('scrub');
let ref,
  url,
  mix,
  label,
  seek = 0,
  end = null,
  parts = [];
const current = () => parts.find((c) => video.currentTime >= c.start && video.currentTime < c.end);
export function position() {
  const time = video.readyState >= 1 ? video.currentTime : seek;
  return { ref, time: mix ? mix.start + time * mix.speed : time };
}
export function preview(source, name, time = 0, options = {}) {
  video.pause();
  mix = options.mix;
  const nextUrl = options.url || '/api/long-form/media/' + source;
  end = options.clip?.end;
  video.playbackRate = options.clip?.speed || 1;
  label = name;
  seek = time;
  parts = options.chapters ?? [];
  $('previewLabel').textContent = name;
  $('return').hidden = !!options.episode || !options.master;
  $('format').textContent = options.format || '';
  $('empty').hidden = !!source;
  video.hidden = !source;
  $('transport').hidden = !source;
  video.defaultPlaybackRate = options.clip?.speed || 1;
  if (nextUrl === url && video.readyState >= 1) {
    if (!options.format) $('format').textContent = video.videoWidth + ' × ' + video.videoHeight;
    video.currentTime = time;
    update();
    return;
  }
  ref = source;
  url = nextUrl;
  video.removeAttribute('poster');
  if (options.poster && !time) video.poster = '/api/long-form/thumb/' + options.poster;
  if (source) video.src = url;
  else video.removeAttribute('src');
  video.load();
  video.playbackRate = video.defaultPlaybackRate;
}
function update() {
  const t = video.currentTime,
    duration = video.duration || 0;
  scrub.max = duration;
  scrub.value = t;
  scrub.style.setProperty('--played', (t / (duration || 1)) * 100 + '%');
  $('time').textContent = stamp(t) + ' / ' + stamp(duration);
  $('playing').textContent = current()?.name || (parts.length ? '' : label);
  if (end && t >= end && !video.paused) video.pause();
  if (parts.length && !video.paused) {
    const index = parts.indexOf(current());
    [...$('strip').children].forEach((e, i) => e.setAttribute('aria-pressed', i === index));
  }
}
video.onloadedmetadata = () => {
  if (!$('format').textContent) $('format').textContent = video.videoWidth + ' × ' + video.videoHeight;
  video.currentTime = seek;
  update();
};
video.onerror = () => {
  if (ref)
    notify(
      mix
        ? 'Cannot preview this mix. Check sound timing and wait for active jobs to finish.'
        : 'Cannot open preview. Rescan the recording library.',
    );
};
video.ontimeupdate = update;
video.onplay = () => $('play').replaceChildren(icon('pause'));
video.onpause = () => $('play').replaceChildren(icon('play'));
video.onclick = $('play').onclick = () => {
  if (!video.paused) return video.pause();
  if (end && (video.currentTime >= end || video.currentTime < seek)) video.currentTime = seek;
  video.play().catch((e) => notify(e.message));
};
scrub.oninput = () => {
  video.currentTime = scrub.valueAsNumber;
  update();
};
$('mute').onclick = () => {
  video.muted = !video.muted;
  $('mute').replaceChildren(icon(video.muted ? 'muted' : 'volume'));
};
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : $('playerBox').requestFullscreen();
