"""Manim scenes for module 4 (accidentals, keys and scales). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m04 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)

SHARP, FLAT = "\u266F", "\u266D"


def sym(text, size=34, color=INK):
    """Text that may contain sharp / flat glyphs."""
    return T(text, size, color, font=SYMBOLS, weight=BOLD)


def hop_arrow(kb, a, b, color):
    p1 = kb.keys[a].get_top() + UP * 0.2
    p2 = kb.keys[b].get_top() + UP * 0.2
    return CurvedArrow(p1, p2, angle=-PI / 2, color=color, stroke_width=6)


class S_accid(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Sharps, flats, naturals", CORAL)
        kb = Keyboard(60, 72, width=10.0, height=2.0, labels=True).move_to([0, -1.0, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)
        intro = pill("ACCIDENTAL = ONE SEMITONE", AMBER, 28).move_to([0, 1.7, 0])
        self.play(FadeIn(intro, scale=1.3), run_time=0.4)
        cur = {"m": None}

        def hop(a, b, tok, txt, col, word):
            self.word(word, 1)
            kb.light([])
            tk = T(tok, 72, col, font=MONO, weight=BOLD).move_to([0, 2.2, 0])
            ds = T(txt, 30, col, weight=BOLD).move_to([0, 1.35, 0])
            ar = hop_arrow(kb, a, b, col)
            outs = [FadeOut(m) for m in cur["m"]] if cur["m"] else []
            self.play(*outs, FadeIn(tk, scale=1.4), FadeIn(ds, shift=UP * 0.2), run_time=0.4)
            self.play(kb.keys[a].animate.set_fill(SKY, 1), run_time=0.3)
            self.play(Create(ar), kb.keys[b].animate.set_fill(col, 1), run_time=0.5)
            cur["m"] = [tk, ds, ar]

        self.word("sharp", 1)
        self.play(FadeOut(intro), run_time=0.2)
        hop(65, 66, "^F", "sharp: up one semitone", AMBER, "sharp")
        hop(71, 70, "_B", "flat: down one semitone", TEAL, "flat")
        hop(66, 65, "=F", "natural: cancels the sign", CORAL, "natural")


class S_lasts(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("How long a sign lasts", AMBER)
        tn = abcmini.parse("X:1\nT:How long it lasts\nM:4/4\nL:1/4\nQ:1/4=88\nK:C\nE ^F F G | F4 |]")
        code = AbcCode(tn, lines=[6], font_size=48).move_to([0, 2.15, 0])
        sc = Score(tn, width=9.5, sp=0.22).move_to([0, 0.35, 0])
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.04), run_time=0.8)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.0)
        off = sc.offset()
        ys = sc.staves.get_bottom()[1] - 0.5
        evs = tn.events

        def tag(i, txt, col, up=False):
            x = sc.pos_of(evs[i])[0]
            y = sc.staves.get_top()[1] + 0.5 if up else ys
            return T(txt, 26, col, weight=BOLD).move_to([x, y, 0])

        self.word("end", 1)
        l1 = tag(1, "sharp", AMBER, up=True)
        self.play(evs[1]["mob"].animate.set_color(AMBER), FadeIn(l1, shift=UP * 0.2), run_time=0.5)
        self.word("second", 1)
        l2 = tag(2, "still sharp", CORAL)
        self.play(evs[2]["mob"].animate.set_color(CORAL), FadeIn(l2, shift=UP * 0.2), Indicate(evs[2]["mob"], color=CORAL), run_time=0.7)
        self.word("line", 1)
        l3 = tag(4, "plain again", TEAL)
        self.play(evs[4]["mob"].animate.set_color(TEAL), FadeIn(l3, shift=UP * 0.2), run_time=0.5)
        self.word("write", 1)
        cap = VGroup(T("new bar: write the sign again", 30, INK, weight=BOLD), T("^F", 40, AMBER, font=MONO, weight=BOLD)).arrange(RIGHT, buff=0.35).move_to([0, -2.1, 0])
        self.play(FadeIn(cap, shift=UP * 0.2), run_time=0.5)


class S_enh(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Enharmonic notes", SKY)
        kb = Keyboard(60, 72, width=10.0, height=2.0, labels=True).move_to([0, -1.0, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.6)
        key = kb.keys[61]
        self.word("sharp", 1)
        a = VGroup(sym("C" + SHARP, 60, CORAL), T("^C", 34, CORAL, font=MONO, weight=BOLD)).arrange(DOWN, buff=0.1).move_to([-5.2, 1.7, 0])
        ar1 = Arrow(a.get_bottom() + DOWN * 0.05, key.get_top() + UP * 0.1 + LEFT * 0.12, color=CORAL, stroke_width=6, buff=0.05)
        self.play(FadeIn(a, shift=DOWN * 0.3), GrowArrow(ar1), key.animate.set_fill(CORAL, 1), run_time=0.6)
        self.word("flat", 1)
        b = VGroup(sym("D" + FLAT, 60, TEAL), T("_D", 34, TEAL, font=MONO, weight=BOLD)).arrange(DOWN, buff=0.1).move_to([-2.3, 1.7, 0])
        ar2 = Arrow(b.get_bottom() + DOWN * 0.05, key.get_top() + UP * 0.1 + RIGHT * 0.12, color=TEAL, stroke_width=6, buff=0.05)
        self.play(FadeIn(b, shift=DOWN * 0.3), GrowArrow(ar2), key.animate.set_fill(AMBER, 1), run_time=0.6)
        self.word("enharmonic", 1)
        tag = pill("ENHARMONIC: same sound, two names", AMBER, 28).move_to([0, -2.35, 0])
        self.play(FadeIn(tag, scale=1.3), Indicate(key, color=AMBER), run_time=0.7)


class S_major(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("The major scale", TEAL)
        self.word("scale", 1)
        cmaj = [60, 62, 64, 65, 67, 69, 71, 72]
        gmaj = [67, 69, 71, 72, 74, 76, 78, 79]

        def make_kb(lo, hi):
            return Keyboard(lo, hi, width=10.0, height=2.0, labels=True).move_to([0, -0.8, 0])

        def step(kb, notes, i, extra):
            a, b = notes[i], notes[i + 1]
            whole = b - a == 2
            col = TEAL if whole else CORAL
            p1 = kb.keys[a].get_top() + UP * 0.08
            p2 = kb.keys[b].get_top() + UP * 0.08
            arc = ArcBetweenPoints(p1, p2, angle=-PI / 2.2, color=col, stroke_width=5)
            mid = (p1 + p2) / 2 + UP * 0.62
            dot = VGroup(Circle(radius=0.27, fill_color=col, fill_opacity=1, stroke_width=0), T("W" if whole else "H", 30, BG, weight=BOLD)).move_to(mid)
            extra.add(arc, dot)
            self.play(kb.keys[b].animate.set_fill(SKY if b % 12 != notes[0] % 12 else AMBER, 1), Create(arc), FadeIn(dot, scale=1.6), run_time=0.45)

        kb = make_kb(60, 72)
        lab = pill("C major", AMBER, 30).move_to([0, 2.45, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), FadeIn(lab, scale=1.2), run_time=0.6)
        extra = VGroup()
        kb.keys[60].set_fill(AMBER, 1)
        self.word("pattern", 1)
        for i in range(7):
            step(kb, cmaj, i, extra)
        self.word("white", 1)
        wp = pill("only white keys: no accidentals", TEAL, 28).move_to([0, 1.7, 0])
        self.play(FadeIn(wp, shift=DOWN * 0.2), run_time=0.5)
        leg = T("W = whole step      H = half step", 26, DIM).move_to([0, -2.4, 0])
        self.play(FadeIn(leg), run_time=0.4)
        self.word("start", 1)
        self.play(FadeOut(kb), FadeOut(extra), FadeOut(wp), FadeOut(lab), run_time=0.4)
        kb = make_kb(67, 79)
        lab = pill("G major", AMBER, 30).move_to([0, 2.45, 0])
        extra = VGroup()
        kb.keys[67].set_fill(AMBER, 1)
        self.play(FadeIn(kb, shift=UP * 0.3), FadeIn(lab, scale=1.2), run_time=0.5)
        for i in range(5):
            step(kb, gmaj, i, extra)
        self.word("seventh", 1)
        step(kb, gmaj, 5, extra)
        kb.keys[78].set_fill(CORAL, 1)
        fs = sym("F" + SHARP, 44, CORAL).move_to([kb.keys[78].get_center()[0], 1.95, 0])
        self.play(FadeIn(fs, shift=DOWN * 0.3, scale=1.4), run_time=0.4)
        step(kb, gmaj, 6, extra)
        note = T("the key line will add this sharp for us", 26, INK, weight=BOLD).move_to([0, -2.3, 0])
        self.play(FadeOut(leg), FadeIn(note, shift=UP * 0.2), run_time=0.4)


class S_keysig(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Key signatures and K:", VIOLET)
        tn = abcmini.parse("X:1\nT:D major\nM:4/4\nL:1/4\nQ:1/4=112\nK:D\nD E F G | A B c d |]")
        code = AbcCode(tn, lines=[5, 6], font_size=44).move_to([0, 2.0, 0])
        sc = Score(tn, width=10.0, sp=0.22).move_to([0, -0.3, 0])
        evs = tn.events
        self.word("signature", 1)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.word("plain", 1)
        self.play(FadeIn(code.rows[1], shift=RIGHT * 0.3), sc.reveal(), run_time=1.0)
        self.word("key", 2)
        self.play(FadeIn(code.rows[0], shift=RIGHT * 0.3), run_time=0.4)
        self.word("tonic", 1)
        tl = T("tonic: D", 28, AMBER, weight=BOLD).move_to([sc.pos_of(evs[0])[0], sc.staves.get_bottom()[1] - 0.45, 0])
        self.play(evs[0]["mob"].animate.set_color(AMBER), FadeIn(tl, shift=UP * 0.2), run_time=0.5)
        self.word("two", 1)
        self.play(Indicate(sc.hdr, color=AMBER, scale_factor=1.08), code.rows[0].animate.set_color(AMBER), run_time=0.8)
        self.word("sharp", 1)
        ys = sc.staves.get_bottom()[1] - 0.45
        f = sym("F" + SHARP, 30, CORAL).move_to([sc.pos_of(evs[2])[0], ys, 0])
        self.play(evs[2]["mob"].animate.set_color(CORAL), FadeIn(f, shift=UP * 0.2), run_time=0.5)
        self.word("sharp", 2)
        c = sym("C" + SHARP, 30, CORAL).move_to([sc.pos_of(evs[6])[0], ys, 0])
        self.play(evs[6]["mob"].animate.set_color(CORAL), FadeIn(c, shift=UP * 0.2), run_time=0.5)


class S_keys(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("The sharp and flat keys", AMBER)

        def card(key, signs, col, x, y):
            box = RoundedRectangle(width=2.8, height=1.3, corner_radius=0.18, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            k = T(key, 38, col, font=MONO, weight=BOLD).move_to(box.get_top() + DOWN * 0.38)
            s = sym(signs, 28, INK).move_to(box.get_bottom() + UP * 0.38)
            return VGroup(box, k, s).move_to([x, y, 0])

        xs = [-4.5, -1.5, 1.5, 4.5]
        sharp_keys = [("K:G", "F" + SHARP), ("K:D", "F" + SHARP + " C" + SHARP), ("K:A", "F" + SHARP + " C" + SHARP + " G" + SHARP),
                      ("K:E", "F" + SHARP + " C" + SHARP + " G" + SHARP + " D" + SHARP)]
        flat_keys = [("K:F", "B" + FLAT), ("K:Bb", "B" + FLAT + " E" + FLAT), ("K:Eb", "B" + FLAT + " E" + FLAT + " A" + FLAT),
                     ("K:Ab", "B" + FLAT + " E" + FLAT + " A" + FLAT + " D" + FLAT)]
        sl = pill("SHARP KEYS: F  C  G  D", AMBER, 26).move_to([0, 2.5, 0])
        sharps = VGroup(*[card(k, s, AMBER, x, 1.45) for (k, s), x in zip(sharp_keys, xs)])
        self.word("sharp", 1)
        self.play(FadeIn(sl, scale=1.2), run_time=0.3)
        self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.3, scale=0.8) for c in sharps], lag_ratio=0.5), run_time=1.8)
        fl = pill("FLAT KEYS: B  E  A  D", TEAL, 26).move_to([0, 0.3, 0])
        flats = VGroup(*[card(k, s, TEAL, x, -0.75) for (k, s), x in zip(flat_keys, xs)])
        self.word("flat", 1)
        self.play(FadeIn(fl, scale=1.2), run_time=0.3)
        self.play(LaggedStart(*[FadeIn(c, shift=UP * 0.3, scale=0.8) for c in flats], lag_ratio=0.5), run_time=1.8)
        self.word("small", 1)
        note = VGroup(T("in a key name,  b = flat", 28, INK, weight=BOLD), T("K:Bb", 32, TEAL, font=MONO, weight=BOLD), T("= B flat", 28, INK, weight=BOLD)).arrange(RIGHT, buff=0.3).move_to([0, -2.25, 0])
        self.play(FadeIn(note, shift=UP * 0.2), Indicate(flats[1], color=TEAL), run_time=0.7)


class S_minor(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Major and minor", VIOLET)
        maj = "WWHWWWH"
        mnr = "WHWWHWW"

        def strip(pat, y, col, name):
            g = VGroup()
            x = -3.4
            for ch in pat:
                w = 1.1 if ch == "W" else 0.6
                r = RoundedRectangle(width=w, height=0.62, corner_radius=0.1, fill_color=col if ch == "W" else CORAL, fill_opacity=0.95, stroke_width=0)
                r.move_to([x + w / 2, y, 0])
                g.add(VGroup(r, T(ch, 28, BG, weight=BOLD).move_to(r)))
                x += w + 0.08
            nm = T(name, 28, col, weight=BOLD).move_to([-5.3, y, 0])
            return VGroup(nm, g), g

        s1, g1 = strip(maj, 2.2, TEAL, "MAJOR")
        s2, g2 = strip(mnr, 1.2, VIOLET, "MINOR")
        self.word("bright", 1)
        self.play(FadeIn(s1[0]), LaggedStart(*[GrowFromEdge(b, LEFT) for b in g1], lag_ratio=0.12), run_time=1.0)
        self.word("darker", 1)
        self.play(FadeIn(s2[0]), LaggedStart(*[GrowFromEdge(b, LEFT) for b in g2], lag_ratio=0.12), run_time=1.0)
        self.word("white", 1)
        kb = Keyboard(57, 69, width=9.0, height=1.7, labels=True).move_to([0, -0.8, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.5)
        for m in (57, 59, 60, 62, 64, 65, 67, 69):
            kb.keys[m].set_fill(AMBER if m in (57, 69) else VIOLET, 1)
        self.play(Indicate(kb, color=VIOLET, scale_factor=1.02), run_time=0.6)
        self.word("abc", 1)
        code = T("K:Am", 52, VIOLET, font=MONO, weight=BOLD)
        tag = T("A minor: the same notes as C major", 28, INK, weight=BOLD)
        row = VGroup(code, tag).arrange(RIGHT, buff=0.5).move_to([0, -2.4, 0])
        self.play(FadeIn(row, shift=UP * 0.2), run_time=0.5)


class S_harm(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Harmonic minor", CORAL)
        tn = abcmini.parse("X:1\nT:Harmonic\nM:4/4\nL:1/4\nQ:1/4=108\nK:Am\nA B c d | e f ^g a |]")
        code = AbcCode(tn, lines=[6], font_size=46).move_to([0, 2.1, 0])
        sc = Score(tn, width=10.0, sp=0.22).move_to([0, 0.4, 0])
        evs = tn.events
        self.play(AddTextLetterByLetter(code.rows, time_per_char=0.04), run_time=0.8)
        self.play(Create(sc.staves), FadeIn(sc.hdr), run_time=0.5)
        self.play(sc.reveal(), run_time=1.0)
        self.word("seventh", 1)
        self.play(evs[6]["mob"].animate.set_color(CORAL), Indicate(evs[6]["mob"], color=CORAL), run_time=0.7)
        self.word("caret", 1)
        ring = SurroundingRectangle(VGroup(*code.mobs_for(evs[6])), color=CORAL, buff=0.06, stroke_width=4)
        self.play(Create(ring), run_time=0.4)
        l1 = VGroup(T("natural minor:", 28, DIM, weight=BOLD), T("G", 32, DIM, weight=BOLD), T("to A = whole step", 28, DIM)).arrange(RIGHT, buff=0.2)
        l2 = VGroup(T("harmonic minor:", 28, CORAL, weight=BOLD), sym("G" + SHARP, 32, CORAL), T("to A = half step", 28, CORAL)).arrange(RIGHT, buff=0.2)
        VGroup(l1, l2).arrange(DOWN, buff=0.3).move_to([0, -1.55, 0])
        self.play(FadeIn(l1, shift=UP * 0.2), run_time=0.4)
        self.play(FadeIn(l2, shift=UP * 0.2), run_time=0.4)


class S_relative(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Relative minor", SKY)

        def row(notes, y, col):
            g = VGroup()
            for i, n in enumerate(notes):
                c = Circle(radius=0.4, color=col, fill_color=col, fill_opacity=0.2, stroke_width=5)
                t = sym(n, 32, INK).move_to(c)
                num = T(str(i + 1), 24, DIM).next_to(c, DOWN, buff=0.12)
                g.add(VGroup(c, t, num).move_to([-4.5 + 1.5 * i, y, 0]))
            return g

        def phase(title, notes, col, hi, res, sub, kw, kw2):
            lab = pill(title, col, 30).move_to([0, 2.5, 0])
            r = row(notes, 1.15, col)
            self.play(FadeIn(lab, scale=1.2), LaggedStart(*[FadeIn(c, shift=UP * 0.3, scale=0.7) for c in r], lag_ratio=0.1), run_time=1.0)
            self.word(kw, 1)
            for i in range(6):
                self.play(r[i][0].animate.set_fill(col, 0.9), r[i][1].animate.set_color(BG), run_time=0.22)
            self.play(r[hi][0].animate.set_fill(AMBER, 1).set_stroke(AMBER), run_time=0.3)
            self.play(Indicate(r[hi], color=AMBER, scale_factor=1.25), run_time=0.6)
            self.word(kw2[0], kw2[1])
            ar = Arrow(r[hi].get_bottom() + DOWN * 0.45, [r[hi].get_x(), -0.55, 0], color=AMBER, stroke_width=6, buff=0.05)
            rt = T(res, 56, AMBER, weight=BOLD).move_to([0, -1.1, 0])
            st = T(sub, 30, INK, weight=BOLD).move_to([0, -1.95, 0])
            self.play(GrowArrow(ar), FadeIn(rt, scale=1.3), run_time=0.6)
            self.play(FadeIn(st, shift=UP * 0.2), run_time=0.4)
            return VGroup(lab, r, ar, rt, st)

        p1 = phase("C major", ["C", "D", "E", "F", "G", "A", "B"], TEAL, 5, "A minor", "K:C and K:Am share one key signature", "sixth", ("relative", 1))
        self.word("notes", 1)
        self.play(FadeOut(p1), run_time=0.4)
        phase("G major", ["G", "A", "B", "C", "D", "E", "F" + SHARP], CORAL, 5, "E minor", "one sharp, F" + SHARP + ", for both", "sixth", ("minor", 1))


class S_modes(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Modes: a taste", VIOLET)
        intro = pill("same notes as a major scale, a different home note", AMBER, 26).move_to([0, 2.5, 0])
        self.play(FadeIn(intro, scale=1.2), run_time=0.5)

        def panel_row(name, code, desc, col, y, notes, hi, hilab):
            box = RoundedRectangle(width=12.4, height=1.55, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4).move_to([0, y, 0])
            nm = T(name, 36, col, weight=BOLD)
            cd = T(code, 30, INK, font=MONO, weight=BOLD)
            ds = T(desc, 22, DIM)
            left = VGroup(nm, cd, ds).arrange(DOWN, aligned_edge=LEFT, buff=0.08).move_to(box.get_left() + RIGHT * 0.35 + RIGHT * 1.4, aligned_edge=LEFT)
            left.align_to(box, LEFT).shift(RIGHT * 0.35)
            cs = VGroup()
            for i, n in enumerate(notes):
                c = Circle(radius=0.27, color=col, fill_color=col, fill_opacity=0.9 if i == hi else 0.15, stroke_width=4)
                t = T(n, 26, BG if i == hi else INK, weight=BOLD).move_to(c)
                cs.add(VGroup(c, t).move_to([0.2 + 0.78 * i, y + 0.12, 0]))
            hl = T(hilab, 20, col, weight=BOLD).move_to([cs[hi].get_x(), y - 0.52, 0])
            return VGroup(box, left, cs, hl), cd

        d, dcode = panel_row("Dorian", "K:Ddor", "minor, raised 6th", VIOLET, 0.95, list("DEFGABCD"), 5, "raised 6th")
        m, mcode = panel_row("Mixolydian", "K:Gmix", "major, flat 7th", TEAL, -0.95, list("GABCDEFG"), 6, "flat 7th")
        self.word("dorian", 1)
        self.play(FadeIn(d, shift=LEFT * 0.4), run_time=0.7)
        self.word("mixolydian", 1)
        self.play(FadeIn(m, shift=LEFT * 0.4), run_time=0.7)
        self.word("abc", 1)
        self.play(Indicate(dcode, color=AMBER, scale_factor=1.25), Indicate(mcode, color=AMBER, scale_factor=1.25), run_time=1.0)


class S_penta(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Pentatonic scale", AMBER)
        kb = Keyboard(60, 72, width=10.5, height=2.0, labels=True).move_to([0, -0.8, 0])
        self.play(FadeIn(kb, shift=UP * 0.3), run_time=0.5)
        for m in (60, 62, 64, 65, 67, 69, 71, 72):
            kb.keys[m].set_fill(SKY, 1)
        self.word("five", 1)
        tag = pill("PENTATONIC = 5 NOTES", AMBER, 28).move_to([0, 2.3, 0])
        self.play(FadeIn(tag, scale=1.3), Indicate(kb, color=AMBER, scale_factor=1.02), run_time=0.6)

        def cross(m):
            kb.keys[m].set_fill("#F7F5EE", 1)
            x = T("\u2717", 54, CORAL, weight=BOLD).move_to([kb.keys[m].get_center()[0], 0.85, 0])
            self.play(FadeIn(x, scale=1.8), run_time=0.4)
            return x
        self.word("fourth", 1)
        x1 = cross(65)
        self.word("seventh", 1)
        x2 = cross(71)
        for m in (60, 62, 64, 67, 69, 72):
            kb.keys[m].set_fill(TEAL, 1)
        self.word("half", 1)
        hp = pill("no half steps: nothing tense", TEAL, 26).move_to([0, 1.55, 0])
        self.play(FadeIn(hp, shift=DOWN * 0.2), run_time=0.5)
        self.word("safe", 1)
        self.play(Indicate(hp, color=AMBER), run_time=0.8)
