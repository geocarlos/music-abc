"""A small ABC reader for the tutorial videos (stdlib only).

It reads what the course's examples use: header fields (M L Q K V), notes with accidentals, octave marks and
lengths, rests, chords [CEG], chord symbols "Am", bars, ties, broken rhythm (> <), and works out for each event
its time (whole-note units and seconds), its pitch (diatonic index, MIDI) and where it sits in the source text.
One source drives the rendered audio, the animated staff and the highlighted code, so they cannot drift apart.
"""
import re
from fractions import Fraction

LETTERS = "CDEFGAB"
SEMI = [0, 2, 4, 5, 7, 9, 11]
SHARP_ORDER = "FCGDAEB"
FLAT_ORDER = "BEADGCF"
FIFTHS = {"C": 0, "G": 1, "D": 2, "A": 3, "E": 4, "B": 5, "F#": 6, "C#": 7,
          "F": -1, "Bb": -2, "Eb": -3, "Ab": -4, "Db": -5, "Gb": -6, "Cb": -7}
MODE_SHIFT = {"": 0, "maj": 0, "ion": 0, "min": -3, "m": -3, "aeo": -3, "dor": -2, "phr": -4, "lyd": 1, "mix": -1, "loc": -5}
HEAR_LEAD = 1.3      # seconds of picture before an example sounds
PART_GAP = 0.5       # silence appended to every part of an example
NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

TOKEN = re.compile(
    r'(?P<bar>:?\|[\]:|]?|\[\|)'
    r'|(?P<chord>\[(?P<inner>[^\]\[|]+)\](?P<clen>\d*/*\d*))'
    r'|(?P<grace>\{[^}]*\})'
    r'|(?P<deco>![^!]*!)'
    r'|(?P<sym>"[^"]*")'
    r'|(?P<note>(?P<acc>\^\^|\^|__|_|=)?(?P<let>[A-Ga-gzZx])(?P<oct>[,\']*)(?P<len>\d*/*\d*)(?P<tie>-)?)'
    r'|(?P<broken>[<>]+)'
    r'|(?P<tuplet>\(\d)'
    r'|(?P<sp>\s+)'
    r'|(?P<other>.)')
NOTE_IN_CHORD = re.compile(r"(?P<acc>\^\^|\^|__|_|=)?(?P<let>[A-Ga-g])(?P<oct>[,']*)(?P<len>\d*/*\d*)")


def ratio(s):
    """'' -> 1, '2' -> 2, '/2' or '/' -> 1/2, '3/2' -> 3/2, '//' -> 1/4."""
    if not s:
        return Fraction(1)
    m = re.fullmatch(r"(\d*)(/*)(\d*)", s)
    num = int(m.group(1)) if m.group(1) else 1
    if not m.group(2):
        return Fraction(num)
    den = int(m.group(3)) if m.group(3) else 2 ** len(m.group(2))
    return Fraction(num, den)


def key_alterations(key_text):
    """{'F': 1, 'C': 1}-style map for a K: value like 'G', 'Am', 'Bb', 'D dorian'."""
    t = key_text.strip().split()
    if not t or t[0].lower() in ("none", "hp", "hp"):
        return {}, "C", "major"
    m = re.match(r"([A-G][#b]?)(m(?!aj|ix)|)(.*)", t[0])
    tonic, minor, rest = m.group(1), m.group(2), m.group(3)
    mode = (t[1].lower() if len(t) > 1 and not t[1].startswith("clef") else rest.lower())[:3]
    if minor:
        mode = "min"
    shift = MODE_SHIFT.get(mode, 0)
    n = FIFTHS.get(tonic, 0) + shift
    alt = {}
    if n > 0:
        for L in SHARP_ORDER[:n]:
            alt[L] = 1
    elif n < 0:
        for L in FLAT_ORDER[:-n]:
            alt[L] = -1
    name = {0: "major", -3: "minor"}.get(shift, mode or "major")
    return alt, tonic, ("minor" if minor else name)


