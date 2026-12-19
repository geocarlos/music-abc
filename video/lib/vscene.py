"""Manim building blocks for the music-abc tutorial videos.

Run by `manim` (not by the build script), so everything here may import manim.
  VScene      base scene: animated backdrop, speaker badge, word cues from the narration, fills MT_SECONDS
  Score       an animated staff drawn from an ABC tune (clef, key, meter, notes, rests, beams, ties, accidentals)
  Keyboard    a piano keyboard whose keys light up
  AbcCode     the ABC text, letter by letter, so the letter of the sounding note can light up
  follow()    one driver that plays a tune: staff, keyboard, code and playhead move with the audio clock
"""
import json
import math
import os
import random
import re
import sys
from fractions import Fraction
from pathlib import Path

from manim import *

sys.path.insert(0, str(Path(__file__).resolve().parent))
import abcmini  # noqa: E402

SECONDS = float(os.environ.get("MT_SECONDS", 10))
SYMBOLS = "Segoe UI Symbol"
FONT = "Segoe UI"
MONO = "Consolas"

BG = "#0E1726"
PANEL = "#17243B"
INK = "#F4F1EA"
DIM = "#8FA3BF"
AMBER = "#FFB703"
TEAL = "#2EC4B6"
CORAL = "#FF6B6B"
VIOLET = "#B388FF"
SKY = "#4CC9F0"
LIME = "#B5E48C"
PINK = "#FF8FAB"

SPEAKERS = {  # name -> (colour, glyph shown in the badge)
    "Aria": (TEAL, "A"),
    "Leo": (AMBER, "L"),
    "Professor Finch": (VIOLET, "F"),
    "Nova": (CORAL, "N"),
}


def T(text, size=36, color=INK, font=FONT, weight=NORMAL, **kw):
    return Text(text, font=font, font_size=size, color=color, weight=weight, **kw)


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower())


class VScene(Scene):
    """Subclass and write build(). self.word("third") waits for that spoken word; self.speaker("Aria") shows the badge."""

    def construct(self):
        self.cues = []
        p = os.environ.get("MT_CUES")
        if p and Path(p).exists():
            self.cues = [{"w": norm(c["w"]), "s": c["s"], "e": c["e"]} for c in json.loads(Path(p).read_text(encoding="utf-8"))]
        self._ptr = 0
        self.backdrop()
        self.build()
        self.finish()

    # ---- timing -------------------------------------------------------------------------------
    def until(self, t):
        if t > self.time + 1 / 60:
            self.wait(t - self.time)

    def word_time(self, w, n=1, default=None):
        """Start time of the n-th spoken occurrence of w (after the last word waited on); default if never heard."""
        w = norm(w)
        seen = 0
        for i in range(self._ptr, len(self.cues)):
            if self.cues[i]["w"] == w:
                seen += 1
                if seen == n:
                    self._ptr = i
                    return self.cues[i]["s"]
        return default

    def word(self, w, n=1, lag=0.0):
        """Wait until the narrator says w. Without narration cues this does nothing, so scenes still render alone."""
        t = self.word_time(w, n)
        if t is not None:
            self.until(t + lag)
        return self.time

    def at_end(self, margin=0.4):
        self.until(SECONDS - margin)

    def finish(self):
        if SECONDS - self.time > 0.03:
            self.wait(SECONDS - self.time)

    def hold(self, s):
        if s > 0.02:
            self.wait(s)

    # ---- look ---------------------------------------------------------------------------------
    def backdrop(self):
        rnd = random.Random(7)
        glyphs = ["\u266A", "\u266B", "\u2669", "\u266C", "\u266F", "\u266D"]
        cols = [TEAL, AMBER, VIOLET, SKY, CORAL, PINK]
        self.drift = VGroup()
        for i in range(16):
            g = Text(rnd.choice(glyphs), font=SYMBOLS, font_size=rnd.randint(34, 80), color=rnd.choice(cols))
            g.set_opacity(rnd.uniform(0.07, 0.16))
            g.move_to([rnd.uniform(-7, 7), rnd.uniform(-4, 4), 0])
            g.speed = rnd.uniform(0.12, 0.35)
            g.phase = rnd.uniform(0, 6.28)
            g.spin = rnd.uniform(-0.15, 0.15)
            self.drift.add(g)

        def tick(m, dt):
            for g in m:
                g.shift(UP * g.speed * dt + RIGHT * math.sin(self.time * 0.6 + g.phase) * 0.004)
                g.rotate(g.spin * dt)
                if g.get_y() > 4.6:
                    g.set_y(-4.6)
        self.drift.add_updater(tick)
        self.add(self.drift)

    def heading(self, text, color=AMBER, sub=None):
        h = T(text, 46, INK, weight=BOLD).to_corner(UL, buff=0.55)
        bar = Rectangle(width=0.12, height=h.height + 0.1, fill_color=color, fill_opacity=1, stroke_width=0).next_to(h, LEFT, buff=0.18)
        grp = VGroup(bar, h)
        if sub:
            s = T(sub, 26, DIM).next_to(h, DOWN, aligned_edge=LEFT, buff=0.12)
            grp.add(s)
        self.play(GrowFromEdge(bar, DOWN), FadeIn(h, shift=RIGHT * 0.4), *( [FadeIn(grp[2], shift=RIGHT * 0.3)] if sub else []), run_time=0.7)
        return grp

    def speaker(self, name):
        color, ch = SPEAKERS[name]
        disc = Circle(radius=0.34, fill_color=color, fill_opacity=1, stroke_width=0)
        letter = T(ch, 34, BG, weight=BOLD).move_to(disc)
        ring = Circle(radius=0.34, color=color, stroke_width=4).set_opacity(0.8)
        label = T(name, 24, color, weight=BOLD)
        badge = VGroup(VGroup(ring, disc, letter), label).arrange(LEFT, buff=0.45).to_corner(UR, buff=0.5)
        cues = self.cues

        def pulse(m):
            t = self.time
            active = any(c["s"] <= t <= c["e"] for c in cues) if cues else True
            k = (1 + 0.55 * (0.5 + 0.5 * math.sin(t * 14))) if active else 1
            ring.set_width(0.68 * k).move_to(disc)
            ring.set_stroke(opacity=0.8 if active else 0.25)
        badge.add_updater(pulse)
        badge.shift(RIGHT * 0.6)
        badge.set_opacity(0)
        self.add(badge)
        self.play(badge.animate.shift(LEFT * 0.6).set_opacity(1), run_time=0.45)
        self.badge = badge
        return badge

    def caption(self, text, color=DIM, y=-2.75, size=28):
        c = T(text, size, color).move_to([0, y, 0])
        self.play(FadeIn(c, shift=UP * 0.2), run_time=0.4)
        return c

    def callout(self, text, target, color=AMBER, direction=UP, size=28):
        t = T(text, size, color, weight=BOLD)
        t.next_to(target, direction, buff=0.35)
        arrow = Arrow(t.get_edge_center(-direction), target.get_edge_center(direction), buff=0.08, color=color, stroke_width=4, max_tip_length_to_length_ratio=0.3)
        self.play(FadeIn(t, shift=-direction * 0.2), GrowArrow(arrow), run_time=0.5)
        return VGroup(t, arrow)

    def pop(self, mob, scale=1.18):
        self.play(mob.animate.scale(scale), rate_func=there_and_back, run_time=0.35)


