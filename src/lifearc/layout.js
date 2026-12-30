// Coordinates are in a 1920×1080 design frame. Protect the entire head,
// including faces outside the shot list, even on a reverse or a whip.
import { Matrix4 } from "three";
const view = new Matrix4();
const W = 1920, H = 1080;
const overlaps = (a, b) => a.x < b.x + b.w && a.y < b.y + b.h && a.x + a.w > b.x && a.y + a.h > b.y;
const screen = { x: 0, y: 0, w: W, h: H };

export function heads(k) {
  const result = [];
  for (const a of Object.values(k.actors)) {
    if (!a.root.visible) continue;
    const m = view.multiplyMatrices(k.cam.matrixWorldInverse, a.head.matrixWorld).elements;
    const radius = a.pet ? .62 : .565;
    const r2 = radius * radius;
    const dot = (i, j) => (m[i] * m[j] + m[i + 4] * m[j + 4] + m[i + 8] * m[j + 8]) * r2;
    const z = -m[14], extent = Math.sqrt(dot(2, 2));
    if (z + extent < k.cam.near) continue;
    if (z - extent <= k.cam.near) {
      result.push({ id: a.id, ...screen });
      continue;
    }
    // Extremes of the perspective projection of the animated ellipsoid.
    // Solving the two tangencies avoids shrinkage near a frame edge.
    const bound = (i, scale) => {
      const c = m[12 + i], den = z * z - dot(2, 2), n = z * c + dot(i, 2);
      const center = n * scale / den;
      const half = Math.sqrt(Math.max(0, n * n - den * (c * c - dot(i, i)))) * scale / den;
      return [center, half + 22];
    };
    const [x, rx] = bound(0, 960 * k.cam.projectionMatrix.elements[0]);
    const [y, ry] = bound(1, 540 * k.cam.projectionMatrix.elements[5]);
    const rect = { id: a.id, x: 960 + x - rx, y: 540 - y - ry, w: 2 * rx, h: 2 * ry };
    if (![x, y, rx, ry].every(Number.isFinite)) result.push({ id: a.id, ...screen });
    else if (overlaps(rect, screen)) result.push(rect);
  }
  return result;
}

const points = {
  name: [[0, .18], [1, .18], [0, .48], [1, .48], [0, 0], [1, 0], [0, .88], [1, .88]],
  count: [[.5, .94], [1, .75], [0, .75], [1, .21], [0, .21], [.5, 0]],
  chapter: [[0, 1], [1, 1], [0, 0], [1, 0]],
  question: [[.5, 1], [0, 1], [1, 1], [.5, 0], [0, 0], [1, 0]],
  quote: [[1, .15], [0, .15], [0, .73], [1, .73], [.5, 1], [.5, 0]],
};

export const clear = (box, faces) => !!box && !faces.some((f) => overlaps(box, f));
export function placeLabel(kind, width, height, faces) {
  for (const s of [1, .86, .72, .62]) {
    const w = Math.ceil(width * s), h = Math.ceil(height * s);
    for (const [x, y] of points[kind]) {
      const box = { x: Math.round(86 + (W - w - 172) * x), y: Math.round(62 + (H - h - 124) * y), w, h };
      if (clear(box, faces)) return box;
    }
  }
}

// Conservative rectangular envelope including both edges of the arrowhead.
// The end stops outside the protected head. Omit an unsafe leader line.
export function leader(box, target, faces) {
  if (!target) return;
  const ax = box.x + box.w / 2, ay = box.y + box.h / 2;
  const dx = target.x + target.w / 2 - ax, dy = target.y + target.h / 2 - ay;
  const length = Math.hypot(dx, dy);
  if (length < 1) return;
  const exit = (b) => Math.min(b.w / (2 * Math.abs(dx)), b.h / (2 * Math.abs(dy)));
  const a = exit(box), b = 1 - exit(target) - 42 / length;
  if ((b - a) * length < 50 || (b - a) * length > 720) return;
  const x = ax + dx * a, y = ay + dy * a, ex = ax + dx * b, ey = ay + dy * b;
  const rect = { x: Math.min(x, ex) - 22, y: Math.min(y, ey) - 22, w: Math.abs(x - ex) + 44, h: Math.abs(y - ey) + 44 };
  if (clear(rect, faces) && ex > 36 && ex < W - 36 && ey > 36 && ey < H - 36) return { x, y, ex, ey };
}

export function frameTimes(start, end) {
  const times = [];
  for (let i = Math.ceil(start * 24 - 1e-6); i / 24 < end - 1e-6; i++) {
    const t = i / 24;
    times.push(Math.max(start, t - 1 / 96), t, Math.min(end - .0001, t + 1 / 96));
  }
  return times;
}

// Lamps and fires create translucent sprites inside the set, several
// groups below scene level. Test their entire projected extent including
// rotation. Depth-tested lights behind the whole cast cannot cover a face.
export function protectLights(k) {
  if (!k.lightsToCheck) {
    k.lightsToCheck = [];
    k.scene.traverse((o) => { if (o.isSprite || o.userData.effectRadius) k.lightsToCheck.push(o); });
  }
  let faces;
  for (const light of k.lightsToCheck) {
    const m = view.multiplyMatrices(k.cam.matrixWorldInverse, light.matrixWorld).elements;
    const z = -m[14];
    if (light.userData.effectRadius) {
      // Project the enclosing cube at both depths. Unlike a flat sprite
      // the front of a practical flame can be closer than its origin.
      const r = light.userData.effectRadius * view.getMaxScaleOnAxis();
      light.visible = !light.userData.off && z - r > k.cam.near;
      if (!light.visible || !k.farFace || z - r > k.farFace) continue;
      const half = (c, s) => (r + Math.abs(c) * r / z) * s / (z - r);
      const sx = 960 * k.cam.projectionMatrix.elements[0], sy = 540 * k.cam.projectionMatrix.elements[5];
      const dx = half(m[12], sx), dy = half(m[13], sy);
      light.visible = clear({ x: 960 + m[12] * sx / z - dx, y: 540 - m[13] * sy / z - dy,
        w: 2 * dx, h: 2 * dy }, faces ??= heads(k));
      continue;
    }
    if (!k.farFace || z < k.cam.near || (z > k.farFace && light.material.depthTest)) {
      light.visible = true;
      continue;
    }
    const xScale = 960 * k.cam.projectionMatrix.elements[0] / z;
    const yScale = 540 * k.cam.projectionMatrix.elements[5] / z;
    const radius = Math.hypot(m[0], m[1], m[2], m[4], m[5], m[6]) * .5;
    const box = { x: 960 + (m[12] - radius) * xScale, y: 540 - (m[13] + radius) * yScale,
      w: 2 * radius * xScale, h: 2 * radius * yScale };
    light.visible = clear(box, faces ??= heads(k));
  }
}
