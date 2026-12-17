# The Last Watch: trailer source

The 100-second 3D trailer for the script in `scripts/the-last-watch-45min-3d-script.md`, rendered entirely in the browser with three.js.

- `index.html` + `main.js`: the 3D scenes, shot timeline, HUD, subtitles and ECG overlay. `renderFrame(t)` draws the frame at time `t` in seconds.
- `render.js`: Playwright driver that saves one JPEG per frame at 24 fps (`node render.js full 0 2400`).
- `tts.py` + `lines.txt`: voice lines generated with Microsoft Edge neural voices (`edge-tts`).
- `audio.py`: synthesises the score and sound design (drone, heartbeat, hits, piano motif, ECG, SOS) and mixes in the voices.

To rebuild:
1. `npm i three@0.170.0`
2. Download the Orbitron and Inter fonts into `fonts/`.
3. Serve the folder with `python3 -m http.server 8765`.
4. Run `render.js`, then `audio.py`.
5. Encode with `ffmpeg -framerate 24 -i frames/f%05d.jpg -i audio.wav ...`
