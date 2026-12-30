// Open the sightline where a commissioned painting already has an
// expanse of sky. The wall keeps its original UVs. A passing landmark is
// a real articulated miniature in the space between the wall and glass.
import { THREE, V, S, cl, mix } from "../toontales/engine.js";

const detected = new WeakMap();

// Find a contiguous area with high lightness and few hard edges. A wide
// clear field is a safe candidate in a daylight window or an open hatch.
// Cloud bands are fine. Mullions, arches and picture frames break a run.
export function openField(pixels, width, height) {
  const light = (i) => (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 4;
  const counts = new Uint16Array(width + 1);
  let best = 0, field;
  for (let y = 1; y < height - 1; y++) {
    const stack = [];
    for (let x = 1; x <= width; x++) {
      const i = 4 * (x + y * width);
      const ok = x < width - 1 && pixels[i + 3] > 240 && light(i) > 118 &&
        Math.abs(light(i - 4) - light(i + 4)) < 38;
      counts[x] = ok ? counts[x] + 1 : 0;
      let left = x;
      while (stack.length && stack.at(-1).h > counts[x]) {
        const box = stack.pop();
        left = box.left;
        const w = (x - left) / width, h = box.h / height;
        if (w < .168 || h < .226) continue;
        const cx = (left + x) / (2 * width), cy = (y + 1 - box.h * .5) / height;
        if (cy > .728 || cy < .125) continue;
        const score = w * h * (1 - .48 * Math.abs(cx - .5));
        if (score > best) { best = score; field = { cx, cy, w, h }; }
      }
      if (stack.at(-1)?.h !== counts[x]) stack.push({ left, h: counts[x] });
    }
  }
  return field;
}

export function windowField(map, spec, width, height) {
  if (!map?.image || !/\b(windows?|hatch|windscreen|glass|open (?:rear|end)|open doors?)\b/i.test(spec.scenery)) return;
  if (!detected.has(map)) {
    const c = document.createElement("canvas");
    c.width = 144; c.height = 80;
    const g = c.getContext("2d");
    g.drawImage(map.image, 0, 0, c.width, c.height);
    const field = openField(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    detected.set(map, field);
  }
  const field = detected.get(map);
  if (!field) return;
  return { x: (field.cx - .5) * width, y: (1 - field.cy) * height, w: width * field.w, h: height * field.h };
}

export function inWindow(place, item, at, shot, control) {
  const field = place.window;
  if (!field || item.mounted || !item.anim || item.platform) return;
  const beyond = at === "outside" || at === "window" || /^behind\s/.test(at) &&
    /\b(horizon|window|outside|distant|through the glass)\b/i.test(shot.story);
  if (!beyond) return;
  const box = new THREE.Box3().setFromObject(item.inner, true);
  const size = box.getSize(V()), center = box.getCenter(V());
  const span = Math.min(field.h * .49, field.w * .43, 1.13);
  const scale = span / Math.max(.001, size.x, size.y, size.z);
  const depth = scale * size.z * .5;
  const base = field.y - field.h * .058;
  const z = -place.size[2] / 2 + depth + .048;
  item.window = true;
  // The background is distant, even though it occupies the back wall.
  item.inner.traverse((part) => { if (part.isMesh) part.castShadow = false; });
  item.center = V();
  item.r = span * .54;
  item.where = { x: field.x, y: base, z };
  item.st.push({ type: "at", t: shot.start, ...item.where, yaw: 0 });
  item.inner.scale.multiplyScalar(scale);
  item.inner.position.copy(center).multiplyScalar(-scale);
  // The same model can be commissioned outdoors at full size. Here the
  // travel is limited to the open pane, with the mechanism still active.
  const start = shot.start;
  const stop = shot.end;
  const distant = /\b(in the distance|distant silhouette|far behind)\b/i.test(shot.story);
  const surface = /\b(rises?|emerges?|grows into|enters at the edge|comes into view|slides slowly into view)\b/i.test(shot.story);
  const cue = shot.effects?.find((e) => e.what === item.id && e.on !== "start");
  const arrival = surface && cue ? shot.at[cue.on] ?? start : start;
  const drift = Math.max(0, field.w * .34 - span * .5);
  item.mounted = (t) => {
    const u = cl((t - arrival) / Math.max(.25, stop - arrival));
    const growth = surface ? S(arrival - .28, Math.min(stop, arrival + 1.34), t) : 1;
    const k = (distant ? .54 : 1) * mix(.01, 1, growth);
    item.root.visible = t >= start && (!surface || t >= arrival - .28);
    item.root.position.set(field.x + drift * (.83 - u * 1.59),
      base + k * scale * size.y * .5, z);
    item.root.scale.setScalar(k);
    item.root.rotation.y = .27 - .39 * u;
    item.anim(0, t, control(item.id, t));
  };
  return true;
}
