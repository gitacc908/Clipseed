# Stick Story

An interactive "what would you do?" story reel. Tally, an ink stick figure with a white round head and a mustard-yellow scarf, lives inside painted scenes. The viewer is "you" and Tally is their stand-in on screen. The reel ends on an A/B choice that viewers answer in the comments, and their vote sets up part two.

Studio writes this style from a storyboard: the writer returns JSON, Studio paints each frame with MuAPI from Tally's reference sheet (`public/stickstory/tally/sheet.webp`), registers it in `assets/stickstory/library/`, and builds Scene.tsx. Use the Studio storyboard and render workflow for requests from chat and from the UI.

```tsx
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { StickStory, type StickShot } from "../src/stickstory";

const shots: StickShot[] = [
  { tone: "calm", frames: [{ art: "<library id>", framing: "wide", move: "push" }, { art: "<library id>", framing: "close", move: "shake", cue: "real" }],
    card: { kind: "stat", label: "You just found", value: "$20,000,000", cue: "million" } },
  { tone: "urgent", frames: [{ art: "<library id>", framing: "close", move: "push" }],
    choice: { ask: "Comment A or B", a: "Return it", aNote: "Keep half, walk away", b: "Keep both", bNote: "Risk everything" } },
];
export const Scene: FC<BaseProps> = (props) => <StickStory {...props} shots={shots} />;
```

## Writing the story

Open inside the situation with one concrete, surprising fact, then a true reality check, a short taste of the upside, a twist, rising stakes in small concrete events, and a clean two-option dilemma. Use the second person and present tense. Keep it suspenseful rather than graphic. Real-world facts must be true or clearly approximate.

## Storyboard

- Each passage has 1–3 painted frames. The first opens the passage; later frames cut on their spoken cue word.
- `place` keys keep a location consistent: the first frame painted in a place is the reference for later frames there. A new place arrives with an ink-brush wipe; a cut within a place lands with a short punch-in.
- Framings: wide, medium, close, pov (Tally's mitten hands at the bottom edge), overhead, detail. Camera moves: push, pull, left, right, shake.
- Cards are cream paper notes held by yellow tape: `stat`, `clock`, `list`, `text` (a message read aloud), `call`. Numbers on cards come only from the narration.
- The last passage carries `choice` with two short options and the comment ask.
- `tone` (calm, tense, urgent) records the mood of each passage. The style narrates with its own voice: ElevenLabs v4 "Daniel" through MuAPI, read in one take.

## Look

Painted gouache worlds with cinematic light; Tally is the only flat ink element. A burning fuse runs across the top of the reel. Captions show three or four words at a time in condensed capitals, with the spoken word in scarf yellow. Painted frames contain no text: Studio adds all words.

## Pacing

A one-minute story runs about 10–12 passages and 20–30 painted frames, so a new picture arrives every two to three seconds. Spend the first two passages on the find and its reality check, one or two on the upside, then turn the story by the halfway point. Each later passage should add one concrete event: a message, a sound, a deadline, a discovery. Hold the last passage on Tally's face while the two options stamp in; the narrator states both options, asks the viewer to choose and invites a comment for part two.

Use framing to set rhythm. Establish every new place wide, move to medium for actions, cut to close for reactions, and use pov when Tally holds or reads something. An overhead frame works for money, documents or objects laid out. A detail frame isolates the one object the story turns on. Shake is for a shock only; most frames push in slowly.

## Cards

Cards hold what the viewer must read or remember: an amount, a weight, a time, a short list of plans, a message or a caller. A card arrives on its cue word and stays for the rest of its passage. Keep card words shorter than the narration; the card names the fact and the narrator explains it. A message card types in its text. A call card rings. A clock card is red because it is a deadline. Use two or three cards in a minute, more only when the story is an exchange of messages.

## Art direction

Each frame is a fresh painting, so describe the moment specifically: where Tally stands, what he holds, his expression, the light and the time of day. Name the place key consistently, because the first painting of a place guides the rest. Keep important detail between 15% and 68% of the frame height, away from the fuse at the top and the captions at the bottom. Screens and paper inside the painting stay blank. Other people are ink stick figures with plain grey heads, which keeps Tally recognizable.
