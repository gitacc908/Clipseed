// Studio and the player use different URLs. Storyboard data may be frozen.
// Keep a small per-page cache so repeated drawings can share one upload.
import * as THREE from "three";

const paintings = new WeakMap(), decoded = new Map();

async function decode(url) {
  let pending = decoded.get(url);
  if (pending) decoded.delete(url);
  else pending = new THREE.TextureLoader().loadAsync(url);
  decoded.set(url, pending);
  while (decoded.size > 16) {
    const first = decoded.keys().next().value;
    decoded.get(first).then((t) => t.dispose(), () => {});
    decoded.delete(first);
  }
  try { return await pending; }
  catch (e) {
    if (decoded.get(url) === pending) decoded.delete(url);
    throw e;
  }
}

export async function loadScenery(film, source) {
  if (!film?.life) return;
  await Promise.all(Object.values(film.sets).map(async (set) => {
    if (typeof set.art !== "string" || !/^[0-9a-f]{32}$/.test(set.art)) throw Error("This location needs a painting.");
    let texture;
    try { texture = await decode(source(set.art)); }
    catch { throw Error("Could not load the painting for " + set.kit + ". Restore the Life Arc storyboard."); }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    paintings.set(set, texture);
  }));
}

export const artwork = (spec) => paintings.get(spec);

// Give each remaining piece of wall its own UV crop. Real doors still open
// and the painting never slides across an opening when the camera moves.
export function paintedWall(parent, map, width, height, left, right, bottom, top) {
  const g = new THREE.PlaneGeometry(right - left, top - bottom);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + (uv.getX(i) ? right : left) / width, (uv.getY(i) ? top : bottom) / height);
  }
  const material = new THREE.MeshStandardMaterial({
    map, color: 0xa3a9bc, roughness: .97, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .46,
  });
  const plane = new THREE.Mesh(g, material);
  plane.position.set((left + right) / 2, (bottom + top) / 2, .004);
  plane.receiveShadow = true;
  plane.userData.noInk = true;
  plane.userData.keep = true;
  parent.add(plane);
}

// Four alternating sectors meet with matching edge pixels. The front
// camera sees a continuous panorama across the centre of one painting.
// Depth testing keeps scenery behind performers from every angle.
export function panorama(parent, map, time) {
  const radius = 19, height = 17;
  const g = new THREE.CylinderGeometry(radius, radius, height, 128, 32, true);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const y = uv.getY(i);
    // Continue the upper sky above the usual framing for low angles.
    if (y > .85) {
      const t = (y - .85) / .15;
      g.attributes.position.setY(i, (y - .5) * height + t * t * 38);
    }
    const x = 4 * (uv.getX(i) - .5) + .5;
    uv.setX(i, Math.abs(((x % 2 + 2) % 2) - 1));
  }
  const tint = { night: 0x91a4ce, evening: 0xffcca4, morning: 0xffedcf }[time] ?? 0xf8f6ff;
  const cyclorama = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color: tint, side: THREE.BackSide }));
  cyclorama.position.y = 1.2 + height * .10;
  cyclorama.userData.beyond = true;
  parent.add(cyclorama);
}