# =================================================================================================
# Staff
# =================================================================================================
CLEF_GLYPH = {"treble": "\U0001D11E", "bass": "\U0001D122"}
REST_GLYPH = {Fraction(1, 4): "\U0001D13D", Fraction(1, 8): "\U0001D13E", Fraction(1, 16): "\U0001D13F"}
SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4]    # treble positions of F C G D A E B sharps
FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1]     # B E A D G C F flats
BASE_VALUES = [Fraction(1), Fraction(1, 2), Fraction(1, 4), Fraction(1, 8), Fraction(1, 16)]


def split_value(dur):
    """duration -> (base value, dotted?)"""
    for v in BASE_VALUES:
        if dur == v:
            return v, False
        if dur == v * Fraction(3, 2):
            return v, True
    for v in BASE_VALUES:
        if dur >= v:
            return v, False
    return BASE_VALUES[-1], False


class Score(VGroup):
    """An animated staff. After construction: .events (parsed events, each with .mob, .heads, .x, .y), .tune, .systems."""

    def __init__(self, tune, width=11.0, sp=0.2, clef="treble", bars_per_system=None, header=True, color=INK,
                 chords=False, letters=False, key_sig=True, meter=True, beat_group=None, name_style="letter"):
        super().__init__()
        self.tune, self.sp, self.clef, self.color = tune, sp, clef, color
        self.width = width
        self.ref = 30 if clef == "treble" else 18      # diatonic index of the bottom line (E4 / G2)
        self.events = tune.events
        nbar = max(len(tune.bars) - 1, 1)
        bars = tune.bars + ([tune.total_wn] if len(tune.bars) == 1 else [])
        per = bars_per_system or nbar
        self.systems = []
        for s0 in range(0, nbar, per):
            s1 = min(s0 + per, nbar)
            self.systems.append((s0, s1))
        self.sys_y = []
        gap = 11.5 * sp
        self.sys_geo = []
        self.staves = VGroup()
        for k, (s0, s1) in enumerate(self.systems):
            ys = -k * gap
            self.sys_y.append(ys)
            head_w = self._draw_header(ys, k == 0 and header, key_sig, meter)
            xs = head_w
            ts, te = float(bars[s0]), float(bars[s1])
            if te <= ts:
                te = ts + 1
            usable = width - head_w
            pad = 0.45 * sp * 3
            self.sys_geo.append((xs, ts, te, usable, pad))
            for i in range(5):
                self.staves.add(Line([0, ys + (i - 2) * sp, 0], [width, ys + (i - 2) * sp, 0], stroke_width=2.2, color=DIM))
            # bar lines
            for b in range(s0 + 1, s1):
                x = self.x_of(float(bars[b]), k) - pad * 0.55
                self.staves.add(Line([x, ys - 2 * sp, 0], [x, ys + 2 * sp, 0], stroke_width=2.2, color=DIM))
            self.staves.add(Line([0, ys - 2 * sp, 0], [0, ys + 2 * sp, 0], stroke_width=2.2, color=DIM))
            self.staves.add(Line([width - 0.2 * sp, ys - 2 * sp, 0], [width - 0.2 * sp, ys + 2 * sp, 0], stroke_width=2.2, color=DIM))
            self.staves.add(Rectangle(width=0.07, height=4 * sp, fill_color=DIM, fill_opacity=1, stroke_width=0).move_to([width, ys, 0]))
        self.add(self.staves, self.hdr)
        # events
        self.note_layer = VGroup()
        self.ledger_layer = VGroup()
        self.beam_groups = []
        beatlen = beat_group or (Fraction(3, 8) if tune.meter[1] == 8 and tune.meter[0] % 3 == 0 and tune.meter[0] > 3 else Fraction(1, 4))
        self._beam(tune, beatlen)
        for i, ev in enumerate(self.events):
            self._draw_event(i, ev, chords, letters, name_style)
        self.add(self.ledger_layer, self.note_layer)

    # -- geometry --------------------------------------------------------------------------------
    def system_of(self, t_wn):
        for k, (s0, s1) in enumerate(self.systems):
            xs, ts, te, usable, pad = self.sys_geo[k]
            if t_wn < te - 1e-9 or k == len(self.systems) - 1:
                return k
        return 0

    def x_of(self, t_wn, k=None):
        if k is None:
            k = self.system_of(t_wn)
        xs, ts, te, usable, pad = self.sys_geo[k]
        return xs + pad + (t_wn - ts) / (te - ts) * (usable - pad * 1.9)

    def y_of(self, dia, k):
        return self.sys_y[k] - 2 * self.sp + (dia - self.ref) * self.sp / 2

    def _draw_header(self, ys, first, key_sig, meter):
        sp = self.sp
        self.hdr = getattr(self, "hdr", VGroup())
        x = 0.25 * sp * 3
        g = Text(CLEF_GLYPH[self.clef], font=SYMBOLS, font_size=64, color=self.color)
        if self.clef == "treble":
            g.set_height(7.3 * sp)
            g.move_to([x + g.width / 2, ys - 0.15 * sp, 0])
        else:
            g.set_height(3.3 * sp)
            g.move_to([x + g.width / 2, ys + 0.95 * sp, 0])
        self.hdr.add(g)
        x += g.width + 0.6 * sp
        if key_sig and self.tune.key_alt:
            sharps = [a for a in self.tune.key_alt.values() if a > 0]
            sig = []
            if sharps:
                for i in range(len(sharps)):
                    sig.append(("\u266F", SHARP_STEPS[i]))
            else:
                flats = [a for a in self.tune.key_alt.values() if a < 0]
                for i in range(len(flats)):
                    sig.append(("\u266D", FLAT_STEPS[i]))
            for ch, st in sig:
                if self.clef == "bass":
                    st = st - 2 if st - 2 >= 0 else st + 5
                a = Text(ch, font=SYMBOLS, font_size=40, color=self.color).set_height(2.6 * sp if ch == "\u266F" else 2.4 * sp)
                a.move_to([x + a.width / 2, ys - 2 * sp + st * sp / 2 + (0.0 if ch == "\u266F" else 0.35 * sp), 0])
                self.hdr.add(a)
                x += a.width + 0.15 * sp
            x += 0.4 * sp
        if first and meter:
            top, bot = self.tune.meter
            n1 = Text(str(top), font=FONT, font_size=40, weight=BOLD, color=self.color).set_height(1.8 * sp)
            n2 = Text(str(bot), font=FONT, font_size=40, weight=BOLD, color=self.color).set_height(1.8 * sp)
            w = max(n1.width, n2.width)
            n1.move_to([x + w / 2, ys + sp, 0])
            n2.move_to([x + w / 2, ys - sp, 0])
            self.hdr.add(n1, n2)
            x += w + 0.7 * sp
        return x + 0.2 * sp

    def _beam(self, tune, beatlen):
        """Mark runs of short notes that share a beam: ev['beam'] = (run id, position)."""
        runs, cur = [], []
        for ev in self.events:
            short = (not ev["rest"]) and ev["dur"] > 0 and split_value(ev["dur"])[0] <= Fraction(1, 8)
            bstart = tune.bars[ev["bar"]] if ev["bar"] < len(tune.bars) else Fraction(0)
            grp = int((ev["start"] - bstart) / beatlen)
            key = (ev["bar"], grp)
            if short and cur and cur[-1][0] == key:
                cur.append((key, ev))
            else:
                if len(cur) >= 2:
                    runs.append([e for _, e in cur])
                cur = [(key, ev)] if short else []
        if len(cur) >= 2:
            runs.append([e for _, e in cur])
        for r in runs:
            for e in r:
                e["beamed"] = r
        self._runs = runs

    def _draw_event(self, i, ev, chords, letters, name_style):
        sp = self.sp
        k = self.system_of(float(ev["start"]))
        x = self.x_of(float(ev["start"]), k)
        ev["x"], ev["sys"] = x, k
        parts = VGroup()
        heads = VGroup()
        ev["parts"] = parts
        val, dotted = split_value(ev["dur"])
        ev["val"] = val
        if ev["rest"]:
            ys = self.sys_y[k]
            if val == Fraction(1):
                r = Rectangle(width=1.5 * sp, height=0.5 * sp, fill_color=self.color, fill_opacity=1, stroke_width=0).move_to([x, ys + sp - 0.25 * sp, 0])
            elif val == Fraction(1, 2):
                r = Rectangle(width=1.5 * sp, height=0.5 * sp, fill_color=self.color, fill_opacity=1, stroke_width=0).move_to([x, ys + 0.25 * sp, 0])
            else:
                r = Text(REST_GLYPH.get(val, REST_GLYPH[Fraction(1, 4)]), font=SYMBOLS, font_size=40, color=self.color).set_height(3.1 * sp).move_to([x, ys, 0])
            heads.add(r)
            parts.add(r)
            ev["y"] = ys
            if dotted:
                parts.add(Dot([x + 1.3 * sp, ys, 0], radius=0.09 * sp * 3, color=self.color))
        else:
            tones = sorted(ev["tones"], key=lambda t: t["dia"])
            steps = [t["dia"] - self.ref for t in tones]
            mid = sum(steps) / len(steps)
            up = mid < 4 if len(steps) == 1 else (sum(steps) / len(steps)) < 4
            beamed = ev.get("beamed")
            if beamed:
                allsteps = [s for e in beamed for s in [t["dia"] - self.ref for t in e["tones"]]]
                up = (sum(allsteps) / len(allsteps)) < 4
            ev["up"] = up
            for t, st in zip(tones, steps):
                y = self.y_of(t["dia"], k)
                h = Ellipse(width=1.38 * sp, height=0.98 * sp, fill_opacity=0 if val >= Fraction(1, 2) else 1,
                            color=self.color, stroke_width=3.2).rotate(0.38).move_to([x, y, 0])
                heads.add(h)
                parts.add(h)
                if t["acc"]:
                    ch = {"^": "\u266F", "_": "\u266D", "=": "\u266E", "^^": "\U0001D12A", "__": "\U0001D12B"}[t["acc"]]
                    a = Text(ch, font=SYMBOLS, font_size=40, color=self.color).set_height(2.5 * sp if ch != "\u266D" else 2.3 * sp)
                    a.move_to([x - 1.6 * sp, y + (0.35 * sp if ch == "\u266D" else 0), 0])
                    parts.add(a)
                    ev.setdefault("accs", []).append(a)
                # ledger lines
                if st <= -2 or st >= 10:
                    rng = range(st if st % 2 == 0 else st + 1, 0, 2) if st < 0 else range(10, (st if st % 2 == 0 else st - 1) + 1, 2)
                    for ls in rng:
                        ly = self.sys_y[k] - 2 * sp + ls * sp / 2
                        self.ledger_layer.add(Line([x - 1.2 * sp, ly, 0], [x + 1.2 * sp, ly, 0], stroke_width=2.4, color=DIM))
                if dotted:
                    ds = (st % 2 == 0)
                    parts.add(Dot([x + 1.35 * sp, y + (0.5 * sp if ds else 0), 0], radius=0.07, color=self.color))
            ev["y"] = sum(self.y_of(t["dia"], k) for t in tones) / len(tones)
            if val < Fraction(1):
                top = max(self.y_of(t["dia"], k) for t in tones)
                bot = min(self.y_of(t["dia"], k) for t in tones)
                sx = x + (0.64 * sp if up else -0.64 * sp)
                L = 3.4 * sp
                y0, y1 = (bot, top + L) if up else (top, bot - L)
                if beamed:
                    ev["stem"] = (sx, y0, y1)
                else:
                    st_ = Line([sx, y0, 0], [sx, y1, 0], stroke_width=3.2, color=self.color)
                    parts.add(st_)
                    nflags = {Fraction(1, 8): 1, Fraction(1, 16): 2}.get(val, 0)
                    for f in range(nflags):
                        fy = y1 - (f * 0.7 * sp if up else -f * 0.7 * sp)
                        d = -1 if not up else 1
                        flag = VMobject(stroke_width=3.2, color=self.color).set_points_smoothly(
                            [[sx, fy, 0], [sx + 0.55 * sp, fy - d * 0.9 * sp, 0], [sx + 0.85 * sp, fy - d * 2.0 * sp, 0]])
                        parts.add(flag)
        # chord symbol / letter label
        if chords and ev.get("sym"):
            c = Text(ev["sym"], font=FONT, font_size=26, color=AMBER, weight=BOLD).move_to([x, self.sys_y[k] + 5.2 * sp, 0])
            ev["symmob"] = c
            parts.add(c)
        if letters and not ev["rest"]:
            tones = ev["tones"]
            lab = Text("".join(t["letter"] for t in tones), font=FONT, font_size=26, color=SKY, weight=BOLD).move_to([x, self.sys_y[k] - 4.8 * sp, 0])
            ev["label"] = lab
            parts.add(lab)
        ev["heads"] = heads
        ev["mob"] = parts
        self.note_layer.add(parts)
        # beams are added once per run after the last note of the run is drawn
        beamed = ev.get("beamed")
        if beamed and ev is beamed[-1]:
            self._draw_beam(beamed)

    def _draw_beam(self, run):
        sp = self.sp
        up = run[0]["up"]
        first, last = run[0], run[-1]
        x0, y0a, y0b = first["stem"]
        x1, y1a, y1b = last["stem"]
        beam_y0, beam_y1 = y0b, y1b
        # slope: clamp
        slope = (beam_y1 - beam_y0) / max(x1 - x0, 1e-6)
        slope = max(min(slope, 0.25), -0.25)
        n = len(run)
        for e in run:
            sx, ya, yb = e["stem"]
            yb = beam_y0 + slope * (sx - x0)
            st_ = Line([sx, ya, 0], [sx, yb, 0], stroke_width=3.2, color=self.color)
            e["parts"].add(st_)
        thick = 0.5 * sp
        sign = -1 if up else 1

        def by(x):
            return beam_y0 + slope * (x - x0)

        def bar(xa, xb, lvl):
            ya, yb = by(xa) + sign * lvl * thick * 1.5, by(xb) + sign * lvl * thick * 1.5
            run[0]["parts"].add(Polygon([xa, ya, 0], [xb, yb, 0], [xb, yb + sign * thick, 0], [xa, ya + sign * thick, 0],
                                        fill_color=self.color, fill_opacity=1, stroke_width=0))
        xs_ = [e["stem"][0] for e in run]
        bar(xs_[0] - 0.03, xs_[-1] + 0.03, 0)
        sixteen = [e["val"] <= Fraction(1, 16) for e in run]
        for i, e in enumerate(run):
            if not sixteen[i]:
                continue
            if i + 1 < n and sixteen[i + 1]:
                bar(xs_[i], xs_[i + 1], 1)
            elif i > 0 and sixteen[i - 1]:
                pass
            else:
                j = i - 1 if i > 0 else i + 1
                xa, xb = sorted((xs_[i], xs_[i] + (xs_[j] - xs_[i]) * 0.45 if j < n else xs_[i]))
                bar(xa, xb, 1)

    # -- tie / extras ------------------------------------------------------------------------------
    def tie_arcs(self):
        arcs = VGroup()
        evs = self.events
        for i, ev in enumerate(evs[:-1]):
            if ev["tie"] and not ev["rest"] and not evs[i + 1]["rest"]:
                nxt = evs[i + 1]
                if ev["sys"] != nxt["sys"]:
                    continue
                y = ev["y"]
                dy = -0.8 * self.sp if ev.get("up", True) is False else 0.8 * self.sp
                dy = -abs(dy) if ev.get("up", True) else abs(dy)
                a = ArcBetweenPoints([ev["x"], y + dy * 0.4, 0], [nxt["x"], y + dy * 0.4, 0], angle=(1 if dy < 0 else -1) * 1.0, stroke_width=3.2, color=AMBER)
                arcs.add(a)
        self.add(arcs)
        return arcs

    def reveal(self, lag_ratio=0.18):
        """Animation: the notes pop in one after another (the staff itself is added by the caller)."""
        return LaggedStart(*[FadeIn(e["mob"], shift=UP * 0.18, scale=0.6) for e in self.events], lag_ratio=lag_ratio)

    def offset(self):
        """Where the score is now relative to where it was built (left edge of the staff at x=0, middle line of system 0 at y=0)."""
        return np.array([self.staves.get_left()[0], self.staves[2].get_y(), 0.0])

    def pos_of(self, ev, dy=0.0):
        return np.array([ev["x"], ev["y"] + dy, 0.0]) + self.offset()


