# What If · A 3D world with 2D actors

Clipseed Long form, 25 December 2026. The hybrid renderer now runs in Studio. See [verification results and remaining work](../../NEXT_SESSION.md). The [first pilot](long-form-plan.md) remains available for comparison. The original design and acceptance criteria follow.

**Keep the physical action continuous across camera cuts.** A suitcase can leave the floor, stay in the air while the camera looks at the fridge, then come down on the same cracked tiles. The character's fingers should stay wrapped around the same handle through every cut.

[Explore the five-shot staging sketch](what-if-staging.html) · [Jump to the delivery order](#delivery-order)

## What to take from the reference

| Watch | What makes it work | Direction for What If |
|---|---|---|
| [Street to apartment, 0:12](https://www.youtube.com/watch?v=iXuoXLEKPcY&t=12s) | Near leaves rush past the camera. Distant buildings move slowly. The move tells us where we are going. | Use a real camera path through a modeled set for travel and reveals. |
| [Kitchen, 0:19](https://www.youtube.com/watch?v=iXuoXLEKPcY&t=19s) | Floor lines, window light and shadows give the room depth. A simple outlined silhouette makes the effort legible. | Keep the room dimensional, with soft edges and a clear light source. Use fewer tones on the actor, dark coloured outlines and readable hands. |
| [Detail and reaction, 0:22](https://www.youtube.com/watch?v=iXuoXLEKPcY&t=22s) | The detail answers a physical question. The wider view lets us see the consequence. | Let a hand, foot or object motivate a cut. Hold the camera still when the movement inside the frame is the joke. |
| [Rescue, 18:45](https://www.youtube.com/watch?v=iXuoXLEKPcY&t=1125s) and [reunion, 19:34](https://www.youtube.com/watch?v=iXuoXLEKPcY&t=1174s) | An early movement returns with a new purpose. The edit slows when people can finally react. | Save the setup's camera, pose and prop for the callback. Change the outcome. Leave room for eye contact and a breath. |

The creator's production tools are unconfirmed. Keep the original What If cast, sets and stories. Use the reference to judge staging, movement and timing.

## Where to spend the render time

**Keep Blender as the source of the world. Give Studio a library of views it can combine with animated actors.** Each saved view includes its camera, floor marks, lighting, foreground layers and interaction points. A flat backdrop alone loses that information.

| Approach considered | Strength | Limitation | Decision |
|---|---|---|---|
| One illustration per angle | Quickly covers unusual places | Room layout, props and grip can change at each cut | Occasional noninteractive inserts only |
| A live Three.js scene in each render worker | Free camera placement and quick changes on capable hardware | The local production browser failed a WebGL2 probe. Parallel workers would each need a graphics context. | Revisit for interactive layout after a hardware test |
| Render the complete room in Blender every frame | Can handle arbitrary motion, light and occlusion | High repeat cost for held shots and language editions | Reserve for short movements that expose new geometry |
| **Blender views, moving parts and 2D acting** | Consistent perspective, reusable detail shots and cheap retiming | Requires calibrated cameras and deliberate foreground ordering | **Build first** |

Three checks informed the choice.

- **Camera.** In the [motion study](toi-storyboard.md#camera-motion-check), 262 of 784 estimated reference shots had steady edges. Only one of the pilot's 21 shots did. The current renderer adds a push to every view. Give each camera a reason to move.
- **Time.** Blender 5.3 took 13.9 seconds to construct the existing kitchen here. Three in-memory renders of the same 1280 × 720 view with Cycles on CPU, 12 samples and persistent data took 4.31, 4.25 and 4.18 seconds. At that median, rendering the room 2,160 times for 90 seconds at 24 fps would take about 2½ hours. This is a cost illustration for one machine, excluding compositing, file writes and voice work. Moving shots and GPU rendering need separate measurements.
- **Portability.** The existing headless Chrome binary returned no WebGL2 context with the renderer's launch flags. A prebuilt kitchen should play on a clean installation without Blender or WebGL. Custom camera paths can use Blender at asset build time.

## First proof · repair the last 157 frames

Use [the saved pilot](../../renders/whatif_001.mp4#t=21.37) and [Motion Lab job my2twh7xb274](http://localhost:3210/motion-lab/?job=my2twh7xb274) as the baseline. Keep the original job intact. Reuse its narration and cut boundaries for a separate comparison. This isolates the visual changes before testing a fresh story through Studio.

The existing shot at 23.98 starts another lift during “set it back”. At 24.40 the wide case with a mountain sticker becomes a tall ribbed case in a new drawing. The fridge has also closed again. The writer currently has no lowering action, and it cannot carry the door's state into a new view.

| Existing time | Frames at 24 fps, inclusive | Proposed picture | What carries over |
|---|---|---|---|
| 21.37–22.90 | 513–549 | Low wide. Both feet brace. The bag unexpectedly floats up and drifts to the right. The elbows follow. | The ring stays on the floor. The shadow moves with the bag and softens as it rises. |
| 22.90–23.98 | 550–575 | Cut to the fridge. Its door swings on a visible hinge. Cool light spills across the tiles. | The case stays raised off camera. The door stays open. |
| 23.98–24.40 | 576–585 | Hand detail. The weight settles into the fingers as the handle starts down. | Continue from the raised position. Keep both grips attached. |
| 24.40–25.32 | 586–607 | Floor detail. Wheels descend into the old ring, touch down near the spoken word “ring” and settle. | Same case, floor mark, light and direction of travel. Release after contact. |
| 25.32–27.92 | 608–669 | Hold the face. Eyes go from the floor to the open door, then the shoulders relax. | No automatic zoom. The expression finishes the thought. |

**Pass condition.** With sound off, a viewer can tell what rose, what opened and where the bag landed. With narration, each reveal lands on the intended phrase. A cut never restarts a gesture. There are no newly generated full-screen illustrations in these five shots.

### Why the bag has to move sideways

Open the [staging sketch](what-if-staging.html) in a browser and switch between the two paths. The left image comes from the existing local video. The proposed layout on the right stays usable without that file.

The set defines a lower door 116 cm wide and 17 cm deep, assuming a metre per Blender unit. For this test, put the hinge on the front left and use a 54 × 28 cm case. Start its centre 103 cm right of the hinge and 23 cm toward the camera. A 32 cm vertical lift leaves the case at door height. With only 9 cm between the case and the door, the panel hits it after about 4½ degrees.

The proposed lift also moves the case 58 cm right and 25 cm toward the camera. The nearest case corner then sits 138 cm from the hinge, beyond the door's 117 cm outer radius. Open the door fully before moving back. I checked both rectangular footprints from 0 to 90 degrees in 0.1-degree steps. These dimensions are a starting pose. Check the actor's reach, the handle, wall clearance and the final meshes in the animation test.

## How the parts fit

### 1. Author the room and props once

- Split set construction from the single image export in `scripts/whatif-set.py`. Keep the furnished kitchen, window and lighting. Give the lower fridge door a pivot, a visible interior and a light. Place the cracked ring on one floor tile in the same coordinate system.
- Build one original, wide orange suitcase with the existing sticker, wheel spacing and handle. Give it named grip points, wheel contact points and a tag attachment. Render it separately from the room so it can move. Retain the same mesh and materials for close-ups.
- Start with five true perspectives for the proof. Use a low wide, a view of the door, close views of the handle and wheels, and a reaction angle. For each view export the clean background, any foreground cutouts, the camera projection and the positions of important points. Render prop layers with transparency and separate contact shadows. Keep the sticker on the correct side through angle changes.
- Use a fixed view for holds. Store short sequences of door and prop positions for repeated actions. For a moving camera, export a matched image, projection and foreground mask for each frame. A move that reveals the side of a cabinet needs actual geometry. Apply the same framing to every layer.

### 2. Let the action outlive the shot

Keep one storyboard entry per narration passage for compatibility. Within it, describe **events** and **views** separately. An event changes the world. A view selects what the audience sees. The same event can span several views and passages.

| Part | Example for the pilot |
|---|---|
| Starting state | Kitchen, case on the cracked ring, both hands gripping, fridge shut |
| Events | Float on “floats”, swing on “swings”, lower on “set”, land on “ring”, then release |
| Views | Wide → door → fingers → wheels → face |
| Ending state | Case resting in the ring, hands free, door open, hero relieved |

Let the writer choose intent, actors, objects and spoken cues from a catalog of supported actions. The renderer owns joint positions, physical limits, camera paths and timing. Carry the ending state and unresolved callbacks across the current eight-passage planning batches. Track which characters know a fact separately from what the viewer has seen.

Before generating artwork, check that the action is possible. A bag cannot be lowered from the floor. A free hand cannot release a grip. A door needs space to open. If the requested move is unavailable, try a supported staging of the same event. Flag the missing move if the meaning would change. Never substitute a different action just because it has a similar name.

After recording, resolve phrase and occurrence against the actual word times. Allow anticipation before a cue, contact on the cue and a short recovery after it. If time is tight, remove a redundant view before compressing an essential action. Carry explicit values for position, grip, gaze, door angle and floor marks into each frame so a worker can start in the middle.

**Integration details for the first build**

- Preserve the existing `WhatIf` wrapper and literal `shots` array that Motion Lab reads. Put the version, place, events and views on each new passage. Unversioned passages keep their original `beats` behavior. Reject mixed versions within one job.
- Give each event an ID, subject, target, action, cue and completion condition. A camera view refers to an event and a registered angle. Repeating an angle cannot replay an event. An event can finish while it is off screen.
- Compile the recorded timing once into compact tracks before rendering. The renderer samples a track by absolute frame number. Save the tracks and asset versions with the job. Avoid a mutable scene that depends on the order in which browser workers request frames.
- In `server/multilingual.js`, preserve the sequence of event IDs, targets, views and assets. Remap each cue to its translated phrase and occurrence within the passage. Resolve it again after recording. Test repeated words and a language without whitespace between words.

### 3. Make the 2D actor belong in the room

- Retain the expressive SVG face. Add three-quarter and profile drawings, side-specific hands, bent elbows, heel and toe pivots, and a brief turn pose. Use separate far and near limbs. Let the eyes lead the head and the hips lead a change of weight.
- Project the floor and handle points through the selected camera. Plant each supporting foot until a deliberate step or slip. Solve elbow bends from shoulder to grip. Move the body when a target is beyond reach. Show fingers in front of the handle and the palm behind it.
- Use floor shadows beneath shoes and wheels, a light tint from the window and a cool edge when the door opens. Split foreground layers only where something passes in front of an actor. Check visible faces for every frame, including camera travel. Keep overlays, props and effects clear of them.
- Add the next character only after one actor can touch an object convincingly. Give the second character an independent gaze, a listening pose and a reaction delay. Test a handoff with one owner before and after the transfer.

### 4. Fit a new story to the library

Before writing chapters, list what the ending needs the audience to recognise. Work backward to the first appearance of each place, object, relationship and movement. Reserve the same assets for those returns. For pasted scripts, make this list from the supplied words.

| Story need | Studio's first choice | If something is missing |
|---|---|---|
| A familiar room at another time of day | Reuse the room layout, camera positions and prop locations. | Build a lighting variant. Keep door direction and floor marks fixed. |
| A new place used for several actions | Assemble a reusable set from walls, openings, furniture and named interaction points. | Build only the surfaces that the chosen cameras can see. Review a wide and a reverse angle together before recording the episode. |
| A place seen once from a distance | Use a registered establishing view. | Commission one original background through the existing asset pipeline if the shot needs no physical interaction or parallax. |
| A new recurring prop | Specify its size, grip, moving parts and resting position. | Add the prop to the library and test the hardest contact first. A new drawing alone cannot certify that a character can use it. |
| A new action | Combine known movements such as approach, reach, grab, slide and release. | Preview a new motion if the meaning depends on a special pose. Surface any unresolved move before spending time on the rest of the episode. |

The next two reusable places should form a connected route, for example a hallway and a street entrance. That gives the camera a reason to travel and lets Studio test distance, screen direction, a second character and a return to the starting room in one short production.

## Delivery order

| Milestone | Work in Clipseed | How to accept it |
|---|---|---|
| 1. Preserve existing work | Version the board in `server/board/whatif.js`. Keep existing boards on their current renderer. Validate both writer output and direct submissions in `server/params.js`. | The original job still opens in Motion Lab. Tests reject impossible transitions and retain a raised case through a cutaway and a planning batch boundary. |
| 2. Prove the ending | Build the kitchen views and prop layers. Resolve the timed events after `server/pipeline/props.js` and before parallel frame rendering. Use `src/whatif` to project and composite the actor. | Pass the five-shot test above. Compare frame 576 rendered directly, after frame 575 and in a separate worker. At 720p, aim for at most two pixels of drift between a planted foot or gripping hand and its projected contact point. |
| 3. Prove actual depth | Build one short sideways camera move past a foreground counter. Compare it with a fixed camera on the same performance. | Near and distant features move differently. A newly visible surface appears. Occlusion, shadows and hands stay aligned. Keep the fixed view if it tells the story better. |
| 4. Prove a new story | Register a second connected location, a supporting actor and a prop handoff. Use Studio's regular topic, writer, narration, asset and render flow for a fresh 90-second story. | Studio selects the shots. Verify the published MP4 and Motion Lab job. Check setup and callback muted, then with narration and effects. Report any manual fixes. |
| 5. Prove scale | Try a second language, cancel and resume a render, then test an outline longer than six minutes before targeting 20 minutes. | Preserve object identity, cue meaning and coverage. Compare cold and warm render time, unique drawings, cache hits, disk use and cost per finished minute. Use those figures to budget the long episode. |

### Production safeguards

- **Asset ownership.** Give rooms, actors and props stable IDs and versions. Key rendered assets by set, light, camera, prop state, resolution and renderer version. Snapshot the chosen versions into the job. Generate new set dressing through the existing art pipeline. Keep a recurring prop or character on its registered design.
- **Preview and export.** Use the same timed data in Studio, parallel workers and the standalone preview. The current board view in Motion Lab plays the saved MP4. Add beat navigation there after timing is stable. Record missing assets, continuity errors and the exact frames to review.
- **Distribution.** The current Git release filter skips the three built-in `public/whatif` images. Include approved set assets and manifests in `scripts/release-files.mjs` and test a clean install. Keep generated libraries, temporary frame sequences and personal jobs out of releases.
- **Long-form controls.** Keep the current target length and voice choices. Show cast, locations, missing actions and estimated new artwork before a long render. Offer a short preview of the hardest interaction. Keep lens settings and joint controls internal. Scheduling and short-form styles stay unchanged.

**First build decision.** Start with the failing “set it back” sequence. Once it holds together across cuts, test which parts transfer to drawers, dropped objects and handoffs.
