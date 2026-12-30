// Each worker reuses the same WebGL renderer across revisions, galleries
// and shots. Three needs explicit disposal even when a scene is unreachable.
// The engine's shape and palette caches live for the lifetime of the page.
const library = new WeakSet();

export function reusable(resource) {
  library.add(resource);
  return resource;
}

export function outlineOf(original, hull) {
  return library.has(original) ? reusable(hull) : hull;
}

export function releaseDrawing(scene) {
  const unique = new Set();
  const release = (resource) => {
    if (!resource || library.has(resource) || unique.has(resource)) return;
    unique.add(resource);
    resource.dispose();
  };
  scene.traverse((o) => {
    if (o.isInstancedMesh) release(o);
    if (o.isLight) release(o.shadow);
    if (o.isMesh || o.isLine || o.isPoints) release(o.geometry);
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (const material of materials) {
      if (!material || library.has(material)) continue;
      // A painting shared by all the scenes has a separate LRU. A face,
      // a sign or a cutaway has its own offscreen drawing.
      if (material.map?.isCanvasTexture) release(material.map);
      release(material);
    }
  });
}
