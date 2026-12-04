# Chronicle: build notes and roadmap

Working notes for the Chronicle style (16:9 long-form storybook history for YouTube). They are not read by any
prompt: style prompts live in `prompts/styles/chronicle.md`.

## How it was built (2026-12)

| Step | What | State |
|---|---|---|
| 1. Look test | Diorama sets and puppet poses from MuAPI, cut out, eyes found for blinks, sets upscaled ×2 | done |
| 2. Studio pilot | Casting, then shot planning in chunks (`server/board/chronicle.js`), renderer `src/chronicle` | done (Hannibal, 2:52) |
| 3. Long form | Per-style cap (`MAX_SECONDS_BY_THEME`, 20 min); over 6 min the script is an outline, then chapters (`server/topic-narration.js`); chapter titles become title cards | code done, **no real long run yet** |
| 4. YouTube extras | Subtitles, a description with chapters and a thumbnail in `renders/youtube/<video>/` (`server/youtube.js`); default music track | done |

The steps were a way to split up the build. Clipseed has no concept of phases.

## Known gaps

- No real 15–20 minute run yet. Untested at that length: casting with at most 8 cast and 14 sets, Chatterbox time on the
  1080 Ti, render memory, and whether chapters join smoothly.
- Chapters are written in parallel from a shared outline. There is no pass that smooths the joins between them.
- Art isn't reviewed: an elephant came out standing upright, and a harbour set was drawn from above.
- The extras are only on disk; Studio has no view or download for them.
- Lyria 3 Pro on MuAPI fails because of a price cap on their side (it costs $0.12 against a $0.08 limit). Music comes from Suno V5 for $0.10 a track.
- Only one music track; nothing picks music to suit the topic or mood.

## Ideas for higher-volume production

- **Reuse art between videos:** generic sets (battlefield, harbour, throne room, market, night sky) and generic extras
  (soldier, farmer, monk) shared from a library. Draw new art only for the leads. That is most of the MuAPI cost.
- **Batch queue:** take a list of topics and run them overnight (writer, then art, then render), with a cost cap per batch and a
  morning summary.
- **Topic pipeline:** a backlog of public-domain history and myth topics, ranked and checked against videos already made.
- **Review gate:** check the art and chapter joins automatically (Codex vision) before rendering, and redraw failures without asking.
- **Pick music by mood:** a few tracks (calm, epic, tense, sad), chosen per chapter from the shot moods.
- **Upload:** YouTube Data API upload with title, description, chapters, srt and thumbnail, as a draft or scheduled.
- **Track cost and time per stage** (writing, art, voice, render), so the slow and expensive steps are visible.
- **Make the pose budget and number of sets scale with length:** at 15–20 min the lead may need more than 6 poses.
