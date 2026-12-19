"""Manim scenes for module 6 (shaping a melody). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m06 import MODULE  # noqa: E402  (also installs the abcmini patch: w:/P: lines, triplet timing)
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


def hear_of(sid):
    return next(s for s in MODULE["scenes"] if s["id"] == sid)["hear"]


def repeat_sign(x, y, h, opening, col=INK):
    thick = Rectangle(width=0.1, height=h, fill_color=col, fill_opacity=1, stroke_width=0)
    thin = Line([0, -h / 2, 0], [0, h / 2, 0], stroke_width=3, color=col)
    dots = VGroup(Dot([0, 0.2, 0], radius=0.065, color=col), Dot([0, -0.2, 0], radius=0.065, color=col))
    if opening:
        thick.move_to([x, y, 0]); thin.move_to([x + 0.18, y, 0]); dots.move_to([x + 0.4, y, 0])
    else:
        thick.move_to([x, y, 0]); thin.move_to([x - 0.18, y, 0]); dots.move_to([x - 0.4, y, 0])
    return VGroup(thick, thin, dots)


def bar_box(x_left, y, w, h, col, label, notes, nsize=28, op=0.22):
    r = RoundedRectangle(width=w, height=h, corner_radius=0.12, fill_color=col, fill_opacity=op, stroke_color=col, stroke_width=4)
    r.move_to([x_left + w / 2, y, 0])
    lab = T(label, 20, DIM, weight=BOLD).move_to(r.get_top() + DOWN * 0.22)
    txt = T(notes, nsize, INK, font=MONO, weight=BOLD).move_to(r.get_center() + DOWN * 0.1)
    return VGroup(r, lab, txt)


def lyric_cells(w):
    """'Sun-rise _ high * a-bove' -> [('Sun-', 'syl'), ('rise', 'syl'), ('_', 'hold'), ...] (one cell per note)."""
    cells = []
    for tok in w.split():
        if tok == "_":
            cells.append(("_", "hold"))
        elif tok == "*":
            cells.append(("*", "skip"))
        else:
            ps = [p for p in tok.split("-")]
            for i, p in enumerate(ps):
                if p:
                    cells.append((p + ("-" if i < len(ps) - 1 else ""), "syl"))
    return cells


def lyric_mobs(sc, tn, cells, ybase, size=32, col=AMBER):
    """One label per note, under the staff at ybase. Returns a list of VGroups, aligned with the (pitched) events."""
    off = sc.offset()
    evs = [e for e in tn.events if not e["rest"]]
    out = []
    for ev, (txt, kind) in zip(evs, cells):
        x = ev["x"] + off[0]
        if kind == "syl":
            m = T(txt, size, col, weight=BOLD)
        elif kind == "hold":
            m = Line([-0.3, 0, 0], [0.3, 0, 0], stroke_width=5, color=TEAL)
        else:
            m = T("\u2605", size, CORAL)
        m.move_to([x, ybase, 0])
        if kind == "syl" and txt.endswith("-"):
            m.shift(LEFT * 0.06)
        out.append(m)
    return out


# ------------------------------------------------------------------------------------------------
class S_repeats(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Repeats and endings", LIME)
        # ---- part 1: a plain repeat
        code = T("|: C D E F | G A B c :| E F G A | c4 |]", 40, INK, font=MONO, weight=BOLD).move_to([0, 2.4, 0])
        y, h, w = 0.2, 1.5, 2.3
        x0 = -4.8
        b1 = bar_box(x0, y, w, h, SKY, "bar 1", "C D E F", nsize=32)
        b2 = bar_box(x0 + w + 0.12, y, w, h, SKY, "bar 2", "G A B c", nsize=32)
        right2 = x0 + 2 * w + 0.12
        x3 = right2 + 1.0
        b3 = bar_box(x3, y, w, h, AMBER, "bar 3", "E F G A", nsize=32)
        b4 = bar_box(x3 + w + 0.12, y, w, h, AMBER, "bar 4", "c4", nsize=32)
        open_s = repeat_sign(x0 - 0.5, y, h, True, LIME)
        close_s = repeat_sign(right2 + 0.65, y, h, False, LIME)
        xe_ = x3 + 2 * w + 0.12 + 0.2
        end_s = VGroup(Line([xe_, y - h / 2, 0], [xe_, y + h / 2, 0], stroke_width=3, color=INK),
                       Rectangle(width=0.1, height=h, fill_color=INK, fill_opacity=1, stroke_width=0).move_to([xe_ + 0.15, y, 0]))
        self.word("repeat", 1)
        self.play(FadeIn(code, shift=DOWN * 0.2), run_time=0.5)
        self.play(LaggedStart(FadeIn(b1, shift=UP * 0.2), FadeIn(b2, shift=UP * 0.2), FadeIn(b3, shift=UP * 0.2), FadeIn(b4, shift=UP * 0.2), lag_ratio=0.15),
                  FadeIn(end_s), run_time=0.9)
        self.word("opens", 1)
        self.play(FadeIn(open_s, scale=1.8), run_time=0.4)
        self.word("closes", 1)
        self.play(FadeIn(close_s, scale=1.8), run_time=0.4)
        ytop = y + h / 2 + 0.05
        arc = ArcBetweenPoints([b2[0].get_center()[0], ytop, 0], [b1[0].get_center()[0], ytop, 0], angle=1.6, color=LIME, stroke_width=6)
        arc.add_tip(tip_length=0.25)
        again = T("play again", 26, LIME, weight=BOLD).move_to([(b1[0].get_center()[0] + b2[0].get_center()[0]) / 2, ytop + 0.8, 0])
        self.word("sends", 1)
        self.play(Create(arc), FadeIn(again), run_time=0.6)
        trail = T("", 32, AMBER, weight=BOLD)
        boxes = [b1, b2, b1, b2, b3, b4]
        names = ["1", "2", "1", "2", "3", "4"]
        shown = []
        self.word("every", 1)
        for i, (bx, nm) in enumerate(zip(boxes, names)):
            shown.append(nm)
            tr = T("   ".join(shown), 38, AMBER, weight=BOLD).move_to([0, -1.2, 0])
            self.play(bx[0].animate.set_fill(AMBER, 0.85), FadeOut(trail), FadeIn(tr), run_time=0.25)
            self.play(bx[0].animate.set_fill(SKY if bx in (b1, b2) else AMBER, 0.22), run_time=0.15)
            trail = tr
        # ---- part 2: endings
        self.word("endings", 1)
        self.play(*[FadeOut(m) for m in (b1, b2, b3, b4, open_s, close_s, end_s, arc, again, trail, code)], run_time=0.5)
        code2 = T("|: G B d B | c A F2 |[1 G B d g :|[2 G A B2 |]", 38, INK, font=MONO, weight=BOLD).move_to([0, 2.4, 0])
        y1, h1 = -0.35, 1.3
        xl = -5.6
        bw = 2.1
        c1 = bar_box(xl, y1, bw, h1, SKY, "bar 1", "G B d B", nsize=30)
        c2 = bar_box(xl + bw + 0.1, y1, bw, h1, SKY, "bar 2", "c A F2", nsize=30)
        xe = xl + 2 * bw + 0.1 + 0.8
        e1 = bar_box(xe, y1 + 0.82, 2.4, 1.1, TEAL, "1st ending", "G B d g", nsize=30)
        e2 = bar_box(xe, y1 - 0.82, 2.4, 1.1, AMBER, "2nd ending", "G A B2", nsize=30)
        o2 = repeat_sign(xl - 0.5, y1, h1, True, LIME)
        cl2 = repeat_sign(xe + 2.4 + 0.6, y1 + 0.82, 1.1, False, LIME)
        xr = xl + 2 * bw + 0.1
        elbow = VGroup(Line([xr, y1, 0], [xe - 0.4, y1, 0], stroke_width=3, color=DIM),
                       Line([xe - 0.4, y1 + 0.82, 0], [xe - 0.4, y1 - 0.82, 0], stroke_width=3, color=DIM),
                       Arrow([xe - 0.4, y1 + 0.82, 0], [xe - 0.02, y1 + 0.82, 0], buff=0, stroke_width=3, color=DIM, max_tip_length_to_length_ratio=0.5),
                       Arrow([xe - 0.4, y1 - 0.82, 0], [xe - 0.02, y1 - 0.82, 0], buff=0, stroke_width=3, color=DIM, max_tip_length_to_length_ratio=0.5))
        end2 = VGroup(Line([xe + 2.4 + 0.25, y1 - 0.82 - 0.55, 0], [xe + 2.4 + 0.25, y1 - 0.82 + 0.55, 0], stroke_width=3, color=INK),
                      Rectangle(width=0.1, height=1.1, fill_color=INK, fill_opacity=1, stroke_width=0).move_to([xe + 2.4 + 0.4, y1 - 0.82, 0]))
        self.play(FadeIn(code2, shift=DOWN * 0.2), run_time=0.4)
        self.play(LaggedStart(*[FadeIn(m, shift=UP * 0.2) for m in (c1, c2, e1, e2)], lag_ratio=0.15), FadeIn(elbow), FadeIn(o2), run_time=0.8)
        self.word("bracket", 1)
        self.play(Indicate(e1, color=TEAL, scale_factor=1.06), FadeIn(cl2, scale=1.8), run_time=0.7)
        self.word("bracket", 2)
        self.play(Indicate(e2, color=AMBER, scale_factor=1.06), FadeIn(end2), run_time=0.7)
        arc2 = ArcBetweenPoints([xe + 1.2, y1 + 0.82 + 0.55 + 0.05, 0], [xl + bw / 2, y1 + h1 / 2 + 0.05, 0], angle=0.9, color=LIME, stroke_width=6)
        arc2.add_tip(tip_length=0.25)
        self.word("second", 1)
        self.play(Create(arc2), run_time=0.5)
        walk = [(c1, SKY, "1"), (c2, SKY, "2"), (e1, TEAL, "1st"), (c1, SKY, "1"), (c2, SKY, "2"), (e2, AMBER, "2nd")]
        trail = T("", 30, AMBER)
        shown = []
        self.word("skips", 1)
        for i, (bx, col, nm) in enumerate(walk):
            shown.append(nm)
            tr = T("   ".join(shown), 34, AMBER, weight=BOLD).move_to([0, -2.4, 0])
            self.play(bx[0].animate.set_fill(AMBER, 0.85), FadeOut(trail), FadeIn(tr), run_time=0.18)
            self.play(bx[0].animate.set_fill(col, 0.22), run_time=0.1)
            trail = tr


class S_parts(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Parts and bar lines", AMBER)
        pan = panel(6.7, 2.9, PANEL, AMBER).move_to([-3.2, 0.9, 0])
        lines = ["P:A", "|: C D E F | G A B c :|", "P:B", "|: c B A G | F E D C :|"]
        rows = VGroup(*[T(s, 32, AMBER if s.startswith("P:") else INK, font=MONO, weight=BOLD) for s in lines]).arrange(DOWN, aligned_edge=LEFT, buff=0.2)
        rows.move_to(pan)
        self.word("parts", 1)
        self.play(FadeIn(pan, scale=0.95), run_time=0.3)
        self.play(AddTextLetterByLetter(rows[0], time_per_char=0.05), AddTextLetterByLetter(rows[1], time_per_char=0.04), run_time=1.0)
        self.word("labels", 1)
        self.play(Indicate(rows[0], color=AMBER), run_time=0.5)
        self.play(AddTextLetterByLetter(rows[2], time_per_char=0.05), AddTextLetterByLetter(rows[3], time_per_char=0.04), run_time=1.0)
        # the form strip
        cols = [(TEAL, "A"), (TEAL, "A"), (CORAL, "B"), (CORAL, "B")]
        blocks = VGroup(*[VGroup(RoundedRectangle(width=1.25, height=1.25, corner_radius=0.15, fill_color=c, fill_opacity=0.9, stroke_width=0), T(l, 56, BG, weight=BOLD))
                          for c, l in cols])
        for b in blocks:
            b[1].move_to(b[0])
        blocks.arrange(RIGHT, buff=0.15).move_to([3.9, 1.3, 0])
        form = T("form  A A B B", 32, INK, weight=BOLD).move_to([3.9, 0.2, 0])
        self.word("form", 1)
        self.play(LaggedStart(*[FadeIn(b, scale=0.5) for b in blocks], lag_ratio=0.2), FadeIn(form), run_time=0.9)
        # bar lines
        dbl = VGroup(Line([-0.1, -0.35, 0], [-0.1, 0.35, 0], stroke_width=4, color=INK), Line([0.1, -0.35, 0], [0.1, 0.35, 0], stroke_width=4, color=INK))
        fin = VGroup(Line([-0.12, -0.35, 0], [-0.12, 0.35, 0], stroke_width=4, color=INK), Rectangle(width=0.14, height=0.7, fill_color=INK, fill_opacity=1, stroke_width=0).move_to([0.08, 0, 0]))
        d1 = VGroup(dbl.copy().scale(1.4), T("||  ends a part", 30, AMBER, weight=BOLD)).arrange(RIGHT, buff=0.4).move_to([-3.2, -1.6, 0])
        d2 = VGroup(fin.copy().scale(1.4), T("|]  ends the tune", 30, TEAL, weight=BOLD)).arrange(RIGHT, buff=0.4).move_to([3.4, -1.6, 0])
        self.word("double", 1)
        self.play(FadeIn(d1, shift=UP * 0.2), run_time=0.5)
        self.word("tune", 2)
        self.play(FadeIn(d2, shift=UP * 0.2), run_time=0.5)
        self.word("neither", 1)
        no = T("neither one repeats anything", 28, CORAL, weight=BOLD).move_to([0, -2.4, 0])
        self.play(FadeIn(no, shift=UP * 0.2), run_time=0.5)


class S_slurtie(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Tie or slur?", PINK)
        tn = abcmini.parse("X:1\nT:Tie and Slur\nM:4/4\nL:1/4\nK:C\nc-c d e | (c d e) f |]")
        code = AbcCode(tn, lines=[5], font_size=50, show_header=False).move_to([0, 2.2, 0])
        sc = Score(tn, width=11.4, sp=0.3)
        ties = sc.tie_arcs()
        sc.move_to([0, 0.5, 0])
        evs = tn.events
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.05), run_time=0.9)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.4)
        self.play(sc.reveal(0.1), run_time=0.9)
        self.word("tie", 2)
        tie_lab = VGroup(T("TIE", 38, AMBER, weight=BOLD), T("same pitch:", 26, INK), T("one longer note", 26, INK)).arrange(DOWN, buff=0.06)
        tx = (evs[0]["x"] + evs[1]["x"]) / 2 + sc.offset()[0]
        tie_lab.move_to([tx + 0.3, -1.45, 0])
        self.play(Create(ties), *[evs[i]["mob"].animate.set_color(AMBER) for i in (0, 1)], FadeIn(tie_lab, shift=UP * 0.2), run_time=0.7)
        self.word("slur", 2)
        a = sc.pos_of(evs[4], 0.65)
        b = sc.pos_of(evs[6], 0.65)
        slur = ArcBetweenPoints(a, b, angle=-1.1, stroke_width=6, color=PINK)
        sx = (evs[4]["x"] + evs[6]["x"]) / 2 + sc.offset()[0]
        slur_lab = VGroup(T("SLUR", 38, PINK, weight=BOLD), T("different pitches:", 26, INK), T("every note sounds", 26, INK)).arrange(DOWN, buff=0.06).move_to([sx + 0.3, -1.45, 0])
        self.play(Create(slur), *[evs[i]["mob"].animate.set_color(PINK) for i in (4, 5, 6)], FadeIn(slur_lab, shift=UP * 0.2), run_time=0.7)
        self.word("smoothly", 1)
        sm = T("a player connects them smoothly", 28, PINK, weight=BOLD).move_to([0, -2.55, 0])
        self.play(FadeIn(sm, shift=UP * 0.2), run_time=0.5)


class S_dynamics(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Decorations", CORAL)
        names = ["pp", "p", "mp", "mf", "f", "ff"]
        cols = [SKY, SKY, TEAL, AMBER, CORAL, CORAL]
        base = -1.2
        bars = VGroup()
        labs = VGroup()
        for i, (n, c) in enumerate(zip(names, cols)):
            h = 0.5 + i * 0.34
            r = RoundedRectangle(width=0.8, height=h, corner_radius=0.08, fill_color=c, fill_opacity=0.5 + i * 0.09, stroke_width=0)
            r.move_to([-6.3 + i * 1.05 + 0.4, base + h / 2, 0])
            bars.add(r)
            labs.add(T(f"!{n}!", 26, c, font=MONO, weight=BOLD).move_to([r.get_center()[0], base - 0.4, 0]))
        soft, loud = T("very soft", 26, SKY, weight=BOLD).move_to([-5.5, 1.4, 0]), T("very loud", 26, CORAL, weight=BOLD).move_to([-1.6, 1.4, 0])
        self.word("decoration", 1)
        deco = VGroup(T("!f!", 48, AMBER, font=MONO, weight=BOLD), T("C", 48, INK, font=MONO, weight=BOLD)).arrange(RIGHT, buff=0.05).move_to([-3.4, 2.4, 0])
        self.play(FadeIn(deco, shift=DOWN * 0.2), run_time=0.5)
        self.word("volume", 1)
        self.play(LaggedStart(*[GrowFromEdge(b, DOWN) for b in bars], lag_ratio=0.15), FadeIn(labs), run_time=1.0)
        self.play(FadeIn(soft), FadeIn(loud), run_time=0.4)
        stay = T("each one stays until the next", 28, INK, weight=BOLD).move_to([-3.4, -2.2, 0])
        self.word("stays", 1)
        self.play(FadeIn(stay, shift=UP * 0.2), run_time=0.4)
        rows = [("!crescendo(! ... !crescendo)!", "gradually louder", TEAL, 2.1), (".C", "staccato: short, detached", AMBER, 0.8),
                ("!accent!C", "stress this note", PINK, -0.5), ("!staccato!", "ignored by the player", CORAL, -1.8)]
        made = []
        for n, (code, lab, col, y) in enumerate(rows):
            c = T(code, 34, col, font=MONO, weight=BOLD)
            if n == 0:
                c.scale_to_fit_width(5.8)
            l = T(lab, 30, INK if n < 3 else CORAL)
            grp = VGroup(c, l).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
            grp.move_to([0, y, 0]).align_to([0.7, 0, 0], LEFT)
            made.append(grp)
        self.word("crescendo", 1)
        self.play(FadeIn(made[0], shift=LEFT * 0.3), run_time=0.5)
        self.word("dot", 1)
        self.play(FadeIn(made[1], shift=LEFT * 0.3), run_time=0.5)
        self.word("accent", 1)
        self.play(FadeIn(made[2], shift=LEFT * 0.3), run_time=0.5)
        self.word("never", 1)
        self.play(FadeIn(made[3], shift=LEFT * 0.3), run_time=0.4)
        self.word("ignored", 1)
        cross = Line(made[3][0].get_left() + LEFT * 0.1, made[3][0].get_right() + RIGHT * 0.1, stroke_width=6, color=CORAL)
        self.play(Create(cross), run_time=0.3)


class S_ornaments(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Ornaments", AMBER)
        pl = panel(6.4, 4.3, PANEL, TEAL).move_to([-3.55, -0.1, 0])
        dr = panel(6.4, 4.3, PANEL, CORAL).move_to([3.55, -0.1, 0])
        pt = pill("PLAYED", TEAL, 30).move_to(pl.get_top() + DOWN * 0.5)
        dt = pill("ONLY DRAWN", CORAL, 30).move_to(dr.get_top() + DOWN * 0.5)
        pitems = [("!trill!", "trill"), ("!mordent!", "mordent"), ("!turn!", "turn"), ("!roll!", "roll"), ("{e}d2", "grace note")]
        ditems = [("!fermata!  or  H", "fermata: hold the note"), ("~", "the Irish roll")]
        pr = VGroup()
        for k, (code, lab) in enumerate(pitems):
            c = T(code, 34, TEAL, font=MONO, weight=BOLD)
            l = T(lab, 28, INK)
            c.move_to([-6.4, 1.0 - k * 0.68, 0]).align_to([-6.4, 0, 0], LEFT)
            l.move_to([0, 1.0 - k * 0.68, 0]).align_to([-3.2, 0, 0], LEFT)
            pr.add(VGroup(c, l))
        dr_rows = VGroup()
        for k, (code, lab) in enumerate(ditems):
            c = T(code, 36, CORAL, font=MONO, weight=BOLD)
            l = T(lab, 30, INK)
            g = VGroup(c, l).arrange(DOWN, aligned_edge=LEFT, buff=0.12).move_to([0, 0.8 - k * 1.2, 0]).align_to([0.9, 0, 0], LEFT)
            dr_rows.add(g)
        self.word("ornaments", 1)
        self.play(FadeIn(pl, scale=0.95), FadeIn(pt), run_time=0.5)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in pr], lag_ratio=0.25), run_time=1.5)
        self.word("only", 1)
        self.play(FadeIn(dr, scale=0.95), FadeIn(dt), run_time=0.5)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in dr_rows], lag_ratio=0.4), run_time=1.0)
        self.word("keeps", 1)
        note = T("the note keeps its written length", 28, CORAL, weight=BOLD).move_to([3.55, -1.65, 0])
        self.play(FadeIn(note, shift=UP * 0.2), run_time=0.5)


class S_triplets(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Triplets: (3", TEAL)
        ux = 7.0
        xl = -6.6
        # row 1: two eighths = one beat
        y1, y2 = 1.75, 0.35
        l1 = T("two eighths = one beat", 28, DIM, weight=BOLD).move_to([xl + 2.1, y1 + 0.7, 0])
        r1 = VGroup(*[RoundedRectangle(width=ux / 2 - 0.06, height=0.85, corner_radius=0.1, fill_color=VIOLET, fill_opacity=0.9, stroke_width=0).move_to([xl + ux / 4 + i * ux / 2, y1, 0]) for i in range(2)])
        l2 = T("(3 : three notes in the same beat", 28, TEAL, weight=BOLD).move_to([xl + 2.95, y2 + 0.7, 0])
        r2 = VGroup(*[RoundedRectangle(width=ux / 3 - 0.06, height=0.85, corner_radius=0.1, fill_color=TEAL, fill_opacity=0.9, stroke_width=0).move_to([xl + ux / 6 + i * ux / 3, y2, 0]) for i in range(3)])
        for rr in (r1, r2):
            rr.add(Line([xl, rr[0].get_bottom()[1] - 0.12, 0], [xl, rr[0].get_top()[1] + 0.12, 0], stroke_width=3, color=DIM))
            rr.add(Line([xl + ux, rr[0].get_bottom()[1] - 0.12, 0], [xl + ux, rr[0].get_top()[1] + 0.12, 0], stroke_width=3, color=DIM))
        br = VGroup(Line([xl + 0.1, y2 - 0.62, 0], [xl + ux - 0.1, y2 - 0.62, 0], stroke_width=3, color=TEAL),
                    T("3", 30, TEAL, weight=BOLD).move_to([xl + ux / 2, y2 - 0.95, 0]))
        code = T("(3abc", 76, TEAL, font=MONO, weight=BOLD).move_to([5.0, 1.3, 0])
        sub = T("3 notes in the", 30, INK, weight=BOLD).move_to([5.0, 0.4, 0])
        sub2 = T("time of 2", 30, INK, weight=BOLD).move_to([5.0, -0.05, 0])
        self.word("triplet", 1)
        self.play(FadeIn(l1), LaggedStart(*[GrowFromEdge(b, LEFT) for b in r1[:2]], lag_ratio=0.2), FadeIn(r1[2:]), run_time=0.7)
        self.word("three", 1)
        self.play(FadeIn(l2), LaggedStart(*[GrowFromEdge(b, LEFT) for b in r2[:3]], lag_ratio=0.2), FadeIn(r2[3:]), FadeIn(br), run_time=0.8)
        self.word("brackets", 1)
        self.play(FadeIn(code, scale=1.3), FadeIn(sub, shift=UP * 0.2), FadeIn(sub2, shift=UP * 0.2), run_time=0.6)
        # a bar: 4 beats
        self.word("add", 1)
        chips = [("(3EFG", TEAL, "1 beat"), ("A2", VIOLET, "1 beat"), ("(3cBA", TEAL, "1 beat"), ("G2", VIOLET, "1 beat")]
        cw = 2.85
        grp = VGroup()
        for i, (tx, col, lab) in enumerate(chips):
            r = RoundedRectangle(width=cw - 0.12, height=1.15, corner_radius=0.12, fill_color=col, fill_opacity=0.9, stroke_width=0).move_to([-4.28 + i * cw, -1.45, 0])
            t1 = T(tx, 38, BG, font=MONO, weight=BOLD).move_to(r.get_center() + UP * 0.2)
            t2 = T(lab, 24, BG, weight=BOLD).move_to(r.get_center() + DOWN * 0.3)
            grp.add(VGroup(r, t1, t2))
        self.play(LaggedStart(*[FadeIn(g, shift=UP * 0.3) for g in grp], lag_ratio=0.2), run_time=1.0)
        eq = T("4 beats: the bar still adds up  \u2713", 34, AMBER, weight=BOLD).move_to([0, -2.6, 0])
        self.word("eighths", 1)
        self.play(FadeIn(eq, shift=UP * 0.2), run_time=0.5)


class S_sync(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Syncopation: off the beat", CORAL)
        u = 1.25
        x0 = -5.0
        # beat marks
        nums = VGroup(*[T(str(i + 1), 38, AMBER, weight=BOLD).move_to([x0 + u * (2 * i + 0.5), 2.25, 0]) for i in range(4)])
        for i, n in enumerate(nums):
            n.move_to([x0 + u * 2 * i + u * 0.5, 2.3, 0])
        grid = VGroup(*[Line([x0 + u * k, 1.9 if k % 2 == 0 else 1.9, 0], [x0 + u * k, -1.05 if True else 0, 0], stroke_width=2 if k % 2 else 3, color=DIM).set_opacity(0.6 if k % 2 == 0 else 0.25)
                        for k in range(9)])

        def blk(slot, n, col, txt, y, op=0.95):
            r = RoundedRectangle(width=u * n - 0.08, height=0.8, corner_radius=0.12, fill_color=col, fill_opacity=op, stroke_width=0).move_to([x0 + u * (slot + n / 2), y, 0])
            return VGroup(r, T(txt, 28, BG, font=MONO, weight=BOLD).move_to(r))
        rowA = VGroup(*[blk(s, 2, c, t, 1.3) for s, c, t in [(0, TEAL, "C2"), (2, TEAL, "E2"), (4, TEAL, "G2"), (6, TEAL, "E2")]])
        rowB = VGroup(blk(0, 1, CORAL, "C", 0.0), blk(1, 2, AMBER, "E2", 0.0), blk(3, 2, AMBER, "G2", 0.0), blk(5, 2, AMBER, "E2", 0.0), blk(7, 1, CORAL, "C", 0.0))
        la = T("on the beat", 24, TEAL, weight=BOLD).move_to([-6.1, 1.3, 0])
        lb = T("off the beat", 24, AMBER, weight=BOLD).move_to([-6.1, 0.0, 0])
        self.word("syncopation", 1)
        self.play(FadeIn(nums), Create(grid), run_time=0.6)
        self.play(FadeIn(la), LaggedStart(*[GrowFromEdge(b, LEFT) for b in rowA], lag_ratio=0.15), run_time=0.8)
        self.word("starts", 1)
        self.play(FadeIn(lb), LaggedStart(*[GrowFromEdge(b, LEFT) for b in rowB], lag_ratio=0.15), run_time=0.9)
        self.word("halfway", 1)
        ring = SurroundingRectangle(rowB[1], color=INK, buff=0.07, stroke_width=5)
        self.play(Create(ring), run_time=0.4)
        self.word("carries", 1)
        mark = Arrow([x0 + u * 2, 0.95, 0], [x0 + u * 2, 0.5, 0], buff=0, color=CORAL, stroke_width=6)
        nolab = T("beat 2: no new note", 30, CORAL, weight=BOLD).move_to([x0 + u * 2 + 1.2, -1.2, 0])
        self.play(Indicate(nums[1], color=CORAL, scale_factor=1.5), FadeIn(nolab, shift=UP * 0.2), run_time=0.6)
        self.word("ties", 1)
        tied = T("C E- E G- G E- E C", 44, AMBER, font=MONO, weight=BOLD).move_to([0.5, -2.2, 0])
        self.play(FadeIn(tied, shift=UP * 0.2), FadeOut(nolab), run_time=0.5)


class S_lyrics(VScene):
    CODE = "C D E F | G2 A2 |]"
    W = "Up and up the stair-way"
    TITLE = "Lyrics: the w: line"

    def build(self):
        self.speaker("Aria")
        self.heading(self.TITLE, SKY)
        tn = abcmini.parse(f"X:1\nT:Words\nM:4/4\nL:1/4\nK:C\n{self.CODE}\nw:{self.W}")
        c1 = T(self.CODE, 40, INK, font=MONO, weight=BOLD)
        c2 = T("w:" + self.W, 40, AMBER, font=MONO, weight=BOLD)
        code = VGroup(c1, c2).arrange(DOWN, aligned_edge=LEFT, buff=0.15).move_to([0, 2.15, 0])
        sc = Score(tn, width=11.6, sp=0.27).move_to([0, 0.35, 0])
        cells = lyric_cells(self.W)
        mobs = lyric_mobs(sc, tn, cells, -1.05, size=30)
        self.play(FadeIn(c1, shift=DOWN * 0.2), run_time=0.4)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.4)
        self.play(sc.reveal(0.1), run_time=0.8)
        self.word("add", 1)
        self.play(FadeIn(c2, shift=DOWN * 0.2), run_time=0.5)
        self.word("syllable", 1)
        evs = [e for e in tn.events if not e["rest"]]
        for i, (ev, m) in enumerate(zip(evs, mobs)):
            if i == 4:
                self.word("hyphen", 1)
            if i == 5:
                self.word("stairway", 1)
            self.play(FadeIn(m, shift=UP * 0.2), ev["mob"].animate.set_color(AMBER), run_time=0.3)
            self.play(ev["mob"].animate.set_color(INK), run_time=0.1)
        br = Brace(VGroup(mobs[4], mobs[5]), direction=DOWN, color=TEAL)
        bl = T("stair-way = 2 syllables = 2 notes", 28, TEAL, weight=BOLD).next_to(br, DOWN, buff=0.12)
        self.play(GrowFromCenter(br), FadeIn(bl, shift=UP * 0.2), run_time=0.6)


class S_lyrics2(S_lyrics):
    CODE = "C E G c | d c B2 |]"
    W = "Sun-rise _ high * a-bove"
    TITLE = "Hold a note, skip a note"

    def build(self):
        self.speaker("Leo")
        self.heading(self.TITLE, SKY)
        tn = abcmini.parse(f"X:1\nT:Held and Skipped\nM:4/4\nL:1/4\nK:C\n{self.CODE}\nw:{self.W}")
        c1 = T(self.CODE, 40, INK, font=MONO, weight=BOLD)
        c2 = T("w:" + self.W, 40, AMBER, font=MONO, weight=BOLD)
        code = VGroup(c1, c2).arrange(DOWN, aligned_edge=LEFT, buff=0.15).move_to([0, 2.15, 0])
        sc = Score(tn, width=11.6, sp=0.27).move_to([0, 0.35, 0])
        cells = lyric_cells(self.W)
        mobs = lyric_mobs(sc, tn, cells, -1.05, size=30)
        evs = [e for e in tn.events if not e["rest"]]
        self.play(FadeIn(c1), FadeIn(c2), run_time=0.4)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.4)
        self.play(sc.reveal(0.08), run_time=0.7)
        # the held syllable: stretch "rise" over G
        for i in (0, 1):
            self.play(FadeIn(mobs[i], shift=UP * 0.2), run_time=0.25)
        self.word("underscore", 1)
        hl = T("_ = hold the last syllable", 28, TEAL, weight=BOLD).move_to([-3.2, -1.95, 0])
        self.play(evs[2]["mob"].animate.set_color(TEAL), FadeIn(mobs[2]), FadeIn(hl, shift=UP * 0.2), run_time=0.5)
        self.play(evs[2]["mob"].animate.set_color(INK), run_time=0.15)
        self.play(FadeIn(mobs[3], shift=UP * 0.2), run_time=0.25)
        self.word("star", 1)
        sk = T("* = skip: this note has no word", 28, CORAL, weight=BOLD).move_to([3.0, -1.95, 0])
        self.play(FadeIn(mobs[4], scale=1.8), evs[4]["mob"].animate.set_color(CORAL), FadeIn(sk, shift=UP * 0.2), run_time=0.5)
        self.play(evs[4]["mob"].animate.set_color(INK), run_time=0.15)
        for i in (5, 6):
            self.play(FadeIn(mobs[i], shift=UP * 0.2), run_time=0.25)
        self.word("own", 1)
        sp = T("each mark is its own word, with spaces around it", 28, INK, weight=BOLD).move_to([0, -2.1, 0])
        self.play(FadeIn(sp, shift=UP * 0.2), FadeOut(hl), FadeOut(sk), run_time=0.5)


class S_verses(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Verses and W:", VIOLET)
        tn = abcmini.parse("X:1\nT:Two Verses\nM:4/4\nL:1/4\nK:C\nC D E F | G2 A2 |]\nw:Up and up the stair-way\nw:Down and down the hill-side")
        lines = [("C D E F | G2 A2 |]", INK), ("w:Up and up the stair-way", AMBER), ("w:Down and down the hill-side", TEAL),
                 ("W:Up and up the stairway, down and down the hillside.", PINK)]
        rows = VGroup(*[T(s, 32 if i < 3 else 28, c, font=MONO, weight=BOLD) for i, (s, c) in enumerate(lines)]).arrange(DOWN, aligned_edge=LEFT, buff=0.14)
        rows.scale_to_fit_width(min(rows.width, 12.6)).move_to([0, 1.9, 0])
        sc = Score(tn, width=11.6, sp=0.22).move_to([0, -0.6, 0])
        sc.shift([0, -0.85 - sc.offset()[1], 0])
        evs = [e for e in tn.events if not e["rest"]]
        v1 = lyric_mobs(sc, tn, lyric_cells("Up and up the stair-way"), -1.9, size=26, col=AMBER)
        v2 = lyric_mobs(sc, tn, lyric_cells("Down and down the hill-side"), -2.35, size=26, col=TEAL)
        self.play(FadeIn(rows[0]), Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(0.08), run_time=0.6)
        self.word("second", 1)
        self.play(FadeIn(rows[1]), LaggedStart(*[FadeIn(m, shift=UP * 0.15) for m in v1], lag_ratio=0.08), run_time=0.7)
        self.play(FadeIn(rows[2]), LaggedStart(*[FadeIn(m, shift=UP * 0.15) for m in v2], lag_ratio=0.08), run_time=0.7)
        self.word("bar", 1)
        pl = pill("|  in a w: line jumps to the next bar line", VIOLET, 24).move_to([2.0, 0.5, 0])
        self.play(FadeIn(pl, shift=LEFT * 0.3), run_time=0.5)
        self.word("capital", 1)
        self.play(FadeOut(pl), FadeIn(rows[3], shift=DOWN * 0.2), run_time=0.5)
        cap = pill("W: prints after the tune, not lined up with notes", PINK, 24).move_to([0, 0.5, 0])
        self.word("prints", 1)
        self.play(FadeIn(cap, shift=UP * 0.2), run_time=0.4)
        rect = SurroundingRectangle(rows[3], color=PINK, buff=0.08, stroke_width=4)
        self.play(Create(rect), run_time=0.4)


class S_phrase(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Phrase and cadence", LIME)
        tn = abcmini.parse("X:1\nT:One Phrase\nM:4/4\nL:1/4\nK:C\nC E G E | F A G2 | E G c G | A F C2 |]")
        sc = Score(tn, width=11.6, sp=0.3, letters=False).move_to([0, 0.9, 0])
        evs = tn.events
        off = sc.offset()
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(0.1), run_time=1.0)
        self.word("phrase", 1)
        xa0, xa1 = evs[0]["x"] + off[0] - 0.2, evs[6]["x"] + off[0] + 0.3
        xb0, xb1 = evs[7]["x"] + off[0] - 0.2, evs[13]["x"] + off[0] + 0.3
        ya = off[1] - 1.3
        b1 = Brace(Line([xa0, ya, 0], [xa1, ya, 0]), direction=DOWN, color=SKY)
        b2 = Brace(Line([xb0, ya, 0], [xb1, ya, 0]), direction=DOWN, color=AMBER)
        t1 = T("bars 1-2: ask", 32, SKY, weight=BOLD).next_to(b1, DOWN, buff=0.1)
        t2 = T("bars 3-4: answer", 32, AMBER, weight=BOLD).next_to(b2, DOWN, buff=0.1)
        sent = T("a phrase = a musical sentence", 36, INK, weight=BOLD).move_to([0, 2.4, 0])
        self.play(FadeIn(sent, shift=DOWN * 0.2), run_time=0.5)
        self.word("cadence", 1)
        last = evs[13]
        ring = Circle(radius=0.4, color=CORAL, stroke_width=6).move_to(sc.pos_of(last))
        cad = VGroup(T("cadence", 34, CORAL, weight=BOLD), T("lands on the home note, C", 28, INK)).arrange(DOWN, buff=0.06).move_to([4.2, -2.3, 0])
        self.play(Create(ring), FadeIn(cad, shift=UP * 0.2), run_time=0.6)
        self.word("ask", 1)
        self.play(GrowFromCenter(b1), FadeIn(t1), *[e["mob"].animate.set_color(SKY) for e in evs[:7]], run_time=0.6)
        self.word("answer", 1)
        self.play(GrowFromCenter(b2), FadeIn(t2), *[e["mob"].animate.set_color(AMBER) for e in evs[7:]], run_time=0.6)
        self.play(Indicate(ring, color=CORAL, scale_factor=1.4), run_time=0.6)


class S_form(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Form: the map of a tune", PINK)
        spec = [("A", TEAL, "bars 1-4", "P:A", "the tune"), ("A'", SKY, "bars 5-8", "P:A'", "A with a change"),
                ("B", CORAL, "bars 9-12", "P:B", "new music"), ("A", TEAL, "bars 13-16", "P:A", "A again")]
        w, gap = 2.7, 0.2
        x0 = -(4 * w + 3 * gap) / 2
        blocks, pcodes, nums = VGroup(), VGroup(), VGroup()
        for i, (l, c, bars, pc, desc) in enumerate(spec):
            x = x0 + i * (w + gap) + w / 2
            r = RoundedRectangle(width=w, height=1.6, corner_radius=0.15, fill_color=c, fill_opacity=0.9, stroke_width=0).move_to([x, 0.9, 0])
            t = T(l, 72, BG, weight=BOLD).move_to(r)
            blocks.add(VGroup(r, t))
            pcodes.add(T(pc, 34, c, font=MONO, weight=BOLD).move_to([x, -0.25, 0]))
            nums.add(T(bars, 26, DIM).move_to([x, -0.75, 0]))
        self.word("map", 1)
        self.play(LaggedStart(*[FadeIn(b, scale=0.6) for b in blocks], lag_ratio=0.2), run_time=1.0)
        self.word("names", 1)
        self.play(FadeIn(pcodes, shift=UP * 0.2), FadeIn(nums), run_time=0.5)
        self.word("prime", 1)
        self.play(Indicate(blocks[1], color=AMBER, scale_factor=1.08), run_time=0.6)
        tags = [(3, "REPETITION", TEAL, "the same again"), (1, "VARIATION", AMBER, "same, with a change"), (2, "CONTRAST", CORAL, "new music")]
        for idx, name, col, sub in tags:
            self.word(name.lower(), 1)
            x = blocks[idx].get_center()[0]
            p = pill(name, col, 26).move_to([x, 2.25, 0])
            s = T(sub, 24, INK).move_to([x, -1.3, 0])
            self.play(FadeIn(p, shift=DOWN * 0.2), FadeIn(s, shift=UP * 0.1), run_time=0.5)
        home = T("the last note of the tune: the home note, C", 32, AMBER, weight=BOLD).move_to([0, -2.2, 0])
        self.play(FadeIn(home, shift=UP * 0.2), run_time=0.5)


class S_checkpoint(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Checkpoint", AMBER)

        def card(x, title, pts, col, items):
            pan = panel(6.2, 4.0, PANEL, col).move_to([x, 0.3, 0])
            t = T(title, 36, INK, weight=BOLD).move_to(pan.get_top() + DOWN * 0.55)
            p = pill(pts, col, 24).move_to(pan.get_top() + DOWN * 1.15)
            rows = VGroup(*[VGroup(Circle(radius=0.17, color=col, stroke_width=4), T(s, 28, INK)).arrange(RIGHT, buff=0.25) for s in items])
            rows.arrange(DOWN, aligned_edge=LEFT, buff=0.22).next_to(p, DOWN, buff=0.35).align_to(pan, LEFT).shift(RIGHT * 0.5)
            return VGroup(pan, t, p), rows
        c1, r1 = card(-3.5, "1. Repair a tune", "4 points", TEAL, ["mistake 1", "mistake 2", "mistake 3", "mistake 4"])
        c2, r2 = card(3.5, "2. Write eight bars", "6 points", CORAL, ["a repeat  |: ... :|", "a decoration", "a tie", "chord symbols"])
        self.word("repair", 1)
        self.play(FadeIn(c1, scale=0.95), run_time=0.5)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in r1], lag_ratio=0.25), run_time=1.0)
        self.word("write", 1)
        self.play(FadeIn(c2, scale=0.95), run_time=0.5)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in r2], lag_ratio=0.25), run_time=1.0)
        self.word("seventy", 1)
        pp = pill("70% to pass: both steps  \u00B7  you can retry", AMBER, 28).move_to([0, -2.3, 0])
        self.play(FadeIn(pp, shift=UP * 0.3), run_time=0.5)
        self.play(Indicate(pp, scale_factor=1.06), run_time=0.7)


# ------------------------------------------------------------------------------------------------
class S_hear_trip(VScene):
    """Steady or rolling: the code lights up with the audio while the beat shows two or three notes per beat."""
    def build(self):
        h = hear_of("hear_trip")
        parts = abcmini.hear_parts(h)
        lead = abcmini.HEAR_LEAD
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        self.heading("Steady or rolling?", TEAL)
        kb = Keyboard(64, 81, width=9.5, height=1.3).move_to([0, -2.0, 0])
        cur = None
        for n, p in enumerate(parts):
            tn = p["tune"]
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            sub = 2 if n == 0 else 3
            code = AbcCode(tn, lines=[6], font_size=36, show_header=False).move_to([0, 1.45, 0])
            if code.width > 10.8:
                code.scale_to_fit_width(10.8)
            lab = T(p["label"], 34, TEAL if n else VIOLET, weight=BOLD).move_to([0, 2.35, 0])
            col = TEAL if n else VIOLET
            beats = VGroup()
            dots_all = []
            for b in range(4):
                g = VGroup(*[Circle(radius=0.17 if sub == 3 else 0.2, color=col, stroke_width=4, fill_color=col, fill_opacity=0.15) for _ in range(sub)]).arrange(RIGHT, buff=0.12)
                num = T(str(b + 1), 26, DIM, weight=BOLD).next_to(g, UP, buff=0.12)
                beats.add(VGroup(g, num))
                dots_all.append(g)
            beats.arrange(RIGHT, buff=0.9).move_to([0, 0.05, 0])
            grp = VGroup(code, lab, beats)
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), FadeIn(kb, shift=UP * 0.2), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), run_time=0.45)
            cur = grp
            follow(self, tn, t_start, score=None, code=code, keyboard=kb)
            beat = 60.0 / tn.bpm
            total = tn.total_s

            def pulse(m, dt, t0=t_start, beat=beat, sub=sub, dots=dots_all, col=col, total=total):
                t = self.time - t0
                for bi, g in enumerate(dots):
                    for si, d in enumerate(g):
                        if 0 <= t < total:
                            ph = t / beat
                            idx = int(ph) % 4
                            f = ph * sub - int(ph * sub)
                            cur_sub = int((ph - int(ph)) * sub)
                            on = (bi == idx and si == cur_sub)
                            d.set_fill(col, (0.35 + 0.6 * (1 - f)) if on else (0.55 if (bi == idx) else 0.12))
                        else:
                            d.set_fill(col, 0.12)
            drv = Mobject()
            drv.add_updater(pulse)
            self.add(drv)
        self.at_end(0.0)


class S_hear_lyrics(VScene):
    """Karaoke: the staff, the code and the words light up together."""
    def build(self):
        h = hear_of("hear_lyrics")
        parts = abcmini.hear_parts(h)
        lead = abcmini.HEAR_LEAD
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        self.heading("Sing along", SKY)
        cur = None
        for n, p in enumerate(parts):
            tn = p["tune"]
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            wline = [ln for ln in tn.lines if ln.startswith("w:")][0][2:]
            sc = Score(tn, width=11.6, sp=0.27).move_to([0, 0.75, 0])
            cells = lyric_cells(wline)
            mobs = lyric_mobs(sc, tn, cells, -0.75, size=30)
            c1 = T([ln for ln in tn.lines if ln.strip() and not re.match(r"^[A-Za-z]:", ln.strip())][0], 38, INK, font=MONO, weight=BOLD)
            c2 = T("w:" + wline, 38, AMBER, font=MONO, weight=BOLD)
            code = VGroup(c1, c2).arrange(DOWN, aligned_edge=LEFT, buff=0.14).move_to([0, -1.85, 0])
            lab = T(p["label"], 32, SKY, weight=BOLD).move_to([0, 2.35, 0])
            grp = VGroup(sc, lab, code, *mobs)
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), run_time=0.45)
            cur = grp
            def hook(now, done, mobs=mobs):
                for i, m in enumerate(mobs):
                    m.set_color(AMBER if i in now else (SKY if i in done else INK))
            follow(self, tn, t_start, score=sc, code=None, keyboard=None, hook=hook)
        self.at_end(0.0)


def _hear_frame(scene, title, col):
    tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
    tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(scene.time * 6) ** 2))
    scene.add(tag)
    scene.heading(title, col)


def _repeat_marks(sc, tn, marks):
    """Draw |: at the start, :| at bar line `close`, and the numbered ending brackets onto the staff (local coordinates)."""
    sp = sc.sp
    xs, ts, te, usable, pad = sc.sys_geo[0]
    bars = tn.bars

    def bx(b):
        if b >= len(bars) - 1:
            return sc.width - 0.2 * sp
        return sc.x_of(float(bars[b]), 0) - pad * 0.55

    x_open = xs - 0.32
    for m in (repeat_sign(x_open, 0, 4 * sp, True, AMBER), repeat_sign(bx(marks["close"]) + 0.14, 0, 4 * sp, False, AMBER)):
        sc.add(m)
    ytop = 3.4 * sp
    for a, b, num in marks.get("endings", []):
        xa = bx(a) + 0.05 if a else x_open
        xb = bx(b) - 0.05
        ln = VGroup(Line([xa, ytop - 0.45, 0], [xa, ytop, 0], stroke_width=3, color=AMBER), Line([xa, ytop, 0], [xb, ytop, 0], stroke_width=3, color=AMBER))
        if num == "1":
            ln.add(Line([xb, ytop, 0], [xb, ytop - 0.45, 0], stroke_width=3, color=AMBER))
        sc.add(ln, T(num + ".", 24, AMBER, weight=BOLD).move_to([xa + 0.25, ytop - 0.27, 0]))


class S_hear_repeats(VScene):
    """The notation as written (|: :| and endings) while the player jumps back: the lit notes go round again."""
    def build(self):
        from types import SimpleNamespace
        h = hear_of("hear_repeats")
        parts = abcmini.hear_parts(h)
        lead = abcmini.HEAR_LEAD
        _hear_frame(self, "What the player plays", LIME)
        kb = Keyboard(55, 84, width=9.5, height=1.3).move_to([0, -2.1, 0])
        cur = None
        for n, p in enumerate(parts):
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            tn = abcmini.parse(p["show"])
            sc = Score(tn, width=11.0, sp=0.26)
            _repeat_marks(sc, tn, p["marks"])
            sc.move_to([0, 0.95, 0])
            code = AbcCode(tn, lines=[6], font_size=44, show_header=False).move_to([0, -0.7, 0])
            if code.width > 10.5:
                code.scale_to_fit_width(10.5)
            # the play schedule: the written bars, visited in the order the player takes them
            inst, t = [], 0.0
            seg_t = []
            for a, b in p["plan"]:
                seg_t.append(t)
                evs = [e for e in tn.events if a <= e["bar"] < b]
                t0 = evs[0]["start_s"]
                for e in evs:
                    inst.append({**e, "start_s": t + e["start_s"] - t0})
                t += evs[-1]["start_s"] + evs[-1]["dur_s"] - t0
            proxy = SimpleNamespace(events=inst, bpm=tn.bpm, total_s=t)
            segs = VGroup(*[pill(s_, LIME if i == 0 else (AMBER if i == 1 else SKY), 28) for i, s_ in enumerate(p["segs"])])
            for g in segs:
                g.move_to([0, 2.3, 0]).set_opacity(0)
            grp = VGroup(sc, code)
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), FadeIn(kb, shift=UP * 0.2), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), run_time=0.45)
            self.add(segs)
            cur = VGroup(grp, segs)

            def seg_tick(m, dt, t0=t_start, seg_t=seg_t, segs=segs, total=t):
                tt = self.time - t0
                k = max([i for i, x in enumerate(seg_t) if tt >= x - 1e-6] or [0])
                for i, g in enumerate(segs):
                    g.set_opacity(1 if (i == k and -0.3 <= tt <= total + 0.3) else 0)
            drv = Mobject()
            drv.add_updater(seg_tick)
            self.add(drv)
            follow(self, proxy, t_start, score=sc, code=code, keyboard=kb, playhead=False)
        self.at_end(0.0)


class S_hear_slur(VScene):
    """A tie (two c's join into one long note) and a slur (three different notes, played smoothly) drawn on the staff."""
    def build(self):
        h = hear_of("hear_slur")
        p = abcmini.hear_parts(h)[0]
        tn = p["tune"]
        lead = abcmini.HEAR_LEAD
        _hear_frame(self, "One long c, then a smooth slur", PINK)
        sc = Score(tn, width=10.5, sp=0.3)
        evs = sc.events
        sc.tie_arcs()
        i0, i1 = h["slur"]
        x0, x1 = evs[i0]["x"], evs[i1]["x"]
        top = max(evs[i]["y"] for i in range(i0, i1 + 1)) + 0.95 * sc.sp * 2.2
        slur = ArcBetweenPoints([x0, top - 0.25, 0], [x1, top - 0.25, 0], angle=-1.0, stroke_width=4, color=PINK)
        slur_lab = T("slur", 28, PINK, weight=BOLD).move_to([(x0 + x1) / 2, top + 0.45, 0])
        t0_, t1_ = h["tie"]
        tie_lab = T("tie", 28, AMBER, weight=BOLD).move_to([(evs[t0_]["x"] + evs[t1_]["x"]) / 2, evs[t0_]["y"] + 1.05, 0])
        sc.add(slur, slur_lab, tie_lab)
        sc.move_to([0, 1.0, 0])
        code = AbcCode(tn, lines=[6], font_size=44, show_header=False).move_to([0, -0.7, 0])
        kb = Keyboard(60, 77, width=9.0, height=1.3).move_to([0, -2.2, 0])
        self.play(FadeIn(sc, shift=UP * 0.2), FadeIn(code, shift=UP * 0.2), FadeIn(kb, shift=UP * 0.2), run_time=0.45)
        follow(self, tn, lead, score=sc, code=code, keyboard=kb)
        self.at_end(0.0)
