"""Orbit Unknown: locally generated original astronomy illustrations, 20-second cinematic Short.
Recovery note: push-triggered build for the 2026-11-07 evening edition after missing scheduled production.
No manual uploads, no legacy cartoon templates, and no publication in this script.
Morning recovery build requested 2026-11-08 after GitHub cron did not produce an edition.
Illustrations depict hypothetical scenarios and are not real footage.
"""
import asyncio
import hashlib
import json
import math
import os
import random
import re
import subprocess
import wave
from datetime import datetime, timedelta, timezone, date
from extra_episodes import EXTRA_TOPICS
from short_narration import SHORT_LINES
from io import BytesIO
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps, ImageStat

try:
    import edge_tts
except ImportError as exc:
    raise SystemExit("QUALITY GATE: edge-tts missing; refusing robotic narration") from exc

ROOT = Path("outbox")
FRAMES = ROOT / "frames_cinematic"
W, H, FPS, SECONDS = 720, 1280, 20, 20
SCENES = 5
LEAD_IN = 0.15         # silence before the first line
GAP = 0.12             # pause between lines
MIN_SCENE = 2.0        # shortest time any picture stays on screen
MAX_STRETCH = 1.18     # most we will speed narration up (old 40s build allowed 1.17)
VOICE_RATE = "+12%"
PKT = timezone(timedelta(hours=5))
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "OrbitUnknownScienceShorts/1.0 (NASA media attribution)"})
TIMEOUT = (12, 30)

