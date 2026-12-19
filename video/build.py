#!/usr/bin/env python
"""Build a tutorial video for one course module with media-tools.

    python video/build.py m01                 # full quality (1080p30)
    python video/build.py m01 --draft         # half size and frame rate, to iterate
    python video/build.py m01 --only s02 --draft
    python video/build.py m01 --no-render     # write the project, examples and bed music, then stop

Reads video/modules/<id>.py (pure data: scenes, narration, voices, ABC examples), renders the ABC examples to audio,
writes the bed music (lib/bedgen.py) and out/<id>/project.json, then runs `mt produce`. Everything under video/out is generated
and git-ignored; only the scripts and specs are committed.

Environment: MEDIA_TOOLS (default <workspace>/media-stack/media-tools), MT_MANIM (default: manim on PATH or ~/.local/bin).
"""
import argparse
import hashlib
import importlib.util
import json
import re
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "lib"))
import abcmini  # noqa: E402
import bedgen  # noqa: E402
from spec import expand  # noqa: E402

MT_DIR = Path(os.environ.get("MEDIA_TOOLS") or HERE.parents[1] / "media-stack" / "media-tools")
OUT = HERE / "out"

PRON = {"bass": "bˈAs"}  # Kokoro reads "bass" like the fish; in this course it is the low clef/voice, rhyming with "base"
VOICES = {  # speaker -> Kokoro voice block (Aria is the project default)
    "Aria": {"voice": "af_heart", "lang": "a", "speed": 1.0},
    "Leo": {"voice": "am_michael", "lang": "a", "speed": 1.04},
    "Professor Finch": {"voice": "bm_george", "lang": "b", "speed": 0.97},
    "Nova": {"voice": "af_nova", "lang": "a", "speed": 1.08},
}
for _v in VOICES.values():
    _v["pronunciations"] = PRON
CHORD_SYMBOL = re.compile(r'"[A-G][#b]?[A-Za-z0-9+/()#-]*"')
CHORDS = "block+bass gain=0.8 bassgain=0.8"  # accompaniment for "C" / "Dm7" symbols in hear examples
SUBTITLES = "soft"
HEAR_LEAD = abcmini.HEAR_LEAD
HEAR_TAIL = 1.0


# Kokoro adds only ~0.1 s for punctuation, so pauses are real silence ("{pause 0.6}" is handled by media-tools' lib/tts.py).
# Sentences that open with one of these cues get a small automatic pause; "{pause N}" in a module's text sets one by hand.
CUE_STARTS = ("Let's hear", "Listen", "Pro tip", "Quick quiz", "The answer", "Well done", "Next time", "Next up", "Now ", "Here ",
              "Think about", "Remember", "Count", "Try ", "Your turn", "Notice", "Look ")
AUTO_PAUSE = 0.35


def pausify(text):
    def mark(m):
        return f"{m.group(1)} {{pause {AUTO_PAUSE}}} {m.group(2)}"
    cue = "|".join(re.escape(c) for c in CUE_STARTS)
    return re.sub(rf"([.!?])\s+(?!\{{pause)((?:{cue}))", mark, text)


def run(cmd, env=None, capture=False):
    e = {**os.environ, **(env or {})}
    r = subprocess.run([str(c) for c in cmd], env=e, capture_output=capture, text=True, encoding="utf-8")
    if r.returncode != 0:
        sys.stderr.write((r.stdout or "") + (r.stderr or ""))
        raise SystemExit(f"command failed ({r.returncode}): {' '.join(str(c) for c in cmd[:4])} ...")
    return r.stdout if capture else None


def mt(*args, capture=False, env=None):
    return run([sys.executable, MT_DIR / "mt.py", *args], env=env, capture=capture)


def manim_exe():
    p = os.environ.get("MT_MANIM") or shutil.which("manim")
    if not p:
        cand = Path.home() / ".local" / "bin" / ("manim.exe" if os.name == "nt" else "manim")
        p = str(cand) if cand.exists() else None
    if not p:
        raise SystemExit("Manim is not installed: run `uv tool install manim` (or set MT_MANIM)")
    return p


def load_module(mid):
    path = HERE / "modules" / f"{mid}.py"
    spec = importlib.util.spec_from_file_location(mid, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.MODULE["scenes"] = expand(mod.MODULE)
    return mod.MODULE


def probe_seconds(wav):
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], capture=True)
    return float(out.strip())


def render_example(sid, h, outdir):
    """ABC example (one or more parts) -> one normalised wav, cached by content hash. Every part is padded to its parsed length
    plus a gap, so the picture can compute where each part starts (abcmini.hear_parts). Returns (wav path, seconds)."""
    ex = outdir / "ex"
    ex.mkdir(parents=True, exist_ok=True)
    parts = abcmini.hear_parts(h)
    key = hashlib.sha1(json.dumps([[p["abc"] for p in parts], h.get("instr", "piano"), h.get("fx"), CHORDS], sort_keys=True).encode()).hexdigest()[:8]
    wav = ex / f"{sid}.{key}.wav"
    if not wav.exists():
        for old in ex.glob(f"{sid}.*"):
            old.unlink()
        pieces = []
        for n, p in enumerate(parts):
            abc = ex / f"{sid}.{n}.abc"
            abc.write_text(p["abc"], encoding="utf-8")
            raw = ex / f"{sid}.{n}.raw.wav"
            args = ["music", abc, "-o", raw, "--instrument", p.get("instr") or h.get("instr", "piano")]
            if h.get("fx"):
                args += ["--fx", h["fx"]]
            if CHORD_SYMBOL.search(p["abc"]):  # media-tools reads "Am" symbols but plays them only on request
                args += ["--chords", CHORDS]
            mt(*args, capture=True)
            piece = ex / f"{sid}.{n}.wav"
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af",
                 f"apad=whole_dur={p['length']},atrim=0:{p['length']},asetpts=N/SR/TB", "-ar", "48000", "-ac", "2", piece])
            raw.unlink()
            pieces.append(piece)
        listing = ex / f"{sid}.txt"
        listing.write_text("".join(f"file '{pc.name}'\n" for pc in pieces), encoding="utf-8")
        joined = ex / f"{sid}.joined.wav"
        run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", joined])
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", joined, "-af", "loudnorm=I=-20:TP=-2:LRA=7", "-ar", "48000", wav])
        for f in [*pieces, listing, joined]:
            f.unlink()
    return wav, sum(p["length"] for p in parts)


