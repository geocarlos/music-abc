"""Manim scenes for module 5 (intervals and chords). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m05 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


def note_dot(letter, col, r=0.4, size=34, fill=0.25):
    c = Circle(radius=r, color=col, fill_color=col, fill_opacity=fill, stroke_width=5)
    return VGroup(c, T(letter, size, INK, weight=BOLD).move_to(c))


def tile(w, h, col, fill=PANEL, sw=4):
    return RoundedRectangle(width=w, height=h, corner_radius=0.18, fill_color=fill, fill_opacity=1, stroke_color=col, stroke_width=sw)


class S_intervals(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Intervals: count letters", VIOLET)
        letters = ["C", "D", "E", "F", "G", "A", "B", "c", "d"]
        xs = [-5.2 + 1.3 * i for i in range(9)]
        cols = [TEAL, DIM, DIM, DIM, DIM, DIM, DIM, DIM, DIM]
        dots = VGroup(*[note_dot(l, DIM, 0.4, 32, 0.12).move_to([x, 0.2, 0]) for l, x in zip(letters, xs)])
        self.play(LaggedStart(*[FadeIn(d, scale=0.6) for d in dots], lag_ratio=0.08), run_time=0.9)
        self.word("lower", 1)
        t0 = pill("the lower note is 1", AMBER, 26).move_to([0, 2.4, 0])
        self.play(FadeIn(t0, shift=DOWN * 0.2), run_time=0.4)

        def show(i0, i1, name, col, extra=None):
            nums = VGroup(*[T(str(k + 1), 34, col, weight=BOLD).move_to([xs[i0 + k], 1.15, 0]) for k in range(i1 - i0 + 1)])
            lab = pill(name, col, 30).move_to([0, -1.3, 0])
            rng = VGroup(*dots[i0:i1 + 1])
            self.play(*[dots[i].animate.set_color(col) for i in range(i0, i1 + 1)], LaggedStart(*[FadeIn(n, shift=DOWN * 0.2) for n in nums], lag_ratio=0.18),
                      run_time=0.8)
            self.play(FadeIn(lab, scale=1.3), run_time=0.35)
            return nums, lab

        def clear(nums, lab, i0, i1):
            self.play(FadeOut(nums), FadeOut(lab), *[dots[i].animate.set_color(DIM) for i in range(i0, i1 + 1)], run_time=0.35)

        self.word("third", 1)
        self.play(FadeOut(t0), run_time=0.25)
        a = show(0, 2, "C up to E = a third", AMBER)
        self.word("fifth", 1)
        clear(*a, 0, 2)
        b = show(4, 8, "G up to D = a fifth", CORAL)
        self.word("octave", 1)
        clear(*b, 4, 8)
        c = show(0, 7, "C up to c = an octave", TEAL)


class S_sizes(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Interval sizes in semitones", AMBER)
        rows = [("Major second", 2, SKY, ""), ("Major third", 4, AMBER, ""), ("Perfect fourth", 5, VIOLET, ""),
                ("Perfect fifth", 7, CORAL, "open and steady"), ("Octave", 12, TEAL, "same note, higher")]
        u = 0.5
        x0 = -2.9
        for r, (name, n, col, note) in enumerate(rows):
            y = 2.0 - r * 0.95
            self.word(name.split()[-1].lower() if r != 4 else "octave", 1)
            lab = T(name, 30, col, weight=BOLD)
            lab.move_to([-6.5 + lab.width / 2, y, 0])
            seg = VGroup(*[RoundedRectangle(width=u - 0.05, height=0.55, corner_radius=0.08, fill_color=col, fill_opacity=0.9 if i % 2 == 0 else 0.6,
                                            stroke_width=0).move_to([x0 + u * (i + 0.5), y, 0]) for i in range(n)])
            num = T(str(n), 34, INK, weight=BOLD).move_to([x0 + u * n + 0.4, y, 0])
            items = [FadeIn(lab, shift=RIGHT * 0.2), LaggedStart(*[GrowFromEdge(s, LEFT) for s in seg], lag_ratio=0.06), FadeIn(num)]
            if note:
                nt = T(note, 24, DIM).move_to([x0 + u * n + 0.9 + 0.5 * 0, y, 0])
                nt.move_to([x0 + u * n + 0.85 + nt.width / 2, y, 0])
                items.append(FadeIn(nt, shift=LEFT * 0.2))
            self.play(*items, run_time=0.8)


class S_thirds(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Major and minor thirds", PINK)
        kb = Keyboard(60, 72, width=9.0, height=2.2).move_to([0, -0.5, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)
        top = kb.get_top()[1] + 0.35

        def count(keys, col):
            return VGroup(*[T(str(i + 1), 30, col, weight=BOLD).move_to([kb.keys[m].get_center()[0], top, 0]) for i, m in enumerate(keys)])

        self.word("major", 1)
        n1 = count([61, 62, 63, 64], AMBER)
        kb.light([60, 64], AMBER)
        lab1 = pill("MAJOR THIRD: 4 semitones, bright", AMBER, 28).move_to([0, 2.2, 0])
        self.play(LaggedStart(*[FadeIn(n, shift=DOWN * 0.2) for n in n1], lag_ratio=0.2), FadeIn(lab1, shift=DOWN * 0.2), run_time=1.1)
        self.word("minor", 1)
        self.play(FadeOut(n1), FadeOut(lab1), run_time=0.3)
        n2 = count([61, 62, 63], VIOLET)
        kb.light([60, 63], VIOLET)
        lab2 = pill("MINOR THIRD: 3 semitones, darker", VIOLET, 28).move_to([0, 2.2, 0])
        self.play(LaggedStart(*[FadeIn(n, shift=DOWN * 0.2) for n in n2], lag_ratio=0.2), FadeIn(lab2, shift=DOWN * 0.2), run_time=1.0)
        eq = T("C E = bright      C Eb = darker", 30, INK, weight=BOLD).move_to([0, -2.35, 0])
        self.word("listen", 1)
        self.play(FadeIn(eq, shift=UP * 0.2), run_time=0.4)


class S_leaps(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Steps and leaps", TEAL)
        sc = 0.36

        def path(degs, cx, col):
            pts = [[cx - 2.4 + i * (4.8 / (len(degs) - 1)), -0.9 + d * sc, 0] for i, d in enumerate(degs)]
            ln = VMobject(stroke_width=5, color=col).set_points_as_corners(pts)
            dts = VGroup(*[Dot(p, radius=0.13, color=col) for p in pts])
            return ln, dts
        l1, d1 = path([0, 1, 2, 3, 4, 3, 2, 1], -3.3, SKY)
        l2, d2 = path([0, 2, 4, 7, 7, 4, 2, 0], 3.3, CORAL)
        p1, p2 = tile(6.0, 4.0, SKY).move_to([-3.3, 0.2, 0]), tile(6.0, 4.0, CORAL).move_to([3.3, 0.2, 0])
        t1, t2 = pill("STEPS", SKY, 28).move_to([-3.3, 2.0, 0]), pill("LEAPS", CORAL, 28).move_to([3.3, 2.0, 0])
        s1, s2 = T("neighbouring letters", 24, DIM).move_to([-3.3, -1.5, 0]), T("skipping letters", 24, DIM).move_to([3.3, -1.5, 0])
        self.word("steps", 1)
        self.play(FadeIn(p1), FadeIn(t1), Create(l1), LaggedStart(*[FadeIn(d, scale=2) for d in d1], lag_ratio=0.1), FadeIn(s1), run_time=1.4)
        self.word("leaps", 1)
        self.play(FadeIn(p2), FadeIn(t2), Create(l2), LaggedStart(*[FadeIn(d, scale=2) for d in d2], lag_ratio=0.1), FadeIn(s2), run_time=1.4)
        sm = T("smooth", 30, SKY, weight=BOLD).move_to([-3.3, -2.35, 0])
        op = T("open", 30, CORAL, weight=BOLD).move_to([3.3, -2.35, 0])
        self.word("smooth", 1)
        self.play(FadeIn(sm, shift=UP * 0.2), run_time=0.3)
        self.word("open", 1)
        self.play(FadeIn(op, shift=UP * 0.2), run_time=0.3)


class S_triads(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Triads: stacked thirds", SKY)
        gx = -2.9
        ys = [-1.1, 0.4, 1.9]
        names = ["C", "E", "G"]
        cols = [TEAL, AMBER, VIOLET]
        dots = [note_dot(n, c, 0.5, 40).move_to([gx, y, 0]) for n, c, y in zip(names, cols, ys)]
        self.word("chord", 1)
        self.play(FadeIn(dots[0], scale=0.5), run_time=0.3)
        self.word("triad", 1)
        self.play(FadeIn(dots[1], shift=DOWN * 0.4), FadeIn(dots[2], shift=DOWN * 0.8), run_time=0.7)
        self.word("root", 1)
        root = T("root", 30, TEAL, weight=BOLD).move_to([gx + 1.0 + 0.5, ys[0], 0])
        self.play(FadeIn(root, shift=LEFT * 0.2), Indicate(dots[0], color=TEAL), run_time=0.6)
        # interval labels to the right
        lab_ce = T("C to E: major third, 4", 28, AMBER, weight=BOLD)
        lab_eg = T("E to G: minor third, 3", 28, VIOLET, weight=BOLD)
        lab_ce.move_to([-1.3 + lab_ce.width / 2, (ys[0] + ys[1]) / 2, 0])
        lab_eg.move_to([-1.3 + lab_eg.width / 2, (ys[1] + ys[2]) / 2, 0])
        tag = pill("C MAJOR", TEAL, 30).move_to([3.6, 2.4, 0])
        self.word("major", 1)
        self.play(FadeIn(tag, scale=1.2), FadeIn(lab_ce, shift=LEFT * 0.2), run_time=0.5)
        self.play(FadeIn(lab_eg, shift=LEFT * 0.2), run_time=0.5)
        fifth = VGroup(T("perfect fifth", 26, CORAL, weight=BOLD), T("7 semitones", 24, DIM)).arrange(DOWN, buff=0.05)
        br = Brace(VGroup(dots[0], dots[2]), direction=LEFT, color=CORAL)
        fifth.next_to(br, LEFT, buff=0.15)
        self.word("minor", 1)
        # minor: the middle note drops one semitone
        eb = note_dot("Eb", AMBER, 0.5, 34).move_to([gx, ys[1] - 0.25, 0])
        lab_ce2 = T("C to Eb: minor third, 3", 28, VIOLET, weight=BOLD)
        lab_eg2 = T("Eb to G: major third, 4", 28, AMBER, weight=BOLD)
        lab_ce2.move_to([-1.3 + lab_ce2.width / 2, (ys[0] + ys[1] - 0.25) / 2, 0])
        lab_eg2.move_to([-1.3 + lab_eg2.width / 2, (ys[1] - 0.25 + ys[2]) / 2, 0])
        tag2 = pill("C MINOR", VIOLET, 30).move_to([3.6, 2.4, 0])
        self.play(Transform(dots[1], eb), Transform(lab_ce, lab_ce2), Transform(lab_eg, lab_eg2), Transform(tag, tag2), run_time=0.8)
        self.word("fifth", 1)
        self.play(GrowFromCenter(br), FadeIn(fifth, shift=RIGHT * 0.2), run_time=0.6)


class S_brackets(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Chords in ABC: [ ]", AMBER)

        def row(y, code, col, text, tcol):
            c = T(code, 64, col, font=MONO, weight=BOLD)
            c.move_to([-6.2 + c.width / 2, y, 0])
            t = T(text, 28, tcol, weight=BOLD)
            t.move_to([-2.0 + t.width / 2, y, 0])
            return c, t
        c1, t1 = row(1.7, "[CEG]", AMBER, "C E G sound together: C major", INK)
        c2, t2 = row(0.2, "[CEG]2", TEAL, "the length goes after the bracket", INK)
        c3, t3 = row(-1.3, "[CEG", CORAL, "forgot the ]: it does not play", CORAL)
        self.word("square", 1)
        self.play(FadeIn(c1, scale=1.3), run_time=0.5)
        self.play(FadeIn(t1, shift=LEFT * 0.2), run_time=0.4)
        self.word("length", 1)
        self.play(FadeIn(c2, scale=1.3), run_time=0.5)
        self.play(FadeIn(t2, shift=LEFT * 0.2), run_time=0.4)
        self.word("close", 1)
        self.play(FadeIn(c3, scale=1.3), FadeIn(t3, shift=LEFT * 0.2), run_time=0.5)
        x = T("\u2717", 56, CORAL, weight=BOLD).move_to([-6.2 + c3.width + 0.5, -1.3, 0])
        self.play(FadeIn(x, scale=2), Wiggle(c3), run_time=0.5)
        fix = T("every [ needs a ]", 32, TEAL, weight=BOLD).move_to([0, -2.4, 0])
        self.play(FadeIn(fix, shift=UP * 0.2), run_time=0.4)


class S_sevenths(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Seventh chords", CORAL)
        kb = Keyboard(60, 72, width=9.0, height=2.0).move_to([0, -0.7, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.5)
        top = kb.get_top()[1] + 0.35
        kb.light([60, 64, 67], TEAL)
        t1 = pill("C E G  = C major triad", TEAL, 28).move_to([0, 2.2, 0])
        self.play(FadeIn(t1, shift=DOWN * 0.2), run_time=0.4)
        self.word("10", 1)
        n = T("10", 34, CORAL, weight=BOLD).move_to([kb.keys[70].get_center()[0], top + 0.2, 0])
        kb.light([60, 64, 67, 70], CORAL)
        t2 = pill("C7:  + Bb  (10 semitones)", CORAL, 28).move_to([0, 2.2, 0])
        self.play(FadeIn(n, scale=1.5), Transform(t1, t2), run_time=0.6)
        self.word("11", 1)
        n2 = T("11", 34, AMBER, weight=BOLD).move_to([kb.keys[71].get_center()[0], top + 0.2, 0])
        kb.light([60, 64, 67, 71], AMBER)
        t3 = pill("Cmaj7:  + B  (11 semitones)", AMBER, 28).move_to([0, 2.2, 0])
        self.play(FadeOut(n), FadeIn(n2, scale=1.5), Transform(t1, t3), run_time=0.6)
        self.word("ending", 1)
        self.play(FadeOut(kb), FadeOut(t1), FadeOut(n2), run_time=0.4)
        rows = [("C", "Major", "C E G", TEAL), ("Cm", "Minor", "C Eb G", VIOLET), ("Cdim", "Diminished", "C Eb Gb", PINK),
                ("Csus4", "Suspended fourth", "C F G", SKY), ("C7", "Dominant seventh", "C E G Bb", CORAL),
                ("Cmaj7", "Major seventh", "C E G B", AMBER), ("Cm7", "Minor seventh", "C Eb G Bb", LIME)]
        grp = VGroup()
        for i, (sym, nm, notes, col) in enumerate(rows):
            y = 2.35 - i * 0.7
            a = T(sym, 32, col, font=MONO, weight=BOLD)
            a.move_to([-6.0 + a.width / 2, y, 0])
            b = T(nm, 28, INK)
            b.move_to([-3.4 + b.width / 2, y, 0])
            c = T(notes, 28, DIM)
            c.move_to([1.6 + c.width / 2, y, 0])
            grp.add(VGroup(a, b, c))
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in grp], lag_ratio=0.18), run_time=1.6)


class S_pull(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Settled and tense", AMBER)
        sc = 0.4
        base = -1.5

        def stack(names, steps, cx, cols):
            return VGroup(*[note_dot(n, c, 0.34, 28, 0.3).move_to([cx, base + s * sc, 0]) for n, s, c in zip(names, steps, cols)])
        g7 = stack(["G", "B", "D", "F"], [0, 2, 4, 6], -2.6, [CORAL, CORAL, CORAL, CORAL])
        cm = stack(["G", "C", "E", "G"], [0, 3, 5, 7], 2.6, [TEAL] * 4)
        lg = pill("G7: tense", CORAL, 30).move_to([-2.6, -2.3, 0])
        lc = pill("C major: settled", TEAL, 30).move_to([2.6, -2.3, 0])
        self.word("settled", 1)
        self.play(FadeIn(cm, shift=UP * 0.3), FadeIn(lc), run_time=0.6)
        self.word("tense", 1)
        self.play(FadeIn(g7, shift=UP * 0.3), FadeIn(lg), run_time=0.6)
        self.word("pulls", 1)
        a1 = Arrow(g7[1].get_right() + RIGHT * 0.05, cm[1].get_left() + LEFT * 0.05, color=AMBER, stroke_width=6, buff=0.05)
        a2 = Arrow(g7[3].get_right() + RIGHT * 0.05, cm[2].get_left() + LEFT * 0.05, color=SKY, stroke_width=6, buff=0.05)
        self.play(GrowArrow(a1), GrowArrow(a2), run_time=0.8)
        self.word("below", 1)
        h1 = T("B to C: half step up", 24, AMBER, weight=BOLD).move_to([0, base + 2 * sc - 0.55, 0])
        self.play(FadeIn(h1, shift=UP * 0.2), Indicate(g7[1], color=AMBER), run_time=0.6)
        self.word("above", 1)
        h2 = T("F to E: half step down", 24, SKY, weight=BOLD).move_to([0, base + 6 * sc + 0.45, 0])
        self.play(FadeIn(h2, shift=DOWN * 0.2), Indicate(g7[3], color=SKY), run_time=0.6)


class S_symbols(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Chord symbols", TEAL)
        tn = abcmini.parse('X:1\nT:Symbols\nM:4/4\nL:1/4\nK:C\n"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]')
        sc = Score(tn, width=11.0, sp=0.22, chords=True).move_to([0, 1.1, 0])
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.2)
        self.word("quotes", 1)
        e0 = tn.events[0]
        ring = SurroundingRectangle(e0["mob"], color=AMBER, buff=0.12, stroke_width=4)
        self.play(Create(ring), run_time=0.5)
        self.word("belongs", 1)
        lab = T("the symbol belongs to the note right after it", 28, AMBER, weight=BOLD).move_to([0, -0.7, 0])
        self.play(FadeIn(lab, shift=UP * 0.2), run_time=0.5)
        self.word("twice", 1)
        self.play(FadeOut(lab), FadeOut(ring), run_time=0.3)
        bad = T('"C"[CEG]', 46, CORAL, font=MONO, weight=BOLD).move_to([-2.2, -1.3, 0])
        msg = T("\u2717  you hear the chord twice", 32, CORAL, weight=BOLD)
        msg.move_to([1.1 + msg.width / 2 - 1.2, -1.3, 0]).next_to(bad, RIGHT, buff=0.5)
        self.play(FadeIn(bad, scale=1.3), FadeIn(msg, shift=LEFT * 0.2), run_time=0.6)


class S_progressions(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Roman numerals", VIOLET)
        hc = T("in C major", 24, DIM).move_to([2.4, 2.35, 0])
        hd = T("in D major", 24, DIM).move_to([4.9, 2.35, 0])
        rows = [("I", "home: at rest", "C", "D", TEAL, "home"), ("IV", "movement: leaves home", "F", "G", AMBER, "four"),
                ("V", "tension: wants to go home", "G", "A", CORAL, "five"), ("vi", "a softer minor colour", "Am", "Bm", VIOLET, "six")]
        cs, ds = VGroup(), VGroup()
        for i, (num, job, c, d, col, w) in enumerate(rows):
            y = 1.4 - i * 0.95
            n = T(num, 48, col, weight=BOLD).move_to([-5.9 + 0.5, y, 0])
            j = T(job, 26, INK)
            j.move_to([-4.6 + j.width / 2, y, 0])
            cs.add(T(c, 44, col, weight=BOLD).move_to([2.4, y, 0]))
            ds.add(T(d, 44, col, weight=BOLD).move_to([4.9, y, 0]))
            self.word(w, 1)
            self.play(FadeIn(n, scale=1.5), FadeIn(j, shift=LEFT * 0.2), run_time=0.5)
        self.word("every", 1)
        self.play(FadeIn(hc), LaggedStart(*[FadeIn(c, scale=1.4) for c in cs], lag_ratio=0.15), run_time=1.0)
        self.word("D", 1)
        self.play(FadeIn(hd), LaggedStart(*[FadeIn(d, scale=1.4) for d in ds], lag_ratio=0.15), run_time=1.0)


class S_progs2(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Two famous progressions", PINK)

        def seq(y, items, lastcol):
            out = VGroup()
            for i, (num, ch, col) in enumerate(items):
                col = lastcol if i == 3 else col
                box = tile(1.6, 1.3, col)
                g = VGroup(box, T(num, 28, col, weight=BOLD).move_to(box.get_top() + DOWN * 0.38), T(ch, 40, INK, weight=BOLD).move_to(box.get_center() + DOWN * 0.18))
                g.move_to([-5.0 + i * 1.95, y, 0])
                out.add(g)
            return out
        r1 = seq(1.1, [("I", "C", TEAL), ("IV", "F", AMBER), ("V", "G", CORAL), ("I", "C", TEAL)], TEAL)
        r2 = seq(-1.0, [("I", "C", TEAL), ("V", "G", CORAL), ("vi", "Am", VIOLET), ("IV", "F", AMBER)], AMBER)
        tag1 = VGroup(T("ends on I", 28, TEAL, weight=BOLD), T("FINISHED", 34, TEAL, weight=BOLD)).arrange(DOWN, buff=0.08).move_to([5.0, 1.1, 0])
        tag2 = VGroup(T("ends on IV", 28, AMBER, weight=BOLD), T("OPEN", 34, AMBER, weight=BOLD)).arrange(DOWN, buff=0.08).move_to([5.0, -1.0, 0])
        self.play(LaggedStart(*[FadeIn(b, shift=UP * 0.3) for b in r1], lag_ratio=0.2), run_time=1.0)
        self.word("finished", 1)
        self.play(FadeIn(tag1, shift=LEFT * 0.3), Indicate(r1[3], color=TEAL), run_time=0.7)
        self.word("five", 2)
        self.play(LaggedStart(*[FadeIn(b, shift=UP * 0.3) for b in r2], lag_ratio=0.2), run_time=1.0)
        self.word("open", 1)
        self.play(FadeIn(tag2, shift=LEFT * 0.3), Indicate(r2[3], color=AMBER), run_time=0.7)


class S_yourturn(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Checkpoint: write a melody", PINK)
        chords = [("C", "C E G", TEAL), ("Am", "A C E", VIOLET), ("F", "F A C", AMBER), ("C", "C E G", TEAL)]
        grp = VGroup()
        for i, (c, notes, col) in enumerate(chords):
            box = tile(2.3, 1.1, col)
            g = VGroup(box, T(c, 44, col, weight=BOLD).move_to(box), T(notes, 26, DIM).move_to(box.get_bottom() + DOWN * 0.4))
            g.move_to([-4.05 + i * 2.7, 1.5, 0])
            grp.add(g)
        self.play(LaggedStart(*[FadeIn(g, shift=UP * 0.3) for g in grp], lag_ratio=0.2), run_time=1.0)
        items = [("four beats in each bar", "bars"), ("start each bar on a note of its chord", "start"), ("end on C", "end")]
        for i, (txt, w) in enumerate(items):
            y = -0.55 - i * 0.75
            row = VGroup(T("\u2713", 40, LIME, weight=BOLD), T(txt, 32, INK)).arrange(RIGHT, buff=0.3)
            row.move_to([0, y, 0]).align_to([-4.2, 0, 0], LEFT)
            self.word(w, 1)
            self.play(FadeIn(row, shift=RIGHT * 0.3), run_time=0.45)