# Each entry has five distinct documentary shots, lines of narration and visible captions.
# The topic rotates deterministically and cannot repeat on consecutive days.
TOPICS = [
    {"slug":"earth-rings","title":"What If Earth Had Rings Like Saturn?","beats":[
        ("What if Earth suddenly had magnificent rings, just like Saturn? Our night sky would never look the same.","WHAT IF EARTH HAD RINGS?","planet earth blue marble space"),
        ("Imagine vast shimmering bands overhead, visible from the ground, but looking different at different latitudes.","A SKY TRANSFORMED","earth horizon atmosphere space"),
        ("Those rings could contain countless fragments of ice and rock, each racing around our planet.","BILLIONS OF ORBITING PIECES","saturn rings Cassini"),
        ("Their shadows could sometimes reduce sunlight reaching parts of Earth, affecting the world beneath them.","SHADOWS ACROSS EARTH","earth from space clouds shadows"),
        ("Satellites would face new hazards. Beautiful from below, but far more complicated for space travel.","BEAUTIFUL, BUT DANGEROUS","earth satellites space station")
    ]},
    {"slug":"sun-vanished","title":"What If the Sun Vanished?","beats":[
        ("What if the Sun vanished instantly? On Earth, everything would still look normal for eight minutes.","THE SUN DISAPPEARS","sun solar observatory"),
        ("Then the last sunlight would pass us, and Earth's sunlit side would fall into darkness.","EIGHT MINUTES LATER","earth city lights night space"),
        ("That is also when changes in the Sun's gravity would reach Earth, ending our familiar solar orbit.","GRAVITY'S DELAY","earth solar system planet orbit"),
        ("Without sunlight, temperatures would fall over time, and oceans would eventually freeze from the surface.","A WORLD GROWING COLDER","earth polar ice from space"),
        ("Geothermal energy might sustain small groups underground. But survival would be extraordinarily difficult.","COULD ANYONE SURVIVE?","earth aurora stars space")
    ]},
    {"slug":"moon-vanished","title":"What If the Moon Vanished Tonight?","beats":[
        ("Suppose the Moon disappeared tonight. The sky would darken, but Earth would not instantly collapse.","THE MOON IS GONE","full moon lunar surface"),
        ("The Moon creates much of our ocean tide, so tidal patterns would change significantly.","OUR TIDES WOULD CHANGE","earth ocean coastline space"),
        ("The Sun would still produce tides. So the sea would never simply stop moving.","THE SUN STILL MAKES TIDES","ocean earth from orbit"),
        ("Over much longer timescales, Earth's tilt could become less stable without the Moon's influence.","EARTH'S TILT MATTERS","earth tilt axis space"),
        ("The result would be a different world, but not an instant doomsday. Would you miss it?","NOT AN INSTANT APOCALYPSE","Earthrise Apollo 8 moon")
    ]},
    {"slug":"jupiter-dive","title":"What If You Fell Into Jupiter?","beats":[
        ("What would happen if you tried to fall through Jupiter's giant swirling clouds?","FALLING INTO JUPITER","jupiter planet Juno"),
        ("There is no familiar solid ground waiting beneath that spectacular cloud cover.","NO SOLID SURFACE","jupiter clouds great red spot"),
        ("As you descend, pressure and temperature rise to crushing, unimaginable levels.","PRESSURE KEEPS RISING","jupiter atmosphere Juno clouds"),
        ("Deep inside, hydrogen behaves in strange ways, potentially becoming a conducting metallic fluid.","STRANGE DEEP INTERIOR","jupiter planet Juno"),
        ("Jupiter is breathtaking from space. But it is definitely not a planet you could land on.","A WORLD WITHOUT LANDING","jupiter planet Hubble")
    ]},
    {"slug":"saturn-rings","title":"What If Saturn Lost Its Rings?","beats":[
        ("Imagine looking at Saturn one morning, only to discover that its legendary rings are gone.","SATURN WITHOUT RINGS","saturn Cassini rings"),
        ("The rings contain enormous numbers of icy particles, orbiting in a thin, wide disk.","ICE IN ORBIT","saturn ring details Cassini"),
        ("Without them, Saturn would still remain an enormous gas giant with magnificent cloud bands.","THE PLANET SURVIVES","saturn globe Cassini"),
        ("Its moons would continue their journeys, though their interactions with ring material would change.","SATURN'S MANY MOONS","saturn moon Titan Cassini"),
        ("The solar system would lose one of its greatest sights. Which view would you prefer?","A COSMIC LOSS","saturn planet NASA")
    ]},
    {"slug":"mars-ocean","title":"What If Mars Had an Ocean Today?","beats":[
        ("Imagine oceans rolling beneath the pink skies of Mars, where dry plains stretch today.","OCEANS ON MARS?","Mars planet surface panorama"),
        ("Ancient Martian landscapes preserve powerful evidence that water once flowed across the planet.","WATER ON ANCIENT MARS","mars ancient river delta Perseverance"),
        ("But liquid oceans today would need a dramatically thicker atmosphere and much warmer conditions.","A THICKER ATMOSPHERE","Mars planet surface panorama"),
        ("Even with blue seas, intense radiation and other challenges could still threaten life.","WATER IS NOT ENOUGH","Mars planet NASA orbiter"),
        ("Could humans someday build a new world there? The physics makes it very difficult.","THE RED PLANET REIMAGINED","Mars planet full disk")
    ]},
    {"slug":"nearby-supernova","title":"What If a Star Exploded Near Earth?","beats":[
        ("What if a nearby star exploded in a brilliant supernova? Distance would determine everything.","A STAR EXPLODES","supernova nebula Hubble"),
        ("From far enough away, the blast would be an extraordinary light in the night sky.","A COSMIC FLASH","supernova remnant telescope"),
        ("But very close explosions can release radiation capable of damaging Earth's atmosphere.","DANGEROUS RADIATION","stellar explosion remnant nebula"),
        ("Our protective atmosphere matters enormously, but it cannot stop every possible cosmic threat.","EARTH'S PROTECTIVE SHIELD","earth atmosphere sunrise space"),
        ("Fortunately, truly dangerous nearby supernovae appear very uncommon. Space is both beautiful and immense.","DISTANCE IS OUR SHIELD","milky way stars galaxy")
    ]},
    {"slug":"two-moons","title":"What If Earth Had Two Moons?","beats":[
        ("Imagine two brilliant moons hanging over our cities every night.","TWO MOONS ABOVE US","full moon lunar NASA"),
        ("Both moons would pull on Earth's oceans, making tides more complicated.","TWICE THE GRAVITY?","earth ocean space"),
        ("The exact effects would depend on each moon's size, distance, and orbital path.","ORBITS DECIDE EVERYTHING","moon earth spacecraft"),
        ("Some configurations might remain stable, while others could evolve into dangerous gravitational encounters.","A DELICATE DANCE","moon surface earth sky"),
        ("A second moon sounds magical. But orbital mechanics always has the final say.","A BEAUTIFUL COMPLICATION","earthrise Apollo moon")
    ]},
    {"slug":"neptune-winds","title":"What If You Entered Neptune's Storms?","beats":[
        ("Neptune looks calm and blue from a distance. Up close, its atmosphere is anything but peaceful.","A WORLD OF STORMS","Neptune Voyager 2"),
        ("Winds on this distant planet can reach astonishing speeds, far beyond Earth's strongest hurricanes.","SUPERSONIC-FAST WINDS","Neptune planet NASA"),
        ("The planet receives very little sunlight, yet giant storms still develop in its atmosphere.","STORMS IN THE DARK","Neptune dark spot storm"),
        ("Far below the clouds, the pressure increases dramatically in a world very different from Earth.","BENEATH THE CLOUDS","Neptune blue planet"),
        ("Neptune remains one of our most mysterious neighbors. What other secrets are hidden there?","DISTANT AND MYSTERIOUS","Neptune Voyager NASA")
    ]},
    {"slug":"black-hole","title":"What If a Black Hole Passed Near Earth?","beats":[
        ("What if a black hole moved through our cosmic neighborhood? You might never see it directly.","AN INVISIBLE VISITOR","black hole nasa illustration"),
        ("Black holes affect their surroundings through gravity, not by magically swallowing everything.","GRAVITY IS THE THREAT","black hole accretion disk NASA"),
        ("Its mass, speed and distance would decide whether Earth's orbit changed.","DISTANCE CHANGES EVERYTHING","earth solar system orbit space"),
        ("A close encounter could disturb planets and send objects into different paths.","ORBITS UNDER THREAT","solar system planets NASA"),
        ("The universe holds extreme objects, but space is vast, making such encounters extraordinarily unlikely.","SPACE IS ENORMOUS","milky way deep field stars")
    ]}
]