# =================================================================================================
# Keyboard
# =================================================================================================
BLACK_OFFSETS = {1, 3, 6, 8, 10}


class Keyboard(VGroup):
    def __init__(self, lo=60, hi=72, width=10.0, height=2.2, labels=False):
        super().__init__()
        self.keys = {}
        whites = [m for m in range(lo, hi + 1) if m % 12 not in BLACK_OFFSETS]
        kw = width / len(whites)
        self.kw = kw
        xs = {}
        for i, m in enumerate(whites):
            r = Rectangle(width=kw * 0.96, height=height, fill_color="#F7F5EE", fill_opacity=1, stroke_color="#222", stroke_width=1.5)
            r.move_to([-width / 2 + kw * (i + 0.5), 0, 0])
            xs[m] = r.get_center()[0]
            self.keys[m] = r
            self.add(r)
        self.blacks = VGroup()
        for m in range(lo, hi + 1):
            if m % 12 in BLACK_OFFSETS and (m - 1) in xs and (m + 1) in xs:
                r = Rectangle(width=kw * 0.58, height=height * 0.62, fill_color="#16161D", fill_opacity=1, stroke_color="#000", stroke_width=1)
                r.move_to([(xs[m - 1] + xs[m + 1]) / 2, height * 0.19, 0])
                self.keys[m] = r
                self.blacks.add(r)
        self.add(self.blacks)
        self.base = {m: (r.get_fill_color(), ) for m, r in self.keys.items()}
        self.labels = VGroup()
        if labels:
            for m, r in self.keys.items():
                if m % 12 not in BLACK_OFFSETS:
                    name = abcmini.NOTE_NAMES[m % 12]
                    t = Text(name, font=FONT, font_size=22, color="#333").move_to(r.get_bottom() + UP * 0.28)
                    self.labels.add(t)
            self.add(self.labels)

    def light(self, midis, color=AMBER):
        for m, r in self.keys.items():
            if m in midis:
                r.set_fill(color, 1)
            else:
                r.set_fill("#F7F5EE" if m % 12 not in BLACK_OFFSETS else "#16161D", 1)


