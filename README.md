# Clipseed

Clipseed is a local video studio for turning a topic, story premise, or narration script into a finished MP4. The compact workspace keeps the brief, visual style, cast, audio, preview, and Make video button on one screen. It follows the updated Stitch design for the Video Creation, Render & Export Hub.

## Open the studio

Double-click the **Clipseed** desktop launcher or run this from the app folder.

```sh
./start.sh
```

The launcher starts the server on loopback and opens the browser. Its default address is [Clipseed](http://127.0.0.1:3210/). If that port is occupied, the launcher prints the address it selected. Use `./start.sh --status` to see the address and `./start.sh --stop` to stop this instance. The Windows entry point is `start.cmd`.

## Create a reel

1. Choose **Topic prompt**, **Story premise**, or **Paste script**. A story premise selects Second Look. The other public styles are Chalkboard Gym and Anime Explainer.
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