TOPICS.extend(EXTRA_TOPICS)

def log(message):
    print(message, flush=True)

def command(args, capture=False):
    if capture:
        return subprocess.check_output(args, stderr=subprocess.STDOUT).decode("utf-8")
    subprocess.run(args, check=True)

def choose_today():
    dt = datetime.now(PKT).date()
    slot = os.environ.get("ORBIT_SLOT", "").strip().lower()
    if slot not in ("morning", "evening"):
        raise RuntimeError("ORBIT_SLOT must be morning or evening; refusing ambiguous production")
    available = [ep for ep in TOPICS if ep["slug"] != "sun-vanished"]
    receipts = {}
    used = set()
    def normalized(value):
        return re.sub(r"[^a-z0-9]+", "", str(value).lower())
    for path in Path("published").glob("*.json"):
        record = json.loads(path.read_text())
        if not record.get("video_id") or not record.get("topic"):
            raise RuntimeError("Unverified publication receipt: " + str(path))
        used.add(normalized(record["topic"]))
        receipts[record.get("edition_id", path.stem)] = record
    edition = dt.isoformat() + "-" + slot
    if edition in receipts:
        raise RuntimeError("Edition already published: " + edition)
    # Use receipt-backed unused topics, excluding the reference movie.
    # Reserve distinct candidates for both daily slots even before either uploads.
    candidates = [ep for ep in available if normalized(ep["title"]) not in used]
    if not candidates:
        raise RuntimeError("Unique topics exhausted: replenish original episodes.")
    # Stable assignment for the day: evening takes the second candidate unless
    # today's morning receipt already removed its candidate from the queue.
    index = int(slot == "evening" and dt.isoformat() + "-morning" not in receipts)
    if index >= len(candidates):
        raise RuntimeError("Insufficient distinct topics for this slot.")
    topic = candidates[index]
    log("Unused topic reserve: " + str(len(candidates)))
    return dt.isoformat(), topic, slot

