export const byId = (id) => document.getElementById(id);
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage can be disabled. */
  }
}
export async function api(path, body, raw) {
  const response = await fetch(
    path,
    body === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
          body: raw ? body : JSON.stringify(body),
        },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error || response.statusText);
    error.status = response.status;
    throw error;
  }
  return data;
}
const paths = {
  clapper: 'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10 2 6l18-4 1 4z M7 5l3 3 M13 4l3 3',
  car: 'M4 10 6 5h12l2 5 M5 10h14a2 2 0 0 1 2 2v5H3v-5a2 2 0 0 1 2-2z M5 17v2 M19 17v2 M6 13.5h2 M16 13.5h2 M2 9h2 M20 9h2',
  edit: 'm15 5 4 4 M4 16 17 3a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2L8 20l-5 1z',
  document: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 12h8 M8 16h6',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6',
  music: 'M9 17V5l12-2v12 M9 17a3 3 0 1 1-3-3h3 M21 15a3 3 0 1 1-3-3h3',
  wave: 'M3 10v4 M7.5 6v12 M12 3v18 M16.5 8v8 M21 10v4',
  draft: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 15l3 3 5-6',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1',
  monitor: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M12 18v3 M8 21h8',
  film: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M7 3v18 M17 3v18 M3 12h18 M3 7.5h4 M3 16.5h4 M17 7.5h4 M17 16.5h4',
  plus: 'M12 5v14 M5 12h14',
  sun: 'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  upRight: 'M6 18 18 6 M8 6h10v10',
  wand: 'm4 20 12-12 3 3L7 23z M16 2v4 M14 4h4 M5 6v4 M3 8h4 M20 15v4 M18 17h4',
  code: 'm8 6-6 6 6 6 m8-12 6 6-6 6',
  spark: 'm12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z M20 2v4 M18 4h4',
  timer: 'M9 2h6 M12 5a8 8 0 1 1-.1 0 M12 8v5l3 2',
  plan: 'M3 5h5v5H3z M3 14h5v5H3z M12 7h9 M12 16h9',
  type: 'M3 7V4h18v3 M12 4v16 M8 20h8',
  language: 'M2 6h13 M8 3v3 M5 9c2 4 5 6 9 8 M12 7c-1 4-5 8-9 10 M14 21l4-11 4 11 M15.5 17h5',
  folder: 'M3 6h6l2 2h10v11H3z',
  palette:
    'M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-3c-1-2 0-3 2-3h2c4-1 2-12-7-12z M7 9h.1 M10 6.8h.1 M15 7h.1 M18 10h.1',
  camera: 'M3 6h12v12H3z M15 10l6-3v10l-6-3',
  volume: 'M3 9h4l5-4v14l-5-4H3z M15 8c2 2 2 6 0 8 M18 5c4 4 4 10 0 14',
  muted: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6 M22 9l-6 6',
  upload: 'M12 16V3 M7 8l5-5 5 5 M3 16v5h18v-5',
  download: 'M12 3v12 M7 10l5 5 5-5 M3 16v5h18v-5',
  sliders: 'M3 6h3m5 0h10 M3 12h10m5 0h3 M3 18h3m5 0h10 M6 3v6 M15 9v6 M8 15v6',
  wide: 'M2 5h20v14H2z M10 9l5 3-5 3z',
  frame: 'M6 2h12v20H6z M10 18h4',
  expand: 'M8 3H3v5 M16 3h5v5 M21 16v5h-5 M3 16v5h5',
  play: 'm8 4 12 8-12 8z',
  restart: 'M3 10a9 9 0 1 1 1 7 M3 4v6h6',
  search: 'M17 17l5 5 M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  pause: 'M7 4v16 M16 4v16',
  check: 'm4 12 5 5L20 6',
  arrow: 'M3 12h16 M14 7l5 5-5 5',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
let noticeTimer;
export function notify(message) {
  const element = byId('notice');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    element.hidden = true;
  }, 5000);
}
export const clock = (seconds) => {
  const n = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
};
export function pane(name) {
  document.body.dataset.pane = name;
  document
    .querySelectorAll('.mobile-tabs [data-pane]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pane === name)));
}
export function view(name, revealStage = true) {
  for (const key of ['preview', 'render', 'exports']) byId(key + 'View').hidden = key !== name;
  document
    .querySelectorAll('[data-view]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
  if (revealStage) pane('stage');
}
export const styleNames = {
  gymmotion: 'Gym Motion',
  gymcomic: 'Gym Comic',
  stickstory: 'Stick Story',
  flatscience: 'Flat Science',
  whatif: 'What If',
  ifyou: 'If You Were',
  inkstage: 'Ink Stage',
  atlastoons: 'Atlas Toons',
  kutzergast: 'Deep Dive',
  tinycinema: 'Tiny Cinema',
  toontales: 'Toon Tales',
  lifearc: 'Life Arc',
  chronicle: 'Chronicle',
  gainscan: 'GainScan Variation 0',
  gainscan2: 'GainScan Variation 2 · Clay Home Gym',
  gainscan3: 'GainScan Variation 3 · Anime Rooftop',
  gainscan6: 'GainScan Variation 6 · Editorial Flat',
  gainscan7: 'GainScan Variation 7 · Gorilla Coach',
};
