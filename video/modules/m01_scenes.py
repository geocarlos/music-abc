"""Manim scenes for module 1. Class names are 'S_<scene id>' (build.py); hear scenes come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m01 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


# ---------------------------------------------------------------------------------------------------
class S_what(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("What is ABC?", TEAL)
        tn = abcmini.parse("X:1\nT:Hello\nM:4/4\nL:1/4\nQ:1/4=96\nK:C\nC D E F | G4 |]")
        box = panel(5.4, 3.4, PANEL, SKY)
        code = AbcCode(tn, font_size=30)
        code.move_to(box)
        left = VGroup(box, code).move_to([-3.9, 0.3, 0])
        sc = Score(tn, width=5.6, sp=0.17, letters=False, meter=True)
        sc.move_to([3.7, 0.9, 0])
        arrow = Arrow([-0.9, 0.3, 0], [0.9, 0.3, 0], color=AMBER, stroke_width=8, buff=0)
        cap1 = T("plain text", 30, SKY, weight=BOLD).next_to(box, DOWN, buff=0.25)
        cap2 = T("sheet music", 30, AMBER, weight=BOLD).next_to(sc, DOWN, buff=0.6)
        # speaker icon
        spk = VGroup(Rectangle(width=0.25, height=0.3, fill_color=TEAL, fill_opacity=1, stroke_width=0),
                     Polygon([0.12, 0.15, 0], [0.45, 0.4, 0], [0.45, -0.4, 0], [0.12, -0.15, 0], fill_color=TEAL, fill_opacity=1, stroke_width=0)).arrange(RIGHT, buff=0)
        waves = VGroup(*[Arc(radius=0.35 + 0.22 * i, start_angle=-PI / 3, angle=2 * PI / 3, color=TEAL, stroke_width=5).move_to(spk.get_right() + RIGHT * (0.28 + 0.22 * i)) for i in range(3)])
        sound = VGroup(spk, waves).move_to([3.7, -1.9, 0])
        cap3 = T("sound", 30, TEAL, weight=BOLD).next_to(sound, RIGHT, buff=0.35)
        self.play(FadeIn(box, scale=0.9), run_time=0.4)
        self.word("text")
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.02), FadeIn(cap1), run_time=2.0)
        self.word("sheet")
        self.play(GrowArrow(arrow), run_time=0.4)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.6)
        self.play(sc.reveal(), FadeIn(cap2), run_time=1.0)
        self.word("sound", 1)
        self.play(FadeIn(spk), FadeIn(cap3), LaggedStart(*[Create(w) for w in waves], lag_ratio=0.3), run_time=0.8)
        waves.add_updater(lambda m: [w.set_stroke(opacity=0.35 + 0.65 * (0.5 + 0.5 * math.sin(self.time * 9 - i * 1.3))) for i, w in enumerate(m)])


class S_pulse(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Pulse + melody", AMBER)
        beat = 60 / 96
        dots = VGroup(*[Circle(radius=0.55, color=SKY, fill_color=SKY, fill_opacity=0.15, stroke_width=6) for _ in range(4)]).arrange(RIGHT, buff=0.8).move_to([-3.2, 1.2, 0])
        nums = VGroup(*[T(str(i + 1), 40, INK, weight=BOLD).move_to(d) for i, d in enumerate(dots)])
        tag1 = pill("PULSE", SKY, 26).next_to(dots, DOWN, buff=0.45)
        self.play(LaggedStart(*[FadeIn(d, scale=0.5) for d in dots], lag_ratio=0.15), FadeIn(nums), FadeIn(tag1), run_time=0.7)
        t0 = self.time

        def pulse(m):
            ph = ((self.time - t0) / beat)
            k = int(ph) % 4
            f = ph - int(ph)
            for i, d in enumerate(m):
                on = (i == k)
                d.set_fill(SKY, 0.15 + (0.85 * (1 - f) if on else 0))
                d.set_width(1.1 * (1 + (0.18 * (1 - f) if on else 0)))
        dots.add_updater(pulse)
        # melody contour
        pts = [(0, 0), (1, 1), (2, 2), (3, 3), (4.5, 4), (6, 2), (7, 3), (8, 2), (9, 1), (10, 0)]
        xs = lambda x: -6 + x * 1.0 + 1.0
        curve = VMobject(color=AMBER, stroke_width=8).set_points_smoothly([[xs(x) + 1.2, -2.2 + y * 0.45, 0] for x, y in pts])
        tag2 = pill("MELODY", AMBER, 26).move_to([-4.9, -1.2, 0])
        self.word("melody", 1)
        self.play(FadeIn(tag2), Create(curve), run_time=2.0)
        ball = Dot(radius=0.14, color=INK).move_to(curve.get_start())
        self.play(FadeIn(ball), MoveAlongPath(ball, curve), run_time=2.0, rate_func=linear)
        self.word("music", 1)
        self.play(Indicate(VGroup(tag1, tag2)), run_time=0.8)


class S_anatomy(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Anatomy of a tune", VIOLET)
        tn = abcmini.parse("X:1\nT:Anatomy\nM:4/4\nL:1/4\nK:G\n% the music starts after K:\nG A B c | d4 |]")
        code = AbcCode(tn, font_size=32)
        code.move_to([-1.5, -0.15, 0])
        box = panel(code.width + 0.7, code.height + 0.6, PANEL, DIM).move_to(code)
        self.play(FadeIn(box, scale=0.95), run_time=0.3)
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.012), run_time=1.0)
        rows = code.rows
        # header
        self.word("header", 1)
        hb = Brace(VGroup(*rows[0:5]), direction=LEFT, color=TEAL)
        ht = pill("HEADER", TEAL, 24).rotate(PI / 2).next_to(hb, LEFT, buff=0.2)
        self.play(GrowFromCenter(hb), FadeIn(ht, shift=RIGHT * 0.3), run_time=0.5)
        info = [("X", "reference number", "reference"), ("T", "title", "title"), ("M", "meter: beats per bar", "meter"), ("L", "default note length", "length"), ("K", "the key", "key")]
        cols = [CORAL, AMBER, SKY, LIME, VIOLET]
        labels = VGroup()
        for i, (k, txt, w) in enumerate(info):
            self.word(w, 1)
            r = SurroundingRectangle(rows[i], color=cols[i], buff=0.08, stroke_width=4)
            lab = T(txt, 30, cols[i], weight=BOLD).next_to(box, RIGHT, buff=0.6).set_y(rows[i].get_y())
            arr = Arrow(lab.get_left() + LEFT * 0.05, r.get_right(), buff=0.08, color=cols[i], stroke_width=4, max_tip_length_to_length_ratio=0.2)
            self.play(Create(r), FadeIn(lab, shift=LEFT * 0.3), GrowArrow(arr), run_time=0.45)
            labels.add(r, lab, arr)
        self.word("body", 1)
        bb = Brace(VGroup(*rows[5:7]), direction=LEFT, color=AMBER)
        bt = pill("BODY", AMBER, 24).rotate(PI / 2).next_to(bb, LEFT, buff=0.2)
        self.play(GrowFromCenter(bb), FadeIn(bt, shift=RIGHT * 0.3), run_time=0.5)
        self.play(Indicate(rows[6], color=AMBER), run_time=0.8)


class S_klast(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Pro tip: K comes last", AMBER)
        names = ["X:1", "T:Little Steps", "K:C", "M:4/4", "L:1/4"]
        rows = VGroup(*[T(n, 40, SKY, font=MONO) for n in names]).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        body = T("C D E F | G A B c |]", 40, INK, font=MONO)
        grp = VGroup(rows, body).arrange(DOWN, aligned_edge=LEFT, buff=0.4)
        box = panel(grp.width + 0.8, grp.height + 0.6, PANEL, DIM)
        stage = VGroup(box, grp).move_to([-3, -0.2, 0])
        box.move_to(grp)
        self.play(FadeIn(stage, shift=UP * 0.2), run_time=0.5)
        bad_r = SurroundingRectangle(rows[2], color=CORAL, stroke_width=5, buff=0.08)
        bad = VGroup(T("\u2717", 90, CORAL, weight=BOLD), T("K is in the middle: no key line at the end of the header!", 26, CORAL)).arrange(RIGHT, buff=0.3)
        bad.next_to(box, RIGHT, buff=0.5).shift(UP * 1.0)
        self.word("always", 1)
        self.play(Create(bad_r), FadeIn(bad, shift=LEFT * 0.3), run_time=0.5)
        # move K to the end of the header
        order = [0, 1, 3, 4, 2]
        targets = [rows[i].get_center() for i in range(5)]
        anims = [rows[idx].animate.set_y(targets[new_pos][1]) for new_pos, idx in enumerate(order)]
        self.word("comes", 1)
        self.play(FadeOut(bad), FadeOut(bad_r), *anims, run_time=1.0)
        good_r = SurroundingRectangle(rows[2], color=TEAL, stroke_width=5, buff=0.08).set_y(targets[4][1])
        good = VGroup(T("\u2713", 90, TEAL, weight=BOLD), T("K is the last header line.\nThe music starts right after it.", 26, TEAL)).arrange(RIGHT, buff=0.3)
        good.next_to(box, RIGHT, buff=0.5).shift(UP * 0.2)
        self.play(Create(good_r), FadeIn(good, shift=LEFT * 0.3), Indicate(body, color=AMBER), run_time=0.7)
        self.word("leave", 1)
        warn = VGroup(T("No K line?", 30, CORAL, weight=BOLD), T("Nothing to play.", 30, INK)).arrange(DOWN, aligned_edge=LEFT)
        warn.next_to(good, DOWN, buff=0.7, aligned_edge=LEFT)
        self.play(FadeIn(warn, shift=UP * 0.2), run_time=0.5)


class S_comment(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Comments: notes to yourself", SKY)
        tn = abcmini.parse("X:1\nT:Anatomy\nM:4/4\nL:1/4\nK:G\n% my note\nG A B c | d4 |]")
        code = AbcCode(tn, font_size=30).move_to([-3, 0.8, 0])
        box = panel(code.width + 0.7, code.height + 0.6, PANEL, DIM).move_to(code)
        self.play(FadeIn(box), FadeIn(code), run_time=0.5)
        self.word("percent", 1)
        com = code.rows[5]
        r = SurroundingRectangle(com, color=SKY, buff=0.08, stroke_width=4)
        pct = T("%", 120, SKY, weight=BOLD).move_to([4.2, 1.6, 0])
        self.play(Create(r), FadeIn(pct, scale=2), run_time=0.5)
        self.word("comment", 1)
        self.play(com.animate.set_opacity(0.45), Indicate(pct), run_time=0.6)
        sc = Score(tn, width=7.0, sp=0.18)
        sc.move_to([0, -2.1, 0])
        self.word("skip", 1)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.0)
        lab = T("the music is the same, with or without the comment", 26, DIM).next_to(sc, UP, buff=0.35)
        self.play(FadeIn(lab, shift=UP * 0.2), run_time=0.4)


class S_first(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Your first tune", AMBER)
        tn = abcmini.parse(MODULE_FOUR)
        code = AbcCode(tn, lines=[6], font_size=52).move_to([0, 2.1, 0])
        code.scale_to_fit_width(min(code.width, 11.5))
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.04), run_time=1.6)
        self.word("letters", 1)
        # one coloured box per bar and the beat counts
        bars = {}
        for ev in tn.events:
            bars.setdefault(ev["bar"], []).append(ev)
        cols = [TEAL, AMBER, CORAL, VIOLET]
        groups = []
        for b, evs in sorted(bars.items()):
            mobs = VGroup(*[g for ev in evs for g in code.mobs_for(ev)])
            groups.append(mobs)
        self.word("letters", 1)
        for mobs in groups:
            self.play(mobs.animate.set_color(AMBER), run_time=0.15)
        self.word("spaces", 1)
        self.play(*[g.animate.set_color(INK) for g in groups], run_time=0.2)
        self.word("vertical", 1)
        for i, g in enumerate(groups):
            br = Brace(g, direction=DOWN, color=cols[i], buff=0.15)
            lab = T(f"bar {i + 1}", 26, cols[i], weight=BOLD).next_to(br, DOWN, buff=0.08)
            self.play(GrowFromCenter(br), FadeIn(lab), run_time=0.3)
        self.word("four", 1)
        # beats under the first bar
        beat_nums = VGroup(*[T(str(i + 1), 40, AMBER, weight=BOLD) for i in range(4)])
        for n, ev in zip(beat_nums, bars[0]):
            n.move_to([code.mobs_for(ev)[0].get_x(), 0.0, 0])
        self.play(LaggedStart(*[FadeIn(n, scale=2) for n in beat_nums], lag_ratio=0.2), run_time=0.9)
        sc = Score(tn, width=10.5, sp=0.18)
        sc.move_to([0, -1.5, 0])
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.0)


MODULE_FOUR = """X:1
T:Four Steps
M:4/4
L:1/4
Q:1/4=96
K:C
C E G E | D F A F | E G c G | C4 |]"""


class S_kq(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Key and tempo", SKY)
        # left: K: C -> G, the F gets a sharp
        pk = panel(6.0, 4.6, PANEL, SKY).move_to([-3.4, -0.1, 0])
        tk = pill("K:  key", SKY, 28).move_to(pk.get_top() + DOWN * 0.5)
        self.play(FadeIn(pk, scale=0.95), FadeIn(tk), run_time=0.5)
        self.word("key", 1)
        kc = T("K:C", 56, INK, font=MONO, weight=BOLD).move_to(pk.get_center() + UP * 0.6)
        tnC = abcmini.parse("X:1\nM:4/4\nL:1/4\nK:C\nF")
        tnG = abcmini.parse("X:1\nM:4/4\nL:1/4\nK:G\nF")
        scC = Score(tnC, width=3.6, sp=0.16, meter=False).move_to(pk.get_center() + DOWN * 1.0)
        scG = Score(tnG, width=3.6, sp=0.16, meter=False).move_to(pk.get_center() + DOWN * 1.0)
        self.play(FadeIn(kc), FadeIn(scC), run_time=0.6)
        self.word("sharp", 1)
        kg = T("K:G", 56, AMBER, font=MONO, weight=BOLD).move_to(kc)
        self.play(Transform(kc, kg), ReplacementTransform(scC, scG), run_time=0.8)
        sharp = T("F\u266F", 40, AMBER, weight=BOLD).next_to(scG, RIGHT, buff=-0.2).shift(UP * 0.2)
        self.play(FadeIn(sharp, scale=2), run_time=0.4)
        # right: metronome
        pq = panel(6.0, 4.6, PANEL, CORAL).move_to([3.4, -0.1, 0])
        tq = pill("Q:  tempo", CORAL, 28).move_to(pq.get_top() + DOWN * 0.5)
        self.word("tempo", 1)
        self.play(FadeIn(pq, scale=0.95), FadeIn(tq), run_time=0.5)
        pivot = pq.get_center() + DOWN * 1.5
        rod = Line(pivot, pivot + UP * 1.7, stroke_width=8, color=INK)
        bob = Dot(radius=0.2, color=CORAL).move_to(rod.get_end())
        base = Polygon(pivot + LEFT * 0.8 + DOWN * 0.3, pivot + RIGHT * 0.8 + DOWN * 0.3, pivot + RIGHT * 0.45 + UP * 0.2, pivot + LEFT * 0.45 + UP * 0.2,
                       fill_color=PANEL, fill_opacity=1, stroke_color=DIM, stroke_width=3)
        pend = VGroup(rod, bob)
        qlab = T("Q:1/4=60", 40, INK, font=MONO, weight=BOLD).move_to(pq.get_center() + UP * 0.95)
        self.play(FadeIn(base), FadeIn(pend), FadeIn(qlab), run_time=0.4)
        state = {"phase": 0.0, "bpm": 60.0, "angle": 0.0}

        def swing(m, dt):
            state["phase"] += dt * state["bpm"] / 60 * PI
            a = 0.5 * math.sin(state["phase"])
            m.rotate(a - state["angle"], about_point=pivot)
            state["angle"] = a
        pend.add_updater(swing)
        self.word("bigger", 1)
        for bpm in (120, 200):
            state["bpm"] = bpm
            new = T(f"Q:1/4={bpm}", 40, CORAL, font=MONO, weight=BOLD).move_to(qlab)
            self.play(Transform(qlab, new), run_time=0.3)
            self.wait(1.2)
