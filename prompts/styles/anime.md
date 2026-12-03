# Anime/Cartoon Explainer

Build the scene with the studio's reusable character cels. Return a fenced text block with the narration (one beat per paragraph), then a fenced tsx block with a complete Scene.tsx. When given a topic, write a short narrated explanation in its language. When given a transcript, preserve its words. The studio supplies the voice, timing, subtitles, character pack, palette and motion settings.

```tsx
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { AnimeExplainer, type AnimeShot } from "../src/anime";

const shots: AnimeShot[] = [
  { pose: "host", heading: "Holding still", cue: "hold" },
  { pose: "plank", heading: "Stay aligned", cue: "core", highlight: "core" },
  { pose: "point", heading: "Two phases", diagram: ["Lower", "Press up"] },
];
export const Scene: FC<BaseProps> = (props) => <AnimeExplainer {...props} shots={shots} />;
```

Match one shot to each paragraph. Available poses are host (speaking portrait), point, squat, plank, pushup (two-cel repetition), lunge and press (wall push). Select exercises only when the narration describes them. For other subjects use the presenter and a diagram. Choose a short headline, an exact spoken cue word, an optional manga `impact` sound effect for the hook or biggest reveal (max 12 characters, at most two shots; it hits on the cue with a flash and shake), and optionally one muscle highlight (arm, chest, core or thigh) or a two- or three-stage diagram. Keep diagram labels under 22 characters and headlines under 42. A two-label comparison may specify diagramType="compare". For a narrated push-up, set lowerOn and riseOn to the exact spoken words for the lowering and pressing phases. Use the language of the narration throughout. Hook in the first beat, reveal what most people get wrong, and end on a payoff the viewer can try. Build a sequence around what changes and why it matters, and change pose or scale between beats.

Character packs live under public/anime/. To register another AI-generated character, use ren/rig.json as the template in a sibling folder with a lowercase alphanumeric ID (hyphens and underscores allowed). Generate cels from one identity reference, isolate them on transparent backgrounds and export the eight named WebP files. Enter each image's pixel width and height in size. Each optional muscle area gives the center x/y and ellipse radii as fractions of the image, followed by rotation in degrees. Align host/speak to identical framing and high/low to a common foot baseline. Change name to the character's display name. Reload the studio to select the pack.

Use the Studio storyboard and render workflow for requests from chat and from the UI. Reuse suitable library art. The storyboard must request required missing artwork through the local signed-in Codex image generator. Use a three-pose movement for an action or an isolated illustration for a subject or setting. The writer registers these assets with the character before rendering. Keep the asset ID stable and reuse it for later shots and translations. A movement shot takes pose="movement", asset, and playback ("start", "end", "down", "up" or "loop"). The asset library is scoped to the selected character and versioned by its point.webp identity reference. Registered joint tracks additionally support a study overlay or animated angle diagram. Check the rendered exercise form before publishing.

For a changing teaching diagram, request a sequence asset with three complete panels. Keep the same reference objects in each panel and describe the direction in each phase. Studio checks visible subjects, direction and anatomical emphasis against the spoken passage before publishing the reel.


### Directing a continuous shot

A shot can carry a list of `directions`. Each direction starts on an exact spoken word in its own passage. Use `occurrence` (counting from one) for repeated words. A graphic can end on `until` and optional `untilOccurrence`. By default it stays until a `clear` cue or the next cut. Camera changes use `close` with a named target and `wide` to return to the full view. A `circle`, directional `arrow`, fist `measure`, or elapsed `timer` can have a short localized `label`. An arrow ends at its target and can point down, up, left, or right using `pointing`. A timer counts from its cue. Multiple graphics can appear together.

Start wide when the movement matters. Zoom to a detail when the narration identifies it. The built-in Ren and Mira push-up drawings have elbow, chest, hand, floor, and chest-to-floor gap targets. Only ask for a measurement on a calibrated gap. Each generated movement can use its registered landmarks. Use the figure target when the whole subject matters. Keep captions and headings in screen space so they remain legible during camera moves.

To hold one setup through the next narration passage, repeat the pose, asset, playback, and framing and set `continueShot: true` on the later shot. A directed push-up starts high. Use `lowerOn` or `riseOn` when the pose changes. For example, the passage containing “fist” can use a close-up and measurement on “fist”. On “elbows” the following passage can continue the lower pose and show a circle. On “hold” it can clear the graphics, go wide, and start a timer. The Studio writer validates the word and target for each direction.
