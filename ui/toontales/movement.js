// A movement belongs to a spoken cue. Keep the cue id when changing
// a pose so translated films can still follow the translated words.
const element = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const fields = {
  hold: ["Hold (s)", .1, 5], duration: ["Transition (s)", 0, 5],
  nod: ["Nod", -.6, .6], lean: ["Lean", -.6, .6], turn: ["Head turn", -.9, .9],
  tilt: ["Tilt", -.4, .4], twist: ["Torso turn", -.4, .4], crouch: ["Crouch", 0, 1],
  open: ["Mouth", 0, 1], curlR: ["Right grip", 0, 1], curlL: ["Left grip", 0, 1],
  change: ["Second movement", 0, 1], work: ["Operation", 0, 1], power: ["Brightness", 0, 4],
  rise: ["Lift (m)", -.36, .35], burn: ["Burn", 0, 1], flame: ["Flame", 0, 1],
  slide: ["Floor travel (m)", -4, 4], slope: ["Liquid tilt", -1, 1], spill: ["Spill", 0, 1], roll: ["Roll", -1, 1], sink: ["Sink", 0, 1],
};
const vectors = {
  R: ["Right hand", 1.5, ["out", "up", "forward"]],
  L: ["Left hand", 1.5, ["out", "up", "forward"]],
  look: ["Eyes", 1, ["right", "up"]],
  angle: ["Wrist", 360, ["pitch °", "turn °", "roll °"]],
};

export function movement({ read, marks, moods, apply }) {
  const details = element("details", { className: "movement" });
  const summary = element("summary", { textContent: "Adjust movement" });
  const pick = element("select", { ariaLabel: "Movement" });
  const save = element("button", { type: "submit", textContent: "Apply to draft" });
  const status = element("small", { role: "status" });
  const fieldsBox = element("div", { className: "motionFields" });
  const form = element("form", {}, pick, fieldsBox, save, status);
  let entries = [], changes = [];
  const options = () => {
    const s = read();
    return ["acts", "poses", "effects"].flatMap((kind) => (s[kind] ?? []).map((key, i) => {
      const name = key.do?.replaceAll("_", " ") ?? (kind === "poses" ? "pose" :
        key.touch ? "touch " + key.touch : key.lose ? "lose shoe" : key.recover ? "recover shoe" : "effect");
      const word = s.cues.find((q) => q.id === key.on)?.phrase;
      return { key, kind, i, text: (key.who || key.what) + " · " + name + " · " + (word || key.on) };
    }));
  };
  function display() {
    const selected = entries[pick.selectedIndex];
    if (!selected) return;
    const { kind, key } = selected;
    changes = [];
    fieldsBox.replaceChildren();
    const add = (label, el, set) => {
      fieldsBox.append(element("label", {}, label, el));
      changes.push(set);
    };
    const cues = [new Option("Start", "start"), ...read().cues.map((c) => new Option(c.phrase, c.id)),
      new Option("End", "end")];
    for (const opt of cues) if (Number.isFinite(marks?.[opt.value]))
      opt.text += "  ·  " + marks[opt.value].toFixed(2) + "s";
    const cue = element("select", { ariaLabel: "Spoken cue" }, ...cues);
    cue.value = key.on;
    add("Spoken cue", cue, (dst) => { dst.on = cue.value; });
    if (kind === "effects" && (key.lose || key.recover || key.touch)) {
      const label = key.touch ? "Contact" : "Foot";
      const choices = key.touch ? [["L", "Left hand"], ["R", "Right hand"], ["chin", "Chin"]] :
        [["L", "Left foot"], ["R", "Right foot"]];
      const part = element("select", { ariaLabel: label }, ...choices.map(([id, name]) => new Option(name, id)));
      const field = key.touch ? "to" : "foot";
      part.value = key[field] ?? "R";
      add(label, part, (dst) => { dst[field] = part.value; });
    }
    if (kind === "acts" && moods) {
      const expression = element("select", { ariaLabel: "Expression" },
        new Option("Keep current", ""), ...moods.map((k) => new Option(k, k)));
      expression.value = key.mood ?? "";
      add("Expression", expression, (dst) => {
        if (expression.value) dst.mood = expression.value;
        else delete dst.mood;
      });
    }
    const number = (label, min, max, value, write) => {
      const el = element("input", { type: "number", min, max, step: "any", required: true,
        ariaLabel: label, title: min + " to " + max, value });
      add(label, el, (dst) => { if (value !== el.valueAsNumber) write(dst, el.valueAsNumber); });
    };
    if (kind !== "effects") number("Offset (s)", kind === "acts" ? -2 : -1.5, kind === "acts" ? 6 : 4,
      key.after ?? 0, (dst, v) => { dst.after = v; });
    for (const [k, [name, lo, hi]] of Object.entries(fields)) {
      if (Number.isFinite(key[k])) number(name, lo, hi, key[k], (dst, v) => { dst[k] = v; });
    }
    for (const [k, [name, range, labels]] of Object.entries(vectors)) {
      if (Array.isArray(key[k])) key[k].forEach((value, j) =>
        number(name + " " + labels[j], -range, range, value, (dst, v) => { dst[k][j] = v; }));
    }
  }
  function refresh() {
    entries = options();
    details.hidden = !entries.length;
    if (!details.open) return;
    const selected = Math.max(0, pick.selectedIndex);
    pick.replaceChildren(...entries.map((e, i) => new Option((i + 1) + ". " + e.text, String(i))));
    pick.selectedIndex = Math.min(selected, entries.length - 1);
    display();
  }
  details.ontoggle = refresh;
  pick.onchange = () => { status.textContent = ""; display(); };
  form.onsubmit = (event) => {
    event.preventDefault();
    const { kind, i } = entries[pick.selectedIndex];
    status.textContent = "Checking the change…";
    apply((s) => {
      for (const set of changes) set(s[kind][i]);
    }, (error) => {
      status.textContent = error || "Saved to draft. Use Play draft to check the timing.";
    });
  };
  details.append(summary, element("p", { textContent: "Negative offsets start before the word. Hands move from the hip. Body rotations are in radians." }), form);
  refresh();
  return { details, refresh };
}
