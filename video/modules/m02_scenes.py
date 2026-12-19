"""Manim scenes for module 2 (pitch and the staff). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m02 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)

WHITE = {0, 2, 4, 5, 7, 9, 11}


def arch(a, b, color, height=0.5, width=5):
    """An arch between two points, drawn over them."""
    mid = (a + b) / 2 + UP * height
    arc = VMobject(color=color, stroke_width=width).set_points_smoothly([a, mid, b])
    return arc


class S_letters(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Seven note letters", TEAL)
        kb = Keyboard(57, 72, width=11.0, height=2.0, labels=True).move_to([0, -1.3, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)
        whites = [m for m in range(57, 73) if m % 12 in WHITE]
        names = {m: abcmini.NOTE_NAMES[m % 12] for m in whites}
        row = VGroup(*[T(names[m], 52, TEAL if i < 7 else DIM, weight=BOLD).move_to([kb.keys[m].get_x(), 0.75, 0]) for i, m in enumerate(whites)])
        self.word("seven", 1)
        for i, m in enumerate(whites[:7]):
            kb.keys[m].set_fill(AMBER, 1)
            self.play(FadeIn(row[i], shift=DOWN * 0.3, scale=1.4), run_time=0.28)
            kb.keys[m].set_fill("#F7F5EE", 1)
        self.word("start", 1)
        again = VGroup(*row[7:])
        self.play(FadeIn(again, shift=DOWN * 0.3), run_time=0.5)
        loop = CurvedArrow(row[6].get_top() + UP * 0.1, row[7].get_top() + UP * 0.1, angle=-PI / 1.2, color=AMBER, stroke_width=6)
        txt = T("...and the letters start again", 26, AMBER, weight=BOLD).next_to(loop, UP, buff=0.1)
        self.play(Create(loop), FadeIn(txt), run_time=0.7)
        self.word("pitch", 1)
        pit = pill("PITCH  =  how high or low a note sounds", SKY, 26).move_to([-2.6, 2.55, 0])
        self.play(FadeIn(pit, shift=DOWN * 0.3), run_time=0.5)
        self.word("climb", 1)
        self.play(FadeOut(loop), FadeOut(txt), FadeOut(row), run_time=0.4)
        abc_row = VGroup(*[T(ch, 56, AMBER, font=MONO, weight=BOLD).move_to([kb.keys[m].get_x(), 0.75, 0]) for ch, m in zip("CDEFGABc", whites[2:10])])
        for ch, m in zip(abc_row, whites[2:10]):
            kb.keys[m].set_fill(AMBER, 1)
            self.play(FadeIn(ch, shift=DOWN * 0.3, scale=1.3), run_time=0.22)
            kb.keys[m].set_fill("#F7F5EE", 1)
        mc = self.callout("middle C", kb.keys[60], AMBER, direction=DOWN, size=28)
        self.play(kb.keys[60].animate.set_fill(AMBER, 1), run_time=0.3)


class S_staff(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("The staff", VIOLET)
        sp = 0.52
        ys = -1.7
        xs, xe = -4.6, 5.4
        lines = [Line([xs, ys + i * sp, 0], [xe, ys + i * sp, 0], stroke_width=4, color=INK) for i in range(5)]
        self.word("five", 1)
        nums = VGroup(*[T(str(i + 1), 30, VIOLET, weight=BOLD).move_to([xs - 0.9, ys + i * sp, 0]) for i in range(5)])
        for l, n in zip(lines, nums):
            self.play(Create(l), FadeIn(n, shift=RIGHT * 0.2), run_time=0.3)
        ltag = T("lines", 26, VIOLET).next_to(nums, UP, buff=0.3)
        self.play(FadeIn(ltag), run_time=0.3)
        self.word("four", 1)
        spaces = VGroup()
        stags = VGroup()
        for i in range(4):
            r = Rectangle(width=xe - xs, height=sp, fill_color=SKY, fill_opacity=0.18, stroke_width=0).move_to([(xs + xe) / 2, ys + (i + 0.5) * sp, 0])
            spaces.add(r)
            stags.add(T(str(i + 1), 28, SKY, weight=BOLD).move_to([xe + 0.45, ys + (i + 0.5) * sp, 0]))
        self.play(LaggedStart(*[FadeIn(r) for r in spaces], lag_ratio=0.25), FadeIn(stags), run_time=1.0)
        stag = T("spaces", 26, SKY).next_to(stags, UP, buff=0.3)
        self.play(FadeIn(stag), run_time=0.3)
        self.word("bottom", 1)
        arr = Arrow([xs - 1.6, ys - 0.5, 0], [xs - 1.6, ys + 4 * sp + 0.2, 0], color=AMBER, stroke_width=6)
        cnt = T("count from the bottom", 24, AMBER, weight=BOLD).rotate(PI / 2).next_to(arr, LEFT, buff=0.15)
        self.play(GrowArrow(arr), FadeIn(cnt), run_time=0.6)
        self.word("treble", 1)
        clef = Text("\U0001D11E", font=SYMBOLS, font_size=96, color=INK).set_height(7 * sp * 0.92).move_to([xs + 0.75, ys + 1.9 * sp, 0])
        self.play(FadeIn(clef, scale=1.4), run_time=0.5)
        g_ring = Circle(radius=0.3, color=AMBER, stroke_width=5).move_to([xs + 0.75, ys + sp, 0]).scale([1.7, 0.7, 1])
        gtxt = T("G", 30, AMBER, weight=BOLD).next_to(g_ring, RIGHT, buff=0.15)
        gl = T("the clef curls around the G line", 24, AMBER).next_to(gtxt, RIGHT, buff=0.2)
        self.play(Create(g_ring), FadeIn(gtxt), FadeIn(gl), run_time=0.7)
        self.word("lines", 2)
        self.play(FadeOut(g_ring), FadeOut(gtxt), FadeOut(gl), FadeOut(spaces), FadeOut(stags), FadeOut(stag), FadeOut(arr), FadeOut(cnt), run_time=0.4)
        cols = [TEAL, AMBER, CORAL, VIOLET, SKY]
        for i, (L_, col) in enumerate(zip("EGBDF", cols)):
            x = -1.4 + i * 1.7
            head = Ellipse(width=0.62, height=0.44, fill_color=col, fill_opacity=1, stroke_width=0).rotate(0.38).move_to([x, ys + [0, 1, 2, 3, 4][i] * sp, 0])
            lab = T(L_, 44, col, weight=BOLD).move_to([x, ys - 0.75, 0])
            self.play(FadeIn(head, scale=2.5), FadeIn(lab, shift=UP * 0.2), run_time=0.35)
        mnem = T("E  G  B  D  F   (bottom line to top line)", 28, DIM).move_to([0.6, ys - 1.35, 0])
        self.play(FadeIn(mnem), run_time=0.4)


class S_octaves(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Octaves in ABC", AMBER)
        kb = Keyboard(36, 84, width=12.4, height=1.8).move_to([0, -0.85, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)
        marks = {60: ("C", "C4  middle C", AMBER), 72: ("c", "C5", TEAL), 84: ("c'", "C6", VIOLET), 48: ("C,", "C3", CORAL), 36: ("C,,", "C2", PINK)}
        shown = {}

        def mark(m):
            txt, nm, col = marks[m]
            key = kb.keys[m]
            lab = VGroup(T(txt, 48, col, font=MONO, weight=BOLD), T(nm, 22, col)).arrange(DOWN, buff=0.08).move_to([key.get_x(), 0.6, 0])
            ln = Line(lab.get_bottom() + DOWN * 0.05, key.get_top() + UP * 0.02, color=col, stroke_width=3)
            self.play(key.animate.set_fill(col, 1), FadeIn(lab, shift=DOWN * 0.2), Create(ln), run_time=0.45)
            shown[m] = (lab, ln)
        # the frequency doubling: two waves
        self.word("octave", 1)
        w1 = ParametricFunction(lambda t: np.array([t, 0.32 * math.sin(t * 2 * PI * 1.5), 0]), t_range=[0, 2.0], color=AMBER, stroke_width=5)
        w2 = ParametricFunction(lambda t: np.array([t, 0.32 * math.sin(t * 2 * PI * 3.0), 0]), t_range=[0, 2.0], color=TEAL, stroke_width=5)
        w1.move_to([-1.6, 2.35, 0])
        w2.move_to([3.4, 2.35, 0])
        l1 = T("C4: 262 vibrations/s", 24, AMBER).next_to(w1, DOWN, buff=0.15)
        l2 = T("C5: 524 \u2014 twice as fast", 24, TEAL).next_to(w2, DOWN, buff=0.15)
        self.play(Create(w1), Create(w2), FadeIn(l1), FadeIn(l2), run_time=1.2)
        self.word("capital", 1)
        mark(60)
        self.word("small", 1)
        mark(72)
        self.word("apostrophe", 1)
        mark(84)
        self.word("comma", 1)
        mark(48)
        self.word("comma", 2)
        mark(36)
        note = T("each  ,  drops one octave     each  '  raises one", 26, INK, weight=BOLD).move_to([0, -2.5, 0])
        self.play(FadeIn(note, shift=UP * 0.2), run_time=0.5)


class S_leaptip(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Pro tip: check the octave marks", AMBER)
        good = abcmini.parse("X:1\nT:t\nM:4/4\nL:1/4\nK:C\nE F G A | G F E2 |]")
        bad = abcmini.parse("X:1\nT:t\nM:4/4\nL:1/4\nK:C\nE F G A, | G F E2 |]")
        cg = AbcCode(good, lines=[5], font_size=44).move_to([-3.2, 1.4, 0])
        cb = AbcCode(bad, lines=[5], font_size=44).move_to([-3.2, -0.9, 0])
        tg = pill("correct", TEAL, 24).next_to(cg, UP, buff=0.3).align_to(cg, LEFT)
        tb = pill("one wrong mark", CORAL, 24).next_to(cb, UP, buff=0.3).align_to(cb, LEFT)
        self.play(FadeIn(tg), AddTextLetterByLetter(cg.rows, time_per_char=0.04), run_time=1.0)
        self.play(FadeIn(tb), AddTextLetterByLetter(cb.rows, time_per_char=0.04), run_time=1.0)
        # melody contours
        def contour(vals, color, y0):
            pts = [[3.2 + i * 0.5, y0 + v * 0.22, 0] for i, v in enumerate(vals)]
            return VMobject(color=color, stroke_width=7).set_points_smoothly(pts)
        gv = [0, 1, 2, 3, 2, 1, 0, 0]
        bv = [0, 1, 2, -4, 2, 1, 0, 0]
        c1 = contour(gv, TEAL, 1.0)
        c2 = contour(bv, CORAL, -0.4)
        self.word("leaps", 1)
        self.play(Create(c1), run_time=0.8)
        self.play(Create(c2), run_time=0.8)
        a = [g for g in cb.mobs_for(bad.events[3])]
        ring = SurroundingRectangle(VGroup(*a), color=CORAL, buff=0.08, stroke_width=5)
        self.word("comma", 1)
        self.play(Create(ring), run_time=0.4)
        leap = T("LEAP!", 40, CORAL, weight=BOLD).move_to([4.6, -1.7, 0])
        self.play(FadeIn(leap, scale=2), Wiggle(ring), run_time=0.6)


class S_clefs(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Clefs", SKY)
        tt = abcmini.parse("X:1\nM:4/4\nL:1/1\nK:C\nC")
        tb = abcmini.parse("X:1\nM:6/4\nL:1/4\nK:C clef=bass\nG,, B,, D, F, A, C")
        st = Score(tt, width=3.0, sp=0.2, clef="treble", meter=False).move_to([-4.2, 0.9, 0])
        sb = Score(tb, width=7.2, sp=0.2, clef="bass", meter=False).move_to([1.7, 0.9, 0])
        lt = pill("TREBLE clef", AMBER, 26).next_to(st, UP, buff=0.7)
        lb = pill("BASS clef", TEAL, 26).next_to(sb, UP, buff=0.7)
        self.word("treble", 1)
        self.play(Create(st.staves), FadeIn(st.hdr), FadeIn(lt), run_time=0.6)
        self.play(st.reveal(), run_time=0.5)
        mc1 = T("middle C", 24, AMBER, weight=BOLD).next_to(st, DOWN, buff=0.3)
        self.play(FadeIn(mc1), run_time=0.3)
        self.word("bass", 1)
        self.play(Create(sb.staves), FadeIn(sb.hdr), FadeIn(lb), run_time=0.6)
        # code line
        code = T("K:C clef=bass", 44, INK, font=MONO, weight=BOLD).move_to([0, -1.55, 0])
        code[5:].set_color(TEAL)
        self.word("write", 1)
        self.play(AddTextLetterByLetter(code, time_per_char=0.06), run_time=1.0)
        self.word("lines", 1)
        for i, ev in enumerate(sb.events[:5]):
            self.play(FadeIn(ev["mob"], shift=UP * 0.15, scale=0.6), run_time=0.22)
        names = VGroup(*[T(ch, 30, TEAL, weight=BOLD).move_to([ev["x"] + sb.offset()[0], 0.9 - 1.0, 0]) for ch, ev in zip("GBDFA", sb.events[:5])])
        self.play(LaggedStart(*[FadeIn(n, shift=UP * 0.1) for n in names], lag_ratio=0.15), run_time=0.8)
        self.word("ledger", 1)
        self.play(FadeIn(sb.events[5]["mob"], shift=UP * 0.15, scale=0.6), run_time=0.3)
        mc2 = T("middle C on a ledger line", 24, AMBER, weight=BOLD).next_to(sb.events[5]["mob"], RIGHT, buff=0.2).shift(UP * 0.2)
        self.play(FadeIn(mc2), run_time=0.4)
        self.play(Indicate(sb.events[5]["mob"], color=AMBER), run_time=0.6)


class S_steps(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Half steps and whole steps", CORAL)
        kb = Keyboard(60, 72, width=11.0, height=2.1).move_to([0, -0.9, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)

        def top(m):
            return kb.keys[m].get_top() + UP * 0.05
        self.word("semitone", 1)
        a1 = arch(top(60), top(61), CORAL, 0.55)
        t1 = T("1 semitone\n= half step", 26, CORAL, weight=BOLD).next_to(a1, UP, buff=0.1)
        self.play(kb.keys[60].animate.set_fill(CORAL, 1), kb.keys[61].animate.set_fill(CORAL, 1), Create(a1), FadeIn(t1), run_time=0.7)
        self.word("whole", 1)
        self.play(FadeOut(a1), FadeOut(t1), kb.keys[60].animate.set_fill("#F7F5EE", 1), kb.keys[61].animate.set_fill("#16161D", 1), run_time=0.3)
        a2 = arch(top(60), top(62), AMBER, 0.75)
        t2 = T("whole step = 2 semitones", 26, AMBER, weight=BOLD).next_to(a2, UP, buff=0.1)
        for m in (60, 62):
            kb.keys[m].set_fill(AMBER, 1)
        self.play(Create(a2), FadeIn(t2), run_time=0.7)
        self.word("black", 1)
        ring = SurroundingRectangle(kb.keys[61], color=INK, buff=0.03, stroke_width=4)
        bk = T("a black key sits between", 24, INK).next_to(kb, DOWN, buff=0.15)
        self.play(Create(ring), FadeIn(bk), run_time=0.5)
        self.word("E", 1)
        self.play(FadeOut(a2), FadeOut(t2), FadeOut(ring), FadeOut(bk), *[kb.keys[m].animate.set_fill("#F7F5EE", 1) for m in (60, 62)], run_time=0.3)
        a3 = arch(top(64), top(65), TEAL, 0.55)
        t3 = T("E to F: half step", 26, TEAL, weight=BOLD).next_to(a3, UP, buff=0.1)
        for m in (64, 65):
            kb.keys[m].set_fill(TEAL, 1)
        self.play(Create(a3), FadeIn(t3), run_time=0.6)
        self.word("B", 1)
        a4 = arch(top(71), top(72), TEAL, 0.55)
        t4 = T("B to C: half step", 26, TEAL, weight=BOLD).next_to(a4, UP, buff=0.1)
        for m in (71, 72):
            kb.keys[m].set_fill(TEAL, 1)
        self.play(Create(a4), FadeIn(t4), run_time=0.6)
        nb = T("no black key between them!", 28, TEAL, weight=BOLD).move_to([0, -2.55, 0])
        self.play(FadeIn(nb, shift=UP * 0.2), run_time=0.4)
