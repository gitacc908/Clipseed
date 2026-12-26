# Render The Rat Bonus

Work in a fresh extracted folder. Review the code before running it. Use Node 24 with npm, Python 3 with pip, Chrome with WebGL2 and FFmpeg with libx264. The first install downloads dependencies. Run these commands from atlas-toons.

    npm install
    python -m pip install numpy
    cd example
    node run.mjs
    python score.py

The example expects the standard Chrome path under Windows Program Files. Set the CHROME_PATH environment variable to your Chrome executable on other systems. Set SIZE to 360 for drafts. Leave it unset for the 1080 pixel master. Captions use Arial Black when installed.

Inspect v0.jpg through v35.jpg and listen to master.wav. To test a short movement, run node run.mjs 0 120 for two seconds. The second frame number is exclusive. For the complete film allow several GB for frames, then run the following from example.

    node run.mjs 0 2898
    ffmpeg -framerate 60 -i threeframes/%d.jpg -i master.wav -vf format=yuv420p -c:v libx264 -crf 17 -preset veryfast -af loudnorm=I=-15:TP=-1.5:LRA=8 -ar 48000 -c:a aac -b:a 192k -movflags +faststart film.mp4

## Editing guide

The scene runs for 48.3 seconds. The lines array groups captions with vertical bars. The cuts array ends at the film duration. The stage function receives a shot number and a progress value from zero to one. Use world for sets, human and rat for rigs, and look for the camera position and target.

For a new soundtrack supply fixed.wav as a standard mono 24 kHz 16-bit PCM WAV. Update the sample count N in score.py and align sound cues, caption times and cuts to the new recording. The renderer uses 60 frames per second. Adjust the final frame number accordingly and render in a fresh directory so older frames cannot extend the export.
