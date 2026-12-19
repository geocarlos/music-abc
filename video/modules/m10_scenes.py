"""Manim scenes for module 10 (capstone). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m10 import MODULE, TUNE_B  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


def fit(m, w):
    if m.width > w:
        m.scale_to_fit_width(w)
    return m


def check_row(txt, col, size=30, maxw=11.0):
    ring = Circle(radius=0.27, color=col, stroke_width=5)
    t = fit(T(txt, size, INK), maxw)
    row = VGroup(ring, t).arrange(RIGHT, buff=0.35)
    return row


def tick_for(row, col):
    return T("\u2713", 38, col, weight=BOLD).move_to(row[0])


class S_goal(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("The capstone", AMBER)
        self.word("capstone", 1)
        book = pill("ONE FILE  \u00B7  MY CAPSTONE BOOK", AMBER, 26).move_to([0, 2.5, 0])
        self.play(FadeIn(book, shift=DOWN * 0.3, scale=0.9), run_time=0.5)
        self.word("first", 1)
        l1 = pill("Lesson 1: plan it", SKY, 26).move_to([-2.6, -2.2, 0])
        self.play(FadeIn(l1, shift=UP * 0.2), run_time=0.4)
        self.word("second", 1)
        l2 = pill("Lesson 2: build it", CORAL, 26).move_to([2.6, -2.2, 0])
        self.play(FadeIn(l2, shift=UP * 0.2), run_time=0.4)
        cards = [("A", "by hand", "16+ bars, repeat, chords", CORAL, "hand"), ("B", "two voices", "a melody and a bass", TEAL, "voices"),
                 ("C", "AI helps", "your prompt in the file", VIOLET, "ai")]
        for i, (ch, a, b, col, w) in enumerate(cards):
            x = -4.3 + i * 4.3
            box = RoundedRectangle(width=3.9, height=3.3, corner_radius=0.25, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            big = T(ch, 100, col, weight=BOLD).move_to([0, 0.75, 0])
            ta = T(a, 34, INK, weight=BOLD).move_to([0, -0.5, 0])
            tb = fit(T(b, 24, DIM).move_to([0, -1.1, 0]), 3.5)
            g = VGroup(box, big, ta, tb).move_to([x, 0.15, 0])
            self.word(w, 1)
            self.play(FadeIn(g, shift=UP * 0.4, scale=0.85), run_time=0.5)
            self.play(Indicate(big, color=col, scale_factor=1.15), run_time=0.4)


class S_differ(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Three tunes that differ", TEAL)
        xs = [-5.2, -2.7, -0.4, 1.9, 4.6]
        cols = [("KEY", CORAL, "key"), ("METER", AMBER, "meter"), ("TEMPO", TEAL, "tempo"), ("MOOD", VIOLET, "mood")]
        rows = [("A", ["G major", "4/4", "100", "march"]), ("B", ["D major", "3/4", "84", "waltz"]), ("C", ["A minor", "6/8", "60", "ballad"])]
        ys = [0.5, -0.5, -1.5]
        head_y = 1.6
        letters = VGroup(*[T(r, 44, INK, weight=BOLD).move_to([xs[0], y, 0]) for (r, _), y in zip(rows, ys)])
        cells = []
        for (r, vals), y in zip(rows, ys):
            cells.append([T(v, 34, INK).move_to([xs[1 + j], y, 0]) for j, v in enumerate(vals)])
        heads = [T(n, 28, c, weight=BOLD).move_to([xs[1 + j], head_y, 0]) for j, (n, c, _) in enumerate(cols)]
        self.play(FadeIn(letters, shift=RIGHT * 0.3), LaggedStart(*[FadeIn(c) for row in cells for c in row], lag_ratio=0.05), run_time=0.9)
        self.word("two", 1)
        rule = T("at least 2 of the 4 must differ", 34, AMBER, weight=BOLD).move_to([0, -2.3, 0])
        self.play(FadeIn(rule, shift=UP * 0.2), run_time=0.5)
        marks = []
        for j, (n, c, w) in enumerate(cols):
            self.word(w, 1)
            col_cells = VGroup(*[cells[r][j] for r in range(3)])
            frame = RoundedRectangle(width=1.9 if j != 3 else 1.9, height=3.3, corner_radius=0.2, color=c, stroke_width=4).move_to([xs[1 + j], -0.45, 0])
            self.play(FadeIn(heads[j], shift=DOWN * 0.2), Create(frame), col_cells.animate.set_color(c), run_time=0.5)
            marks.append(frame)
        self.word("enough", 1)
        self.play(Indicate(rule, color=TEAL, scale_factor=1.1), run_time=0.8)


class S_prompt(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("The prompt for Tune C", VIOLET)
        bg = panel(12.6, 5.0).move_to([0, 0.1, 0])
        self.play(FadeIn(bg), run_time=0.3)
        rows = [("STYLE", "gentle ballad", CORAL, "style", False), ("KEY AND MODE", "A minor", AMBER, "key", True),
                ("METER AND TEMPO", "6/8, Q:3/8=60", TEAL, "meter", False), ("LENGTH AND FORM", "8 bars, melody only", VIOLET, "length", False),
                ("LIMITS", "notes between A4 and E5", SKY, "limits", False), ("OUTPUT FORMAT", "only the ABC, in one code block", LIME, "output", True)]
        musts = []
        for i, (lab, val, col, w, must) in enumerate(rows):
            y = 2.0 - i * 0.75
            l = T(lab, 26, col, weight=BOLD).move_to([-6.0, y, 0]).align_to([-6.0, 0, 0], LEFT)
            v = fit(T(val, 30, INK), 6.0).move_to([-2.3, y, 0]).align_to([-2.3, 0, 0], LEFT)
            self.word(w, 1)
            self.play(FadeIn(l, shift=RIGHT * 0.3), FadeIn(v, shift=RIGHT * 0.3), run_time=0.45)
            if must:
                musts.append(pill("MUST", AMBER, 22).move_to([5.5, y, 0]))
        self.word("must", 1)
        self.play(LaggedStart(*[FadeIn(m, scale=1.4) for m in musts], lag_ratio=0.4), run_time=0.8)


class S_header(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Your plan in the file", AMBER)
        lines = [("% Lantern Hill and two more", DIM), ("...", DIM), ("X:3", SKY), ("T:Lantern Hill", SKY), ("C:Your name", SKY), ("R:ballad", SKY),
                 ("M:6/8", SKY), ("Q:3/8=60", SKY), ("% PROMPT: Write one original tune", DIM), ("% in ABC. Style: gentle ballad.", DIM), ("K:Am", AMBER)]
        mobs = VGroup(*[T(t, 22, c, font=MONO) for t, c in lines]).arrange(DOWN, aligned_edge=LEFT, buff=0.1)
        bg = panel(5.9, mobs.height + 0.5).move_to([-3.85, 0.05, 0])
        mobs.move_to(bg).align_to(bg, LEFT).shift(RIGHT * 0.35)
        self.play(FadeIn(bg), LaggedStart(*[FadeIn(m, shift=RIGHT * 0.2) for m in mobs], lag_ratio=0.06), run_time=1.0)

        def note(text, col, rows_, w, dy=0.0):
            target = VGroup(*[mobs[i] for i in rows_])
            frame = SurroundingRectangle(target, color=col, buff=0.06, stroke_width=4)
            lab = fit(T(text, 26, col, weight=BOLD, line_spacing=0.8), 5.0).move_to([1.8, target.get_center()[1] + dy, 0]).align_to([1.8, 0, 0], LEFT)
            link = Line([frame.get_right()[0], frame.get_center()[1], 0], [lab.get_left()[0] - 0.1, lab.get_center()[1], 0], color=col, stroke_width=3)
            self.play(Create(frame), FadeIn(lab, shift=LEFT * 0.2), Create(link), run_time=0.5)
        self.word("first", 1)
        note("first line = title of the book", AMBER, [0], 4.9)
        self.word("every", 1)
        note("your own title, name,\nmood, meter and tempo", TEAL, [3, 4, 5, 6, 7], 4.9)
        self.word("last", 1)
        note("K: stays the last header line", CORAL, [10], 4.9)
        self.word("paste", 1)
        note("the prompt, as comment\nlines: % PROMPT:", VIOLET, [8, 9], 4.9, dy=0.4)


class S_build_a(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Tune A: by hand", CORAL)
        items = [("16+ bars", "at least sixteen bars with notes", TEAL, "sixteen"), ("|: ... :|", "a repeat", AMBER, "repeat"),
                 ("C-C   (C D E)", "a tie or a slur", CORAL, "tie"), ("!trill!", "a decoration", VIOLET, "decoration"),
                 ('"G"  "Am"  "D"  "C"', "at least four chord symbols", SKY, "chord")]
        for i, (tok, txt, col, w) in enumerate(items):
            y = 2.05 - i * 0.95
            card = RoundedRectangle(width=13.0, height=0.8, corner_radius=0.18, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=3).move_to([0, y, 0])
            code = fit(T(tok, 34, col, font=MONO, weight=BOLD), 5.2).move_to([-6.2, y, 0]).align_to([-6.2, 0, 0], LEFT)
            desc = fit(T(txt, 30, INK), 6.2).move_to([-1.2, y, 0]).align_to([-1.2, 0, 0], LEFT)
            self.word(w, 1)
            self.play(FadeIn(card, shift=LEFT * 0.4), FadeIn(code, shift=LEFT * 0.3), FadeIn(desc, shift=LEFT * 0.2), run_time=0.5)
            tick = T("\u2713", 38, col, weight=BOLD).move_to([6.0, y, 0])
            self.play(FadeIn(tick, scale=2.0), run_time=0.25)


class S_build_b(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Tune B: two voices", TEAL)
        lines = [("%%score 1 2", AMBER), ('V:1 clef=treble name="Melody"', SKY), ('V:2 clef=bass name="Bass"', CORAL), ("K:D", AMBER), ("V:1", SKY),
                 ("%%MIDI program 73", VIOLET), ("D F A | d2 A |", INK), ("V:2", CORAL), ("%%MIDI program 32", VIOLET), ("D,2 A,, | D,2 A,, |", INK)]
        mobs = VGroup(*[T(t, 22, c, font=MONO) for t, c in lines]).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        bg = panel(5.9, mobs.height + 0.5).move_to([-3.85, -0.1, 0])
        mobs.move_to(bg).align_to(bg, LEFT).shift(RIGHT * 0.35)
        self.play(FadeIn(bg), LaggedStart(*[FadeIn(m, shift=RIGHT * 0.2) for m in mobs], lag_ratio=0.06), run_time=0.9)

        def frame(rows_, col):
            f = VGroup(*[SurroundingRectangle(mobs[i], color=col, buff=0.05, stroke_width=4) for i in rows_])
            self.play(Create(f), run_time=0.35)
            return f
        self.word("one", 1)
        lab1 = T("melody", 28, SKY, weight=BOLD).move_to([2.2, 2.0, 0])
        self.play(frame([1, 4], SKY) and FadeIn(lab1, shift=LEFT * 0.2), run_time=0.4)
        self.word("two", 1)
        lab2 = T("bass", 28, CORAL, weight=BOLD).move_to([4.2, 2.0, 0])
        frame([2, 7], CORAL)
        self.play(FadeIn(lab2, shift=LEFT * 0.2), run_time=0.4)
        self.word("score", 1)
        frame([0], AMBER)
        self.word("program", 1)
        frame([5, 8], VIOLET)
        rules = [("same number of bars in both", "same"), ("the bass sits below the melody", "below"), ("the bass is not a copy", "copy")]
        for i, (txt, w) in enumerate(rules):
            y = 0.7 - i * 1.0
            row = check_row(txt, TEAL, 28, 5.3)
            row.move_to([0, y, 0]).align_to([0.2, 0, 0], LEFT)
            self.word(w, 1)
            self.play(FadeIn(row, shift=LEFT * 0.3), run_time=0.4)
            self.play(FadeIn(tick_for(row, TEAL), scale=2.0), run_time=0.25)


class S_hear_b(VScene):
    def build(self):
        lead = abcmini.HEAR_LEAD
        t1 = abcmini.parse(TUNE_B, voice="1")
        t2 = abcmini.parse(TUNE_B, voice="2")
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        self.heading("Tune B: melody and bass", TEAL)
        s1 = Score(t1, width=11.5, sp=0.26, clef="treble").move_to([0, 1.0, 0])
        s2 = Score(t2, width=11.5, sp=0.26, clef="bass").move_to([0, -1.5, 0])
        l1 = T("V:1  melody", 28, SKY, weight=BOLD).move_to(s1.get_left() + UP * 1.05).align_to(s1, LEFT)
        l2 = T("V:2  bass", 28, CORAL, weight=BOLD).move_to(s2.get_left() + UP * 1.05).align_to(s2, LEFT)
        self.play(FadeIn(VGroup(s1, s2, l1, l2), shift=UP * 0.2), run_time=0.45)
        follow(self, t1, lead, score=s1, active=SKY, played=TEAL)
        follow(self, t2, lead, score=s2, active=CORAL, played=VIOLET)
        self.at_end(0.0)


class S_tunec(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Tune C: the AI tune", VIOLET)
        boxes = [("1  PROMPT", "kept in the header", VIOLET, "prompt"), ("2  MUSIC", "4+ bars below it", TEAL, "four"), ("3  A NOTE", "N:What I changed", AMBER, "changed")]
        grp = []
        for i, (a, b, col, w) in enumerate(boxes):
            x = -4.4 + i * 4.4
            box = RoundedRectangle(width=3.8, height=1.35, corner_radius=0.22, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            g = VGroup(box, T(a, 32, col, weight=BOLD).move_to([0, 0.28, 0]), fit(T(b, 24, DIM).move_to([0, -0.3, 0]), 3.5)).move_to([x, 1.7, 0])
            self.word(w, 1)
            self.play(FadeIn(g, shift=UP * 0.3, scale=0.85), run_time=0.45)
            grp.append(g)
            if i:
                arr = Arrow(grp[i - 1].get_right(), g.get_left(), buff=0.1, color=DIM, stroke_width=5)
                self.play(GrowArrow(arr), run_time=0.25)
        lines = [("% PROMPT: Write one original tune in ABC ...", DIM), ("N:What I changed: a bar had 7 eighths, I took one away.", AMBER), ("K:Am", SKY)]
        code = VGroup(*[T(t, 26, c, font=MONO) for t, c in lines]).arrange(DOWN, aligned_edge=LEFT, buff=0.14)
        fit(code, 11.4)
        bg = panel(code.width + 0.7, code.height + 0.5).move_to([0, -0.35, 0])
        code.move_to(bg)
        self.play(FadeIn(bg, shift=UP * 0.2), FadeIn(code, shift=UP * 0.2), run_time=0.6)
        self.word("yourself", 1)
        cap = T("wrote it yourself? Say so in the note", 30, TEAL, weight=BOLD).move_to([0, -2.1, 0])
        self.play(FadeIn(cap, shift=UP * 0.2), run_time=0.5)


class S_check(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Check and polish", LIME)
        items = ["Three tunes, X:1 to X:3, no warnings", "Every header complete, K: last", "The tunes differ in 2 of 4",
                 "Tune A: 16 bars, repeat, tie, trill, chords", "Tune B: two voices, score, two programs", "Tune C: prompt, a note, 4 bars",
                 "Every bar adds up to its meter"]
        cols = [TEAL, AMBER, CORAL, VIOLET, SKY, LIME, PINK]
        rows = []
        self.word("seven", 1)
        for i, (txt, col) in enumerate(zip(items, cols)):
            row = check_row(txt, col, 28, 10.4)
            num = T(str(i + 1), 24, col, weight=BOLD).move_to(row[0])
            row.add(num)
            row.move_to([0, 2.15 - i * 0.62, 0]).align_to([-5.4, 0, 0], LEFT)
            rows.append(row)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in rows], lag_ratio=0.22), run_time=1.8)
        self.word("every", 1)
        ticks = [tick_for(r, c) for r, c in zip(rows, cols)]
        self.play(*[FadeOut(r[2]) for r in rows])
        self.play(LaggedStart(*[FadeIn(t, scale=2.0) for t in ticks], lag_ratio=0.18), *[r[0].animate.set_fill(c, 0.2) for r, c in zip(rows, cols)], run_time=1.3)
        self.word("lyrics", 1)
        bonus = pill("BONUS: lyrics in A, a third voice in B", AMBER, 26).move_to([0, -2.2, 0])
        self.play(FadeIn(bonus, shift=UP * 0.3), run_time=0.5)


class S_ship(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Review, save, export", AMBER)
        items = ["I listened to all three tunes", "I read each header", "Tune A is my own writing", "In Tune B the bass supports the melody",
                 "Tune C holds my prompt and an honest note"]
        cols = [TEAL, AMBER, CORAL, VIOLET, SKY]
        rows = []
        for i, (txt, col) in enumerate(zip(items, cols)):
            row = check_row(txt, col, 32, 10.0).move_to([0, 2.15 - i * 0.8, 0]).align_to([-5.4, 0, 0], LEFT)
            rows.append(row)
        self.play(LaggedStart(*[FadeIn(r, shift=RIGHT * 0.3) for r in rows], lag_ratio=0.15), run_time=1.0)

        def tick(i):
            self.play(FadeIn(tick_for(rows[i], cols[i]), scale=2.0), rows[i][0].animate.set_fill(cols[i], 0.2), run_time=0.3)
        self.word("listen", 1)
        tick(0)
        self.word("header", 1)
        tick(1)
        self.word("honest", 1)
        for i in (2, 3, 4):
            tick(i)
        self.word("save", 1)
        b1 = pill("Save to Tune Books", TEAL, 28).move_to([-3.0, -2.15, 0])
        self.play(FadeIn(b1, shift=UP * 0.3, scale=0.9), run_time=0.4)
        self.word("export", 1)
        b2 = pill("Export file...", AMBER, 28).move_to([3.0, -2.15, 0])
        self.play(FadeIn(b2, shift=UP * 0.3, scale=0.9), run_time=0.4)
        self.play(Indicate(b2, scale_factor=1.1), run_time=0.7)


class S_finale(VScene):
    def build(self):
        self.speaker("Aria")
        title = T("Congratulations!", 70, AMBER, weight=BOLD).move_to([-0.8, 2.7, 0])
        self.play(FadeIn(title, scale=1.6), run_time=0.6)
        confetti(self, n=48, origin=[0, 2.0, 0], spread=3.6)
        self.play(Indicate(title, color=TEAL, scale_factor=1.06), run_time=0.8)
        mods = [("1", "Anatomy of a tune", "anatomy"), ("2", "Pitch and the staff", "pitch"), ("3", "Rhythm and meter", "rhythm"),
                ("4", "Keys and scales", "keys"), ("5", "Intervals and chords", "intervals"), ("6", "Shaping a melody", "shaping"),
                ("7", "Voices and instruments", "voices"), ("8", "Tune books", "books"), ("9", "Writing with AI", "ai")]
        cols = [TEAL, CORAL, AMBER, VIOLET, SKY, LIME, PINK, TEAL, CORAL]
        for i, (n, txt, w) in enumerate(mods):
            r, c = divmod(i, 3)
            col = cols[i]
            x, y = -4.4 + c * 4.4, 1.25 - r * 0.95
            box = RoundedRectangle(width=4.1, height=0.78, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=3)
            num = VGroup(Circle(radius=0.27, fill_color=col, fill_opacity=1, stroke_width=0), T(n, 28, BG, weight=BOLD))
            num[1].move_to(num[0])
            num.move_to(box.get_left() + RIGHT * 0.45)
            lab = fit(T(txt, 25, INK), 3.1).move_to(box).align_to(box, LEFT).shift(RIGHT * 0.9)
            g = VGroup(box, num, lab).move_to([x, y, 0])
            self.word(w, 1)
            self.play(FadeIn(g, shift=UP * 0.25, scale=0.85), run_time=0.35)
        self.word("thank", 1)
        last = VGroup(RoundedRectangle(width=7.8, height=0.85, corner_radius=0.22, fill_color=AMBER, fill_opacity=1, stroke_width=0),
                      T("10  Capstone: your own tune book", 30, BG, weight=BOLD))
        last[1].move_to(last[0])
        last.move_to([0, -1.5, 0])
        self.play(FadeIn(last, shift=UP * 0.3, scale=0.9), run_time=0.5)
        confetti(self, n=40, origin=[0, -1.5, 0], spread=3.6)
        self.word("keep", 1)
        bye = T("Keep writing. Keep listening.", 44, TEAL, weight=BOLD).move_to([0, -2.4, 0])
        self.play(FadeIn(bye, shift=UP * 0.3), run_time=0.6)
