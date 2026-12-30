# Making Ink Stage films

Ink Stage is the Long-form → Stories style with hand-inked puppets on a small stage (`inkstage`). Studio writes, stages, voices and draws the film. Nothing has to be drawn by hand.

## Once on each computer

1. Pull the code and restart Clipseed.
2. Sign in to Claude. It writes and reviews.
3. Add the Lumean key in the voice settings. The narrator is set up in that Lumean account the first time the style is used.

## Make a film

1. Open **Long-form → Stories** and choose **Ink Stage** under **Visual style**.
2. Type a topic or paste a script. In a script, a blank line starts a new passage. One passage is one place and one stretch of time, about 20 to 45 words.
3. Choose a length from 30 seconds to 20 minutes, then **Make video**.

Good topics put somebody in a precise place with a problem. Two that worked:

- How long could you survive as the food taster of a paranoid medieval king?
- A lighthouse keeper and her dog find a second, smaller moon bumping against the rocks.

Name places, weather, hours and objects in the topic if they matter. Studio builds the world from the words and can draw objects of its own for one film.

## Making films from chat

Use the normal Studio flow, or the same endpoints with the same inputs. Let the director choose the views. Keep Lumean and the style's own narrator. Then check the finished film: faces stay clear, cuts land on the words, the sound is level, and the job is in Exports.

## Where the instructions live

| What | Where |
| --- | --- |
| How stories are written | the Ink Stage guide in `server/topic-narration.js` |
| How films are cast, staged and reviewed | `server/board/inkstage.js` |
| Guide for a storyboard written in another AI chat | `prompts/styles/inkstage.md` |
| Poses, places, things, light and camera | `shared/inkstage.ts` |
| The drawings | `src/inkstage/` |
| Picture sheets of every pose, face, thing and place | `node scripts/inkstage-sheet.mjs poses sheet.jpg` |
| How the look was studied | `docs/research/ink-stage-study.md` |

When a story needs a place, pose or thing the kit lacks, add it to the kit so every later film gains it. Then run `node --test tests/inkstage.test.mjs`.
