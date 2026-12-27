# Toon Tales

Use the Studio Toon Tales writer (style id `toontales`) and render pipeline for narrated 3D cartoon stories: 16:9, 24 frames a second, 1080p, one to twenty minutes, in any Studio language, from a topic or a finished script. A film is data. Nobody stages it by hand.

## What the style makes

A small film with a cast who act: they walk around furniture, hand things over, sit, fall, laugh, look at whoever speaks and say their own short lines in their own voices. One object and one phrase run through the story, and the ending changes what the beginning meant. The look is rounded clay-like characters with drawn faces, warm light, soft shadows and a dark ink outline.

Everything is original: no real private people, brands, logos or existing characters.

## The steps

1. **Story.** A hook in the first five seconds, then cause and effect. Characters speak in quotation marks. Rules: `prompts/toontales/story.md`.
2. **Film sheet.** Cast, voices, sets, props, and which paragraph happens where. Rules: `prompts/toontales/film.md`.
3. **Recording.** The narrator and every speaking character are recorded before anything is staged.
4. **Staging.** Each scene is written as acts and views on spoken words. Rules: `prompts/toontales/staging.md`.
5. **Check.** Studio plays the film without drawing it in full and measures: can the main faces be seen, is anyone cropped, inside someone else or frozen. It moves the camera first and asks the writer second.
6. **Look.** The writer sees frames of every view and fixes them, then sees the whole film once and redoes the weakest shots.

When the wishes of the style disagree: story, clear faces, movement, decoration.

## Check the result

Nothing may cover a face, during camera moves too. Watch the first five seconds, every quoted line (is the speaker visible, does the voice fit), every handover, and the last picture.

## Working on the style

- The kits hold what a film can use: people (`src/toontales/people.js`), props and furniture (`things.js`), places (`shared/toontales-places.ts`), actions (`acting.js`). Add to a kit when several stories would use it. A single film can carry up to three props built in code.
- The director (`director.js`) turns acts into movement. The film runner (`film.js`) finds cameras and measures problems. A weak picture is fixed in the kit, the prompt or the check, and never by staging one film by hand.
- A finished shot is kept for two weeks under a name made of everything that can change its picture. A changed shot is drawn again together with the later shots of its scene, because people start where it leaves them.
- Translations keep the staging and the cast's voices. Only the words and their timing change.
- Checks run before drawing: covered, cropped or hidden faces, people inside each other, still pictures and broken data. The camera is moved first. The writer is asked only when no camera solves it.
- Sounds come from the movement itself: steps, touches, doors, things put down. Each set has its own room tone, and the score follows the chapters.
