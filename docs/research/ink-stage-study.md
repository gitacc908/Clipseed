# Ink Stage: how the reference video is animated

Reference: "How Long Could You Fake a Job You Can't Do?" by ends (YouTube o0Jrl6spWtY), 9:32, 1440p, 24 fps. Studied from the picture, frame by frame, plus the transcript and measured cuts. The maker does not say which tool was used. The method below is what the frames show. We take the technique, not the red hero, cast, places or jokes.

| Measure | Value |
| --- | --- |
| Shots | about 141, found automatically, so roughly 15 a minute |
| Middle shot length | 3.4 s (half are between 2.1 and 5.1 s) |
| Drawings | new on every frame, 24 a second. No held pairs |
| Ink wobble | fixed to the object. It does not shimmer |
| Walk | 12 frames for two steps |
| Pose change | 3 to 6 frames, then a hold |
| Turn | 2 to 3 frames, body slightly narrower, eyes shut |
| Blink | 2 to 3 frames |
| Hand change | one frame: a different hand shape is swapped in |

## What makes the picture

1. **Jointed puppets.** Tube arms and legs bend from the position of the hand or foot. Head, body, hands and shoes are separate shapes. The same few parts make every person.
2. **One flat hero.** The hero is one bright colour family with a cream edge and no ink. Everyone else has thick dark ink, shadow teeth on the limbs and bars down one side of the body. You find the hero at once in any crowd.
3. **Engraved sets.** Walls, floors and skies carry broken horizontal lines, like a banknote. The lines belong to the set and move with it.
4. **A real stage.** Flat cards stand at different depths over a floor in true perspective. When the camera pulls back, near things pass faster and new people come into frame.
5. **Light as storytelling.** The set goes dark and a spotlight picks out one person. Beams stay behind the actors.
6. **Acting in the eyes.** The eyes move first, then the head, then the hand. Background people keep blinking and reacting.

## Our test

The local folder `productions/inkstage` (not in the repository) holds the drawing kit, the puppets, the museum and a 33-second film. `node run.mjs video` draws it. `node mix.mjs` makes the sound. Measured on the same scale: a typical frame moves 3.8% of the picture, against 5.0% and 2.5% in two parts of the reference. Fine line detail is 4.8 against 6.0 and 4.2. Our picture is darker, 76 against 110 and 145, partly because half the story is at night.

## From the test to a Studio style

Ink Stage is now a style under Long-form → Stories (`inkstage`). The local test stays as the reference. How to make films with the style is in `docs/ink-stage.md`. What the style adds:

- The story is staged as data, one shot per narration paragraph, two to four views each. A view starts on an exact spoken word.
- Seven kinds of place, landmarks at three distances, water, stairs, weather, the hour, and props drawn for one film.
- The same camera code runs in the check and in the renderer. A view that hides a face is caught before it is drawn.
- Night outside is lit brighter than in the test, and lamps shine. The test was too dark next to the reference.
