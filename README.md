# Clipseed

Clipseed is a local video studio for turning a topic, story premise, or narration script into a finished MP4. The compact workspace keeps the brief, visual style, cast, audio, preview, and Make video button on one screen. It follows the updated Stitch design for the Video Creation, Render & Export Hub.

## Open the studio

Double-click the **Clipseed** desktop launcher or run this from the app folder.

```sh
./start.sh
```

The launcher starts the server on loopback and opens the browser. Its default address is [Clipseed](http://127.0.0.1:3210/). If that port is occupied, the launcher prints the address it selected. Use `./start.sh --status` to see the address and `./start.sh --stop` to stop this instance. The Windows entry point is `start.cmd`.

## Choose a workspace

Use the header switch to choose **Shorts** or **Long-form**. Long-form opens [Stories](http://127.0.0.1:3210/?form=long) with What If, If You Were and Chronicle. Choose [BeamNG.drive](http://127.0.0.1:3210/long-form) beside Stories for the gameplay editor. Return with **Stories** or **Shorts**.

Shorts and Stories keep separate drafts, styles and output settings. They share Studio's asset manager, queue and finished library. BeamNG.drive has its own episodes, settings, templates, jobs and exports. Switching editors saves the draft and leaves jobs running.

### Produce a BeamNG.drive episode

1. Choose **New episode**. Enter a concept such as “Can a pickup jump three buses?” or select a saved plan. The local planner recognizes vehicle and obstacle names. Adjust chapter names, launch speeds, vehicles and opening cameras in **Plan**. A three-bus jump builds up from one bus to three. Pick a fixed count or let the director cycle through them. Defaults are 16:9, 1080p, 60 fps and a nine-minute target.
2. To use existing recordings, open **Footage** and rescan. Clipseed reads `~/Videos/BeamNG/Recordings` and `~/Videos/BeamNG/Bridge/takes` in place. The first visit imports the Six Crash Challenges master, thumbnail, cut points, chapters and YouTube text when available. Its cuts reference the finished mix so the original audio repairs survive.
3. For a new shoot, open **Capture** and run **Check now**. On this Linux installation, **Set up archived Lua pilot** copies the archived pilot ZIP and film script from `Bridge/automation` into the game's mods folder. Close BeamNG before installing. Open West Coast, USA in Freeroam, unpause, clear the drag strip and keep the game window size fixed throughout the shoot. Select the BeamNG profile and Gameplay scene in OBS with the existing `beamng-control/capture.lua` script. Check desktop audio, silence unrelated apps and turn off in-game music. OBS records desktop sound.
4. Choose **Test sound & picture** while the car is moving. The five-second OBS recording checks actual sound and frozen frames without changing the edit. **Stage & record this take** uses the selected setup. The full episode panel lists remaining takes and the next camera setup. **Record remaining takes & export** varies the cameras, selects highlights using vehicle speed loss, roll or visual motion, adds optional half-speed replays and exports after recording stops. A complete edit in the default 8–10 minute range needs no extra takes. If the game, capture source or sound fails, check **Jobs**, correct the problem and resume. You can also open the verified takes from a paused shoot as a separate draft. Restart the game after a graphics crash. The director never changes the display mode.
5. Select existing takes in playback order and choose **Auto-edit** to append checked highlights to one chapter. The checker flags missing or silent audio, long gaps and freezes lasting at least two seconds. Review flagged recordings before adding them manually. In **Edit**, adjust source times, select replacement audio and set the offset in milliseconds. Positive values delay sound. **Play cut** previews replacement sound and offsets using the export filters. Export checks the edit and links problems to their source cuts. Repair silent clips with a sound take before exporting.
6. In **YouTube**, pick a frame, edit the title and description and save the chapter text. **Export** writes an MP4, JPEG and YouTube text under `.long-form/exports/<job-id>/`. It never uploads to YouTube. **Exports** opens earlier versions. A paused render keeps its finished segments for the next attempt.

Episode state, presets and job checkpoints live in `.long-form/studio.json`. Preview proxies are in `.long-form/cache`. The server accepts `CLIPSEED_LONG_FORM`, `CLIPSEED_BEAMNG`, `CLIPSEED_GAME` and `CLIPSEED_OBS` for alternate data, archive, game user and OBS control directories. Run one server per data directory. To include the real-media and Chrome tests, set `CLIPSEED_MEDIA_TEST` to the BeamNG archive and `PULT_CHROME` to the Chrome executable, then run `node --test tests/long-form*.test.mjs` with the bundled Node and FFmpeg binaries on PATH. These tests use temporary storage and a simulated pilot and recorder.

## Create a reel

1. Choose **Topic prompt**, **Story premise**, or **Paste script**. A story premise selects Clue & Choice. The other public styles are Chalkboard Gym and Anime Explainer.
2. Choose the style and audio. Chatterbox is the default narrator. Mira uses her assigned English reference. Manual cues open a field for giving the writer specific shot or pacing instructions.
3. Press **Make video**. The Render tab follows the writer, artwork, audio, and render job. Open a completed export to play or download the MP4. The arrow in its player opens that moment in Motion Lab.

The resolution, frame rate, and aspect ratio controls sit above Make video. The language control below the brief selects narration and per-language editions. The language selector in the header changes the interface. The compact UI and Full Studio share the current draft when switching between them in the same tab.

## Full Studio and Motion Lab

**Full Studio** opens the original simple and manual workspaces, including scene code, provider accounts, materials, long-form batches, retries, montage, metrics, and feedback. Its Clipseed brand link returns to the compact workspace. **Motion Lab** opens the movement library, saved reels, previews, notes, and revisions. [Full Studio](http://127.0.0.1:3210/studio/) · [Motion Lab](http://127.0.0.1:3210/motion-lab/)

The writer, render queue, published files, and project history use this checkout. Provider account settings are available in Full Studio. This installation defaults to the signed-in Codex writer. Other writer and voice services use their own credentials. Blender and Chatterbox use this machine’s installed GPU runtimes. Run `./start.sh --check-gpu` to check both.

## Project files

Studio reads its [style guides](prompts/styles/) when it builds writer instructions. The [UI redesign brief](prompts/ui-redesign.txt) lives alongside the other prompts. For local fitness settings, copy the [example configuration](config/studio-private.example.json) to `studio-private.json` in the project root.

## Development and comparison

The installed desktop copy includes Node.js 24, FFmpeg, npm dependencies, and a Python 3.12 virtual environment. For development commands in this checkout, put the bundled tools on the shell path.

```sh
export PATH="$PWD/.runtime/node/bin:$PWD/.runtime/ffmpeg/bin:$PWD/.venv/bin:$PATH"
npm run typecheck
npm test
```

With both desktop apps running, `node scripts/compare-studio.mjs` compares route registrations, rendered Full Studio pages, and published catalogs. It accepts the original source folder, original URL, and Clipseed URL as positional arguments.

The feature comparison records the scope and results of the checks. [Feature comparison](ui/clipseed/comparison.html)

## Why a reel was retried or flagged

Every check a production runs (script, storyboard, drawings, frame review, repairs) writes one line to the run log in `renders/.runs/`. `node scripts/runlog.mjs` counts them per style and stage for the last 14 days, with the commonest causes; add a number for fewer days, or `--run ID` with a writer task or render job ID to read one production in order.

A finished reel whose frame review still objects is published and marked as flagged with the reason, so it can be watched before deciding to remake it. Rules a style learned from flagged reels live in [prompts/lessons](prompts/lessons/) and can be edited or deleted.

## Updating Clipseed

Open **App updates** (the download icon in the compact header) to check the latest stable release from `gitacc908/Clipseed`. Review the version and notes, then choose **Install and restart**. Active jobs must finish first. Clipseed verifies the GitHub asset’s SHA-256, prepares changed dependencies locally, and checks the restarted server. A failed startup triggers rollback.

Updates download application files and the reusable style artwork included in the release. Each user’s own generated art, renders, job history, Motion Lab work, agent workspace, credentials, and browser drafts stay on their machine. The button never stages, commits, or pushes files. When publishing from an author checkout, review staged files. The source repository already tracks a sample agent scene and Motion Lab rules, so manually committing edits to those paths would publish them independently of the updater. An installed copy receives the application package. A Git checkout on `main` fast-forwards to the exact release commit. If local edits conflict, the checkout has diverged, or the release would change a private workspace path, Clipseed stops and reports the reason. A local `updates-disabled.flag` or `STUDIO_UPDATES_DISABLED=1` disables updates.

### Publishing an update

Commit the app changes and matching version numbers in `package.json` and `package-lock.json` (for example with `npm version patch --no-git-tag-version`), then push to `main`. The **Publish Clipseed update** workflow builds `Clipseed-update.tar.gz` from committed application paths and publishes a GitHub Release for that version. Generic distributable media can also go in `public/bundled/`. The workflow can also be run manually on `main`. Publishing requires GitHub Actions with permission to write repository contents. Use a new version for each release. This workflow also works for a first release.

**Publishing style artwork.** Commit updated Anime character packs, Chalkboard Gym art, registered movement strips, and Second Look scenes in their existing library locations. Studio reads them there after an update. Existing tracked artwork can be staged normally. For a newly approved movement or Second Look entry, use `git add -f -- <exact-entry-directory>` to select its image and metadata together. Local generations are ignored by default in these libraries. Drafts, pending candidates, temporary builds, and render outputs are excluded from release packages. Push the artwork changes with the version bump.

If a published change collides with a user's different artwork at the same path, the updater reports the filename. The user can move their copy aside and retry. Portable installs use fingerprints from the installed release to recognize stock artwork. A legacy portable copy with no recorded fingerprint gets the same conflict protection for an existing, differing file.

Older installations need this updater code once before they can receive releases from the button. For an existing Git checkout, download the updater with a fast-forward after it is published, then restart Clipseed. Other installations can start from a copy of that version.