def get_json(url, **kwargs):
    r = SESSION.get(url, timeout=TIMEOUT, **kwargs)
    r.raise_for_status()
    return r.json()

def fetch_photo(query, used_ids, used_hashes, folder, number):
    """Render a unique 3D astronomy scene locally with Blender, without stock images."""
    identifier = "orbit-3d-" + hashlib.sha256((query + str(number)).encode()).hexdigest()[:18]
    if identifier in used_ids:
        raise RuntimeError("Duplicate 3D scene identifier")
    png = folder / f"render_{number:02d}.png"
    # The second script is pinned to the last renderer that passed a full
    # five-scene production and YouTube publication on 2026-10-23 PKT.
    # A failed, missing, or corrupt primary render must never block a
    # recoverable edition. Do not use external imagery or cached old videos.
    renderers = (
        ("automation/render_scene_3d.py", "Blender primary"),
        ("automation/render_scene_3d_verified.py", "Blender verified fallback"),
    )
    failures = []
    for script, renderer_name in renderers:
        png.unlink(missing_ok=True)
        try:
            command(["blender", "-b", "-t", "2", "--python", script, "--",
                     "--query", query, "--number", str(number), "--output", str(png)])
            if not png.is_file() or png.stat().st_size < 100000:
                raise RuntimeError("Missing or undersized 3D scene")
            with Image.open(png) as image:
                image.verify()
            with Image.open(png) as image:
                if image.size != (800, 1280):
                    raise RuntimeError("Wrong 3D scene dimensions")
            break
        except (OSError, subprocess.CalledProcessError, RuntimeError) as exc:
            failures.append(f"{renderer_name}: {exc}")
            log(f"RENDERER WARNING: {renderer_name} failed; trying verified fallback if available")
    else:
        raise RuntimeError("Both original 3D renderers failed: " + " | ".join(failures))
    if failures:
        log(f"RENDERER RECOVERY: scene {number} rendered by {renderer_name}")
    used_ids.add(identifier)
    used_hashes.add(identifier)
    return png, {"nasa_id": identifier, "title": "Original Blender 3D astronomy scene",
                 "url": "locally-rendered", "query": query, "center": "Orbit Unknown",
                 "license": "original", "renderer": renderer_name}

def photograph_canvas(photo, dest):
    # One photo per scene: crop to a tall cinematic frame, then restrained contrast/color grading.
    with Image.open(photo) as raw:
        pic = ImageOps.exif_transpose(raw).convert("RGB")
    pic = ImageOps.fit(pic, (800, 1422), method=Image.Resampling.LANCZOS, centering=(0.5,0.48))
    pic = ImageEnhance.Contrast(pic).enhance(1.08)
    pic = ImageEnhance.Color(pic).enhance(1.13)
    pic = ImageEnhance.Brightness(pic).enhance(0.92)
    pic.save(dest, quality=94, optimize=True)

def overlay(caption, dest):
    canvas = Image.new("RGBA",(W,H),(0,0,0,0))
    d = ImageDraw.Draw(canvas,"RGBA")
    bfont = ImageFont.truetype(FONT,36)
    sfont = ImageFont.truetype(FONT,23)
    d.rounded_rectangle((34,48,328,102),radius=16,fill=(0,0,0,168))
    d.text((52,61),"ORBIT UNKNOWN",font=sfont,fill=(255,227,180,255))
    words=caption.upper().split()
    lines=[];running=""
    for word in words:
        trial=(running+" "+word).strip()
        if d.textbbox((0,0),trial,font=bfont)[2] > 590:
            if running: lines.append(running)
            running=word
        else: running=trial
    if running: lines.append(running)
    if len(lines)>3: raise RuntimeError("Caption too long to fit safe area: "+caption)
    y=940
    top=y-23
    bot=y+len(lines)*53+22
    if bot > 1150:raise RuntimeError("Caption overlaps Shorts UI safe area")
    d.rounded_rectangle((42,top,678,bot),radius=24,fill=(0,0,0,196))
    for i,line in enumerate(lines):
        width=d.textbbox((0,0),line,font=bfont)[2]
        d.text(((W-width)/2, y+i*53),line,font=bfont,fill=(255,255,255,255))
    canvas.save(dest)

