# Voice direction for every Clipseed video

**Always use Lumean for every new voice.** This applies to Shorts and long-form videos in every language, including narration, character dialogue, commentary, auditions, retakes and dubs. Check the voice settings even when reopening a saved project or starting a batch. Never switch to Chatterbox, Edge TTS, direct ElevenLabs or another provider. If Lumean cannot record the required voice, stop the voice step and explain the issue.

- **Choose for quality.** Use the best expressive model available through Lumean for the language and role. Start with Eleven v4 where supported. Check the actual model on the order. A voice name or an old template alone does not establish which model ran.
- **Audition the performance.** When casting a narrator, compare voices on the same short passage from the script at matched loudness. Include a change of mood. Listen for crisp consonants, natural pronunciation and a believable reaction before recording the full story. Keep the chosen voice consistent for each speaker.
- **Direct the reading.** Give each scene an intention. Let a thought flow across cuts, quicken through action, and give a reveal room to land. Vary emphasis, pitch, pace and pauses with the meaning. Avoid identical pauses at every paragraph. Keep acting cues out of the spoken words and captions.
- **Listen before delivery.** Check the voice alone and in the final mix. Retake flat, muffled, clipped or mispronounced lines. Lower competing music and effects. Check timing again after edits. Report the voice, model and what you actually heard. Word alignment alone cannot establish voice quality.

# Generating Gym and Anime reels from chat

When the user asks for a video without specifying a topic, choose a fresh random topic that fits the requested style and character.

For a random educational gym topic, vary the kind of lesson as well as the exercise. Possibilities include muscle function and technique, calisthenics skills and progressions, workout plans and weekly splits, equipment choices, conditioning, and recovery. For Gym Motion, nutrition lessons are as welcome as training ones (protein, meals around a session, calories, hydration, meal prep). Choose one practical question a viewer can answer during a rep, a session, a meal, or a training week. Use recent reels in the conversation to vary the topics. Honor a named topic when the user supplies one. Leave the narration and plot to Studio.

For a reel or workflow test, use Clipseed's Studio controls or the same writer and render endpoints with the same inputs. Let the storyboard writer select shots, reuse registered artwork, and generate required missing artwork through the character's asset pipeline. Use Studio's narration and audio settings with Lumean selected for any new speech.

Use hand-authored scene code, artwork, or audio when the user explicitly requests a custom production. When reporting a workflow test, identify any manual intervention and verify the published reel and its saved Studio render job.

# MuAPI access

For MuAPI requests on this machine, read `MUAPI_API_KEY` from `~/.config/muapi/credentials.env`.

# Faces stay clear

In every style, no on-screen element may cover a character's face: cards, stickers, captions, bubbles, titles, choice buttons and effects must avoid it for the whole time they are on screen, including during camera moves. Place overlays around faces, not over them.

# Developer notes

`DEVELOPER_NOTES.md` is the owner's plain-language record of how Clipseed works and what changed. Studio shows it at `/developer-notes` and nowhere in the regular UI. Keep it current as part of the work itself: anything important the owner should know at a high level goes there before you report the work as done. That covers every part of the project, for example how scripts and hooks are written, a new or changed style, character or voice, how clips, images and audio are generated, checks and retries, Studio pages and settings, costs and speed, known limits, and decisions made along the way with their reasons.

Update the standing sections when something changes, so they always describe how Clipseed works today, and add a dated entry at the top of the change log saying what changed, why, what it applies to and how it was checked. Add a new standing section when a topic has none. Write short, plain sentences for a reader who has not seen the code, and leave out code detail the diff already shows. The page renders headings, bullet lists, tables, bold and inline code.

# What If implementation context

For work on Long form → What If, the local `NEXT_SESSION.md` handoff links the design plan, saved pilot and first animation test.

# Ink Stage films

For work on Long form → Ink Stage, read `docs/ink-stage.md`: how to make a film, where the writing and staging instructions live, and how to extend the kit.
