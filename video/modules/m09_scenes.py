"""Manim scenes for module 9 (writing ABC with AI). Generic scenes (hear, quiz, recap, opening) come from the spec."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m09 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)


def bubble(lines, color, w, h=None, size=30, mono=False, align=LEFT):
    """A chat bubble: rounded panel with text lines (list of (text, color, font) or plain strings)."""
    rows = VGroup()
    for ln in lines:
        txt, col, fnt = (ln, INK, FONT) if isinstance(ln, str) else (ln + (FONT,))[:3]
        rows.add(T(txt, size, col, font=fnt))
    rows.arrange(DOWN, aligned_edge=LEFT, buff=0.16)
    if rows.width > w - 0.6:
        rows.scale_to_fit_width(w - 0.6)
    h = h or rows.height + 0.55
    box = RoundedRectangle(width=w, height=h, corner_radius=0.3, fill_color=PANEL, fill_opacity=1, stroke_color=color, stroke_width=4)
    rows.move_to(box)
    return VGroup(box, rows)


def mark(ok, size=40):
    return T("\u2713" if ok else "\u2717", size, TEAL if ok else CORAL, weight=BOLD)


def item_row(text, ok, size=28, color=INK):
    return VGroup(mark(ok, size + 4), T(text, size, color)).arrange(RIGHT, buff=0.25)


class S_strengths(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("What an AI does well, and not", VIOLET)
        user = bubble(["Write me a tune in ABC!"], SKY, 5.6, size=30).move_to([3.7, 1.9, 0])
        ai = bubble([("Sure! Here is your tune!", INK, FONT), ("M:4/4   K:C", AMBER, MONO), ("C D E F | G A B c d |", INK, MONO)], VIOLET, 7.6, size=30).move_to([-2.6, 0.0, 0])
        tag = pill("AI", VIOLET, 22).move_to(ai[0].get_corner(UL) + [0.6, 0.0, 0])
        self.play(FadeIn(user, shift=LEFT * 0.4), run_time=0.5)
        self.word("predicting", 1)
        self.play(FadeIn(ai, shift=RIGHT * 0.4), FadeIn(tag), run_time=0.6)
        self.word("look", 1)
        self.play(FadeOut(user), FadeOut(ai), FadeOut(tag), run_time=0.4)
        good = VGroup(T("GOOD AT THE LOOK", 30, TEAL, weight=BOLD), item_row("Header lines", True), item_row("Bar lines", True), item_row("Note letters", True))
        good.arrange(DOWN, aligned_edge=LEFT, buff=0.3).move_to([-3.4, 0.8, 0])
        bad = VGroup(T("NOT DONE IN TEXT", 30, CORAL, weight=BOLD), item_row("Counting every beat", False), item_row("Listening", False), item_row("The same answer twice", False))
        bad.arrange(DOWN, aligned_edge=LEFT, buff=0.3).move_to([3.0, 0.8, 0])
        self.play(LaggedStart(*[FadeIn(m, shift=UP * 0.2) for m in good], lag_ratio=0.25), run_time=1.0)
        self.word("count", 1)
        self.play(LaggedStart(*[FadeIn(m, shift=UP * 0.2) for m in bad], lag_ratio=0.25), run_time=1.0)
        self.word("twice", 1)
        self.play(Indicate(bad[3], color=CORAL, scale_factor=1.1), run_time=0.8)
        self.word("checker", 1)
        you = pill("YOU are the checker", AMBER, 34).move_to([0, -1.9, 0])
        self.play(FadeIn(you, scale=1.4), run_time=0.5)
        self.play(Indicate(you, scale_factor=1.08), run_time=0.7)


class S_mistakes(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Common mistakes in AI ABC", CORAL)
        cards = [("a bar too long", "G A B c d  (5 beats)", "bar", CORAL), ("K: twice, or no X:", "K:G   K:G", "k", AMBER),
                 ("fence and chatter", "```abc   Here is your tune!", "fence", VIOLET), ("a made-up decoration", "!sparkle!C E G", "sparkle", PINK),
                 ("a blank line inside", "C D E F |  (blank)  G A B c |", "blank", SKY),
                 ("legal, but it hangs", "ends on D, not home C", "ending", TEAL)]
        for i, (title, code, w, col) in enumerate(cards):
            x = -3.3 if i % 2 == 0 else 3.3
            y = 1.7 - (i // 2) * 1.5
            box = RoundedRectangle(width=6.2, height=1.25, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            t1 = T(title, 24, col, weight=BOLD)
            t2 = T(code, 28, INK, font=MONO)
            if t2.width > 5.6:
                t2.scale_to_fit_width(5.6)
            g = VGroup(t1, t2).arrange(DOWN, aligned_edge=LEFT, buff=0.12).move_to(box)
            card = VGroup(box, g).move_to([x, y, 0])
            self.word(w, 1)
            self.play(FadeIn(card, shift=UP * 0.3, scale=0.9), run_time=0.45)
            if i == 4:
                self.hold(0.1)


class S_nine(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Prompt anatomy: nine ingredients", AMBER)
        chips = [("Goal and style", "goal"), ("Key and mode", "key"), ("Meter and tempo", "meter"), ("Length and form", "length"),
                 ("Voices", "voices"), ("Constraints", "constraints"), ("Output format", "format"), ("Title, metadata", "title"), ("Extras: chords", "extras")]
        cols = [TEAL, AMBER, CORAL, VIOLET, SKY, LIME, PINK, TEAL, AMBER]
        sp = pill("SPECIFIC  +  CHECKABLE", VIOLET, 28).move_to([0, 2.55, 0])
        self.word("specific", 1)
        self.play(FadeIn(sp, scale=1.3), run_time=0.4)
        for i, (txt, w) in enumerate(chips):
            col = cols[i]
            x = [-4.2, 0, 4.2][i % 3]
            y = 1.3 - (i // 3) * 1.25
            box = RoundedRectangle(width=3.9, height=0.95, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            num = VGroup(Circle(radius=0.27, fill_color=col, fill_opacity=1, stroke_width=0), T(str(i + 1), 28, BG, weight=BOLD))
            num[1].move_to(num[0])
            lab = T(txt, 26, INK, weight=BOLD)
            g = VGroup(num, lab).arrange(RIGHT, buff=0.25).move_to(box)
            card = VGroup(box, g).move_to([x, y, 0])
            self.word(w, 1)
            self.play(FadeIn(card, shift=UP * 0.25, scale=0.9), run_time=0.4)
        done = T("each one is something you can check in the answer", 28, DIM).move_to([0, -2.3, 0])
        self.play(FadeIn(done, shift=UP * 0.2), run_time=0.4)


class S_example(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("A prompt, in a good order", TEAL)
        lines = [("Write one original tune in ABC notation (ABC 2.1).", AMBER),
                 ("Style: calm ballad. Key: D major, 3/4, Q:1/4=72.", SKY),
                 ("Form: A A B A, 8 bars each. Voices: flute and bass.", SKY),
                 ("Melody range D4 to B5, add chord symbols.", SKY),
                 ("Output only the ABC in one code block, starting with X:1.", CORAL)]
        pan = panel(12.2, 3.0, PANEL, DIM).move_to([0, 0.95, 0])
        rows = VGroup(*[T(t, 28, c, weight=BOLD if i in (0, 4) else NORMAL) for i, (t, c) in enumerate(lines)])
        rows.arrange(DOWN, aligned_edge=LEFT, buff=0.2).move_to(pan)
        for r in rows:
            if r.width > 11.4:
                r.scale_to_fit_width(11.4)
        self.play(FadeIn(pan), run_time=0.3)
        rows.set_opacity(0.0)
        self.add(rows)
        self.word("format", 1)
        self.play(rows[4].animate.set_opacity(1), run_time=0.4)
        self.play(Indicate(rows[4], color=CORAL, scale_factor=1.04), run_time=0.7)
        self.word("purpose", 1)
        self.play(rows[0].animate.set_opacity(1), run_time=0.4)
        self.word("details", 1)
        self.play(*[rows[i].animate.set_opacity(1) for i in (1, 2, 3)], run_time=0.5)
        self.word("format", 1)
        pills = VGroup(pill("1  PURPOSE", AMBER, 26), pill("2  DETAILS", SKY, 26), pill("3  FORMAT", CORAL, 26)).arrange(RIGHT, buff=0.5).move_to([0, -1.2, 0])
        self.play(LaggedStart(*[FadeIn(p, scale=1.3) for p in pills], lag_ratio=0.25), run_time=0.8)


class S_validate(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Check in the same order", TEAL)
        raw = [("Sure! Here is a gentle waltz:", DIM), ("```abc", DIM), ("X:1  T:Garden Waltz  M:3/4  K:G", INK), ("G B d | g2 d | e c A | D3 |]", INK), ("```", DIM),
               ("I hope you enjoy it!", DIM)]
        pan = panel(8.0, 2.55, PANEL, DIM).move_to([0, 1.45, 0])
        rows = VGroup(*[T(t, 24, c, font=MONO if i in (1, 2, 3, 4) else FONT) for i, (t, c) in enumerate(raw)]).arrange(DOWN, aligned_edge=LEFT, buff=0.1).move_to(pan)
        self.play(FadeIn(pan), FadeIn(rows), run_time=0.5)
        cards = [("1  STRIP", "no fence, no chatter", "strip", CORAL), ("2  BARS", "each bar = the meter", "bars", AMBER),
                 ("3  HEADER", "X: T: M: K: once each", "header", SKY), ("4  LISTEN", "does it feel finished?", "listen", TEAL)]
        xs = [-4.9, -1.65, 1.65, 4.9]
        for i, (t, sub, w, col) in enumerate(cards):
            box = RoundedRectangle(width=3.15, height=1.5, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            t1 = T(t, 30, col, weight=BOLD)
            t2 = T(sub, 20, DIM)
            if t2.width > 2.8:
                t2.scale_to_fit_width(2.8)
            g = VGroup(t1, t2).arrange(DOWN, buff=0.15).move_to(box)
            card = VGroup(box, g).move_to([xs[i], -1.1, 0])
            self.word(w, 1)
            self.play(FadeIn(card, shift=UP * 0.3, scale=0.9), run_time=0.4)
            if i == 0:
                keep = [rows[2], rows[3]]
                strike = VGroup(*[Line(r.get_left(), r.get_right(), color=CORAL, stroke_width=4) for r in (rows[0], rows[1], rows[4], rows[5])])
                self.play(Create(strike), run_time=0.4)
                self.play(FadeOut(VGroup(rows[0], rows[1], rows[4], rows[5], strike)), VGroup(*keep).animate.move_to(pan), run_time=0.5)
            tk = mark(True, 40).move_to(card.get_corner(UR) + [-0.3, -0.3, 0])
            self.play(FadeIn(tk, scale=2.0), run_time=0.25)


class S_repair(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Repair by hand, or ask again", AMBER)
        cols = [("FIX BY HAND", TEAL, ["One bar a beat short", "A made-up decoration", "A repeated K: line"], "hand", -3.3),
                ("ASK AGAIN", CORAL, ["A voice is missing", "The wrong key", "Most bars do not add up"], "again", 3.3)]
        groups = []
        for title, col, items, w, x in cols:
            box = RoundedRectangle(width=6.0, height=2.9, corner_radius=0.25, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4).move_to([x, 0.9, 0])
            body = VGroup(T(title, 32, col, weight=BOLD), *[T("\u2022  " + t, 28, INK) for t in items]).arrange(DOWN, aligned_edge=LEFT, buff=0.25).move_to(box)
            g = VGroup(box, body)
            groups.append((g, w))
        for g, w in groups:
            self.word(w, 1)
            self.play(FadeIn(g, shift=UP * 0.3), run_time=0.6)
        note = T("small slips: by hand.   wrong shape: a new prompt.", 28, INK, weight=BOLD).move_to([0, -1.2, 0])
        self.play(FadeIn(note, shift=UP * 0.2), run_time=0.4)
        self.word("repair", 2)
        self.play(*[FadeOut(m) for m in (groups[0][0], groups[1][0], note)], run_time=0.4)
        lines = [("Bar 2 has 5 beats, bar 3 has 3. The meter is 4/4.", CORAL, "QUOTE THE PROBLEM", "quotes"),
                 ("Keep everything else unchanged.", TEAL, "KEEP THE REST", "keep"),
                 ("Output only the ABC in one code block.", AMBER, "ABC ONLY", "only")]
        pan = panel(12.2, 3.0, PANEL, DIM).move_to([0, 0.8, 0])
        self.play(FadeIn(pan), run_time=0.3)
        for i, (t, col, lab, w) in enumerate(lines):
            y = 1.65 - i * 0.95
            tx = T(t, 28, col, weight=BOLD)
            if tx.width > 8.4:
                tx.scale_to_fit_width(8.4)
            tx.move_to([-5.8 + tx.width / 2, y, 0])
            pl = pill(lab, col, 20).move_to([5.0, y, 0])
            self.word(w, 1)
            self.play(FadeIn(tx, shift=RIGHT * 0.3), FadeIn(pl, scale=1.3), run_time=0.5)


class S_followup(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Follow-ups: one change at a time", TEAL)
        pl = pill("ONE CHANGE AT A TIME", VIOLET, 28).move_to([0, 2.45, 0])
        self.word("one", 1)
        self.play(FadeIn(pl, scale=1.3), run_time=0.4)
        lines = [("In bar 4, replace the long note with c B A G.", CORAL, "TARGET", "target"),
                 ("Keep X:, T:, K: and M: as they are.", TEAL, "KEEP", "keep"),
                 ("Return the full tune.", AMBER, "FULL TUNE", "full")]
        pan = panel(12.2, 2.9, PANEL, DIM).move_to([0, 0.5, 0])
        self.play(FadeIn(pan), run_time=0.3)
        for i, (t, col, lab, w) in enumerate(lines):
            y = 1.3 - i * 0.9
            tx = T(t, 28, col, weight=BOLD)
            if tx.width > 8.4:
                tx.scale_to_fit_width(8.4)
            tx.move_to([-5.8 + tx.width / 2, y, 0])
            p = pill(lab, col, 20).move_to([5.0, y, 0])
            self.word(w, 1)
            self.play(FadeIn(tx, shift=RIGHT * 0.3), FadeIn(p, scale=1.3), run_time=0.5)
        self.word("blind", 1)
        old = T("old", 28, DIM, weight=BOLD)
        new = T("new", 28, TEAL, weight=BOLD)
        arrow = Arrow(LEFT * 0.6, RIGHT * 0.6, color=INK, stroke_width=5, buff=0)
        row = VGroup(T("\u25B6 play", 28, DIM), old, arrow, T("\u25B6 play", 28, TEAL), new, T("compare", 28, AMBER, weight=BOLD)).arrange(RIGHT, buff=0.3).move_to([0, -1.7, 0])
        self.play(FadeIn(row, shift=UP * 0.2), run_time=0.5)


class S_tutor(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("AI as a tutor and book helper", VIOLET)
        claim = bubble([("\"This tune is in A minor", INK, FONT), ("and in 6/8.\"", INK, FONT)], VIOLET, 5.6, size=30).move_to([-3.7, 1.5, 0])
        tag = pill("A CLAIM, NOT A FACT", VIOLET, 22).move_to([-3.7, 0.0, 0])
        self.word("claim", 1)
        self.play(FadeIn(claim, shift=RIGHT * 0.3), FadeIn(tag, scale=1.2), run_time=0.6)
        checks = [("Read K: and M:", "read"), ("Count the beats", "count"), ("Listen", "listen")]
        rows = VGroup()
        for i, (t, w) in enumerate(checks):
            r = item_row(t, True, 30)
            r[0].set_color(TEAL)
            rows.add(r)
        rows.arrange(DOWN, aligned_edge=LEFT, buff=0.35).move_to([3.3, 1.2, 0])
        for r, (t, w) in zip(rows, checks):
            self.word(w, 1)
            self.play(FadeIn(r, shift=LEFT * 0.3), run_time=0.4)
        self.word("book", 1)
        self.play(*[FadeOut(m) for m in (claim, tag, rows)], run_time=0.4)
        chips = [("3 tunes, each different", "tunes", SKY), ("X:1 to X:3", "numbers", AMBER),
                 ("one blank line between", "blank", TEAL), ("T: C: R: in every header", "header", CORAL)]
        for i, (t, w, col) in enumerate(chips):
            x = -3.3 if i % 2 == 0 else 3.3
            y = 1.7 - (i // 2) * 1.2
            box = RoundedRectangle(width=6.2, height=0.9, corner_radius=0.2, fill_color=PANEL, fill_opacity=1, stroke_color=col, stroke_width=4)
            lab = T(t, 26, INK, weight=BOLD).move_to(box)
            self.word(w, 1) if w != "tunes" else None
            self.play(FadeIn(VGroup(box, lab).move_to([x, y, 0]), shift=UP * 0.2, scale=0.92), run_time=0.4)
        warn = VGroup(T("!", 40, BG, weight=BOLD), ).move_to(ORIGIN)
        wc = Circle(radius=0.32, fill_color=CORAL, fill_opacity=1, stroke_width=0)
        warn.move_to(wc)
        wt = T("never assume it is original", 32, CORAL, weight=BOLD)
        wg = VGroup(VGroup(wc, warn), wt).arrange(RIGHT, buff=0.3).move_to([0, -0.9, 0])
        self.word("new", 1)
        self.play(FadeIn(wg, scale=1.3), run_time=0.5)