async def synthesize_voice(texts,folder,only=None):
    """Use Edge neural speech when available, with offline Piper neural fallback.

    texts: one narration line per scene. only: 1-based scene numbers to (re)make."""
    wanted = [(i,t) for i,t in enumerate(texts,1) if only is None or i in only]
    try:
        for index,sentence in wanted:
            file = folder / f"narration_{index:02d}.mp3"
            await edge_tts.Communicate(sentence, voice="en-US-ChristopherNeural", rate=VOICE_RATE).save(str(file))
            if not file.is_file() or file.stat().st_size < 2000:
                raise RuntimeError("Edge narration missing or too small")
        return
    except Exception as exc:
        log(f"Edge neural voice unavailable ({exc}); switching to Piper neural voice.")
    model = folder / "en_US-lessac-medium.onnx"
    config = folder / "en_US-lessac-medium.onnx.json"
    base = "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/"
    for name,dest in [(model.name,model),(config.name,config)]:
        if not dest.exists():
            response = SESSION.get(base + name, timeout=(20,180))
            response.raise_for_status()
            dest.write_bytes(response.content)
    if model.stat().st_size < 1000000:
        raise RuntimeError("Piper neural model download invalid")
    for index,sentence in wanted:
        wav = folder / f"piper_{index:02d}.wav"
        subprocess.run(["python","-m","piper","--model",str(model),"--config",str(config),
                        "--output_file",str(wav)],input=sentence,text=True,check=True)
        command(["ffmpeg","-y","-loglevel","error","-i",str(wav),
                 "-codec:a","libmp3lame","-qscale:a","3",
                 str(folder / f"narration_{index:02d}.mp3")])
        if (folder / f"narration_{index:02d}.mp3").stat().st_size < 2000:
            raise RuntimeError("Piper neural narration invalid for scene " + str(index))

def first_sentence(text):
    return re.split(r"(?<=[.?!])\s+", text.strip())[0]

def shorter(text):
    """Cut a line at its last natural break (comma, dash, ' but ', ' and ') so it
    still reads as a sentence. Returns None when nothing sensible is left."""
    body = text.rstrip(" .?!")
    end = "?" if text.rstrip().endswith("?") else "."
    for sep in [", ", " — ", " - ", "; ", " but ", " while ", " because ", " even though ", " so ", " and "]:
        pos = body.rfind(sep)
        if pos > 0:
            head = body[:pos].rstrip(" ,;")
            if len(head.split()) >= 5:
                return head + end
    return None

def trim_silence(path):
    """Remove the silence speech engines pad before and after each line."""
    tmp = path.with_name(path.stem + "_trim.mp3")
    edge = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05"
    command(["ffmpeg","-y","-loglevel","error","-i",str(path),
             "-af",f"{edge},areverse,{edge},areverse",
             "-codec:a","libmp3lame","-qscale:a","3",str(tmp)])
    if tmp.stat().st_size >= 1500:
        tmp.replace(path)
    else:
        tmp.unlink()

def audio_seconds(path):
    out = command(["ffprobe","-v","error","-show_entries","format=duration",
                   "-of","default=nw=1:nk=1",str(path)],capture=True)
    return float(out.strip())

