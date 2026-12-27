# Clipseed

Clipseed is a local video studio for turning a topic or narration script into a finished MP4. The compact workspace keeps the brief, visual style, audio, preview, and Make video button on one screen. It follows the updated Stitch design for the Video Creation, Render & Export Hub.

## Open the studio

Double-click the **Clipseed** desktop launcher or run this from the app folder.

```sh
./start.sh
```

The launcher starts the server on loopback and opens the browser. Its default address is [Clipseed](http://127.0.0.1:3210/). If that port is occupied, the launcher prints the address it selected. Use `./start.sh --status` to see the address and `./start.sh --stop` to stop this instance. The Windows entry point is `start.cmd`.

## Choose a workspace

Use the header switch to choose **Shorts** or **Long-form**. In [Shorts](http://127.0.0.1:3210/?form=short), open **Browse styles** and choose **Flat Science** to preview a vertical science experiment. Long-form opens [Stories](http://127.0.0.1:3210/?form=long) with What If, If You Were, Deep Dive and Chronicle. Choose [BeamNG.drive](http://127.0.0.1:3210/long-form) beside Stories for the gameplay editor. Return with **Stories** or **Shorts**.

Shorts and Stories keep separate drafts, styles and output settings. They share Studio's asset manager, queue and finished library. BeamNG.drive has its own episodes, settings, templates, jobs and exports. Switching editors saves the draft and leaves jobs running.

### Produce a BeamNG.drive episode

1. Choose **New episode**. Enter a concept such as “Can a pickup jump three buses?” or select a saved plan. The local planner recognizes vehicle and obstacle names. Adjust chapter names, launch speeds, vehicles and opening cameras in **Plan**. A three-bus jump builds up from one bus to three. Pick a fixed count or let the director cycle through them. Defaults are 16:9, 1080p, 60 fps and a nine-minute target.
2. To use existing recordings, open **Footage** and rescan. Clipseed reads `~/Videos/BeamNG/Recordings` and `~/Videos/BeamNG/Bridge/takes` in place. The first visit imports the Six Crash Challenges master, thumbnail, cut points, chapters and YouTube text when available. Its cuts reference the finished mix so the original audio repairs survive.
3. For a new shoot, open **Capture** and run **Check now**. On this Linux installation, **Set up archived Lua pilot** copies the archived pilot ZIP and film script from `Bridge/automation` into the game's mods folder. Close BeamNG before installing. Open West Coast, USA in Freeroam, unpause, clear the drag strip and keep the game window size fixed throughout the shoot. Select the BeamNG profile and Gameplay scene in OBS with the existing `beamng-control/capture.lua` script. Check desktop audio, silence unrelated apps and turn off in-game music. OBS records desktop sound.
4. Choose **Test sound & picture** while the car is moving. The five-second OBS recording checks actual sound and frozen frames without changing the edit. **Stage & record this take** uses the selected setup. The full episode panel lists remaining takes and the next camera setup. **Record remaining takes & export** varies the cameras, selects highlights using vehicle speed loss, roll or visual motion, adds optional half-speed replays and exports after recording stops. A complete edit in the default 8–10 minute range needs no extra takes. If the game, capture source or sound fails, check **Jobs**, correct the problem and resume. You can also open the verified takes from a paused shoot as a separate draft. Restart the game after a graphics crash. The director never changes the display mode.
5. Select existing takes in playback order and choose **Auto-edit** to append checked highlights to one chapter. The checker flags missing or silent audio, long gaps and freezes lasting at least two seconds. Review flagged recordings before adding them manually. In **Edit**, adjust source times, select replacement audio and set the offset in milliseconds. Positive values delay sound. **Play cut** previews replacement sound and offsets using the export filters. Export checks the edit and links problems to their source cuts. Repair silent clips with a sound take before exporting.
6. In **YouTube**, open **Manual thumbnail & description** to pick a frame, edit the title and description and save the chapter text. **Export** writes an MP4, JPEG and YouTube text under `.long-form/exports/<job-id>/`. It never uploads to YouTube. **Exports** opens earlier versions. A paused render keeps its finished segments for the next attempt.

Episode state, presets and job checkpoints live in `.long-form/studio.json`. Preview proxies are in `.long-form/cache`. The server accepts `CLIPSEED_LONG_FORM`, `CLIPSEED_BEAMNG`, `CLIPSEED_GAME` and `CLIPSEED_OBS` for alternate data, archive, game user and OBS control directories. Run one server per data directory. To include the real-media and Chrome tests, set `CLIPSEED_MEDIA_TEST` to the BeamNG archive and `PULT_CHROME` to the Chrome executable, then run `node --test tests/long-form*.test.mjs` with the bundled Node and FFmpeg binaries on PATH. These tests use temporary storage and a simulated pilot and recorder.

### Automate a YouTube episode in BeamNG.drive

Open **Long-form → BeamNG.drive → YouTube**. The panel is also available at `/long-form?tab=YouTube`. Earlier plans, releases and vertical clips stay in **Production history** and **Jobs**. A local link of the form `/long-form?kit=<job-id>` opens the right project and result.

| Workflow | What happens |
| --- | --- |
| **Plan a video** | Start from your draft or choose a fresh challenge on an empty episode. Review the staging, five possible openings, title and cover pairs and a timed script. Choose an opening and apply A, B or C before filming. |
| **Film & finish** | Review the shoot, record missing passes, check the recordings, edit, mix and render. An optional opening shot leads up to the action. Turn on round labels for measured results when available. |
| **Finish the edit** | Use the timeline as it stands. Add optional English commentary, level the audio, verify the export and build the release kit. |
| **Package an export** | Select a finished export. Keep its original picture and sound. Prepare thumbnails, copy and optional vertical clips. Attach analytics here after publication. |

**Local templates** need no model account. **Studio** uses your selected writer and sends it the brief, shot information, available dialogue and optional examples and history. A fresh Studio challenge uses a separate writing call to design the setups. Local templates can fill missing ideas. A Studio writing failure stops a voiced edit before speech is ordered. The writing style is stored in this browser. Select an existing plan to keep its opening and title choices when they still fit the edit.

**Commentary style** starts on **Live streamer**. The driver can make a prediction, react to the actual landing and call back to an earlier mistake. Choose **Classic commentary** for a steady read. The browser remembers this preference. Both styles can produce a script without placing a voice order. See the [voice research notes](docs/research/beamng-commentary.md).

In **Long-form defaults**, turn on **Luke with vocal acting for new BeamNG videos** to start new projects with **Clipseed · BeamNG · Luke**, **Live streamer**, vocal acting and speech review. With this setting off, new projects keep the original soundtrack. Changing the setting leaves existing projects alone. In **Narration**, choose **Keep original audio** for game sound or **Show other voices** to switch narrators. Clipseed skips the default voice when the edit uses sound from one of its narrated exports. Check imported footage for existing speech.

**Speech review** starts on. In **Jobs → Review speech**, edit or clear a line. Live streamer offers six deliveries. They vary pitch, pace, emphasis and pauses. **Save for later** leaves the order paused. **Try line** asks before requesting a single sample. Use **Approve speech & resume** to order the episode. Compatible lines may share an order. Uncertain word boundaries can trigger separate orders. Turn off review to run through after the initial confirmation. Voice credits and writer usage may apply. A matching recording can be reused after a pause. Changing delivery can require new speech. A line that cannot fit its shot stops for editing. New YouTube renders lower the game during speech and target −16 LUFS with a two-pass mix. A finished export with embedded commentary, such as The Bus Stop, should keep its sound.

**Vocal acting** starts on for Live streamer with a compatible Lumean voice. To direct Luke’s performance, keep speech review on and open **Jobs → Review speech → Vocal acting**. The writer suggests occasional reactions. Pick a laugh, chuckle, gasp, sigh, breath in or breath out and place it before a word or at the end. Select individual words to emphasize, lift, lower, soften or give them a rising or falling pitch. Each word has three strengths. Use **Try line** to hear the timing. If an acting sample is too long, you can hear the whole take and save the draft. Edit the line before approving. Changing the words clears the line’s cues.

Reactions use Eleven v4 on that order. The saved voice template stays unchanged. Changing the text, reaction or line delivery can cost credits. Word edits run locally with Praat and can reuse a matching take. A warning tells you when Clipseed lacks reliable timing or a voiced sound for an edit. Listen before approving, especially if a reaction is close to a cut. Turn off **Vocal acting** to use the template’s regular model.

After watching an unvoiced **Film & finish** or **Finish the edit** release, choose **Add Lumean to this cut**. Keep the saved lines or request a Studio rewrite based on the existing footage. Only a rewrite calls the writer again. This option always pauses for review. Check the line lengths and confirm that the original sound has no dialogue. The new MP4 copies the selected export’s video stream, mixes new speech and creates captions. The project timeline and original release stay intact. No new game capture is needed.

**Captions** can come from a matching `.en.srt`, `.srt`, `.en.vtt` or `.vtt` alongside the master, a supplied timed file or the generated voice. An attached file takes priority. Optional English transcription uses a locally cached faster-whisper `base` model. Review the captions and suggested speech cuts. A quiet stretch of commentary can be where the crash happens.

**Release files** live in `.long-form/youtube/<job-id>/`. The ZIP includes the three title and cover pairs, text for upload, chapter times when usable, search suggestions, production notes, review checks, available captions and reports. The full MP4 is a separate download. Preview the first 30 seconds for a quick check against each title. Select a small cover to see the larger image and its title together. A recommended Short can be rendered automatically. Preview the other suggestions and use **Edit headline or opening picture** to change up to three words or start on a later shot for about 2.4 seconds. The portrait MP4 keeps the complete game frame, with its headline above and captions below. For paired attempts without speech, the lower band shows measured speeds and waits for the outcome before revealing each result. No upload or account change is performed.

**Audience feedback** is optional.

- For a channel comparison, attach a JSON array of `{"channel":"Channel name","title":"Video title","views":25000,"url":"https://www.youtube.com/watch?v=…"}` objects. The URL is optional. Use at least four distinct titles per channel. Up to 2,000 examples are accepted. The report highlights videos with at least twice the median views in the supplied channel sample. This comparison is sensitive to the age and selection of videos.
- With `YOUTUBE_API_KEY` in the server environment, enter up to five public channel handles instead. The lookup reads recent public uploads through the YouTube Data API and filters out ongoing streams and videos shorter than four minutes. Keep the key out of project files. No API key is needed to use a local examples file.
- For eligible videos, compare the pairs using [YouTube Studio’s A/B test](https://support.google.com/youtube/answer/16391400). Record the reported result under **Title & thumbnail → YouTube A/B test**. Match the letter to the actual title or cover tested. A local score never counts as a win. A tie or inconclusive result stays neutral. Clear the selection and save to remove a result.
- In **Package an export**, import a two-column [audience retention](https://support.google.com/youtube/answer/9314415) CSV for that release. The first column gives time in seconds, timestamps, percentages or fractions. The second gives audience remaining as percentages or ratios. Select the time unit if it is ambiguous. Use at least eight increasing positions, beginning near zero. The review links drops to the edit and available speech. New briefs can use recent ideas, the latest retention note and up to five recorded test results. Turn this off under research options.

The eight [YouTube Agent Skill](https://github.com/Jakeschincariol/youtube-agent-skill) modules and MIT license are bundled under `server/long-form/youtube/vendor`. The app uses the pinned scripts and specific editorial sections directly. No external skill manager is required. Run the isolated browser and media checks with `PULT_CHROME` set to the browser executable and `CLIPSEED_YOUTUBE_MEDIA_TEST=1 node --test tests/youtube-*.test.mjs`. They use temporary workspaces and cached or simulated voice and audience data.

#### Dedicated Windows recording from WSL

This optional setup is separate from **Capture** and the Linux pilot. Use **Film & finish → Windows · Steam & portable OBS** on a configured PC. Leave Steam open on an unlocked Windows desktop. Close BeamNG and OBS before starting. Clipseed checks the dedicated scene, starts both programs, records local 1080p60 MKV takes and closes only the processes it started. It copies finished takes to the BeamNG recording library. Allow space for recordings on both drives and the rendered edit. The player can preview the latest verified take on an empty episode. Pausing keeps verified takes and preserves the original take count through the final round. **Jobs → Refilm last round** can remove the most recent round’s new cuts from a paused shoot while leaving the recording files in place.

The dedicated profile supports the Covet, Pigeon, Scintilla, D-Series pickup and H-Series van on the West Coast drag strip. It can stage a concrete block wall or a ramp over one to three buses, followed by braking and a wall 65 metres beyond the ramp. The game supplies vehicle positions and contact times. Clipseed compares camera changes with the recording to align the result labels. The Scintilla uses a rolling start. A missed setup or an approach more than 5 km/h or 8% off target, whichever tolerance is larger, gets one retry. A wall pass checks the back of the vehicle against the original wall. A bus pass checks clearance, contacts and the final orientation. The lowest displayed successful approach speed covers only filmed passes.

**Car bowling** adds the city bus. Create an episode with “car bowling”, keep the suggested 8 min 24 s and leave replays off. Choose **Film & finish** with Windows capture. The editor can change the starting vehicle and prop in each round. Keep the existing plan when you want the tournament. The six vehicles each get one turn against ten traffic barrels, armchairs, fridges, oil drums, portable toilets and finally pianos. The target is 80 km/h, with measured speeds on the video. The Windows filming profile needs the supplied version 3 director.

**Scoring** uses the largest horizontal displacement of each prop’s center in the four seconds of screen time after contact. One meter earns one point per pin. A strike is ten points. The total includes completed throws, including crashes. Opening teasers and replays earn no points. Round graphics show the ten pins, clock and cumulative standings. If a pin misses by 20 cm or less the scorecard gives the closest margin. For a head-to-head second title, the thumbnail can show each vehicle’s throw against the same rack. Live commentary can react to the impact, then call the score after the clock ends. Keep the whole turn for accurate totals.

For an existing dedicated installation, put a local `windows.json` in the Long-form data folder, normally `.long-form`. Use absolute WSL paths without a trailing slash. For example,

```json
{
  "root": "/mnt/c/Users/NAME/Videos/BeamNG",
  "game": "/mnt/c/Program Files (x86)/Steam/steamapps/common/BeamNG.drive",
  "obs": "/mnt/c/Users/NAME/AppData/Local/Programs/ClipseedOBS"
}
```

- Use a separate `Filming/current` game profile under `root`, with a 1920×1080 game window. The supplied scripts are under `server/long-form/windows/lua`. Place `clipseedbus.lua` under `Filming/current/lua/ge/extensions` and `director.lua` under `Filming/current/scripts/clipseedbus`. The launcher loads the extension only for this session.
- In the separate **portable** OBS installation, use the `BeamNG` profile and scene collection. The current scene `Gameplay` needs one window capture source named `BeamNG Window` for `BeamNG.drive.x64.exe` with application audio enabled. Disable global audio devices. Use Simple output, MKV, 1920×1080 at 60 fps and the `Recordings` directory inside `root`. Put `capture.lua` in `root/ClipseedControl` and load it in portable OBS under Tools → Scripts. Close OBS before running a shoot.
- The configuration describes an existing installation. Clipseed does not download Steam, the game or OBS, replace a personal OBS profile or change the display mode. Use the dedicated Windows profile only on a machine with Windows interop available to WSL.

## Create a reel

1. Choose **Topic prompt** or **Paste script**. New short drafts start in Gym Motion.
2. Choose the style and audio. Chatterbox is the default narrator. Manual cues open a field for giving the writer specific shot or pacing instructions.
3. Press **Make video**. The Render tab follows the writer, artwork, audio, and render job. Open a completed export to play or download the MP4. The arrow in its player opens that moment in Motion Lab.

The resolution, frame rate, and aspect ratio controls sit above Make video. The language control below the brief selects narration and per-language editions. The language selector in the header changes the interface. The compact UI and Full Studio share the current draft when switching between them in the same tab.

## Full Studio and Motion Lab

**Full Studio** opens the original simple and manual workspaces, including scene code, provider accounts, materials, long-form batches, retries, montage, metrics, and feedback. Its Clipseed brand link returns to the compact workspace. **Motion Lab** shows saved reels alongside their storyboards. Choose a passage to jump to it in the video. [Full Studio](http://127.0.0.1:3210/studio/) · [Motion Lab](http://127.0.0.1:3210/motion-lab/)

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

**Publishing style artwork.** Commit the artwork and pack descriptions for the current styles together. Studio reads them after the update. Keep personal artwork and render outputs out of release packages.

If a published change collides with a user's different artwork at the same path, the updater reports the filename. The user can move their copy aside and retry. Portable installs use fingerprints from the installed release to recognize stock artwork. A legacy portable copy with no recorded fingerprint gets the same conflict protection for an existing, differing file.

Older installations need this updater code once before they can receive releases from the button. For an existing Git checkout, download the updater with a fast-forward after it is published, then restart Clipseed. Other installations can start from a copy of that version.
