"""Bed-music generator: one ABC file whose sections line up with the scenes of a film (music.sync).

A section is `bars` bars of 4/4 (L:1/8) in one of these moods, so the music is on only where it helps:
  intro    full groove, opening with a bar or two of drums alone (a percussion hit that fades under the narrator)
  groove   full band (chapter breaks, recaps)
  light    bass, soft pad, shaker and a quiet marimba: sits under narration
  off      silence (listening examples, quiet thinking time)
  stinger  a short rising flourish that ends on a chord hit
  outro    full groove that ends on a held chord

Voices: dr (kit), sh (shaker/tambourine), bs (bass), st (guitar stabs), ar (marimba arpeggio), pd (soft pad).
Drum letters are General MIDI note numbers: kick C,, (36) snare D,, (38) hat ^F,, (42) open hat ^A,, (46) crash ^C, (49)
toms A,, B,, C, D, (45 47 48 50) tambourine ^F, (54) cowbell ^G, (56) maracas _B (70).
"""
import random

KICK, SNARE, HAT, OHAT, CRASH, CLAP = "C,,", "D,,", "^F,,", "^A,,", "^C,", "_E,,"
TOMS = ["D,", "C,", "B,,", "A,,"]
TAMB, COW, MARA = "^F,", "^G,", "_B"

# chord -> (bass root, pad voicing, arpeggio notes)
CH = {
    "C":  ("C,,", "[C,E,G,C]", ["c", "e", "g", "e"]),
    "G":  ("G,,", "[B,,D,G,B,]", ["d", "g", "b", "g"]),
    "Am": ("A,,", "[A,,E,A,C]", ["c", "e", "a", "e"]),
    "F":  ("F,,", "[A,,C,F,A,]", ["c", "f", "a", "f"]),
    "Dm": ("D,,", "[A,,D,F,A,]", ["d", "f", "a", "f"]),
    "Em": ("E,,", "[B,,E,G,B,]", ["e", "g", "b", "g"]),
}
STAB = {  # guitar stab voicings
    "C": "[CEGc]", "G": "[B,DGB]", "Am": "[A,CEA]", "F": "[A,CFA]", "Dm": "[A,DFA]", "Em": "[B,EGB]",
}
PROGS = [["C", "G", "Am", "F"], ["Am", "F", "C", "G"], ["F", "C", "G", "Am"], ["C", "Am", "F", "G"]]

VOICES = [("dr", "drums=1 gain=0.95"), ("sh", "drums=1 gain=0.55"), ("bs", "instrument=bass gain=0.85"),
          ("st", "instrument=guitar gain=0.6 pan=-0.3"), ("ar", "instrument=marimba gain=0.75 pan=0.3"),
          ("pd", "instrument=softpad gain=0.5")]


def bar_drums(kind, i, last=False):
    if kind == "drums_only_intro":  # a build: toms and a tambourine, no snare backbeat
        t = TOMS
        pats = [f"[{KICK}{TAMB}]2 {TAMB} {TAMB} [{KICK}{TAMB}]2 [{t[0]}{TAMB}] [{t[0]}{TAMB}]",
                f"[{KICK}{TAMB}] {TAMB} [{SNARE}{TAMB}] {TAMB} [{KICK}{TAMB}] {TAMB} [{t[0]}] [{t[1]}]"]
        return pats[i % 2]
    if kind == "groove":
        a = f"[{KICK}{HAT}] {HAT} [{SNARE}{HAT}] {HAT} [{KICK}{HAT}] [{KICK}{HAT}] [{SNARE}{HAT}] {HAT}"
        b = f"[{KICK}{HAT}] {HAT} [{SNARE}{HAT}] [{KICK}{HAT}] {HAT} {HAT} [{SNARE}{HAT}] {OHAT}"
        return b if i % 4 == 3 else a
    if kind == "fill":
        return f"[{KICK}{HAT}] {HAT} [{SNARE}{HAT}] {HAT} [{TOMS[0]}] [{TOMS[1]}] [{TOMS[2]}] [{TOMS[3]}]"
    raise ValueError(kind)


def bar_shaker(kind, i):
    if kind == "soft":
        return f"{MARA}/ z/ {MARA}/ z/ {MARA}/ z/ {MARA}/ z/ {MARA}/ z/ {MARA}/ z/ {MARA}/ z/ {MARA}/ z/"
    return f"{TAMB} z {TAMB} z {TAMB} z {TAMB} z"


def bar_bass(ch, style, i):
    r = CH[ch][0]
    if style == "full":
        return f"{r} z {r} {r} z {r} {r} z" if i % 2 == 0 else f"{r} {r} z {r} {r} z {r} {r}"
    return f"{r}2 z2 {r}2 z2" if i % 2 == 0 else f"{r}3 z {r}2 z2"