class Tune:
    def __init__(self):
        self.header = {}
        self.events = []          # first voice
        self.voices = {}          # id -> events
        self.key_alt = {}
        self.key_name = "C"
        self.mode = "major"
        self.meter = (4, 4)
        self.unit = Fraction(1, 4)
        self.bpm = 100.0          # quarter notes per minute (Q: converted)
        self.total_wn = Fraction(0)
        self.total_s = 0.0
        self.lines = []
        self.bars = []            # start of each bar in whole notes

    def sec(self, wn):
        return float(wn) * 4 * 60.0 / self.bpm


def parse(abc, voice=None, bpm=None):
    t = Tune()
    t.lines = abc.rstrip("\n").split("\n")
    in_body = False
    cur_voice = None
    state = {}
    pos = {}
    bar_alt = {}
    pending_sym = None
    broken = None
    tie_prev = None
    for ln, line in enumerate(t.lines):
        s = line.strip()
        if not s or s.startswith("%"):
            continue
        m = re.match(r"^([A-Za-z]):\s*(.*)$", s)
        if m and not (in_body and not re.match(r"[KLMQV]", m.group(1))):
            f, v = m.group(1), m.group(2)
            t.header.setdefault(f, v)
            if f == "M":
                if v.strip() in ("C",):
                    t.meter = (4, 4)
                elif v.strip() == "C|":
                    t.meter = (2, 2)
                else:
                    a, b = v.split("/")
                    t.meter = (int(a), int(b))
            elif f == "L":
                a, b = v.split("/")
                t.unit = Fraction(int(a), int(b))
            elif f == "Q":
                q = re.search(r"(\d+)/(\d+)\s*=\s*(\d+)", v)
                if q:
                    t.bpm = int(q.group(3)) * float(Fraction(int(q.group(1)), int(q.group(2)))) * 4
                else:
                    q = re.search(r"(\d+)\s*$", v)
                    if q:
                        t.bpm = float(q.group(1))
            elif f == "K":
                t.key_alt, t.key_name, t.mode = key_alterations(v)
                in_body = True
                if "L" not in t.header:
                    t.unit = Fraction(1, 16) if t.meter[0] / t.meter[1] < 0.75 else Fraction(1, 8)
            elif f == "V":
                cur_voice = v.split()[0]
                state.setdefault(cur_voice, Fraction(0))
            continue
        if not in_body:
            continue
        vid = cur_voice or "1"
        events = t.voices.setdefault(vid, [])
        pos.setdefault(vid, Fraction(0))
        # body line
        for mt_ in TOKEN.finditer(line):
            kind = mt_.lastgroup
            for k in ("bar", "chord", "grace", "deco", "sym", "note", "broken", "tuplet", "sp", "other"):
                if mt_.group(k) is not None:
                    kind = k
                    break
            c0, c1 = mt_.start(), mt_.end()
            if kind == "bar":
                bar_alt = {}
                if pos[vid] > 0 and (not t.bars or t.bars[-1] != pos[vid]) and vid == next(iter(t.voices)):
                    t.bars.append(pos[vid])
            elif kind == "sym":
                pending_sym = mt_.group("sym").strip('"')
            elif kind == "broken":
                broken = mt_.group("broken")
            elif kind in ("note", "chord"):
                tones = []
                rest = False
                if kind == "chord":
                    dur_r = ratio(mt_.group("clen"))
                    for nm in NOTE_IN_CHORD.finditer(mt_.group("inner")):
                        tones.append(_tone(nm, t, bar_alt))
                else:
                    let = mt_.group("let")
                    dur_r = ratio(mt_.group("len"))
                    if let in "zZx":
                        rest = True
                        if let == "Z":
                            dur_r = Fraction(t.meter[0], t.meter[1]) / t.unit * dur_r
                    else:
                        tones.append(_tone(mt_, t, bar_alt))
                dur = t.unit * dur_r
                if broken:
                    # applies to the previous event and this one
                    prev = events[-1] if events else None
                    if prev is not None:
                        k = len(broken)
                        # a>b: a x 3/2 and b x 1/2 (one mark); two marks: 7/4 and 1/4
                        full = prev["dur"] + dur
                        if broken[0] == ">":
                            prev["dur"] = full * (1 - Fraction(1, 2 ** (k + 1)))
                            dur = full - prev["dur"]
                        else:
                            dur = full * (1 - Fraction(1, 2 ** (k + 1)))
                            prev["dur"] = full - dur
                        pos[vid] = prev["start"] + prev["dur"]
                    broken = None
                ev = {"start": pos[vid], "dur": dur, "tones": tones, "rest": rest, "voice": vid,
                      "bar": 0, "sym": pending_sym,
                      "tie": bool(mt_.group("tie")) if kind == "note" else False,
                      "line": ln, "c0": c0, "c1": c1, "src": mt_.group(0)}
                pending_sym = None
                events.append(ev)
                pos[vid] += dur
            # decorations, graces, tuplets, spaces ignored
    # bar index per event (needs bar starts of the first voice)
    first = next(iter(t.voices), None)
    for vid, evs in t.voices.items():
        for ev in evs:
            b = 0
            for i, bs in enumerate(t.bars):
                if ev["start"] >= bs:
                    b = i + 1
            ev["bar"] = b
    key = voice or first
    t.events = t.voices.get(key, [])
    if bpm:
        t.bpm = float(bpm)
    for evs in t.voices.values():
        for ev in evs:
            ev["start_s"] = t.sec(ev["start"])
            ev["dur_s"] = t.sec(ev["dur"])
    t.total_wn = max((ev["start"] + ev["dur"] for ev in t.events), default=Fraction(0))
    t.total_s = t.sec(t.total_wn)
    # bars: ensure the first bar starts at 0
    if not t.bars or t.bars[0] != 0:
        t.bars.insert(0, Fraction(0))
    return t