def plan_narration(beats,folder,slug=None):
    """Fit five spoken lines into SECONDS and decide how long each picture shows.

    Each scene lasts as long as its own line, so the picture always matches what
    is being said. Long lines are shortened at a natural break, and only as a
    last resort the voice is sped up a little (at most MAX_STRETCH)."""
    texts = list(SHORT_LINES.get(slug) or [first_sentence(b[0]) for b in beats])
    asyncio.run(synthesize_voice(texts,folder))
    for i in range(1,SCENES+1): trim_silence(folder/f"narration_{i:02d}.mp3")
    lengths = [audio_seconds(folder/f"narration_{i:02d}.mp3") for i in range(1,SCENES+1)]
    budget = SECONDS - LEAD_IN - GAP*SCENES - 0.2
    while sum(lengths) > budget:
        # shorten the longest line that can still be shortened
        order = sorted(range(SCENES), key=lambda i: -lengths[i])
        for i in order:
            cut = shorter(texts[i])
            if cut:
                texts[i] = cut
                asyncio.run(synthesize_voice(texts,folder,only={i+1}))
                trim_silence(folder/f"narration_{i+1:02d}.mp3")
                lengths[i] = audio_seconds(folder/f"narration_{i+1:02d}.mp3")
                break
        else:
            break
    # Speed up only as much as needed, remembering short lines still keep
    # their picture on screen for at least MIN_SCENE.
    def total(st):
        return LEAD_IN + sum(max(MIN_SCENE, x/st + GAP) for x in lengths) + 0.2
    stretch = 1.0
    while total(stretch) > SECONDS and stretch < MAX_STRETCH:
        stretch = round(stretch + 0.01, 2)
    if total(stretch) > SECONDS:
        raise RuntimeError(f"QUALITY GATE: narration {sum(lengths):.1f}s cannot fit a {SECONDS}s Short")
    spoken = [x/stretch for x in lengths]
    # Give every scene its line plus a pause, then share leftover time evenly.
    need = [max(MIN_SCENE, x + GAP) for x in spoken]
    need[0] += LEAD_IN
    spare = (SECONDS - sum(need)) / SCENES
    if spare < 0:
        raise RuntimeError("QUALITY GATE: scenes do not fit the Short length")
    frames, edges, t = [], [0.0], 0.0
    total_frames = SECONDS*FPS
    for i,n in enumerate(need):
        t += n + spare
        edges.append(t)
    edge_frames = [round(e*FPS) for e in edges]
    edge_frames[-1] = total_frames
    frames = [edge_frames[i+1]-edge_frames[i] for i in range(SCENES)]
    bounds = [(edge_frames[i]/FPS, edge_frames[i+1]/FPS) for i in range(SCENES)]
    log("Narration plan: "+json.dumps([{"text":x,"seconds":round(d,2),"scene":b}
                                        for x,d,b in zip(texts,spoken,bounds)]))
    return texts, stretch, frames, bounds

def score_and_voice(bounds,stretch,folder,outfile):
    rate=24000
    t=np.arange(SECONDS*rate,dtype=np.float64)/rate
    music=np.zeros(len(t),dtype=np.float64)
    for freq,amp in [(55.0,.023),(82.41,.014),(110.0,.009),(164.8,.008)]:
        music+=amp*np.sin(2*np.pi*freq*t)
    music+=.009*np.sin(2*np.pi*220*t)*(np.sin(2*np.pi*.25*t)**2)
    music*=np.minimum(1,t/1.0)*np.minimum(1,(SECONDS-t)/1.5)
    for start_s,_ in bounds:
        delta=np.maximum(0,t-start_s)
        music+=np.where(t>=start_s,.028*np.exp(-2*delta)*np.sin(2*np.pi*(48*delta+14*delta*delta)),0)
    combined=music.copy()
    for i,(start_s,end_s) in enumerate(bounds):
        pcm=folder/f"voice_{i+1:02d}.pcm"
        command(["ffmpeg","-y","-loglevel","error","-i",str(folder/f"narration_{i+1:02d}.mp3"),
                 "-ac","1","-ar",str(rate),"-f","s16le",str(pcm)])
        samples=np.fromfile(pcm,dtype="<i2").astype(np.float64)/32768
        if stretch>1.0:
            samples=np.interp(np.linspace(0,len(samples)-1,int(len(samples)/stretch)),
                              np.arange(len(samples)),samples)
        voice_rms=np.sqrt(np.mean(samples*samples))
        if voice_rms<.003:
            raise RuntimeError("Narration has low audio level")
        samples*=min(3.3,.15/voice_rms)
        offset = LEAD_IN if i==0 else 0.08
        start=int((start_s+offset)*rate)
        if start+len(samples) > int(end_s*rate)+int(.05*rate):
            raise RuntimeError(f"QUALITY GATE: line {i+1} runs past its scene")
        end=min(len(combined),start+len(samples))
        combined[start:end]+=samples[:end-start]
    peak=np.max(np.abs(combined))
    if peak>0.93:combined*=0.93/peak
    with wave.open(str(outfile),"wb") as wav:
        wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(rate)
        wav.writeframes((combined*32767).astype("<i2").tobytes())

