"""Manim scenes for module 8 (tune books). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m08 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


def tune_card(x_no, title, col, w=5.6, h=0.78, xcol=None, size=28):
    """One tune as a card: a coloured X: badge and the title."""
    box = RoundedRectangle(width=w, height=h, corner_radius=0.14, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=3)
    xt = T(f"X:{x_no}", size, xcol or col, font=MONO, weight=BOLD).move_to(box.get_left() + RIGHT * 0.85)
    tt = T(title, size, INK, weight=BOLD).next_to(xt, RIGHT, buff=0.4)
    return VGroup(box, xt, tt)


def set_x(card, n, col):
    new = T(f"X:{n}", 28, col, font=MONO, weight=BOLD).move_to(card[1])
    return new


def code_rows(lines, size=28, colors=None, step=0.44, mono=True):
    rows = VGroup()
    for i, ln in enumerate(lines):
        col = (colors or {}).get(i, INK)
        t = T(ln if ln else "-", size, col, font=MONO if mono else FONT, weight=BOLD if col != INK else NORMAL)
        if not ln:
            t.set_opacity(0)
        rows.add(t)
    rows.arrange(DOWN, aligned_edge=LEFT, buff=step - 0.27)
    return rows


class S_book(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("One file, many tunes", LIME)
        # the file
        fx, fy = -2.4, -0.1
        file = RoundedRectangle(width=6.6, height=4.6, corner_radius=0.2, fill_color="#101C30", fill_opacity=1, stroke_color=LIME, stroke_width=4).move_to([fx, fy, 0])
        tab = pill("tunes.abc", LIME, 26).move_to([fx - 2.2, fy + 2.3, 0])
        hdr = T("% Three tunes, written for this course", 19, DIM, font=MONO).move_to([fx, fy + 1.75, 0])
        self.word("book", 1)
        self.play(FadeIn(file, scale=0.9), FadeIn(tab, shift=DOWN * 0.2), run_time=0.6)
        cards = [tune_card(1, "Harbour Lilt", CORAL), tune_card(2, "Garden Waltz", TEAL), tune_card(3, "Brass Steps", AMBER)]
        ys = [fy + 0.85, fy - 0.15, fy - 1.15]
        self.word("tunes", 1)
        for c, y in zip(cards, ys):
            c.move_to([fx + 7.5, y, 0])
            self.play(c.animate.move_to([fx, y, 0]), run_time=0.5)
        self.word("starts", 1)
        notes = VGroup(T("each tune starts", 30, INK, weight=BOLD), T("with its own  X:", 30, INK, weight=BOLD), T("a reference number", 26, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.1).move_to([4.3, 0.9, 0])
        rings = [SurroundingRectangle(c[1], color=INK, buff=0.1, stroke_width=3) for c in cards]
        self.play(LaggedStart(*[Create(r) for r in rings], lag_ratio=0.2), FadeIn(notes, shift=LEFT * 0.3), run_time=0.9)
        self.word("different", 1)
        uniq = T("different in every tune", 30, AMBER, weight=BOLD).move_to([4.2, -0.7, 0])
        self.play(FadeIn(uniq, shift=LEFT * 0.3), *[c[1].animate.set_color(AMBER) for c in cards], run_time=0.6)
        self.play(*[Indicate(c[1], color=INK) for c in cards], run_time=0.8)
        self.word("header", 1)
        self.play(FadeIn(hdr, shift=DOWN * 0.2), run_time=0.5)
        hl = VGroup(T("file header", 30, SKY, weight=BOLD), T("comments before the first X:", 24, DIM), T("(optional)", 24, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.08).move_to([4.4, -1.8, 0])
        ar = Arrow(hl.get_left() + LEFT * 0.1, hdr.get_right() + RIGHT * 0.05 + DOWN * 0.1, color=SKY, stroke_width=4, buff=0.05)
        self.play(FadeIn(hl, shift=LEFT * 0.3), GrowArrow(ar), run_time=0.6)


class S_rules(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Blank lines and X numbers", AMBER)
        good = ["X:1", "T:Harbour Lilt", "K:D", "D2 F A2 F | d3 A3 |", "", "X:2", "T:Garden Waltz", "K:G", "G B d | g2 d |"]
        bad = ["X:1", "T:Harbour Lilt", "K:D", "", "D2 F A2 F | d3 A3 |", "", "X:1", "T:Garden Waltz", "G B d | g2 d |"]
        px, py = -3.3, -0.2

        def make(lines, colors):
            rows = code_rows(lines, 28, colors, step=0.46)
            bg = panel(6.2, 4.5, "#101C30", DIM).move_to([px, py, 0])
            rows.move_to(bg).align_to(bg, LEFT).shift(RIGHT * 0.4)
            return bg, rows
        bg, rows = make(good, {0: SKY, 5: SKY})
        self.play(FadeIn(bg), LaggedStart(*[FadeIn(r, shift=RIGHT * 0.2) for r in rows], lag_ratio=0.08), run_time=1.0)
        self.word("blank", 1)
        gap = SurroundingRectangle(rows[4], color=TEAL, buff=0.1, stroke_width=4)
        gap.stretch_to_fit_width(5.0).align_to(bg, LEFT).shift(RIGHT * 0.3)
        gap.set_y(rows[4].get_y())
        note1 = VGroup(T("one blank line", 32, TEAL, weight=BOLD), T("between two tunes", 26, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.1).move_to([3.8, 0.8, 0])
        arr1 = Arrow(note1.get_left() + LEFT * 0.1, gap.get_right(), color=TEAL, stroke_width=4, buff=0.05)
        self.play(Create(gap), FadeIn(note1, shift=LEFT * 0.3), GrowArrow(arr1), run_time=0.6)
        self.word("inside", 1)
        inside = SurroundingRectangle(VGroup(rows[5], rows[6], rows[7], rows[8]), color=SKY, buff=0.08, stroke_width=3)
        note2 = T("none inside a tune", 32, SKY, weight=BOLD).move_to([3.8, -0.8, 0])
        self.play(Create(inside), FadeIn(note2, shift=LEFT * 0.3), run_time=0.6)
        self.word("never", 1)
        bg2, rows2 = make(bad, {3: CORAL, 5: CORAL, 0: CORAL, 6: CORAL})
        self.play(FadeOut(VGroup(bg, rows, gap, inside, note1, arr1, note2)), run_time=0.35)
        self.play(FadeIn(bg2), LaggedStart(*[FadeIn(r) for r in rows2], lag_ratio=0.05), run_time=0.6)
        self.word("both", 1)
        e1 = SurroundingRectangle(rows2[3], color=CORAL, buff=0.08, stroke_width=4)
        e1.stretch_to_fit_width(5.0).align_to(bg2, LEFT).shift(RIGHT * 0.3)
        e1.set_y(rows2[3].get_y())
        m1 = VGroup(T("\u2717 blank line inside a tune", 28, CORAL, weight=BOLD), T("the tune is cut in two", 24, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.08).move_to([3.9, 1.1, 0])
        a1 = Arrow(m1.get_left() + LEFT * 0.1, e1.get_right(), color=CORAL, stroke_width=4, buff=0.05)
        self.play(Create(e1), FadeIn(m1, shift=LEFT * 0.3), GrowArrow(a1), run_time=0.6)
        self.word("twice", 1)
        e2 = SurroundingRectangle(VGroup(rows2[0], rows2[6]), color=CORAL, buff=0.08, stroke_width=3)
        m2 = VGroup(T("\u2717 same X: twice", 28, CORAL, weight=BOLD), T("every number must be unique", 24, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.08).move_to([3.9, -1.0, 0])
        a2 = Arrow(m2.get_left() + LEFT * 0.1, [px + 2.9, rows2[6].get_y(), 0], color=CORAL, stroke_width=4, buff=0.05)
        self.play(FadeIn(m2, shift=LEFT * 0.3), GrowArrow(a2), Indicate(rows2[0], color=CORAL), Indicate(rows2[6], color=CORAL), run_time=0.7)


class S_meta(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Information fields", SKY)
        fields = [("T:Garden Waltz", "title  (a second T: = another name)", AMBER),
                  ("C:Course exercise", "composer", CORAL),
                  ("R:waltz", "rhythm: waltz, march, ballad", TEAL),
                  ("O:written for this course", "origin", VIOLET),
                  ("S:course exercise book", "source", SKY),
                  ("B:Practice Book 1", "the book it comes from", PINK),
                  ("G:Waltzes", "a group name you choose", LIME),
                  ("Z:Course author", "who transcribed it", AMBER),
                  ("K:G", "key: all fields stay above it", INK)]
        n = len(fields)
        px, py = -3.7, -0.15
        bg = panel(6.0, 4.75, "#101C30", DIM).move_to([px, py, 0])
        self.play(FadeIn(bg), run_time=0.4)
        y0 = py + 2.0
        step = 0.47
        rows = []
        for i, (code, lab, col) in enumerate(fields):
            c = T(code, 25, col, font=MONO, weight=BOLD)
            c.move_to([0, y0 - i * step, 0]).align_to(bg, LEFT).shift(RIGHT * 0.35)
            l = T(lab, 25, col if i == n - 1 else DIM).move_to([0, y0 - i * step, 0]).align_to(bg, RIGHT).shift(RIGHT * (6.0 + 0.3 + 0.0))
            l.set_x(0.0).align_to([0.1, 0, 0], LEFT)
            rows.append((c, l))
        order = [(0, "title"), (1, "composer"), (2, "rhythm"), (3, "origin"), (4, "source"), (5, "book"), (6, "group"), (7, "transcribed"), (8, "above")]
        divider = Line([px - 2.75, y0 - 7.5 * step, 0], [px + 2.75, y0 - 7.5 * step, 0], stroke_width=3, color=DIM)
        for i, w in order:
            c, l = rows[i]
            if i == 1:
                self.word("composer", 1)
            elif i == 3:
                self.word("origin", 1)
            elif i == 8:
                self.word("above", 1)
            elif i == 0:
                self.word("title", 1)
            self.play(FadeIn(c, shift=RIGHT * 0.2), FadeIn(l, shift=LEFT * 0.2), *([Create(divider)] if i == 8 else []), run_time=0.45)
        ring = SurroundingRectangle(VGroup(*[r[0] for r in rows[:8]]), color=AMBER, buff=0.1, stroke_width=3)
        self.play(Create(ring), rows[8][0].animate.set_color(AMBER), run_time=0.6)


class S_consistent(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Spell it the same way", AMBER)
        px = -2.6
        data = [("Garden Waltz", "waltz", TEAL), ("Evening Waltz", "Waltz", CORAL), ("Parade Ground", "march", SKY)]
        ys = [1.5, 0.5, -0.5]
        rows = []
        for (t, r, col), y in zip(data, ys):
            box = RoundedRectangle(width=6.8, height=0.8, corner_radius=0.14, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=3).move_to([px, y, 0])
            tt = T(t, 28, INK, weight=BOLD).move_to(box).align_to(box, LEFT).shift(RIGHT * 0.4)
            rr = T(f"R:{r}", 28, col, font=MONO, weight=BOLD).move_to(box).align_to(box, RIGHT).shift(LEFT * 0.4)
            rows.append(VGroup(box, tt, rr))
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in rows], lag_ratio=0.2), run_time=0.9)
        self.word("search", 1)
        flt = pill("search:  R:waltz", AMBER, 26).move_to([4.2, 1.5, 0])
        self.play(FadeIn(flt, shift=LEFT * 0.3), run_time=0.4)
        res = T("1 found", 34, CORAL, weight=BOLD).move_to([4.2, 0.6, 0])
        self.play(rows[0][0].animate.set_stroke(AMBER, 6), rows[1][0].animate.set_opacity(0.4), rows[1][1].animate.set_opacity(0.4), rows[1][2].animate.set_opacity(0.4),
                  rows[2][0].animate.set_opacity(0.4), rows[2][1].animate.set_opacity(0.4), rows[2][2].animate.set_opacity(0.4), FadeIn(res, scale=1.4), run_time=0.6)
        self.word("different", 1)
        miss = T("missed one!", 28, CORAL, weight=BOLD).move_to([4.2, -0.2, 0])
        self.play(FadeIn(miss, shift=UP * 0.2), Indicate(rows[1][2], color=CORAL, scale_factor=1.25), run_time=0.7)
        self.word("pick", 1)
        fix = T("R:waltz", 28, TEAL, font=MONO, weight=BOLD).move_to(rows[1][2]).align_to(rows[1][2], RIGHT)
        res2 = T("2 found", 34, TEAL, weight=BOLD).move_to(res)
        self.play(Transform(rows[1][2], fix), FadeOut(miss), Transform(res, res2), run_time=0.7)
        self.play(rows[1][0].animate.set_stroke(TEAL, 3).set_opacity(1), rows[1][1].animate.set_opacity(1), rows[1][2].animate.set_opacity(1), run_time=0.3)
        self.play(rows[1][0].animate.set_stroke(AMBER, 6), run_time=0.3)
        cap = T("one spelling, everywhere", 32, INK, weight=BOLD).move_to([0, -1.9, 0])
        self.play(FadeIn(cap, shift=UP * 0.2), run_time=0.5)


class S_order(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Reorder, then renumber", CORAL)
        names = [("Pine Hill", 1), ("Amber Gate", 2), ("Delta Road", 3), ("Birch Walk", 4)]
        cols = [CORAL, AMBER, TEAL, VIOLET]
        ys = [1.65, 0.65, -0.35, -1.35]
        cards = []
        for (nm, x), y, col in zip(names, ys, cols):
            c = tune_card(x, nm, col, w=6.0)
            c.move_to([-2.5, y, 0])
            cards.append(c)
        self.play(LaggedStart(*[FadeIn(c, shift=RIGHT * 0.3) for c in cards], lag_ratio=0.15), run_time=0.9)
        self.word("identifies", 1)
        note = VGroup(T("X: identifies a tune", 30, INK, weight=BOLD), T("it is not a rank", 26, DIM)).arrange(DOWN, aligned_edge=LEFT, buff=0.1).move_to([4.2, 1.2, 0])
        self.play(FadeIn(note, shift=LEFT * 0.3), run_time=0.5)
        self.word("sort", 1)
        b1 = pill("Move up / down", AMBER, 26).move_to([4.2, 0.0, 0])
        self.play(FadeIn(b1, shift=LEFT * 0.3), run_time=0.4)
        # title order: Amber, Birch, Delta, Pine
        new_order = [1, 3, 2, 0]
        targets = {idx: ys[pos] for pos, idx in enumerate(new_order)}
        self.play(*[cards[i].animate.set_y(targets[i]) for i in range(4)], run_time=1.2, rate_func=smooth)
        keep = T("moved, but X: stays the same: 2, 4, 3, 1", 26, CORAL, weight=BOLD).move_to([0, -2.45, 0])
        self.play(FadeIn(keep, shift=UP * 0.2), run_time=0.5)
        self.word("renumber", 1)
        b2 = pill("Renumber X:", TEAL, 26).move_to([4.2, -1.0, 0])
        self.play(FadeIn(b2, shift=LEFT * 0.3), FadeOut(keep), run_time=0.4)
        anims = []
        for pos, idx in enumerate(new_order):
            anims.append(Transform(cards[idx][1], set_x(cards[idx], pos + 1, TEAL).move_to(cards[idx][1])))
        self.play(*anims, run_time=0.8)
        self.play(*[Indicate(cards[i][1], color=TEAL) for i in range(4)], run_time=0.7)
        done = T("1, 2, 3, 4 in file order", 32, TEAL, weight=BOLD).move_to([0, -2.45, 0])
        self.play(FadeIn(done, shift=UP * 0.2), run_time=0.4)


class S_set(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Build a set", PINK)
        data = [("Birch Walk", "4/4", "C", CORAL), ("Amber Gate", "3/4", "D", AMBER), ("Delta Road", "6/8", "A", TEAL)]
        xs = [-4.6, -2.0, 0.6]
        cards = []
        for (nm, m, k, col), x in zip(data, xs):
            box = RoundedRectangle(width=2.4, height=1.6, corner_radius=0.16, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4).move_to([x, 1.2, 0])
            t = T(nm, 26, INK, weight=BOLD).move_to(box.get_center() + UP * 0.42)
            c1 = pill(f"M:{m}", col, 20).move_to(box.get_center() + DOWN * 0.1 + LEFT * 0.57)
            c2 = pill(f"K:{k}", col, 20).move_to(box.get_center() + DOWN * 0.1 + RIGHT * 0.57)
            n = T(str(len(cards) + 1), 24, BG, weight=BOLD)
            badge = VGroup(Circle(radius=0.2, fill_color=col, fill_opacity=1, stroke_width=0), n).move_to(box.get_corner(UL) + RIGHT * 0.05 + DOWN * 0.05)
            cards.append(VGroup(box, t, c1, c2, badge))
        self.word("three", 1)
        self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.3, scale=0.8) for c in cards], lag_ratio=0.3), run_time=1.2)
        self.word("contrast", 1)
        ct = T("contrast: different meters and keys", 28, PINK, weight=BOLD).move_to([-2.0, -0.15, 0])
        self.play(FadeIn(ct, shift=UP * 0.2), *[Indicate(c[2], color=INK) for c in cards], run_time=0.8)
        self.word("index", 1)
        hdr = ["% Practice set", "% 1 Birch Walk", "% 2 Amber Gate", "% 3 Delta Road"]
        rows = code_rows(hdr, 24, {0: DIM, 1: SKY, 2: SKY, 3: SKY}, step=0.4)
        bg = panel(3.9, 2.0, "#101C30", SKY).move_to([4.75, 1.2, 0])
        rows.move_to(bg).align_to(bg, LEFT).shift(RIGHT * 0.3)
        lab = T("index in the file header", 26, SKY, weight=BOLD).next_to(bg, DOWN, buff=0.15)
        self.play(FadeIn(bg), LaggedStart(*[FadeIn(r, shift=RIGHT * 0.2) for r in rows], lag_ratio=0.2), FadeIn(lab), run_time=1.0)
        self.word("first", 1)
        fx = T("X:1", 26, CORAL, font=MONO, weight=BOLD)
        fl = T("comments end before the first X:", 22, DIM)
        VGroup(fx, fl).arrange(RIGHT, buff=0.25).move_to([3.9, -1.4, 0])
        self.play(FadeIn(fx), FadeIn(fl, shift=LEFT * 0.2), run_time=0.5)


class S_splitmerge(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Split and merge", VIOLET)

        def book(name, rows, x, y, col, w=4.0):
            h = 0.5 + 0.62 * len(rows)
            box = RoundedRectangle(width=w, height=h, corner_radius=0.16, fill_color="#101C30", fill_opacity=1, stroke_color=col, stroke_width=4).move_to([x, y, 0])
            tab = T(name, 22, col, font=MONO, weight=BOLD).next_to(box, UP, buff=0.12)
            rs = VGroup()
            for i, (xn, t, c) in enumerate(rows):
                r = tune_card(xn, t, c, w=w - 0.3, h=0.52, size=22).move_to([x, y + h / 2 - 0.25 - 0.31 - 0.62 * i, 0])
                rs.add(r)
            return VGroup(box, tab), rs
        # split
        a_frame, a_rows = book("tunes.abc", [(1, "Harbour Lilt", CORAL), (2, "Garden Waltz", TEAL), (3, "Brass Steps", AMBER)], -3.6, 0.0, LIME)
        self.play(FadeIn(a_frame), LaggedStart(*[FadeIn(r) for r in a_rows], lag_ratio=0.2), run_time=0.8)
        self.word("split", 1)
        cut = DashedLine([-5.6, 0.31, 0], [-1.6, 0.31, 0], color=CORAL, stroke_width=4)
        cut2 = DashedLine([-5.6, -0.31, 0], [-1.6, -0.31, 0], color=CORAL, stroke_width=4)
        self.play(Create(cut), Create(cut2), run_time=0.5)
        sp = pill("Split to new file", VIOLET, 26).move_to([1.0, 1.5, 0])
        self.word("copies", 1)
        b_frame, b_rows = book("garden-waltz.abc", [(2, "Garden Waltz", TEAL)], 3.6, 0.0, VIOLET)
        copy = a_rows[1].copy()
        self.play(FadeIn(sp, shift=DOWN * 0.2), FadeIn(b_frame), run_time=0.4)
        self.play(copy.animate.move_to(b_rows[0]).scale_to_fit_width(b_rows[0].width), run_time=0.8)
        stay = T("the original is left as it is", 26, TEAL, weight=BOLD).move_to([0, -1.8, 0])
        self.play(FadeIn(stay, shift=UP * 0.2), FadeOut(cut), FadeOut(cut2), run_time=0.5)
        self.word("merge", 1)
        self.play(FadeOut(VGroup(a_frame, a_rows, copy, b_frame, sp, stay)), run_time=0.5)
        # merge
        c_frame, c_rows = book("first.abc", [(1, "Clock Tower", CORAL), (2, "Moss Path", AMBER)], -4.4, 1.15, SKY, w=3.8)
        d_frame, d_rows = book("second.abc", [(1, "Quay Side", TEAL), (2, "Hill Top", VIOLET)], -4.4, -1.05, SKY, w=3.8)
        self.play(FadeIn(c_frame), FadeIn(c_rows), FadeIn(d_frame), FadeIn(d_rows), run_time=0.6)
        m_frame, _ = book("merged.abc", [(0, "", INK)] * 4, 2.6, 0.0, LIME, w=4.2)
        self.play(FadeIn(m_frame), run_time=0.4)
        self.word("clash", 1)
        moved = VGroup()
        h = 0.5 + 0.62 * 4
        for i, r in enumerate(list(c_rows) + list(d_rows)):
            cp = r.copy()
            moved.add(cp)
        tgt = [2.6, 0.0]
        anims = []
        for i, cp in enumerate(moved):
            y = tgt[1] + h / 2 - 0.25 - 0.31 - 0.62 * i
            anims.append(cp.animate.scale_to_fit_width(3.9).move_to([2.6, y, 0]))
        self.play(LaggedStart(*anims, lag_ratio=0.2), run_time=1.4)
        clash = T("X: clash: 1, 2, 1, 2", 28, CORAL, weight=BOLD).move_to([-1.0, -2.4, 0]).set_x(0.0)
        self.play(FadeIn(clash, shift=UP * 0.2), *[Indicate(moved[i][1], color=CORAL) for i in (0, 2)], run_time=0.7)
        self.word("renumber", 1)
        news = []
        for i, cp in enumerate(moved):
            news.append(Transform(cp[1], T(f"X:{i + 1}", 22, TEAL, font=MONO, weight=BOLD).move_to(cp[1])))
        ok = T("Merge... renumbers 1 to 4", 28, TEAL, weight=BOLD).move_to(clash)
        self.play(*news, Transform(clash, ok), run_time=0.8)
        self.play(*[Indicate(cp[1], color=TEAL) for cp in moved], run_time=0.7)


class S_clean(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Cleaning a book", SKY)
        items = [("a blank line inside a tune", "K:D", "(blank)", "delete the blank line", CORAL),
                 ("two tunes, the same X:", "X:1  X:1", "X:1  X:2", "renumber from 1", AMBER),
                 ("a tune with no K: line", "T:Slow Tide", "K:D", "add the K: line", VIOLET)]
        ys = [1.7, 0.5, -0.7]
        cols_x = (-3.7, 3.55)
        title1 = T("problem", 24, DIM, weight=BOLD).move_to([cols_x[0], 2.55, 0])
        title2 = T("fix", 24, DIM, weight=BOLD).move_to([cols_x[1], 2.55, 0])
        self.play(FadeIn(title1), FadeIn(title2), run_time=0.3)
        words = ["blank", "same", "K"]
        for (name, bad, good, fix, col), y, w in zip(items, ys, words):
            self.word(w, 1)
            a = VGroup(RoundedRectangle(width=5.6, height=0.95, corner_radius=0.14, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=3),
                       T("\u2717", 34, col, weight=BOLD)).move_to([cols_x[0], y, 0])
            a[1].move_to(a[0].get_left() + RIGHT * 0.5)
            lab = T(name, 25, INK, weight=BOLD).next_to(a[1], RIGHT, buff=0.25)
            ar = Arrow([cols_x[0] + 2.95, y, 0], [cols_x[1] - 2.3, y, 0], color=DIM, stroke_width=4, buff=0.0)
            b = VGroup(RoundedRectangle(width=4.5, height=0.95, corner_radius=0.14, fill_color=PANEL, fill_opacity=1, stroke_color=TEAL, stroke_width=3),
                       T("\u2713", 34, TEAL, weight=BOLD)).move_to([cols_x[1], y, 0])
            b[1].move_to(b[0].get_left() + RIGHT * 0.45)
            fl = T(fix, 24, TEAL, weight=BOLD).next_to(b[1], RIGHT, buff=0.2)
            self.play(FadeIn(a, shift=RIGHT * 0.2), FadeIn(lab), run_time=0.4)
            self.play(GrowArrow(ar), FadeIn(b, shift=LEFT * 0.2), FadeIn(fl), run_time=0.5)
        self.word("backup", 1)
        f1 = T("tunes.abc", 30, LIME, font=MONO, weight=BOLD)
        f2 = T("tunes.abc.bak", 30, SKY, font=MONO, weight=BOLD)
        arrow = Arrow(LEFT * 0.6, RIGHT * 0.6, color=DIM, stroke_width=4, buff=0)
        strip = VGroup(f1, arrow, f2, T("backup, before it writes", 24, DIM)).arrange(RIGHT, buff=0.35).move_to([0, -2.0, 0])
        self.play(FadeIn(strip, shift=UP * 0.25), run_time=0.6)
        self.word("checkpoint", 1)
        self.play(Indicate(strip[2], color=SKY), run_time=0.7)
