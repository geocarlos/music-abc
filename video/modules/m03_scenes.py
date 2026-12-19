"""Manim scenes for module 3 (rhythm and meter). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m03 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)

VALUES = [("whole note", 4, "whole", TEAL), ("half note", 2, "half", AMBER), ("quarter note", 1, "quarter", CORAL), ("eighth note", 0.5, "eighth", VIOLET)]


def note_symbol(kind, color=INK, s=1.0, dotted=False):
    head = Ellipse(width=0.42 * s, height=0.3 * s, color=color, stroke_width=3.5, fill_color=color,
                   fill_opacity=0 if kind in ("whole", "half") else 1).rotate(0.38)
    g = VGroup(head)
    if kind != "whole":
        g.add(Line([0.19 * s, 0.05 * s, 0], [0.19 * s, 0.95 * s, 0], stroke_width=3.5, color=color))
    if kind == "eighth":
        g.add(VMobject(stroke_width=3.5, color=color).set_points_smoothly([[0.19 * s, 0.95 * s, 0], [0.48 * s, 0.72 * s, 0], [0.5 * s, 0.4 * s, 0]]))
    if dotted:
        g.add(Dot([0.42 * s, 0.0, 0], radius=0.04 * s * 2, color=color))
    return g.move_to(ORIGIN)


def beat_dots(n, color, size=0.5):
    return VGroup(*[Circle(radius=size / 2, color=color, fill_color=color, fill_opacity=0.15, stroke_width=5) for _ in range(n)])


class S_beat(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Beat and note values", CORAL)
        unit = 1.8
        x0 = -2.4
        beat = 60 / 88
        dots = beat_dots(4, SKY, 0.6)
        for i, d in enumerate(dots):
            d.move_to([x0 + unit * (i + 0.5), 2.35, 0])
        nums = VGroup(*[T(str(i + 1), 28, INK, weight=BOLD).move_to(d) for i, d in enumerate(dots)])
        self.word("steady", 1)
        t0 = {"t": None}

        def pulse(m):
            if t0["t"] is None:
                t0["t"] = self.time
            ph = (self.time - t0["t"]) / beat
            k, f = int(ph) % 4, ph - int(ph)
            for i, d in enumerate(m):
                on = i == k
                d.set_fill(SKY, 0.15 + (0.85 * (1 - f) if on else 0))
                d.set_width(0.6 * (1 + (0.22 * (1 - f) if on else 0)))
        dots.add_updater(pulse)
        tag = pill("BEAT / PULSE", SKY, 22).move_to([-4.5, 2.35, 0])
        self.play(LaggedStart(*[FadeIn(d, scale=0.5) for d in dots], lag_ratio=0.15), FadeIn(nums), FadeIn(tag), run_time=0.8)
        # proportional bars
        for r, (name, beats, kind, col) in enumerate(VALUES):
            y = 1.1 - r * 1.05
            self.word(name.split()[0], 1)
            sym = note_symbol(kind, col, 1.1).move_to([-5.6, y, 0])
            lab = VGroup(T(name, 26, col, weight=BOLD), T(f"{beats:g} beat{'s' if beats != 1 else ''}" if beats >= 1 else "\u00BD beat", 22, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.04)
            lab.next_to(sym, RIGHT, buff=0.25)
            n = int(4 / beats)
            segs = VGroup(*[RoundedRectangle(width=unit * beats - 0.06, height=0.62, corner_radius=0.1, fill_color=col, fill_opacity=0.9 if i % 2 == 0 else 0.55,
                                             stroke_width=0).move_to([x0 + unit * beats * (i + 0.5), y, 0]) for i in range(n)])
            self.play(FadeIn(sym, scale=1.6), FadeIn(lab, shift=RIGHT * 0.2), LaggedStart(*[GrowFromEdge(s, LEFT) for s in segs], lag_ratio=0.12), run_time=0.7)
        cap = T("in 4/4, one bar = 4 beats", 28, INK, weight=BOLD).move_to([x0 + 3.6, -2.75, 0])
        self.play(FadeIn(cap, shift=UP * 0.2), run_time=0.4)


class S_lengths(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Note lengths in ABC", AMBER)
        lcode = T("L:1/4", 46, SKY, font=MONO, weight=BOLD).move_to([-4.3, 2.4, 0])
        ldef = T("default length = a quarter note", 28, DIM).next_to(lcode, RIGHT, buff=0.4)
        self.play(FadeIn(lcode, shift=RIGHT * 0.3), FadeIn(ldef), run_time=0.5)
        toks = [("C", 1, "plain letter", "\u00D71", "quarter", CORAL), ("C2", 2, "two", "\u00D72", "half", AMBER),
                ("C/2", 0.5, "slash", "\u00D7\u00BD", "eighth", VIOLET), ("C4", 4, "four", "\u00D74", "whole", TEAL)]
        unit = 1.0
        gap = 0.35
        total = sum(b * unit for _, b, *_ in toks) + gap * (len(toks) - 1)
        x = -total / 2
        for tok, beats, word, mult, kind, col in toks:
            w = beats * unit
            cx = x + w / 2
            bar = RoundedRectangle(width=max(w - 0.05, 0.35), height=0.7, corner_radius=0.12, fill_color=col, fill_opacity=0.9, stroke_width=0).move_to([cx, -0.3, 0])
            code = T(tok, 46, col, font=MONO, weight=BOLD).move_to([cx, 0.9, 0])
            mlab = T(mult, 30, BG, weight=BOLD).move_to(bar)
            if mlab.width > bar.width - 0.1:
                mlab.scale_to_fit_width(bar.width - 0.1)
            sym = note_symbol(kind, col, 1.0).move_to([cx, -1.55, 0])
            bl = T(f"{beats:g} beat{'s' if beats != 1 else ''}" if beats >= 1 else "\u00BD beat", 22, DIM).move_to([cx, -2.3, 0])
            self.word(word.split()[0], 1)
            self.play(FadeIn(code, shift=DOWN * 0.3, scale=1.3), GrowFromEdge(bar, LEFT), FadeIn(mlab), FadeIn(sym, shift=UP * 0.2), FadeIn(bl), run_time=0.6)
            x += w + gap
        rule = T("number = multiplier of L", 28, AMBER, weight=BOLD).move_to([0, 1.7, 0])
        self.play(FadeIn(rule, shift=LEFT * 0.3), run_time=0.4)


class S_meter(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Meter: M:", TEAL)
        big = VGroup(T("4", 150, INK, weight=BOLD), T("4", 150, INK, weight=BOLD)).arrange(DOWN, buff=0.0).move_to([-3.2, 0.1, 0])
        code = T("M:4/4", 44, TEAL, font=MONO, weight=BOLD).next_to(big, DOWN, buff=0.3)
        self.word("meter", 1)
        self.play(FadeIn(big, scale=1.4), FadeIn(code), run_time=0.6)
        self.word("top", 1)
        top = VGroup(Arrow([-0.5, 1.15, 0], [-1.9, 1.15, 0], color=AMBER, stroke_width=6, buff=0), T("beats in a bar", 34, AMBER, weight=BOLD)).arrange(RIGHT, buff=0.2)
        top.move_to([2.6, 1.15, 0])
        self.play(big[0].animate.set_color(AMBER), FadeIn(top, shift=LEFT * 0.3), run_time=0.5)
        self.word("bottom", 1)
        bot = VGroup(T("which note gets one beat", 34, CORAL, weight=BOLD), T("4 = quarter note,  8 = eighth note", 26, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        bot.move_to([2.9, -0.8, 0])
        barrow = Arrow(bot.get_left() + LEFT * 0.1, [-1.9, -0.6, 0], color=CORAL, stroke_width=6, buff=0.05)
        self.play(big[1].animate.set_color(CORAL), FadeIn(bot, shift=LEFT * 0.3), GrowArrow(barrow), run_time=0.5)
        self.word("two", 1)
        self.play(*[FadeOut(m) for m in (top, bot, barrow, code)], big.animate.scale(0.0001), run_time=0.4)
        cols = [("2", "4", SKY, "two beats"), ("3", "4", AMBER, "WALTZ: ONE two three"), ("4", "4", CORAL, "MARCH: ONE two three four")]
        groups = []
        for c, (a, b, col, lab) in enumerate(cols):
            ts = VGroup(T(a, 80, col, weight=BOLD), T(b, 80, col, weight=BOLD)).arrange(DOWN, buff=0.0)
            n = int(a)
            ds = VGroup(*[Circle(radius=0.3 if i else 0.4, color=col, fill_color=col, fill_opacity=0.9 if i == 0 else 0.25, stroke_width=5) for i in range(n)]).arrange(RIGHT, buff=0.2)
            nm = T(lab, 24, col, weight=BOLD)
            g = VGroup(ts, ds, nm).arrange(DOWN, buff=0.35)
            groups.append(g)
        row = VGroup(*groups).arrange(RIGHT, buff=0.9, aligned_edge=UP).move_to([0, -0.2, 0])
        self.play(LaggedStart(*[FadeIn(g, shift=UP * 0.4, scale=0.8) for g in groups], lag_ratio=0.3), run_time=1.0)
        self.word("waltz", 1)
        self.play(Indicate(groups[1], color=AMBER, scale_factor=1.12), run_time=0.9)
        self.word("march", 1)
        self.play(Indicate(groups[2], color=CORAL, scale_factor=1.12), run_time=0.9)
        t0 = self.time
        beat = 0.55

        def pulse(m):
            ph = (self.time - t0) / beat
            for g in m:
                ds = g[1]
                n = len(ds)
                k, f = int(ph) % n, ph - int(ph)
                for i, d in enumerate(ds):
                    on = i == k
                    d.set_fill(d.get_color(), (0.95 if i == 0 else 0.3) if not on else 0.5 + 0.5 * (1 - f))
        row.add_updater(lambda m: pulse(list(groups)))
        self.add(row)


class S_addup(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Every bar adds up", AMBER)
        unit = 2.1
        w = 4 * unit
        x0 = -w / 2
        bar = RoundedRectangle(width=w + 0.2, height=1.5, corner_radius=0.15, fill_color=PANEL, fill_opacity=1, stroke_color=DIM, stroke_width=4).move_to([0, 0.6, 0])
        ticks = VGroup(*[Line([x0 + unit * i, 0.6 - 0.75, 0], [x0 + unit * i, 0.6 + 0.75, 0], stroke_width=2, color=DIM) for i in range(1, 4)])
        cnt = VGroup(*[T(str(i + 1), 26, DIM).move_to([x0 + unit * (i + 0.5), 1.7, 0]) for i in range(4)])
        meter = T("M:4/4", 34, TEAL, font=MONO, weight=BOLD).next_to(bar, LEFT, buff=0.3).shift(UP * 0.0)
        self.play(FadeIn(bar), Create(ticks), FadeIn(cnt), FadeIn(meter), run_time=0.6)

        def blocks(sizes, cols, y):
            out = VGroup()
            x = x0
            for s, col in zip(sizes, cols):
                kind = {1: "quarter", 2: "half"}[s]
                r = RoundedRectangle(width=unit * s - 0.1, height=1.2, corner_radius=0.12, fill_color=col, fill_opacity=0.95, stroke_width=0)
                g = VGroup(r, note_symbol(kind, BG, 1.0)).move_to([x + unit * s / 2, y, 0])
                out.add(g)
                x += unit * s
            return out
        self.word("four", 1)
        good = blocks([1, 2, 1], [CORAL, AMBER, CORAL], -1.6)
        self.play(LaggedStart(*[FadeIn(b, shift=UP * 0.3) for b in good], lag_ratio=0.2), run_time=0.7)
        self.play(*[b.animate.shift(UP * 2.2) for b in good], run_time=0.7)
        ok = T("1 + 2 + 1 = 4  \u2713", 40, TEAL, weight=BOLD).move_to([0, -1.2, 0])
        self.play(FadeIn(ok, scale=1.4), run_time=0.4)
        self.word("too", 1)
        self.play(FadeOut(good), FadeOut(ok), run_time=0.4)
        bad = blocks([2, 2, 1], [AMBER, AMBER, CORAL], 0.6)
        self.play(LaggedStart(*[FadeIn(b, shift=DOWN * 0.4) for b in bad], lag_ratio=0.25), run_time=0.8)
        over = SurroundingRectangle(bad[2], color=CORAL, buff=0.05, stroke_width=6)
        self.play(Create(over), Wiggle(bad[2]), run_time=0.6)
        self.word("checker", 1)
        msg = VGroup(T("\u2717", 70, CORAL, weight=BOLD), T("bar 1 has 5 beats, the meter says 4", 30, CORAL, weight=BOLD)).arrange(RIGHT, buff=0.3).move_to([0, -1.6, 0])
        self.play(FadeIn(msg, shift=UP * 0.3), run_time=0.5)


class S_compound(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Compound meter: 6/8", AMBER)
        ts = VGroup(T("6", 120, AMBER, weight=BOLD), T("8", 120, AMBER, weight=BOLD)).arrange(DOWN, buff=0).move_to([-5.3, 0.4, 0])
        xs = [-3.6 + i * 1.5 for i in range(6)]
        eighths = VGroup(*[Circle(radius=0.38, color=VIOLET, fill_color=VIOLET, fill_opacity=0.25, stroke_width=5).move_to([x, 0.4, 0]) for x in xs])
        small = VGroup(*[note_symbol("eighth", INK, 0.9).move_to([x, 0.4, 0]) for x in xs])
        self.play(FadeIn(ts, scale=1.3), LaggedStart(*[FadeIn(e, scale=0.5) for e in eighths], lag_ratio=0.1), run_time=0.9)
        self.play(FadeIn(small, shift=UP * 0.2), run_time=0.4)
        self.word("eighth", 1)
        self.play(Indicate(eighths, color=VIOLET), run_time=0.7)
        self.word("two", 1)
        g1 = Brace(VGroup(*eighths[:3]), direction=DOWN, color=CORAL)
        g2 = Brace(VGroup(*eighths[3:]), direction=DOWN, color=TEAL)
        b1 = T("big beat 1", 28, CORAL, weight=BOLD).next_to(g1, DOWN, buff=0.1)
        b2 = T("big beat 2", 28, TEAL, weight=BOLD).next_to(g2, DOWN, buff=0.1)
        self.play(GrowFromCenter(g1), GrowFromCenter(g2), FadeIn(b1), FadeIn(b2), run_time=0.6)
        self.word("one", 1)
        words = ["ONE", "two", "three", "FOUR", "five", "six"]
        labs = VGroup(*[T(w, 40 if w.isupper() else 32, CORAL if i == 0 else (TEAL if i == 3 else INK), weight=BOLD if w.isupper() else NORMAL).move_to([x, 1.7, 0])
                        for i, (w, x) in enumerate(zip(words, xs))])
        t0 = self.time
        step = 0.42
        labs.set_opacity(0.25)
        self.add(labs)

        def count(m):
            k = int((self.time - t0) / step) % 6
            for i, l in enumerate(m):
                l.set_opacity(1.0 if i == k else 0.3)
            for i, e in enumerate(eighths):
                e.set_fill(VIOLET, 0.95 if i == k else 0.25)
        labs.add_updater(count)
        lilt = T("the lilt of a jig", 32, AMBER, weight=BOLD).move_to([0, -2.3, 0])
        self.word("jig", 1)
        self.play(FadeIn(lilt, shift=UP * 0.3), run_time=0.5)


class S_rests(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Rests: silence that takes time", SKY)
        tn = abcmini.parse("X:1\nT:Rest here\nM:4/4\nL:1/4\nK:C\nC D z E | F2 z2 | Z |]")
        code = AbcCode(tn, lines=[5], font_size=46).move_to([0, 2.0, 0])
        sc = Score(tn, width=10.5, sp=0.2).move_to([0, -0.5, 0])
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.04), run_time=1.0)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.0)
        rests = [e for e in tn.events if e["rest"]]
        names = [("z", "a rest the length of one beat", SKY), ("z2", "twice as long: two beats", AMBER), ("Z", "a whole bar of rest", CORAL)]
        self.word("small", 1)
        for ev, (tok, txt, col) in zip(rests, names):
            gl = VGroup(*code.mobs_for(ev))
            ring = SurroundingRectangle(gl, color=col, buff=0.06, stroke_width=4)
            lab = T(f"{tok}  =  {txt}", 28, col, weight=BOLD)
            self.play(Create(ring), ev["mob"].animate.set_color(col), FadeIn(lab.move_to([0, -1.9, 0]), shift=UP * 0.2), run_time=0.5)
            self.hold(1.3 if tok != "Z" else 0.5)
            self.play(FadeOut(lab), run_time=0.2)
        self.word("count", 1)
        note = T("rests add up in the bar, too", 28, INK, weight=BOLD).move_to([0, -1.9, 0])
        self.play(FadeIn(note, shift=UP * 0.2), run_time=0.5)


class S_pickup(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Pickup: a short first bar", VIOLET)
        tn = abcmini.parse("X:1\nT:Pickup\nM:4/4\nL:1/8\nQ:1/4=96\nK:G\nD2 | G2 B2 d2 B2 | A4 z2 D2 | G2 B2 d2 B2 | G6 |]")
        sc = Score(tn, width=11.5, sp=0.2, bars_per_system=5).move_to([0, 0.9, 0])
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.2)
        self.word("pickup", 1)
        first = [e for e in tn.events if e["bar"] == 0]
        last = [e for e in tn.events if e["bar"] == max(x["bar"] for x in tn.events)]
        off = sc.offset()
        x0 = first[0]["x"] + off[0]
        pb = Brace(Line([x0 - 0.3, -0.35, 0], [x0 + 0.4, -0.35, 0]), direction=DOWN, color=AMBER)
        pl = T("pickup: 2 eighths", 26, AMBER, weight=BOLD).next_to(pb, DOWN, buff=0.1).shift(RIGHT * 0.5)
        self.play(GrowFromCenter(pb), FadeIn(pl), *[e["mob"].animate.set_color(AMBER) for e in first], run_time=0.6)
        self.word("last", 1)
        x1, x2 = last[0]["x"] + off[0], last[-1]["x"] + off[0]
        lb = Brace(Line([x1 - 0.3, -0.35, 0], [x2 + 0.6, -0.35, 0]), direction=DOWN, color=TEAL)
        ll = T("last bar: 6 eighths", 26, TEAL, weight=BOLD).next_to(lb, DOWN, buff=0.1)
        self.play(GrowFromCenter(lb), FadeIn(ll), *[e["mob"].animate.set_color(TEAL) for e in last], run_time=0.6)
        self.word("together", 1)
        eq = VGroup(T("2", 64, AMBER, weight=BOLD), T("+", 54, INK), T("6", 64, TEAL, weight=BOLD), T("=", 54, INK), T("8 eighths = one full bar", 40, INK, weight=BOLD)).arrange(RIGHT, buff=0.3)
        eq.move_to([0, -1.85, 0])
        self.play(LaggedStart(*[FadeIn(m, scale=1.5) for m in eq], lag_ratio=0.2), run_time=1.0)


class S_dots(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Dots and ties", CORAL)
        unit = 1.5
        y = 1.9
        # 1) a dot adds half
        self.word("dot", 1)
        sym = note_symbol("quarter", CORAL, 1.3).move_to([-5.2, y, 0])
        dot = Dot([-4.78, y - 0.1, 0], radius=0.09, color=AMBER)
        b1 = RoundedRectangle(width=unit - 0.05, height=0.6, corner_radius=0.1, fill_color=CORAL, fill_opacity=0.9, stroke_width=0).move_to([-3.2 + unit / 2, y, 0])
        b2 = RoundedRectangle(width=unit / 2 - 0.05, height=0.6, corner_radius=0.1, fill_color=AMBER, fill_opacity=0.9, stroke_width=0).move_to([-3.2 + unit + unit / 4, y, 0])
        l1 = T("1 + \u00BD = 1\u00BD beats", 30, INK, weight=BOLD).next_to(b2, RIGHT, buff=0.5)
        self.play(FadeIn(sym, scale=1.5), run_time=0.3)
        self.play(FadeIn(dot, scale=3), GrowFromEdge(b1, LEFT), run_time=0.5)
        self.play(GrowFromEdge(b2, LEFT), FadeIn(l1, shift=LEFT * 0.2), run_time=0.5)
        # 2) >
        self.word("greater", 1)
        y2 = 0.5
        code = T("A>B", 52, TEAL, font=MONO, weight=BOLD).move_to([-5.0, y2, 0])
        eq = T("=", 40, INK).next_to(code, RIGHT, buff=0.3)
        code2 = T("A3/2 B/", 40, DIM, font=MONO).next_to(eq, RIGHT, buff=0.3)
        c1 = RoundedRectangle(width=unit * 1.5 - 0.05, height=0.6, corner_radius=0.1, fill_color=TEAL, fill_opacity=0.9, stroke_width=0).move_to([-0.4 + unit * 0.75, y2, 0])
        c2 = RoundedRectangle(width=unit * 0.5 - 0.05, height=0.6, corner_radius=0.1, fill_color=VIOLET, fill_opacity=0.9, stroke_width=0).move_to([-0.4 + unit * 1.5 + unit * 0.25, y2, 0])
        l2 = T("long - short", 28, INK, weight=BOLD).next_to(c2, RIGHT, buff=0.4)
        self.play(FadeIn(code, shift=RIGHT * 0.3), FadeIn(eq), FadeIn(code2), run_time=0.5)
        self.play(GrowFromEdge(c1, LEFT), GrowFromEdge(c2, LEFT), FadeIn(l2), run_time=0.6)
        # 3) tie
        self.word("tie", 1)
        y3 = -0.9
        code3 = T("g4- g2", 52, AMBER, font=MONO, weight=BOLD).move_to([-4.4, y3, 0])
        h1 = RoundedRectangle(width=unit * 2 - 0.05, height=0.6, corner_radius=0.1, fill_color=AMBER, fill_opacity=0.9, stroke_width=0).move_to([-0.6 + unit, y3, 0])
        h2 = RoundedRectangle(width=unit - 0.05, height=0.6, corner_radius=0.1, fill_color=AMBER, fill_opacity=0.6, stroke_width=0).move_to([-0.6 + unit * 2 + unit / 2, y3, 0])
        tie = ArcBetweenPoints(h1.get_top() + UP * 0.05 + LEFT * 0.6, h2.get_top() + UP * 0.05, angle=-PI / 2.2, color=INK, stroke_width=5)
        self.play(FadeIn(code3, shift=RIGHT * 0.3), GrowFromEdge(h1, LEFT), GrowFromEdge(h2, LEFT), run_time=0.6)
        self.play(Create(tie), run_time=0.5)
        l3 = T("one note, 6 eighths long, even across a bar line", 26, AMBER, weight=BOLD).move_to([0.9, y3 - 0.8, 0])
        self.play(FadeIn(l3, shift=LEFT * 0.2), run_time=0.4)


class S_tempo(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Tempo and beaming", SKY)
        # tempo line
        line = Line([-5.5, 1.5, 0], [5.5, 1.5, 0], stroke_width=6, color=DIM)
        marks = [(50, "Largo"), (80, "Andante"), (108, "Moderato"), (140, "Allegro"), (180, "Presto")]

        def bx(b):
            return -5.5 + (b - 40) / 160 * 11.0
        ticks = VGroup(*[VGroup(Line([bx(b), 1.35, 0], [bx(b), 1.65, 0], stroke_width=4, color=INK), T(n, 22, DIM).move_to([bx(b), 1.05, 0])) for b, n in marks])
        slow, fast = T("slower", 26, SKY, weight=BOLD).move_to([-5.5, 2.1, 0]), T("faster", 26, CORAL, weight=BOLD).move_to([5.5, 2.1, 0])
        self.play(Create(line), FadeIn(ticks), FadeIn(slow), FadeIn(fast), run_time=0.7)
        pointer = Triangle(fill_color=AMBER, fill_opacity=1, stroke_width=0).scale(0.2).rotate(PI).move_to([bx(60), 1.85, 0])
        q = T("Q:1/4=60", 40, AMBER, font=MONO, weight=BOLD).move_to([0, 2.75, 0]).shift(RIGHT * 2.2)
        self.word("Q", 1)
        self.play(FadeIn(pointer, shift=DOWN * 0.3), FadeIn(q), run_time=0.4)
        self.word("bigger", 1)
        val = ValueTracker(60)
        pointer.add_updater(lambda m: m.set_x(bx(val.get_value())))
        qtxt = q.copy()

        def upd(m):
            new = T(f"Q:1/4={int(val.get_value())}", 40, AMBER, font=MONO, weight=BOLD).move_to(q)
            m.become(new)
        q.add_updater(upd)
        self.play(val.animate.set_value(180), run_time=2.0, rate_func=smooth)
        q.clear_updaters()
        # beaming
        self.word("beaming", 1)
        cols = (INK,)

        def eighths(beamed):
            g = VGroup()
            xs = [i * 0.75 for i in range(4)]
            for x in xs:
                g.add(Ellipse(width=0.42, height=0.3, color=INK, fill_color=INK, fill_opacity=1).rotate(0.38).move_to([x, 0, 0]))
                g.add(Line([x + 0.19, 0.05, 0], [x + 0.19, 1.0, 0], stroke_width=4, color=INK))
                if not beamed:
                    g.add(VMobject(stroke_width=4, color=INK).set_points_smoothly([[x + 0.19, 1.0, 0], [x + 0.48, 0.78, 0], [x + 0.5, 0.45, 0]]))
            if beamed:
                g.add(Polygon([0.19 - 0.02, 1.0, 0], [xs[-1] + 0.19 + 0.02, 1.0, 0], [xs[-1] + 0.19 + 0.02, 0.8, 0], [0.19 - 0.02, 0.8, 0], fill_color=INK, fill_opacity=1, stroke_width=0))
            return g
        a, b = eighths(False).move_to([-3.2, -1.1, 0]), eighths(True).move_to([3.2, -1.1, 0])
        la = T("flags", 28, DIM, weight=BOLD).next_to(a, DOWN, buff=0.35)
        lb = T("beamed", 28, AMBER, weight=BOLD).next_to(b, DOWN, buff=0.35)
        self.play(FadeIn(a, shift=UP * 0.2), FadeIn(la), run_time=0.5)
        self.play(FadeIn(b, shift=UP * 0.2), FadeIn(lb), run_time=0.5)
        eq = T("looks different  \u2014  sounds the same", 30, INK, weight=BOLD).move_to([0, -2.7, 0])
        self.word("sounds", 1)
        self.play(FadeIn(eq, shift=UP * 0.2), run_time=0.5)
