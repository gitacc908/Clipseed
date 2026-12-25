// Reuse the fifth passage of my2twh7xb274 for a controlled camera comparison.
export const cue = (phrase, occurrence = 1) => ({ phrase, occurrence });
export const event = (id, action, phrase, complete, extra = {}) => ({
  id,
  action,
  subject: action === "open" ? "fridge" : "hero",
  target: ["relax", "look"].includes(action) ? "fridge" : action === "open" ? "door" : "case",
  cue: cue(phrase),
  complete,
  ...extra,
});
export const view = (event, angle, phrase, occurrence) => ({
  event,
  angle,
  ...(phrase ? { cue: cue(phrase, occurrence) } : {}),
});
export const passage = (events, views) => ({ version: 2, place: "kitchen", events, views });
export const ending = passage(
  [
    event("grab", "grip", "The", "held"),
    event("rise", "float", "floats", "raised", { emotion: "shocked" }),
    event("swing", "open", "swings", "open"),
    event("down", "lower", "set", "landed", { endCue: cue("ring") }),
    event("letgo", "release", "ring", "free"),
    event("rest", "relax", "and", "relaxed", { emotion: "happy" }),
  ],
  [
    view("rise", "wide"),
    view("swing", "door", "The", 2),
    view("down", "grip", "You"),
    view("down", "wheels", "in"),
    view("rest", "face"),
  ],
);

export const exchange = {
  ...passage(
    [
      event("grab", "grip", "The", "held"),
      event("lift", "float", "floats", "raised"),
      event("pass", "handoff", "You", "passed", { to: "sister" }),
      event("meet", "look", "ring", "looking", { target: "hero", subject: "sister", emotion: "shocked" }),
      event("back", "handoff", "this", "passed", { subject: "sister", to: "hero" }),
    ],
    [
      view("grab", "hall"),
      view("pass", "exchange", "swings"),
      view("pass", "reverse", "in"),
      view("meet", "sister"),
      view("back", "hall"),
      view("back", "hero", "tiles"),
    ],
  ),
  place: "hall",
};