def bar_stab(ch, i):
    s = STAB[ch]
    return f"z {s} z {s} z {s} z {s}" if i % 2 == 0 else f"z {s} z {s}2 z {s} z"


def bar_arp(ch, style):
    a = CH[ch][2]
    if style == "full":
        return " ".join(a + a)
    return f"{a[0]}2 {a[1]}2 {a[2]}2 {a[1]}2"


def bar_pad(ch):
    return CH[ch][1] + "8"


def silent():
    return "Z"


def section(kind, bars, variant=0):
    """-> {voice: [bar, ...]}"""
    prog = PROGS[variant % len(PROGS)]
    out = {v: [] for v, _ in VOICES}
    for i in range(bars):
        ch = prog[i % 4]
        last = i == bars - 1
        if kind == "off":
            for v in out:
                out[v].append(silent())
        elif kind in ("groove", "intro", "outro", "stinger"):
            if kind == "intro" and i < max(1, bars // 3):
                out["dr"].append(bar_drums("drums_only_intro", i))
                out["sh"].append(bar_shaker("tamb", i))
                for v in ("bs", "st", "ar", "pd"):
                    out[v].append(silent())
                continue
            if kind == "stinger":
                if not last:
                    out["dr"].append(silent())
                    out["sh"].append(bar_shaker("tamb", i))
                    out["bs"].append(bar_bass(ch, "light", i))
                    out["st"].append(silent())
                    out["ar"].append(bar_arp(ch, "full"))
                    out["pd"].append(bar_pad(ch))
                else:
                    out["dr"].append(f"[{KICK}{CRASH}]2 z6")
                    out["sh"].append(silent())
                    out["bs"].append(f"{CH['C'][0]}4 z4")
                    out["st"].append(f"{STAB['C']}4 z4")
                    out["ar"].append("c2 e2 g2 c'2")
                    out["pd"].append("[C,E,G,C]4 z4")
                continue
            end = kind == "outro" and last
            if end:
                out["dr"].append(f"[{KICK}{CRASH}]2 z6")
                out["sh"].append(silent())
                out["bs"].append("C,,4 z4")
                out["st"].append(f"{STAB['C']}4 z4")
                out["ar"].append("c2 e2 g2 c'2")
                out["pd"].append("[C,E,G,C]4 z4")
                continue
            if kind in ("intro", "outro") and i == (bars - 1) and bars > 2 and not end:
                out["dr"].append(bar_drums("fill", i))
            else:
                out["dr"].append(bar_drums("groove", i))
            out["sh"].append(bar_shaker("tamb", i))
            out["bs"].append(bar_bass(ch, "full", i))
            out["st"].append(bar_stab(ch, i))
            out["ar"].append(bar_arp(ch, "full"))
            out["pd"].append(bar_pad(ch))
        elif kind == "light":
            out["dr"].append(silent())
            out["sh"].append(bar_shaker("soft", i))
            out["bs"].append(bar_bass(ch, "light", i))
            out["st"].append(silent())
            out["ar"].append(bar_arp(ch, "light"))
            out["pd"].append(bar_pad(ch))
        else:
            raise ValueError(kind)
    return out


def bars_for(seconds, bpm=112, lo=1):
    return max(lo, round(seconds * bpm / 240.0))


def build(plan, title="bed", bpm=112):
    """plan: [(scene_id, kind, seconds)] -> (abc text, sync list for the project's music block)."""
    voices = {v: [] for v, _ in VOICES}
    sync = []
    bar = 1
    for n, (sid, kind, seconds) in enumerate(plan):
        nb = 1 if kind == "off" else bars_for(seconds, bpm, 1 if kind != "intro" else 3)
        sec = section(kind, nb, variant=n)
        sync.append({"bar": bar, "scene": sid})
        for v in voices:
            voices[v] += sec[v]
        bar += nb
    sync.append({"bar": bar, "end": True})
    lines = ["X:1", f"T:{title} bed", "M:4/4", "L:1/8", f"Q:1/4={bpm}"]
    for v, opts in VOICES:
        lines.append(f"V:{v} {opts}")
    lines.append("K:C")
    for v, _ in VOICES:
        lines.append(f"V:{v}")
        row = []
        for i, b in enumerate(voices[v]):
            row.append(b)
            if len(row) == 4 or i == len(voices[v]) - 1:
                lines.append(" | ".join(row) + " |")
                row = []
    lines[-1] = lines[-1].rstrip(" |") + " |]"
    return "\n".join(lines) + "\n", sync