# =================================================================================================
# ABC text with per-letter highlight
# =================================================================================================
class AbcCode(VGroup):
    def __init__(self, tune, lines=None, font_size=30, header_color=SKY, show_header=True):
        super().__init__()
        self.tune = tune
        self.glyphs = {}
        order = lines if lines is not None else list(range(len(tune.lines)))
        self.rows = VGroup()
        for li in order:
            text = tune.lines[li]
            if not show_header and re.match(r"^[A-Za-z]:", text.strip()):
                continue
            t = Text(text if text else " ", font=MONO, font_size=font_size, color=header_color if re.match(r"^[A-Za-z]:", text.strip()) else INK)
            if text.strip().startswith("%"):
                t.set_color(DIM)
            self.rows.add(t)
            self.glyphs[li] = (t, [i for i, ch in enumerate(text) if not ch.isspace()])
        self.rows.arrange(DOWN, aligned_edge=LEFT, buff=0.16)
        self.add(self.rows)

    def mobs_for(self, ev):
        row = self.glyphs.get(ev["line"])
        if not row:
            return []
        t, idxs = row
        if len(t.submobjects) != len(idxs):
            return [t]
        out = []
        for n, ci in enumerate(idxs):
            if ev["c0"] <= ci < ev["c1"]:
                out.append(t.submobjects[n])
        return out or [t]


