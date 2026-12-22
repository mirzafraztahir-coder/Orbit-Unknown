# The Last Watch: character designs v1 (for approval)

| File | What it shows |
|---|---|
| `cast-lineup.png` | All four crew plus LUMEN, at their relative heights |
| `sheet-mira.png`, `sheet-elias.png`, `sheet-kai.png`, `sheet-rafi.png` | Full body (3/4 and back), plus front, 3/4 and profile face views |
| `expressions-lipsync-shapes.png` | Neutral, the "AH", "OO" and "EE" mouth shapes, worried, smile and blink, for every character |
| `mira-lipsync-test.mp4` | Mira speaking a line from the script, with automatic lip-sync from the voice track |

How it works (`source/`):
- `chars.js` builds each character procedurally in three.js with a rig: eyelids and blinks, gaze, eyebrows (raise, worry, angry), the mouth (open, wide, smile), and the neck, chest, shoulders, elbows, hips and knees.
- `visemes.py` turns a voice recording into per-frame mouth shapes. Loudness sets how open the mouth is, and the sound's frequency content picks "EE"-like or "OO"-like shapes.
- `talk.html` + `talk.js` render a speaking shot. `sheet.html` + `shoot.js` render the sheets.