def _tone(m, t, bar_alt):
    let = m.group("let")
    up = let.isupper()
    L = let.upper()
    octv = (4 if up else 5) + m.group("oct").count("'") - m.group("oct").count(",")
    acc = m.group("acc")
    idx = LETTERS.index(L)
    explicit = {"^": 1, "^^": 2, "_": -1, "__": -2, "=": 0}.get(acc) if acc else None
    key = (L, octv)
    if explicit is not None:
        bar_alt[key] = explicit
        alt = explicit
    elif key in bar_alt:
        alt = bar_alt[key]
    else:
        alt = t.key_alt.get(L, 0)
    midi = 12 * (octv + 1) + SEMI[idx] + alt
    return {"letter": L, "oct": octv, "dia": 7 * octv + idx, "alt": alt, "midi": midi,
            "acc": acc, "name": f"{L}{'#' * alt if alt > 0 else 'b' * -alt}{octv}"}


def midi_name(midi):
    return f"{NOTE_NAMES[midi % 12]}{midi // 12 - 1}"


if __name__ == "__main__":
    import sys
    tn = parse(open(sys.argv[1], encoding="utf-8").read())
    print(tn.key_name, tn.mode, tn.meter, tn.bpm, round(tn.total_s, 2), "s, bars", len(tn.bars))
    for e in tn.events:
        print(round(e["start_s"], 2), round(e["dur_s"], 2), [x["name"] for x in e["tones"]] or "rest", e["bar"], e["src"])


def hear_parts(h):
    """A hear spec -> list of {abc, label, tune, start (seconds into the example audio), length (seconds, incl. gap)}."""
    parts = h.get("parts") or [{"abc": h["abc"], "label": h.get("label")}]
    out, t = [], 0.0
    for p in parts:
        tn = parse(p["abc"])
        length = round(tn.total_s + PART_GAP, 3)
        out.append({**p, "tune": tn, "start": t, "length": length})
        t += length
    return out