# =================================================================================================
# playback driver
# =================================================================================================
def follow(scene, tune, t0, score=None, code=None, keyboard=None, playhead=True, active=AMBER, played=SKY,
           base=INK, hook=None):
    """Drive staff, code and keyboard from the scene clock: an event is lit while its audio sounds. Returns the driver."""
    drv = Mobject()
    evs = tune.events
    state = {"last": None}
    ph = None
    if score is not None and playhead:
        ph = Line(ORIGIN, UP * (5.2 * score.sp), stroke_width=5, color=active).set_opacity(0)
        scene.add(ph)
    sec_per_wn = 4 * 60.0 / tune.bpm

    def tick(m, dt):
        t = scene.time - t0
        now = frozenset(i for i, e in enumerate(evs) if e["start_s"] - 1e-6 <= t < e["start_s"] + e["dur_s"] - 1e-6)
        done = frozenset(i for i, e in enumerate(evs) if t >= e["start_s"] + e["dur_s"] - 1e-6)
        key = (now, done)
        if key != state["last"]:
            state["last"] = key
            for i, e in enumerate(evs):
                col = active if i in now else (played if i in done else base)
                if score is not None:
                    e["mob"].set_color(col)
                    if e.get("symmob") is not None:
                        e["symmob"].set_color(AMBER)
                    if e.get("label") is not None:
                        e["label"].set_color(SKY)
                if code is not None:
                    for g in code.mobs_for(e):
                        g.set_color(col)
            if keyboard is not None:
                keyboard.light({tn["midi"] for i in now for tn in evs[i]["tones"]}, active)
            if hook:
                hook(now, done)
        if ph is not None:
            t_wn = t / sec_per_wn
            k = score.system_of(t_wn)
            xs, ts, te, usable, pad = score.sys_geo[k]
            tw = min(max(t_wn, ts), te)
            off = score.offset()
            ph.move_to([score.x_of(tw, k) - pad * 0.35 + off[0], score.sys_y[k] + off[1], 0])
            ph.set_stroke(opacity=0.9 if 0 <= t <= tune.total_s else 0)

    drv.add_updater(tick)
    scene.add(drv)
    return drv