def render_video(images,captions,frames,folder):
    frame_folder=folder/"frames"
    frame_folder.mkdir(exist_ok=True)
    for p in frame_folder.glob("frame_*.jpg"): p.unlink()
    for k,image_path in enumerate(images):
        with Image.open(image_path) as raw:
            src=raw.convert("RGB")
        with Image.open(folder/f"overlay_{k+1:02d}.png") as raw_overlay:
            layer=raw_overlay.convert("RGBA")
        # Caption shown in three-word phrases, each held at least 1.3 seconds.
        headline=captions[k].upper().split()
        chunks=[" ".join(headline[i:i+3]) for i in range(0,len(headline),3)]
        if not chunks: chunks=["DISCOVER MORE"]
        n=frames[k]
        first=sum(frames[:k])
        hold=max(1.3*FPS, n/len(chunks))
        for f in range(n):
            p=f/(n-1)
            zoom=1+0.12*p
            crop_w=int(720/zoom);crop_h=int(1280/zoom)
            x=int((src.width-crop_w)*(0.4+0.2*p))
            y=int((src.height-crop_h)*(0.48+0.04*math.sin(p*math.pi)))
            x=max(0,min(x,src.width-crop_w))
            y=max(0,min(y,src.height-crop_h))
            img=src.crop((x,y,x+crop_w,y+crop_h)).resize((W,H),Image.Resampling.BICUBIC).convert("RGBA")
            d=ImageDraw.Draw(img,"RGBA")
            font=ImageFont.truetype(FONT,45)
            label=chunks[min(len(chunks)-1,int(f/hold))]
            bbox=d.textbbox((0,0),label,font=font)
            tw=bbox[2]-bbox[0]
            while tw>590 and len(label)>5:
                font=ImageFont.truetype(FONT,max(28,font.size-2))
                bbox=d.textbbox((0,0),label,font=font);tw=bbox[2]-bbox[0]
                if font.size<=28: break
            d.rounded_rectangle((36,960,684,1080),radius=22,fill=(0,0,0,205))
            d.text(((W-tw)/2,985),label,font=font,fill=(255,245,215,255))
            d.rounded_rectangle((44,1100,44+int(630*(first+f+1)/(SECONDS*FPS)),1107),radius=3,fill=(255,193,75,240))
            img.convert("RGB").save(frame_folder/f"frame_{first+f:05d}.jpg",quality=86)
    out=ROOT/"latest.mp4"
    command(["ffmpeg","-y","-loglevel","error",
             "-framerate",str(FPS),"-i",str(frame_folder/"frame_%05d.jpg"),
             "-i",str(folder/"final_audio.wav"),
             "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
             "-c:a","aac","-b:a","160k","-t",str(SECONDS),"-movflags","+faststart",str(out)])
    return out

