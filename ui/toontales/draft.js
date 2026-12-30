// An archive job is immutable. Store only the differences against it.
// The paintings remain in Studio's library and are referenced by their ids.
const storageKey = (id) => "clipseed.lifearc.draft.1." + id;

export function saveDraft(id, board, changed, artwork) {
  if (!changed.size && !artwork.size) return localStorage.removeItem(storageKey(id));
  const shots = Array.from(changed, (n) => {
    const { film, ...shot } = board[n];
    return [n, shot];
  });
  const items = Array.from(artwork, (name) => {
    const [group, key] = name.split("/");
    return [group, key, board[0].film[group][key]];
  });
  localStorage.setItem(storageKey(id), JSON.stringify({ title: board[0].film.title, count: board.length, shots, items }));
}

export function readDraft(id, original, changed, artwork) {
  const draft = JSON.parse(localStorage.getItem(storageKey(id)));
  if (!draft) return original;
  const film = original[0].film;
  const invalid = () => { throw Error("The saved draft does not match this film."); };
  if (film.title !== draft.title || draft.count !== original.length) invalid();
  const next = structuredClone(original);
  for (const [n, shot] of draft.shots) {
    if (!Number.isInteger(n) || !original[n] || Object.hasOwn(shot, "film") || !film.sets[shot.set] ||
        !Array.isArray(shot.views) || !shot.views.length || !Array.isArray(shot.cues)) invalid();
    next[n] = shot;
  }
  next[0].film = structuredClone(film);
  for (const [group, key, item] of draft.items) {
    if (!["sets", "props"].includes(group) || !Object.hasOwn(film[group], key) ||
        (group === "sets" ? !item.art : !Array.isArray(item.parts))) invalid();
    next[0].film[group][key] = item;
  }
  // Apply the entire patch or leave the published version alone.
  for (const [n] of draft.shots) changed.add(n);
  for (const [group, key] of draft.items) artwork.add(group + "/" + key);
  return next;
}