# =================================================================================================
# Reusable pieces
# =================================================================================================
def panel(w, h, color=PANEL, stroke=None, radius=0.2):
    r = RoundedRectangle(width=w, height=h, corner_radius=radius, fill_color=color, fill_opacity=0.95,
                         stroke_color=stroke or color, stroke_width=2)
    return r


def pill(text, color=AMBER, size=24, fg=BG):
    t = T(text, size, fg, weight=BOLD)
    r = RoundedRectangle(width=t.width + 0.5, height=t.height + 0.3, corner_radius=0.25, fill_color=color, fill_opacity=1, stroke_width=0)
    t.move_to(r)
    return VGroup(r, t)


class HearScene(VScene):
    """A listening example. H is the spec's hear dict (abc | parts, view). The staff, the code and the keyboard follow the audio."""
    H = None
    TITLE = "Listen"

    def build(self):
        h = self.H
        v = h.get("view", {})
        parts = abcmini.hear_parts(h)
        lo, hi = v.get("kb", (None, None)) if v.get("kb") else (None, None)
        title = v.get("title", self.TITLE)
        lead = abcmini.HEAR_LEAD
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        head = self.heading(title, v.get("color", AMBER), v.get("sub"))
        rows = []
        for p in parts:
            tn = p["tune"]
            sc = Score(tn, width=v.get("width", 11.5), sp=v.get("sp", 0.26), clef=p.get("clef", v.get("clef", "treble")),
                       bars_per_system=v.get("bars"), chords=v.get("chords", False), letters=v.get("letters", False))
            sc.tie_arcs()
            code = AbcCode(tn, lines=v.get("code_lines"), font_size=v.get("code_size", 26), show_header=True) if v.get("code") else None
            if code is not None and code.width > 10.5:
                code.scale_to_fit_width(10.5)
            p["score"], p["code"] = sc, code
        kb = Keyboard(lo, hi, width=v.get("kb_width", 9.5), height=1.4, labels=v.get("kb_labels", False)) if lo else None
        # layout (same for every part: the next part replaces the previous one)
        y_score = v.get("y", 1.0 if (kb or v.get("code")) else 0.4)
        label = None
        for n, p in enumerate(parts):
            sc, code = p["score"], p["code"]
            sc.move_to([0, y_score, 0])
            if code is not None:
                code.next_to(sc, DOWN, buff=0.45)
                if code.height > 2.2:
                    code.scale_to_fit_height(2.2)
                    code.next_to(sc, DOWN, buff=0.4)
            if kb is not None:
                kb.move_to([0, -2.0 if code is None else -2.25, 0])
        cur = None
        for n, p in enumerate(parts):
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            sc, code = p["score"], p["code"]
            grp = VGroup(sc, *( [code] if code is not None else [] ))
            lab = T(p["label"], 30, v.get("color", AMBER), weight=BOLD).next_to(sc, UP, buff=0.25 + (0.5 if v.get("chords") else 0)) if p.get("label") else None
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), *( [FadeIn(lab)] if lab else []), *( [FadeIn(kb, shift=UP * 0.2)] if kb else []), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), *( [FadeIn(lab)] if lab else []), run_time=0.45)
            cur = VGroup(grp, *( [lab] if lab else [] ))
            follow(self, p["tune"], t_start, score=sc, code=code, keyboard=kb)
        self.at_end(0.0)


