# Prompt: Toon Tales, a long-form 3D story style

Build a new Long form style in Clipseed called **Toon Tales** (id `toontales`): narrated 3D cartoon stories, 16:9, 24 fps, 1080p, from 1 to 20 minutes, in any language Studio supports. The viewer picks the style, gives a topic or a finished script, and Studio makes the whole film without hand-written scenes.

## Quality bar and starting points

- The bar is `renders/whatif_027.mp4` ("El abuelo"), a 20-minute film staged by hand. Its source is `productions/abuelo`: actors, faces and moods (`cast.js`), props (`props.js`), sets (`sets.js`), engine (`engine.js`), 129 staged shots (`shots/`), word timing (`timeline.mjs`), sound mix (`mix.mjs`), renderer and face check (`run.mjs`, `film.js`). Watch frames from it before you design anything.
- Follow Deep Dive (`kutzergast`) for how a narrated long-form style is registered, resumed and reviewed in Studio.
- Pace: a cut or a clear change every 2 to 4 seconds, varied shot sizes, and long holds only for emotion.
- Read `AGENTS.md`, the 3D and long-form sections of `DEVELOPER_NOTES.md`, and `docs/research/toi-pacing.csv` first.
- Reuse what works, but copy it into the new style so changes never alter Atlas Toons or the El abuelo film.

## Step 1: Take the best skills from Clipseed's own styles

Toon Tales should combine the strongest skills of the styles already in this project. Read each source below, then port the listed skills into one shared Toon Tales engine and one set of writer instructions. Do not just mention them in a prompt: movement, camera, light and sound must become working code.

| Take from | Source | Skills to bring over |
|---|---|---|
| **Tiny Cinema** | `prompts/director` (`SKILL.md`, `reference/film.md`, `lib/motion.js`, `lib/stage.js`, `lib/sound.js`, the 3D example), `server/board/tinycinema.js`, `server/tinycinema-stage.js` | Moves with a wind-up, launch, fall and settle. Loose parts that trail and swing (`follows`): hair, bags, scarves, medals. Lamp pool, window, dusk, backlit and day lighting, with light changes on a word. Focus that follows the subject, camera tracking, lens choice and roll. A sound tied to every hit and landing. Silence before the biggest moment. Miniature-set look: haze, grain, soft background, motion blur. Checks for steady-speed moves, silent hits and dead stretches. |
| **Atlas Toons** | `prompts/atlastoons` (`SKILL.md`, `engine.md`, `example/redo.js`), `server/board/atlastoons.js`, `src/atlastoons/engine.js` | The ball-headed cast, hats, clothes, animals and moods. Dark cartoon outline on characters and main props. The builder shapes, painted textures and labels. Two to four views inside one scene. An opening choice that looks ridiculous and makes sense at the end. Head measuring so words never touch a face. Building the cast, props and sets once and reusing them. |
| **Deep Dive** | `prompts/kutzergast` (`direction.md`, `engine.md`, examples), `server/board/kutzergast.js` | Foreground, subject and background moving at different speeds. Dives through an object or into a cutaway to explain something. Jumps in scale. Blocking in passes: silhouette, depth, light, acting, timing. Movement carried across a cut. Resuming finished shots, and redrawing the weakest ones after a review of the whole film. |
| **What If** | `prompts/whatif` (`story.md`, `direction.md`, `performance.md`, `animation.md`, `review.md`), `server/board/whatif*.js` | Long story craft: a private reason to care, a planned final choice, clues that change meaning. Actions that continue across cuts. Tracking who holds what. Listeners who react. Gives, catches, falls, hugs and planted feet. Line readings (curious, dry, rushed, hushed, warm). Background objects that shake after a landing. The rehearsal preview. |
| **If You Were** | `server/board/ifyou.js`, `src/ifyou`, `docs/research/ifyou-reference.md` | Fast cutting on exact words, dry humour, one rule that is funny first and then costs something, casting and choosing places before staging. |
| **Story Loop** | `prompts/clipseed-story-loop`, `server/story-loop.js` | Three openings compared before one is chosen, an early visible clue, a new question after each answer, and a check for filler. Adapt it to chapters. |
| **El abuelo** | `productions/abuelo` | Aging characters, wool, metal and wood materials, big crowds, the TV and arena screens, flashbacks in sepia with side bars, notebook and photo close-ups, lip movement, the sound mix and the face check. |

