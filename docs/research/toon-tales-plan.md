# Toon Tales: plan

Status: step 1, waiting for approval (2026-12-27). Brief: `toon-tales-prompt.md`.

## The idea

One soft toy world, taken from El abuelo. Tiny Cinema decides how things move and how they are lit. Atlas Toons gives the silhouettes. What If gives the acting and the story. When they disagree: story, then clear faces, then movement, then decoration.

The writer never places a camera by numbers. It says who, where, what they do, what they feel, how close we are and on which word. The engine works out the rest, checks it and repairs it.

## The test

Rafa's coin trick from El abuelo, 3:22.75 to 3:37.50, with the same recording.

| | El abuelo | Test |
|---|---|---|
| Views in 14.75 s | 6 | 13 |
| Average view | 2.5 s | 1.1 s |
| Movement between frames (median) | 0.65 | about 3.2 |
| Frames with a covered face | not measured on this clip | 0 of 354 |

- The test is staged by hand. It proves the engine, not the writer. From step 3 on, nothing is staged by hand.
- 1.1 s a view suits a gag. The normal pace stays 2 to 4 seconds.

## Skill map

"Test" names the view in the clip that shows it. "Step 2" means it is planned and not built.

| Skill | From | Lives in | Shown in |
|---|---|---|---|
| Wind-up, launch, fall, settle | Tiny Cinema | `src/toontales/motion.js` | Test: hand, snatch |
| Loose parts that trail | Tiny Cinema | `motion.js`, `cast.js` | Test: cap, jacket cords, belly |
| Light set-ups that change on a word | Tiny Cinema | `stage.js` | Test: reach, snatch, plan |
| Focus that moves to what matters | Tiny Cinema | `stage.js` | Test: count, hand |
| Motion blur, grain, dust, soft background | Tiny Cinema | `engine.js`, `stage.js` | Test: all |
| A sound for each landing | Tiny Cinema | `motion.js`, `stage.js` | Test: coins, tub |
| Silence before the big moment | Tiny Cinema | test `mix.mjs`, engine in step 2 | Test: tell |
| Checks for steady moves, silent hits, dead stretches | Tiny Cinema | checks | Step 2 |
| Dark outline | Atlas Toons | `engine.js`, on or off | Test: outline comparison |
| Ball-headed cast, moods, animals | Atlas Toons, El abuelo | `cast.js` | Test: all |
| Several views in one scene | Atlas Toons | `stage.js` | Test: 13 views, one shop |
| Head measuring for words | Atlas Toons | checks | Step 2 (the test has no words) |
| An opening that looks ridiculous and later makes sense | Atlas Toons | writer | Step 2 |
| Layers at different speeds | Deep Dive | `stage.js` | Test: hand, plan |
| Movement carried across a cut | Deep Dive | shot language | Test: snatch to floor, bait to tub |
| Dives, cutaways, jumps in scale | Deep Dive | shot language | Step 2 |
| Keeping finished shots, redrawing the weakest | Deep Dive | production | Step 2 |
| Listeners who react, planted hands | What If | `cast.js` | Test: snatch, again, win |
| Objects that shake after a hit | What If | `motion.js` | Test: tub, dogs, camera |
| Who holds what | What If | checks | Step 2 |
| Private reason, final choice, clues | What If | writer | Step 2 |
| Line readings | What If | voices | Step 2 |
| Cutting on exact words, dry humour | If You Were | `stage.js`, writer | Test: every cut |
| One rule that is funny, then costs something | If You Were | writer | Step 2 |
| Three openings compared, filler check | Story Loop | writer, for each chapter | Step 2 |
| Aging cast, materials, crowds, screens, flashbacks | El abuelo | `cast.js`, `props.js`, `sets.js` | Copied. The test uses the shop |
| Lip movement, face check | El abuelo | `stage.js` | Test: oops, check |

New, because no style had them: hands with fingers that open and grip, hands that stay fixed in the world while the body moves, coins that bounce and roll by physics, whip pans, an orbit, a view from above, squash on impact.

Left out:

- Tiny Cinema's shadow of a window frame: it fell across faces.
- Its film colour curve: it changes El abuelo's skin and wood colours.
- Deep Dive's flat drawings, What If's jointed drawings and If You Were's puppets: only their direction is used. They would look like other styles taped in.
- Speech bubbles: the voices do that job.

## Step 2, in order

1. **Actor kit.** One adjustable body, about 30 named actions that blend, held objects, planted feet.
2. **Set and prop kits.** Eight sets with walkable areas, seats, doors and safe cameras. A closed space for new props written in code.
3. **Shot language.** Shots as data, automatic framing and light. This replaces the hand-written numbers in the test.
4. **Checks and repairs.** All those in the brief. Move the camera first, then the actor, then ask the writer.
5. **Writer, voices, sound.** Story, recording, then staging to the real word times. The score follows the chapters.
6. **Studio.** Poster, cast and set preview, shot list, single-shot editing, translations, saved Studio jobs.

Then the two short stories, and the 5-minute film only if both look good.

## Risks

- **Automatic staging is the hard part.** The test looks good because each view was adjusted by eye. The shot language and the checks have to replace that.
- **Hands on odd shapes** will need a grip for each kind of object.
- **Too much movement tires people.** Quiet scenes need a rule that holds the camera still.