def technical_gate(video,shots,meta):
    if len(shots)!=5 or len({x["nasa_id"] for x in shots})!=5:
        raise RuntimeError("QUALITY GATE: missing distinct visual scenes")
    inspect=json.loads(command(["ffprobe","-v","error","-show_streams","-show_format",
                                "-of","json",str(video)],capture=True))
    v=next((s for s in inspect["streams"] if s.get("codec_type")=="video"),None)
    a=next((s for s in inspect["streams"] if s.get("codec_type")=="audio"),None)
    duration=float(inspect["format"]["duration"])
    if not v or not a or (v["width"],v["height"])!=(W,H) or abs(duration-SECONDS)>.4:
        raise RuntimeError("QUALITY GATE: invalid orientation, duration, or audio stream")
    if video.stat().st_size < 350000:
        raise RuntimeError("QUALITY GATE: output video unexpectedly small")
    probe_path=ROOT/"last_frame.jpg"
    command(["ffmpeg","-y","-loglevel","error","-ss",str(SECONDS-0.5),"-i",str(video),
             "-frames:v","1",str(probe_path)])
    with Image.open(probe_path) as im:
        if sum(ImageStat.Stat(im).stddev)/3 < 8:
            raise RuntimeError("QUALITY GATE: video frames too uniform")
    return {"video":str(video),"duration_seconds":duration,"width":W,"height":H,
            "video_bytes":video.stat().st_size,"sha256":hashlib.sha256(video.read_bytes()).hexdigest(),
            "scene_count":len(shots),"target_seconds":SECONDS,"audio_codec":a["codec_name"],"source":"Orbit Unknown original procedural artwork",
            "visual_relevance_gate_version":1,
            "status":"technical_checks_passed"}

def main():
    edition,topic,slot=choose_today()
    ROOT.mkdir(exist_ok=True)
    work=ROOT/"working";work.mkdir(exist_ok=True)
    beats=topic["beats"]
    ids=set();hashes=set();photos=[];credits=[]
    log(f"Orbit Unknown edition={edition} slot={slot} topic={topic['title']}")
    for i,(_,caption,query) in enumerate(beats,1):
        log(f"Rendering original Blender 3D scene {i}: {query}")
        img,credit=fetch_photo(query,ids,hashes,work,i)
        frame=work/f"scene_{i:02d}.jpg"
        photograph_canvas(img,frame)
        overlay(caption,work/f"overlay_{i:02d}.png")
        photos.append(frame)
        credits.append(credit)
    texts,stretch,frames,bounds=plan_narration(beats,work,topic["slug"])
    score_and_voice(bounds,stretch,work,work/"final_audio.wav")
    video=render_video(photos,[b[1] for b in beats],frames,work)
    credit_lines="\n".join(f"Scene {i}: original generated illustration ({x['query']})" for i,x in enumerate(credits,1))
    package={"edition_date_pkt":edition,"edition_id":edition+"-"+slot,"slot":slot,"topic":topic["title"],"slug":topic["slug"],
             "script":" ".join(texts),
             "metadata":{"title":topic["title"][:100],
                         "caption":topic["title"]+"\n\nImpossible Questions. Real Science.\n"+
                         "Original astronomy illustrations; hypothetical scenarios are not real footage.\n\n"+
                         credit_lines+"\n\n#space #science #whatif #shorts #orbitunknown",
                         "privacyStatus":"public"},
             "scenes":[{"start":round(bounds[i][0],2),"end":round(bounds[i][1],2),"voice":texts[i],"caption":c,
                        "image_id":credits[i]["nasa_id"]} for i,(v,c,q) in enumerate(beats)],
             "source_credits":credits}
    (ROOT/"latest.json").write_text(json.dumps(package,indent=2),encoding="utf-8")
    verification=technical_gate(video,credits,package)
    verification["edition_date_pkt"]=edition
    verification["edition_id"]=edition+"-"+slot
    verification["slot"]=slot
    (ROOT/"quality_report.json").write_text(json.dumps(verification,indent=2))
    (ROOT/"nasa_credits.json").write_text(json.dumps(credits,indent=2))
    log("QUALITY GATE PASSED: "+json.dumps(verification))
if __name__=="__main__":
    main()
