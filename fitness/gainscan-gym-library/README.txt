GainScan Gym Library
====================

This is the local exercise asset collection for GainScan content in ReelPilot.
Open index.html through a local HTTP server to browse clips. For automation,
read library.json and resolve every file path relative to this directory.

To request a clip by name, use the library name and exercise ID, for example
“GainScan Gym Library / air-squat”. The ID stays the same when a source motion
gets a finished GainScan animation.

For a render, select an exercise with status "ready" and load its glb. It
contains the textured GainScan character, exercise animation and the equipment
used for that exercise. The animation and durationSeconds fields describe
playback. For a Blender edit, character.rig contains the squat and curl
actions named in the catalog. All 44 clips are available as individual
animated GLBs for browser playback or import into Blender. The Rokoko motion-pack
clips include the selected source time range in seconds.

Each source field points to the recorded FBX. Entries with status "source"
still need to be fitted to GainScan before rendering. The 22 motions from
Anderson Rohr's pack are the Rokoko Default versions. See collections in
library.json for provenance. Keep the original pack private when sharing
finished content.

The Mixamo fitness FBXs are in motions/mixamo-fitness. The catalog marks
SkinTokens-weighted clips and distinguishes setup, repetitions, and finish
motions. The second Air Squat download contains the same motion and is listed
as an alternate source on the existing entry.

Making a narrated workout in ReelPilot
--------------------------------------
Select Fitness in ReelPilot, open the script step and choose GainScan workout
lesson. Add the exercises in teaching order. Each section has a camera angle,
narration, an optional form cue and space for sets, reps or tempo. Repeat an
exercise with another view to explain a different phase. Choose a voice or
upload recorded narration in Sound, then select Render workout video.
Draft 3D quality gives a faster review at half the selected 3D resolution.

ReelPilot imports the animated GLBs into Blender and times each demonstration
to its narration paragraph. Repetitions loop. Setup and finish clips hold their
last pose. The Playback control overrides either behavior. ReelPilot exports
a 9:16 MP4 with captions and the selected sound. It uses the configured BLENDER executable or the installed Blender
runtime. This workstation also has a GainScan-specific Blender runtime link.
