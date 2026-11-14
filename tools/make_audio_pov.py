#!/usr/bin/env python3
"""Narrate every POV beat with one voice (edge en-SG-LunaNeural, same narrator
as the leaflet steps). Captions are PARSED from bakeoff/pov5/pov_v5.html so
speech can never drift from the text on screen. Em/en-dash rewriting is
imported from make_audio_leaflet so pause behaviour matches the leaflet.

    python3 tools/make_audio_pov.py          # renders bakeoff/pov5/povNN.wav
Prints one JSON line {secs:[...]} for the BEATS re-timing step.
"""
import json, os, re, subprocess, sys, asyncio

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from make_audio_leaflet import speakable
from edge_tts import Communicate

FFMPEG = "/Users/agents/AI-OS/data/hermes/tools/ffmpeg-9.0.1-darwin-arm64/ffmpeg"
POV = os.path.join(ROOT, "bakeoff", "pov5", "pov_v5.html")
OUT = os.path.join(ROOT, "bakeoff", "pov5")
VOICE = "en-SG-LunaNeural"

src = open(POV, encoding="utf-8").read()
m = re.search(r"const BEATS\s*=\s*(\[.*?\]);", src, re.S)
beats = json.loads(m.group(1))
durs = []
for i, b in enumerate(beats, 1):
    text = speakable(b["caption"])
    mp3 = os.path.join(OUT, f"pov{i:02d}.mp3")
    wav = os.path.join(OUT, f"pov{i:02d}.wav")
    async def _go(t=text, p=mp3):
        await Communicate(text=t, voice=VOICE).save(p)
    asyncio.run(_go())
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", mp3,
                    "-ar", "44100", "-ac", "1", wav], check=True)
    import wave
    with wave.open(wav) as w:
        d = w.getnframes() / w.getframerate()
    durs.append(round(d, 2))
    print(f"pov{i:02d} {d:.2f}s", file=sys.stderr)
print(json.dumps({"secs": durs}))
