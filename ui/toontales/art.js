// A revision lives on the open storyboard. Nothing in the archive needs
// to change for a preview, and any one design can be reverted independently.
const make = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
export function replaceImage(image, url) {
  if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src);
  image.src = url;
}

export function artCard({ kind, id, original, initial, recovered, editable, work, preview, revise, adopt }) {
  const model = kind === "model";
  const hero = make("img", { src: initial, alt: id, loading: "lazy" });
  const title = make("strong"), description = make("p");
  const card = make("figure", { className: "asset" }, hero, make("figcaption", {}, title, description));
  const undo = make("button", { textContent: "Restore original", hidden: true });
  const operation = make("div", { className: "operation", hidden: true });
  const operate = make("button", { textContent: "Test motion" });
  const render = (asset) => {
    const changed = asset !== original;
    undo.hidden = !changed;
    operation.hidden = true;
    operate.textContent = "Test motion";
    hero.hidden = false;
    card.classList.toggle("revised", changed);
    const info = model ? " · " + asset.parts.length + " parts · " + Object.keys(asset.joints || {}).length + " joints" : "";
    title.textContent = id + info;
    description.textContent = asset.direction || (model ? asset.model : asset.scenery);
  };
  render(original);
  if (model) {
    const sheet = make("img", { alt: id + " in operation" });
    const slider = make("input", { type: "range", min: 0, max: 15, value: 0, ariaLabel: "Operate " + id });
    const status = make("output");
    operation.append(make("div", { className: "mechanism" }, sheet), slider, status);
    hero.after(operation);
    let hasChange = false;
    slider.oninput = () => {
      const i = Number(slider.value);
      sheet.style.transform = "translate(" + (-25 * (i % 4)) + "%," + (-25 * Math.floor(i / 4)) + "%)";
      status.textContent = !i ? "Rest" : hasChange && i > 7 ? "Lasting change · " + Math.round((i - 7) * 12.5) + "%"
        : "Operation · " + Math.round(i * 100 / (hasChange ? 7 : 15)) + "%";
    };
    operate.onclick = () => work("Loading " + id + "…", async () => {
      if (!operation.hidden) {
        operation.hidden = true; hero.hidden = false;
        operate.textContent = "Test motion";
        return;
      }
      const { url, asset } = await preview("operation");
      hasChange = Object.values(asset.joints || {}).some((j) => j.channel === "change");
      replaceImage(sheet, url);
      operation.hidden = false; hero.hidden = true;
      operate.textContent = "Show still";
      slider.value = 0;
      slider.oninput();
    });
    card.append(operate);
  }
  if (!editable) return card;
  const notes = make("textarea", { rows: 3, maxLength: 800, ariaLabel: "Art direction for " + id,
    placeholder: model ? "Which part should change?" : "What should look different in this location?" });
  const submit = make("button", { textContent: model ? "Resculpt model" : "Repaint set" });
  const hint = make("small", { textContent: (model ? "Claude" : "Codex image generation") + " · Applies throughout the film" });
  const details = make("details", {}, make("summary", { textContent: "Art direction" }), notes, hint, submit, undo);
  const message = make("div", { className: "artStatus", role: "status" });
  card.append(details, message);
  // The saved board contains references, never a copy of a picture.
  // A preview may finish after a new commission or after switching films.
  let version = 0;
  if (recovered) {
    render(recovered);
    details.open = true;
    hero.removeAttribute("src");
    message.textContent = "Drawing saved changes…";
    preview(kind).then(({ url }) => {
      if (version || !card.isConnected) return URL.revokeObjectURL(url);
      replaceImage(hero, url);
      message.textContent = "Draft restored.";
    }).catch((e) => { if (!version) message.textContent = e.message; });
  }
  submit.onclick = () => work("Preparing " + id + "…", async () => {
    if (!notes.value.trim()) { notes.focus(); return; }
    message.textContent = model ? "Sculpting…" : "Painting…";
    try {
      const draft = await revise(notes.value);
      const { url, asset } = await preview(kind, draft);
      version++;
      adopt(asset);
      replaceImage(hero, url);
      render(asset);
      notes.value = "";
      message.textContent = "Draft ready. Check it in a shot below.";
      return "New artwork ready. The player still shows the published film.";
    } catch (e) {
      message.textContent = e.message;
      throw e;
    }
  });
  undo.onclick = () => {
    version++;
    adopt(original);
    replaceImage(hero, initial);
    render(original);
    message.textContent = "Original restored.";
  };
  return card;
}