Assets to reuse: the effects in `assets/sfx` (81 of them come from Tiny Cinema in three pitches), the Atlas Toons and Deep Dive score composers (`server/atlastoons-score.mjs`, `server/score.mjs`, `server/cinema-score.mjs`), and the props and sets of El abuelo. Rebuild a drawing from a 2D style in 3D instead of pasting it in.

How to combine them:

- **One look.** The base is El abuelo's soft toy look with Tiny Cinema's lighting and Atlas Toons' silhouettes. Test the dark outline on and off and show me both. The film must not look like seven styles taped together.
- **One rule when they disagree.** The story decides first, then clear faces, then movement, then decoration.
- **Copy, do not edit.** Port code into the new style. The source styles must give the same results as before.
- **Skill map.** Keep a short table in the plan: each skill, where it came from, where it lives in Toon Tales, and the test clip that shows it working. Leave out a skill that does not help, and say why.

Then fill the gaps none of these styles cover well, such as whip pans, orbits, match cuts, squash and stretch and hand grips on odd shapes. General animation principles from public guides are fine for this. Do not copy anyone's characters, stories, music or code without a licence that allows it.

## Step 2: Build the style

1. **Actor kit.** One rig with adjustable age, height, build, skin, hair, hats, clothes and accessories, so every film gets its own cast. Give it a library of named actions (walk, run, sit, stand, pick up, give, point, hug, fall, eat, write, open a door, use a phone and so on) that blend into each other. Mouths follow the recorded voice.
2. **Set kit.** Sets made from parts: home, shop, street, school, office, transport, nature, stadium, each with day, evening and night. Every set declares its walkable area, seats, doors and safe camera positions.
3. **Prop kit**, plus a safe way for the writer to build a new prop or set in code.
4. **Shot language.** The writer describes a shot as data: who, where, action, mood, target, shot size, camera move, the spoken words that trigger each beat, sound and light. The engine works out positions and framing. Custom code is allowed only where the data cannot express the idea.
5. **Story.** A hook in the first 5 seconds, chapters with a turn in each, one running object or phrase, and an ending that changes the meaning of the beginning. Story first, then recording, then staging to the real word times.
6. **Voices.** Lumean, a different voice for each speaking character and the narrator, kept for the whole film. Children sound like children.
7. **Sound.** Footsteps, touches and hits from the movement, room sound per set, an original score that follows the chapters and drops under speech, and planned silences.

## Step 3: Automatic checks and repairs

Check every shot before the full render and repair it automatically, by moving the camera or actor first and asking the writer second:

- no card, caption, label, title or effect over any face at any moment, including during camera moves
- main faces not hidden by objects or other characters, unless the shot says it is a gag
- heads and hats not cropped by accident, speaker visible, action inside the frame
- no feet sliding, no floating props, no objects passing through each other
- no black, empty, frozen or near-identical shots, and no long stretch at one shot size
- voices match the script, and the finished file has the right length, frame count and loudness, with no metadata

Have the writer look at frames from every shot, then at the whole film as a contact sheet, and redo the weakest shots. Keep every finished shot so an interrupted film continues and one changed shot does not redraw the rest.

## Step 4: Studio

Add Toon Tales under Long form with a poster and hover clip, cast and set preview, a shot list with single-shot editing and re-render, subtitles, translations that change only the voice, and a saved Studio job for each film. Existing styles must keep working exactly as before.

## Rules

- Render on the local graphics card. No paid video service. Scripts, storyboards and reviews run on Claude; use Codex only if a flat image is truly needed.
- Do not stage a test film by hand. If a test looks weak, improve the kit, the prompt or the checks, then run it again.
- Keep unrelated uncommitted work. Do not commit or push unless asked.
- Update `DEVELOPER_NOTES.md` in plain language before reporting.

## Order of work

1. Write a short plan with the skill map. Show me the plan and a 10–15 second test: one El abuelo moment as it is now, then the same moment with the borrowed movement, camera, light and sound. **Stop there for my approval.**
2. Build the kits, writer, checks and Studio page.
3. Make one 60–90 second story from a topic, entirely through Studio.
4. Make a second story in a different world with a different cast, to prove the style is not tied to one film.
5. Only when both look good, make a 5-minute film.

It is done when both short stories came from Studio with no manual staging, pass every check, look at least as good as El abuelo and move more. Report clickable links, how long each film took, what is still weak, and anything you had to do by hand.