# =================================================================================================
# Generic scenes driven by the spec
# =================================================================================================
def option_card(k, txt, col, y):
    box = RoundedRectangle(width=9.2, height=0.95, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
    badge = VGroup(Circle(radius=0.34, fill_color=col, fill_opacity=1, stroke_width=0), T(k, 34, BG, weight=BOLD)).move_to(box.get_left() + RIGHT * 0.65)
    label = T(txt, 34, INK).move_to(box).align_to(box, LEFT).shift(RIGHT * 1.35)
    return VGroup(box, badge, label).move_to([0, y, 0])


QUIZ_COLORS = [CORAL, TEAL, VIOLET, SKY]


def confetti(scene, n=36, origin=ORIGIN, spread=3.2):
    rnd = random.Random(3)
    cols = [AMBER, TEAL, CORAL, VIOLET, SKY, LIME, PINK]
    bits = VGroup()
    for _ in range(n):
        g = Text(rnd.choice(["\u266A", "\u266B", "\u2669"]), font=SYMBOLS, font_size=rnd.randint(30, 60), color=rnd.choice(cols))
        g.move_to(origin)
        g.v = np.array([rnd.uniform(-spread, spread), rnd.uniform(3.5, 7.0), 0])
        g.spin = rnd.uniform(-3, 3)
        bits.add(g)
    t0 = scene.time

    def tick(m, dt):
        age = scene.time - t0
        for g in m:
            g.shift(g.v * dt)
            g.v = g.v + np.array([0, -9.0 * dt, 0])
            g.rotate(g.spin * dt)
            g.set_opacity(max(0.0, 1 - age / 2.2))
    bits.add_updater(tick)
    scene.add(bits)
    return bits


class QuizQ(VScene):
    Q = None

    def build(self):
        q = self.Q
        self.speaker(q.get("who", "Nova"))
        t = T("QUICK QUIZ", 64, CORAL, weight=BOLD).move_to([0, 2.8, 0])
        qq = T(q["q"], 44, INK, weight=BOLD).next_to(t, DOWN, buff=0.25)
        self.play(FadeIn(t, scale=1.6), run_time=0.4)
        self.play(Write(qq), run_time=0.7)
        letters = "ABCD"
        words = q.get("words") or [o.split()[0] for o in q["opts"]]
        for i, (txt, w) in enumerate(zip(q["opts"], words)):
            card = option_card(letters[i], txt, QUIZ_COLORS[i % 4], 1.0 - i * 1.05)
            self.word(w, 1, lag=-0.4)
            self.play(FadeIn(card, shift=LEFT * 0.8), run_time=0.45)
        self.word("think", 1)
        self.play(Indicate(qq, color=AMBER), run_time=0.8)


class Think(VScene):
    def build(self):
        qm = T("?", 150, AMBER, weight=BOLD).move_to([0, 0.3, 0])
        ring = Circle(radius=1.5, color=DIM, stroke_width=10)
        prog = Arc(radius=1.5, start_angle=PI / 2, angle=-2 * PI, color=AMBER, stroke_width=14)
        self.add(qm, ring)
        nums = VGroup(*[T(str(k), 60, INK, weight=BOLD).next_to(ring, DOWN, buff=0.4) for k in (3, 2, 1)])
        self.add(nums)
        nums.add_updater(lambda m: [n.set_opacity(1 if i == min(int(self.time), 2) else 0) for i, n in enumerate(m)])
        qm.add_updater(lambda m: m.set_y(0.3 + 0.12 * math.sin(self.time * 5)))
        self.play(Create(prog), run_time=3.8, rate_func=linear)


class QuizA(VScene):
    Q = None

    def build(self):
        q = self.Q
        self.speaker(q.get("who", "Nova"))
        letters = "ABCD"
        ok = q["correct"]
        t = T(f"The answer is {letters[ok]}!", 62, TEAL, weight=BOLD).move_to([0, 2.8, 0])
        self.play(FadeIn(t, scale=1.5), run_time=0.4)
        cards = [option_card(letters[i], txt, QUIZ_COLORS[i % 4], 1.0 - i * 1.05) for i, txt in enumerate(q["opts"])]
        self.add(*cards)
        fades = [c.animate.set_opacity(0.25) for i, c in enumerate(cards) if i != ok]
        self.play(*fades, cards[ok].animate.scale(1.08), cards[ok][0].animate.set_fill(TEAL, 0.3), run_time=0.6)
        confetti(self, origin=cards[ok].get_center())
        if q.get("why"):
            self.word(q.get("why_word", "text"), 1)
            why = T(q["why"], 34, AMBER, weight=BOLD).move_to([0, 1.0 - len(cards) * 1.05 - 0.05, 0])
            self.play(FadeIn(why, shift=UP * 0.3), run_time=0.5)


class Recap(VScene):
    R = None

    def build(self):
        r = self.R
        self.speaker(r.get("who", "Aria"))
        self.heading(r.get("title", "Recap"), LIME)
        cols = [TEAL, AMBER, CORAL, VIOLET, SKY, LIME]
        n = len(r["items"])
        step = min(1.15, 3.9 / max(n - 1, 1))
        for i, (txt, w) in enumerate(r["items"]):
            col = cols[i % len(cols)]
            row = VGroup(Circle(radius=0.3, color=col, stroke_width=5), T(txt, 36, INK)).arrange(RIGHT, buff=0.4)
            row.move_to([0, 1.8 - i * step, 0]).align_to([-5.9, 0, 0], LEFT)
            self.word(w, 1)
            tick = T("\u2713", 42, col, weight=BOLD).move_to(row[0])
            self.play(FadeIn(row, shift=RIGHT * 0.4), run_time=0.4)
            self.play(FadeIn(tick, scale=2.2), row[0].animate.set_fill(col, 0.2), run_time=0.3)
        self.word("next", 1)
        nxt = pill(r.get("next", "NEXT"), AMBER, 30).move_to([0, -2.4, 0])
        self.play(FadeIn(nxt, shift=UP * 0.3), run_time=0.5)
        self.play(Indicate(nxt, scale_factor=1.08), run_time=0.8)


class ModuleTitle(VScene):
    """The module opening: the staff draws on while the drums play, three big letters land as notes, then the title."""
    D = None

    def build(self):
        d = self.D
        lines = VGroup(*[Line([-6.5, y, 0], [6.5, y, 0], stroke_width=3, color=DIM) for y in (0.8, 0.5, 0.2, -0.1, -0.4)]).shift(UP * 0.5)
        clef = Text("\U0001D11E", font=SYMBOLS, font_size=120, color=INK).move_to([-5.7, 0.4, 0])
        self.play(LaggedStart(*[Create(l) for l in lines], lag_ratio=0.12), FadeIn(clef, shift=RIGHT * 0.3), run_time=0.9)
        n = len(d["motif"])
        xs = np.linspace(-1.7 * (n - 1) / 2 * 1.0, 1.7 * (n - 1) / 2, n)
        for (ch, col, step), x in zip(d["motif"], xs):
            y = 0.1 + step * 0.15              # the bottom line (E4) is at y=0.1 after the shift
            head = Ellipse(width=0.42, height=0.3, fill_color=col, fill_opacity=1, stroke_width=0).rotate(0.38).move_to([x, y, 0])
            stem = Line([x + 0.19, y + 0.05, 0], [x + 0.19, y + 0.95, 0], stroke_width=4, color=col)
            letter = Text(ch, font=FONT, font_size=d.get("big", 160), weight=BOLD, color=col).move_to([x, 2.3, 0])
            self.play(FadeIn(head, scale=3), Create(stem), FadeIn(letter, shift=DOWN * 0.8, scale=1.5), run_time=0.45)
            self.play(letter.animate.scale(1.12), rate_func=there_and_back, run_time=0.25)
        self.wait(0.2)
        title = T(d["head"], 56, INK, weight=BOLD).move_to([0, -1.2, 0])
        sub = pill(f"MODULE {d['num']}  \u00B7  {d['sub']}", d.get("color", TEAL), 30).move_to([0, -2.05, 0])
        self.play(Write(title), run_time=1.1)
        self.play(FadeIn(sub, shift=UP * 0.3, scale=0.9), run_time=0.5)
        self.speaker("Aria")
        self.play(Indicate(title, color=AMBER, scale_factor=1.04), run_time=0.8)


def register(g, module):
    """Create the generic scene classes for the spec entries (module scene files call register(globals(), MODULE))."""
    for sc in module["scenes"]:
        k, name = sc.get("kind"), "S_" + sc["id"]
        if k == "hear":
            g[name] = type(name, (HearScene,), {"H": sc["hear"], "__module__": g["__name__"]})
        elif k in ("quizq", "quiza"):
            g[name] = type(name, (QuizQ if k == "quizq" else QuizA,), {"Q": sc["quiz"], "__module__": g["__name__"]})
        elif k == "think":
            g[name] = type(name, (Think,), {"__module__": g["__name__"]})
        elif k == "recap":
            g[name] = type(name, (Recap,), {"R": sc["recap"], "__module__": g["__name__"]})
        elif k == "opening":
            g[name] = type(name, (ModuleTitle,), {"D": sc["opening"], "__module__": g["__name__"]})