def build_project(mod, outdir, hear_info, music=None, draft=False):
    scenes, sfx = [], []
    for i, sc in enumerate(mod["scenes"]):
        s = {"id": sc["id"]}
        cls = sc.get("cls") or "S_" + sc["id"]
        if "card" in sc:
            s["visual"] = {"type": "card", **sc["card"]}
        else:
            s["visual"] = {"type": "manim", "script": f"../../modules/{mod['id']}_scenes.py", "scene": cls}
        if sc.get("say"):
            s["narration"] = pausify(sc["say"])
            plain = re.sub(r"\s*\{pause [0-9.]+\}\s*", " ", s["narration"]).strip()
            if plain != s["narration"]:
                s["subtitle"] = plain  # captions keep the plain text
            who = sc.get("who", "Aria")
            if who != "Aria":
                s["voice"] = VOICES[who]
        if sc.get("hear"):
            wav, secs = hear_info[sc["id"]]
            s["seconds"] = round(HEAR_LEAD + secs + HEAR_TAIL, 2)
            sfx.append({"sound": str(wav), "scene": sc["id"], "offset": HEAR_LEAD, "gain_db": sc["hear"].get("gain_db", -6.5)})
        if sc.get("seconds"):
            s["seconds"] = sc["seconds"]
        if sc.get("min_seconds"):
            s["min_seconds"] = sc["min_seconds"]
        if sc.get("chapter"):
            s["chapter"] = sc["chapter"]
        if i > 0:
            tr = sc.get("tr", "fade")
            s["transition"] = {"type": tr, "seconds": sc.get("tr_s", 0.5)}
            if tr not in ("fade", "dissolve", "fadeblack"):
                sfx.append({"sound": "gen:whoosh", "scene": sc["id"], "offset": -0.1, "gain_db": -14})
        for c in sc.get("sfx", []):
            sfx.append({"scene": sc["id"], **c})
        scenes.append(s)
    proj = {
        "title": mod["title"],
        "fps": 30, "width": 1920, "height": 1080, "bg": "#0E1726",
        "voice": VOICES["Aria"],
        "subtitles": {"soft": "soft", "burn": True, "off": False}[SUBTITLES],
        "subtitle_style": "FontName=Segoe UI,FontSize=18,Bold=1,Outline=2,Shadow=0,MarginV=22",
        "master": "youtube",
        "metadata": {"artist": "Music theory with ABC notation", "comment": mod["tagline"], "description": mod["tagline"], "date": 2026},
        "scenes": scenes,
    }
    if sfx:
        proj["sfx"] = sfx
    if music:
        proj["music"] = music
    (outdir / "project.json").write_text(json.dumps(proj, indent=1, ensure_ascii=False), encoding="utf-8")
    return proj


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("module")
    ap.add_argument("--draft", action="store_true")
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--no-music", action="store_true")
    ap.add_argument("--bpm", type=int, default=112)
    ap.add_argument("--subtitles", choices=["soft", "burn", "off"], default="soft", help="soft (default): a selectable track plus the .srt; burn: baked into the picture; off")
    a = ap.parse_args()
    global SUBTITLES
    SUBTITLES = a.subtitles

    mod = load_module(a.module)
    outdir = OUT / mod["id"]
    outdir.mkdir(parents=True, exist_ok=True)
    env = {"MT_MANIM": manim_exe()}

    hear_info = {}
    for sc in mod["scenes"]:
        if sc.get("hear"):
            print(f"rendering example {sc['id']} ...", file=sys.stderr)
            hear_info[sc["id"]] = render_example(sc["id"], sc["hear"], outdir)

    # pass 1: no music, to read the planned scene lengths (exact once the narration is cached)
    build_project(mod, outdir, hear_info)
    plan = json.loads(mt("plan", outdir / "project.json", capture=True))
    secs = {s["id"]: s["seconds"] for s in plan["scenes"]}
    music = None
    if not a.no_music:
        seq = [(sc["id"], sc.get("bed", "light"), secs[sc["id"]]) for sc in mod["scenes"]]
        abc, sync = bedgen.build(seq, title=mod["title"], bpm=a.bpm)
        (outdir / "bed.abc").write_text(abc, encoding="utf-8")
        music = {"abc": "bed.abc", "volume": 0.5, "under_narration": 0.2, "intro_s": mod.get("intro_s", 3.5), "fade_s": 1.5, "sync": sync}
        # the bed alone, to check that every voice and bar parses
        mt("music", "check", outdir / "bed.abc", capture=True)
    build_project(mod, outdir, hear_info, music)
    print(f"project: {outdir / 'project.json'}", file=sys.stderr)
    if a.no_render:
        return
    cmd = ["produce", outdir / "project.json"]
    if a.draft:
        cmd.append("--draft")
    if a.only:
        cmd += ["--only", *a.only]
    res = json.loads(mt(*cmd, capture=True, env=env))
    print(json.dumps({k: res.get(k) for k in ("ok", "output", "seconds", "master", "normalization", "warnings")}, indent=1))


if __name__ == "__main__":
    main()
