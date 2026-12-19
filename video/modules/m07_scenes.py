"""Manim scenes for module 7 (voices and instruments). Generic scenes (quiz, recap, opening) come from the spec.

The multi-voice listening scenes (MHear, DHear) draw one staff per voice and light every voice's notes and code in time with the audio.
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "lib"))
from vscene import *  # noqa: E402,F401,F403
from m07 import MODULE  # noqa: E402
from spec import expand  # noqa: E402

MODULE["scenes"] = expand(MODULE)
register(globals(), MODULE)

VCOL = [CORAL, AMBER, TEAL, VIOLET]


def code_rows(items, size, color=INK, buff=0.12):
    """A column of left-aligned monospace rows: items are strings or (string, colour)."""
    g = VGroup()
    for it in items:
        s, c = (it, color) if isinstance(it, str) else it
        g.add(T(s, size, c, font=MONO))
    return g.arrange(DOWN, aligned_edge=LEFT, buff=buff)


def span(row, text, a, b):
    """The glyphs of characters [a, b) of a monospace row (spaces have no glyph)."""
    idx = [i for i, ch in enumerate(text) if not ch.isspace()]
    if len(row.submobjects) != len(idx):
        return VGroup(row)
    return VGroup(*[row.submobjects[n] for n, i in enumerate(idx) if a <= i < b])


def box(m, color, buff=0.07, w=4):
    return SurroundingRectangle(m, color=color, buff=buff, stroke_width=w, corner_radius=0.08)


def staff_lines(x0, x1, y, gap=0.14, color=DIM, w=2.5):
    return VGroup(*[Line([x0, y + (i - 2) * gap, 0], [x1, y + (i - 2) * gap, 0], stroke_width=w, color=color) for i in range(5)])


def head(x, y, color=INK, filled=True, s=1.0):
    return Ellipse(width=0.3 * s, height=0.21 * s, color=color, stroke_width=3, fill_color=color, fill_opacity=1 if filled else 0).rotate(0.38).move_to([x, y, 0])


# =================================================================================================
# multi-voice listening scenes
# =================================================================================================
def voice_info(show):
    """[(voice id, clef, name)] from the V: header lines of a (show) tune, in order."""
    out = []
    for ln in show.split("\n"):
        m = re.match(r'^V:(\S+)(.*)$', ln.strip())
        if m and m.group(1) not in [o[0] for o in out]:
            rest = m.group(2)
            c = re.search(r"clef=(\w+)", rest)
            n = re.search(r'name="([^"]*)"', rest)
            out.append((m.group(1), c.group(1) if c else "treble", n.group(1) if n else f"Voice {m.group(1)}"))
    return out


def safe_parse(show, voice=None):
    """abcmini cannot read K:clef=perc: parse it as a comment, then put the real line text back for the code view."""
    lines = show.split("\n")
    fixed = ["%" + ln if ln.strip().startswith("K:clef") else ln for ln in lines]
    tn = abcmini.parse("\n".join(fixed), voice=voice)
    tn.lines = lines
    return tn


class MHear(HearScene):
    """Several voices: one staff per voice (treble or bass clef), the code of all voices below; everything lights up with the audio."""

    def build(self):
        h = self.H
        v = h.get("view", {})
        parts = abcmini.hear_parts(h)
        lead = abcmini.HEAR_LEAD
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        hd = self.heading(v.get("title", "Listen"), v.get("color", AMBER), v.get("sub"))
        built = []
        for p in parts:
            show = p.get("show", p["abc"])
            vinfo = voice_info(show) or [("1", "treble", "Melody")]
            n = len(vinfo)
            sp = {1: 0.24, 2: 0.17, 3: 0.15}.get(n, 0.13)
            ys = {1: [1.6], 2: [2.0, 0.8], 3: [2.2, 1.2, 0.2]}[n]
            tunes, scores, labels = [], VGroup(), VGroup()
            for k, (vid, clef, name) in enumerate(vinfo):
                tn = safe_parse(show, voice=vid) if len(vinfo) > 1 else safe_parse(show)
                sc = Score(tn, width=10.6, sp=sp, clef=clef if clef in ("treble", "bass") else "treble", header=True, meter=True)
                sc.shift(np.array([-4.9 - sc.offset()[0], ys[k] - sc.offset()[1], 0]))
                lab = T(name, 22, VCOL[k % 4], weight=BOLD)
                lab.move_to([-6.8 + lab.width / 2, ys[k], 0])
                tunes.append(tn)
                scores.add(sc)
                labels.add(lab)
            ref = tunes[0]
            body = sorted({e["line"] for tn in tunes for e in tn.events} | {i for i, ln in enumerate(ref.lines) if ln.startswith("%%MIDI program")})
            nrows = len(body)
            size = v.get("code_size", 34) if nrows <= 3 else (30 if n <= 2 else 24)
            code = AbcCode(ref, lines=body, font_size=size, show_header=True)
            if nrows > 3:
                code.rows.arrange(DOWN, aligned_edge=LEFT, buff=0.03)
            if code.width > 11.6:
                code.scale_to_fit_width(11.6)
            code.move_to([0, ys[-1] - 0.75 - code.height / 2, 0])
            built.append((p, tunes, scores, labels, code))
        cur = None
        for n, (p, tunes, scores, labels, code) in enumerate(built):
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            lab = T(p["label"], 28, v.get("color", AMBER), weight=BOLD) if p.get("label") else None
            if lab is not None:
                lab.next_to(hd, RIGHT, buff=0.6)
                avail = 4.2 - lab.get_left()[0]
                if lab.width > avail:
                    lab.scale_to_fit_width(max(avail, 2.0))
                    lab.next_to(hd, RIGHT, buff=0.6)
            grp = VGroup(scores, labels, code)
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), *([FadeIn(lab)] if lab else []), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), *([FadeIn(lab)] if lab else []), run_time=0.45)
            cur = VGroup(grp, *([lab] if lab else []))
            for k, tn in enumerate(tunes):
                follow(self, tn, t_start, score=scores[k], code=code, playhead=(k == 0), active=VCOL[k % 4])
        self.at_end(0.0)


class DHear(HearScene):
    """Keys on a staff, drums as a lit grid (kick, snare, hi-hat) with the drum code below."""

    ROWS = [("hi-hat", 80, TEAL), ("snare", 72, AMBER), ("kick", 60, CORAL)]

    def build(self):
        h = self.H
        v = h.get("view", {})
        parts = abcmini.hear_parts(h)
        lead = abcmini.HEAR_LEAD
        tag = pill("\u266A  LISTEN", AMBER, 24).to_corner(UR, buff=0.5)
        tag.add_updater(lambda m: m.set_opacity(0.55 + 0.45 * math.sin(self.time * 6) ** 2))
        self.add(tag)
        hd = self.heading(v.get("title", "Listen"), v.get("color", AMBER))
        cur = None
        for n, p in enumerate(parts):
            show = p["show"]
            has_drums = any(vid == "2" for vid, _, _ in voice_info(show))
            tk = safe_parse(show, voice="1") if has_drums else safe_parse(show)
            sc = Score(tk, width=10.6, sp=0.2, header=True, meter=True)
            ykeys = 1.75 if has_drums else 0.9
            sc.shift(np.array([-4.9 - sc.offset()[0], ykeys - sc.offset()[1], 0]))
            grp = VGroup(sc)
            lab = T(p["label"], 28, v.get("color", AMBER), weight=BOLD)
            lab.next_to(hd, RIGHT, buff=0.6)
            kl = T("Keys", 22, CORAL, weight=BOLD)
            kl.move_to([-6.8 + kl.width / 2, ykeys, 0])
            grp.add(kl)
            td = None
            if has_drums:
                td = safe_parse(show, voice="2")
                x0, dx = -3.7, 0.56
                gy = {80: 0.35, 72: -0.25, 60: -0.85}
                grid = VGroup()
                cells = {}
                for name, midi, col in self.ROWS:
                    grid.add(T(name, 24, col, weight=BOLD).move_to([-5.15 + 0.0, gy[midi], 0]).align_to([-6.2, 0, 0], LEFT))
                    for c in range(16):
                        d = Circle(radius=0.17, color=col, stroke_width=2, fill_color=col, fill_opacity=0.0).move_to([x0 + dx * c, gy[midi], 0])
                        d.set_stroke(opacity=0.25)
                        grid.add(d)
                        cells[(midi, c)] = d
                for b in range(0, 17, 8):
                    grid.add(Line([x0 + dx * b - dx / 2, 0.7, 0], [x0 + dx * b - dx / 2, -1.2, 0], stroke_width=2, color=DIM))
                grp.add(grid)
                lines = sorted({e["line"] for e in td.events})
                code = AbcCode(td, lines=lines, font_size=28, show_header=True)
                code.rows.arrange(DOWN, aligned_edge=LEFT, buff=0.1)
                if code.width > 11.6:
                    code.scale_to_fit_width(11.6)
                code.move_to([0, -2.1, 0])
                grp.add(code)
            t_start = lead + p["start"]
            self.until(t_start - 0.45 if n else 0)
            if cur is None:
                self.play(FadeIn(grp, shift=UP * 0.2), FadeIn(lab), run_time=0.45)
            else:
                self.play(FadeOut(cur), FadeIn(grp, shift=UP * 0.2), FadeIn(lab), run_time=0.45)
            cur = VGroup(grp, lab)
            follow(self, tk, t_start, score=sc, code=None)
            if td is not None:
                follow(self, td, t_start, score=None, code=code, playhead=False, active=AMBER)
                hits = []
                for e in td.events:
                    for tn_ in e["tones"]:
                        col_i = int(round(float(e["start"]) * 8))
                        hits.append((e["start_s"], tn_["midi"], col_i))
                drv = Mobject()

                def tick(m, dt, hits=hits, cells=cells, t0=t_start):
                    t = self.time - t0
                    for st, midi, c in hits:
                        d = cells.get((midi, c))
                        if d is None:
                            continue
                        on = st - 1e-6 <= t < st + 0.2
                        done = t >= st + 0.2
                        d.set_fill(d.get_color(), 1.0 if on else (0.45 if done else 0.0))
                        d.set_stroke(opacity=0.9 if (on or done) else 0.25)
                        d.set_width(0.34 * (1.35 if on else 1.0))
                drv.add_updater(tick)
                self.add(drv)
        self.at_end(0.0)


S_hear_three = type("S_hear_three", (MHear,), {"H": MODULE["scenes"][[s["id"] for s in MODULE["scenes"]].index("hear_three")]["hear"], "__module__": __name__})
S_hear_instr = type("S_hear_instr", (MHear,), {"H": MODULE["scenes"][[s["id"] for s in MODULE["scenes"]].index("hear_instr")]["hear"], "__module__": __name__})
S_hear_thirds = type("S_hear_thirds", (MHear,), {"H": MODULE["scenes"][[s["id"] for s in MODULE["scenes"]].index("hear_thirds")]["hear"], "__module__": __name__})
S_hear_drums = type("S_hear_drums", (DHear,), {"H": MODULE["scenes"][[s["id"] for s in MODULE["scenes"]].index("hear_drums")]["hear"], "__module__": __name__})


# =================================================================================================
# explainer scenes
# =================================================================================================
class S_voices(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Voices and texture", SKY)
        lanes = [("MELODY", "the tune you could sing", CORAL, 1.85, [(0, 0.5), (1, 0.7), (2, 0.9), (3, 0.7), (4, 0.5), (5, 0.8), (6, 1.0), (7, 0.6)]),
                 ("ACCOMPANIMENT", "chords, or a slower middle line", AMBER, 0.5, [(0, 0.3), (2, 0.1), (4, 0.3), (6, 0.1)]),
                 ("BASS LINE", "the lowest voice: the floor", TEAL, -0.85, [(0, -0.3), (2, -0.3), (4, -0.1), (6, -0.3)])]
        cards, blocks = [], []
        for name, desc, col, y, notes in lanes:
            card = panel(13.0, 1.15, PANEL, col).move_to([0, y, 0])
            pl = pill(name, col, 24).move_to([-5.1, y, 0])
            ds = T(desc, 24, DIM)
            if ds.width > 4.2:
                ds.scale_to_fit_width(4.2)
            ds.move_to([-3.0 + ds.width / 2 + 0.0, y, 0]).align_to([-3.1, 0, 0], LEFT)
            bl = VGroup()
            for i, dy in notes:
                wdt = 0.55 if name == "MELODY" else (1.0 if name == "ACCOMPANIMENT" else 1.0)
                bl.add(RoundedRectangle(width=wdt, height=0.22, corner_radius=0.08, fill_color=col, fill_opacity=0.9, stroke_width=0).move_to([1.75 + i * 0.6 + (0.2 if wdt > 0.6 else 0), y + dy * 0.7, 0]))
            cards.append(VGroup(card, pl, ds))
            blocks.append(bl)
        t0 = {"v": None}
        allb = VGroup(*blocks)

        def sweep(m):
            if t0["v"] is None:
                t0["v"] = self.time
            head_x = 1.5 + ((self.time - t0["v"]) * 1.6) % 5.2
            for b in m:
                for r in b:
                    r.set_fill(r.get_color(), 0.3 + 0.7 * max(0, 1 - abs(r.get_x() - head_x) / 0.9))
        drv = Mobject()
        drv.add_updater(lambda m: sweep(allb))
        self.word("voice", 1)
        self.word("melody", 1)
        self.play(FadeIn(cards[0], shift=RIGHT * 0.4), FadeIn(blocks[0]), run_time=0.6)
        self.add(drv)
        self.word("lowest", 1)
        self.play(FadeIn(cards[2], shift=RIGHT * 0.4), FadeIn(blocks[2]), run_time=0.6)
        self.word("accompaniment", 1)
        self.play(FadeIn(cards[1], shift=RIGHT * 0.4), FadeIn(blocks[1]), run_time=0.6)
        self.word("texture", 1)
        tx = pill("TEXTURE = all the voices together", SKY, 28).move_to([0, -2.25, 0])
        self.play(FadeIn(tx, shift=UP * 0.3, scale=0.9), run_time=0.5)


class S_second(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Writing voices with V:", VIOLET)
        rows_txt = ['V:1 clef=treble name="Melody"', 'V:2 clef=bass name="Bass"', "K:C", "V:1", "e d c B | c4 |]", "V:2", "C, G, C, G, | C,4 |]"]
        cols = [SKY, SKY, SKY, CORAL, INK, TEAL, INK]
        rows = VGroup(*[T(s, 32, c, font=MONO) for s, c in zip(rows_txt, cols)]).arrange(DOWN, aligned_edge=LEFT, buff=0.12)
        pn = panel(9.9, rows.height + 0.5, PANEL, DIM).move_to([-1.9, -0.15, 0])
        rows.move_to(pn).align_to(pn, LEFT).shift(RIGHT * 0.35)
        self.play(FadeIn(pn), run_time=0.3)
        self.play(AddTextLetterByLetter(rows[0], time_per_char=0.03), AddTextLetterByLetter(rows[1], time_per_char=0.03), run_time=1.1)
        self.add(rows)
        r0 = rows_txt[0]
        parts = [("id", 2, 3, "id", SKY), ("clef", 4, 15, "staff", AMBER), ("name", 16, 29, "label", TEAL)]
        self.word("id", 1)
        marks = []
        for w, a, b, lab_t, col in parts:
            self.word(w, 1)
            bx = box(span(rows[0], r0, a, b), col, w=4)
            lab = pill(lab_t, col, 22)
            lab.move_to([bx.get_center()[0], 2.1, 0])
            marks.append(VGroup(bx, lab))
            self.play(Create(bx), FadeIn(lab, shift=DOWN * 0.2), run_time=0.4)
        # keep the three labels from overlapping: spread them if needed
        self.word("body", 1)
        self.play(*[FadeOut(m) for m in marks], rows[0].animate.set_opacity(0.35), rows[1].animate.set_opacity(0.35), rows[2].animate.set_opacity(0.35), run_time=0.4)
        b1 = box(VGroup(rows[3], rows[4]), CORAL, buff=0.08)
        self.play(Create(b1), run_time=0.4)
        self.word("two", 1)
        b2 = box(VGroup(rows[5], rows[6]), TEAL, buff=0.08)
        self.play(Create(b2), run_time=0.4)
        self.word("bars", 1)
        self.play(*[r.animate.set_opacity(1) for r in rows[:3]], run_time=0.3)
        n1 = pill("2 bars", CORAL, 24).move_to([5.3, rows[4].get_y(), 0])
        n2 = pill("2 bars", TEAL, 24).move_to([5.3, rows[6].get_y(), 0])
        eq = T("the same", 28, INK, weight=BOLD)
        self.play(FadeIn(n1, scale=1.4), FadeIn(n2, scale=1.4), run_time=0.4)
        eq.next_to(VGroup(n1, n2), DOWN, buff=0.35)
        self.play(FadeIn(eq, shift=UP * 0.2), run_time=0.4)


class S_bars(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Same bars in every voice", AMBER)
        cw = 2.3
        x0 = -4.6
        y1, y2 = 1.2, -0.3
        lanes = []
        for y, name, col, nb in ((y1, "V:1", CORAL, 4), (y2, "V:2", TEAL, 3)):
            tg = pill(name, col, 24).move_to([-5.9, y, 0])
            cells = VGroup()
            for b in range(4):
                c = RoundedRectangle(width=cw - 0.1, height=0.9, corner_radius=0.12, fill_color=PANEL, fill_opacity=1, stroke_color=DIM, stroke_width=2).move_to([x0 + cw * (b + 0.5), y, 0])
                cells.add(c)
            notes = VGroup()
            for b in range(nb):
                for i in range(4):
                    notes.add(RoundedRectangle(width=0.36, height=0.2, corner_radius=0.06, fill_color=col, fill_opacity=0.9, stroke_width=0).move_to([x0 + cw * b + 0.3 + i * 0.5, y + [0.15, -0.05, 0.2, 0.0][i], 0]))
            lanes.append((tg, cells, notes))
        nums = VGroup(*[T(f"bar {b + 1}", 22, DIM).move_to([x0 + cw * (b + 0.5), 2.15, 0]) for b in range(4)])
        self.play(FadeIn(nums), *[FadeIn(g, shift=RIGHT * 0.3) for tg, cells, _ in lanes for g in (tg, cells)], run_time=0.6)
        self.play(*[FadeIn(n) for _, _, n in lanes], run_time=0.4)
        self.word("count", 1)
        ph = Line([x0, 2.0, 0], [x0, -0.9, 0], stroke_width=5, color=AMBER)
        self.play(Create(ph), run_time=0.3)
        self.play(ph.animate.shift(RIGHT * cw * 3), run_time=cw * 3 / 2.2, rate_func=linear)
        miss = RoundedRectangle(width=cw - 0.1, height=0.9, corner_radius=0.12, stroke_color=CORAL, stroke_width=4, fill_opacity=0.12, fill_color=CORAL).move_to([x0 + cw * 3.5, y2, 0])
        q = T("?", 44, CORAL, weight=BOLD).move_to(miss)
        self.word("fewer", 1)
        self.play(Create(miss), FadeIn(q), run_time=0.5)
        self.play(Wiggle(q), run_time=0.5)
        self.word("stop", 1)
        self.play(ph.animate.shift(RIGHT * cw), run_time=cw / 2.2, rate_func=linear)
        msg = T("voice 2 stopped a bar early", 32, CORAL, weight=BOLD).move_to([0, -1.55, 0])
        self.play(FadeIn(msg, shift=UP * 0.2), run_time=0.4)
        self.hold(0.6)
        tip = T("count the bars of every voice", 30, INK, weight=BOLD).move_to([0, -2.3, 0])
        self.play(FadeIn(tip, shift=UP * 0.2), run_time=0.4)


class S_score(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Drawing voices: %%score", TEAL)
        gap = 0.13
        # left: separate staves
        lc, rc = -3.5, 3.5
        w = 5.2
        cl = T("%%score 1 2", 36, SKY, font=MONO, weight=BOLD).move_to([lc, 2.25, 0])
        cr = T("%%score (1 2)", 36, AMBER, font=MONO, weight=BOLD).move_to([rc, 2.25, 0])
        s1 = staff_lines(lc - w / 2, lc + w / 2, 1.15, gap)
        s2 = staff_lines(lc - w / 2, lc + w / 2, -0.05, gap)
        g1 = T("\U0001D11E", 56, INK, font=SYMBOLS).move_to([lc - w / 2 + 0.4, 1.12, 0])
        g2 = T("\U0001D122", 56, INK, font=SYMBOLS).move_to([lc - w / 2 + 0.4, -0.02, 0])
        n1 = VGroup(*[head(lc - 1.0 + i * 0.9, 1.15 + dy, CORAL) for i, dy in enumerate((0.14, 0.28, 0.42))])
        n2 = VGroup(*[head(lc - 1.0 + i * 0.9, -0.05 + dy, TEAL) for i, dy in enumerate((-0.14, -0.28, 0.0))])
        t1 = T("1", 28, CORAL, weight=BOLD).move_to([lc + w / 2 + 0.3, 1.15, 0])
        t2 = T("2", 28, TEAL, weight=BOLD).move_to([lc + w / 2 + 0.3, -0.05, 0])
        cap1 = T("each voice on its own staff", 26, DIM).move_to([lc, -0.95, 0])
        left = VGroup(s1, s2, g1, g2, n1, n2, t1, t2)
        self.word("score", 1)
        self.play(FadeIn(cl, shift=DOWN * 0.2), run_time=0.4)
        self.word("top", 1)
        self.play(Create(s1), Create(s2), FadeIn(g1), FadeIn(g2), run_time=0.6)
        self.play(FadeIn(n1, shift=UP * 0.1), FadeIn(n2, shift=UP * 0.1), FadeIn(t1), FadeIn(t2), FadeIn(cap1), run_time=0.6)
        self.word("swaps", 1)
        cl2 = T("%%score 2 1", 36, SKY, font=MONO, weight=BOLD).move_to(cl)
        self.play(Transform(cl, cl2), n1.animate.shift(DOWN * 1.2), n2.animate.shift(UP * 1.2), t1.animate.shift(DOWN * 1.2), t2.animate.shift(UP * 1.2), run_time=0.9)
        self.hold(0.5)
        # right: one shared staff
        self.word("brackets", 1)
        sr = staff_lines(rc - w / 2, rc + w / 2, 0.55, gap)
        gb = T("\U0001D122", 56, INK, font=SYMBOLS).move_to([rc - w / 2 + 0.4, 0.58, 0])
        hi = VGroup(*[head(rc - 1.0 + i * 0.9, 0.55 + dy, CORAL) for i, dy in enumerate((1.05, 1.19, 1.33))])
        ledgers = VGroup(*[Line([rc - 1.0 + i * 0.9 - 0.2, 0.55 + y, 0], [rc - 1.0 + i * 0.9 + 0.2, 0.55 + y, 0], stroke_width=2.5, color=DIM) for i in range(3) for y in (0.42, 0.56, 0.7, 0.84, 0.98, 1.12)[: 3 + i]])
        lo = VGroup(*[head(rc - 1.0 + i * 0.9 + 0.45, 0.55 + dy, TEAL) for i, dy in enumerate((-0.14, 0.0))])
        brk = Brace(VGroup(sr, hi), direction=LEFT, color=AMBER) if False else None
        self.play(FadeIn(cr, shift=DOWN * 0.2), Create(sr), FadeIn(gb), run_time=0.6)
        self.play(FadeIn(ledgers), FadeIn(hi, shift=UP * 0.1), FadeIn(lo, shift=UP * 0.1), run_time=0.6)
        cap2 = T("one staff, one clef: high notes on ledger lines", 24, DIM).move_to([rc, -0.45, 0])
        if cap2.width > 5.8:
            cap2.scale_to_fit_width(5.8)
        self.play(FadeIn(cap2), run_time=0.4)
        self.word("sound", 1)
        sd = pill("the sound is the same either way", TEAL, 30).move_to([0, -1.7, 0])
        self.play(FadeIn(sd, shift=UP * 0.3, scale=0.9), run_time=0.5)


class S_instruments(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Instruments: %%MIDI program", AMBER)
        rt = ["V:1", "%%MIDI program 73", "c e g e | c f a f |]", "V:2", "%%MIDI program 48", "G2 E2 | A2 F2 |]"]
        cols = [CORAL, DIM, INK, TEAL, DIM, INK]
        rows = VGroup(*[T(s, 28, c, font=MONO) for s, c in zip(rt, cols)]).arrange(DOWN, aligned_edge=LEFT, buff=0.14)
        pn = panel(6.9, rows.height + 0.55, PANEL, DIM).move_to([-3.45, 0.55, 0])
        rows.move_to(pn).align_to(pn, LEFT).shift(RIGHT * 0.35)
        gm = [("0", "Piano", INK), ("24", "Nylon guitar", AMBER), ("32", "Acoustic bass", TEAL), ("40", "Violin", CORAL),
              ("42", "Cello", PINK), ("48", "String ensemble", VIOLET), ("73", "Flute", SKY)]
        items = VGroup()
        for num, name, col in gm:
            n = T(num, 28, col, font=MONO, weight=BOLD)
            t = T(name, 28, INK)
            items.add(VGroup(n, t))
        for it in items:
            it[0].move_to(ORIGIN)
        col_n, col_t = [], []
        tab = VGroup()
        for i, it in enumerate(items):
            y = 2.0 - i * 0.58
            it[0].move_to([2.1 + 0.3, y, 0])
            it[0].align_to([2.1, 0, 0], LEFT)
            it[1].move_to([3.1 + it[1].width / 2, y, 0]).align_to([3.1, 0, 0], LEFT)
            tab.add(it)
        tpn = panel(4.9, 4.7, PANEL, DIM).move_to([4.4, 0.25, 0])
        title = T("General MIDI numbers", 22, DIM).move_to([4.4, 2.35, 0])
        for it in items:
            it.shift(DOWN * 0.0)
        tab.shift(DOWN * 0.0)
        self.play(FadeIn(pn), run_time=0.3)
        self.play(AddTextLetterByLetter(rows, time_per_char=0.03), run_time=1.3)
        self.word("zero", 1)
        self.play(FadeIn(tpn), FadeIn(title), LaggedStart(*[FadeIn(i, shift=LEFT * 0.2) for i in tab], lag_ratio=0.1), run_time=1.0)
        self.play(Indicate(items[0], color=AMBER), run_time=0.5)
        self.word("forty", 1)
        self.play(Indicate(items[3], color=CORAL), run_time=0.6)
        self.word("under", 1)
        b1, b2 = box(rows[1], AMBER), box(rows[4], AMBER)
        self.play(Create(b1), Create(b2), rows[1].animate.set_color(AMBER), rows[4].animate.set_color(AMBER), run_time=0.5)
        under = pill("under the V: line, in the body", AMBER, 24).move_to([-3.45, -1.75, 0])
        self.play(FadeIn(under, shift=UP * 0.2), run_time=0.4)
        self.word("header", 1)
        bad = pill("\u2717  not in the header: the last one wins", CORAL, 24).move_to([-3.0, -2.45, 0])
        if bad.width > 6.6:
            bad.scale_to_fit_width(6.6)
        self.play(FadeIn(bad, shift=UP * 0.2), run_time=0.4)


class S_register(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Choose by job", AMBER)
        ax = Arrow([-5.6, -1.4, 0], [-5.6, 2.1, 0], color=DIM, stroke_width=5, buff=0)
        hi_t = T("high", 24, DIM).move_to([-6.1, 2.35, 0])
        lo_t = T("low", 24, DIM).move_to([-6.15, -1.7, 0])
        bands = [("MELODY: clear, singing", "flute", CORAL, 1.55), ("ACCOMPANIMENT: in between", "strings", AMBER, 0.4), ("BASS: low and deep", "acoustic bass", TEAL, -0.75)]
        els = []
        for name, ins, col, y in bands:
            e = Ellipse(width=6.6, height=0.95, fill_color=col, fill_opacity=0.22, stroke_color=col, stroke_width=4).move_to([-1.2, y, 0])
            t = T(name, 26, INK, weight=BOLD).move_to([-1.2, y + 0.1, 0])
            i = T(ins, 20, col).move_to([-1.2, y - 0.25, 0])
            els.append(VGroup(e, t, i))
        self.play(GrowArrow(ax), FadeIn(hi_t), FadeIn(lo_t), run_time=0.5)
        self.word("melody", 1)
        self.play(FadeIn(els[0], scale=0.8), run_time=0.5)
        self.word("low", 1)
        self.play(FadeIn(els[2], scale=0.8), run_time=0.5)
        self.word("between", 1)
        self.play(FadeIn(els[1], scale=0.8), run_time=0.5)
        self.word("blur", 1)
        a = Circle(radius=0.85, fill_color=SKY, fill_opacity=0.35, stroke_color=SKY, stroke_width=4).move_to([4.1, 0.5, 0])
        b = Circle(radius=0.85, fill_color=PINK, fill_opacity=0.35, stroke_color=PINK, stroke_width=4).move_to([4.9, 0.5, 0])
        cap = T("two similar sounds,", 24, INK, weight=BOLD).move_to([4.6, -0.75, 0])
        cap2 = T("same register: blur", 24, CORAL, weight=BOLD).next_to(cap, DOWN, buff=0.1)
        self.play(FadeIn(a, scale=0.6), FadeIn(b, scale=0.6), run_time=0.5)
        self.play(a.animate.shift(RIGHT * 0.25), b.animate.shift(LEFT * 0.25), FadeIn(cap), FadeIn(cap2), run_time=0.5)


class S_roots(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Bass lines and arpeggios", TEAL)
        cw = 2.3
        x0 = -4.6
        chords = ["C", "F", "G", "C"]
        notes = {"C": ["G", "E", "C"], "F": ["C", "A", "F"], "G": ["D", "B", "G"]}
        cb, rb = VGroup(), VGroup()
        for i, c in enumerate(chords):
            x = x0 + cw * (i + 0.5)
            cb.add(VGroup(RoundedRectangle(width=cw - 0.15, height=0.8, corner_radius=0.12, fill_color=PANEL, fill_opacity=1, stroke_color=AMBER, stroke_width=3),
                          T(c, 40, AMBER, weight=BOLD)).move_to([x, 1.65, 0]))
            rb.add(VGroup(Circle(radius=0.36, fill_color=TEAL, fill_opacity=0.95, stroke_width=0), T(c, 34, BG, weight=BOLD)).move_to([x, 0.45, 0]))
        cl = T("chords", 24, AMBER, weight=BOLD).move_to([-6.1, 1.65, 0])
        rl = T("bass", 24, TEAL, weight=BOLD).move_to([-6.1, 0.45, 0])
        self.play(LaggedStart(*[FadeIn(c, shift=DOWN * 0.2) for c in cb], lag_ratio=0.15), FadeIn(cl), run_time=0.8)
        self.word("root", 1)
        self.play(Indicate(cb[0], color=AMBER), run_time=0.5)
        arrows = VGroup()
        for i in range(4):
            arrows.add(Arrow(cb[i].get_bottom() + DOWN * 0.02, rb[i].get_top() + UP * 0.05, color=INK, stroke_width=4, buff=0.05, max_tip_length_to_length_ratio=0.35))
        self.word("beat", 1)
        self.play(FadeIn(rl), LaggedStart(*[AnimationGroup(GrowArrow(arrows[i]), FadeIn(rb[i], scale=0.5)) for i in range(4)], lag_ratio=0.25), run_time=1.2)
        self.word("arpeggio", 1)
        dv = Line([-6.4, -0.3, 0], [6.4, -0.3, 0], stroke_width=2, color=DIM)
        self.play(Create(dv), run_time=0.3)
        # block chord
        pos = {"G": -0.8, "E": -1.4, "C": -2.0}
        blk = VGroup(*[VGroup(Circle(radius=0.28, fill_color=VIOLET, fill_opacity=0.9, stroke_width=0), T(n, 28, BG, weight=BOLD)).move_to([-4.3, y, 0]) for n, y in pos.items()])
        bl = T("block: together", 24, VIOLET, weight=BOLD).move_to([-4.3, -2.55, 0])
        self.play(LaggedStart(*[FadeIn(b, scale=0.5) for b in blk], lag_ratio=0.05), FadeIn(bl), run_time=0.6)
        seq = ["C", "E", "G", "E"]
        arp = VGroup()
        for i, n in enumerate(seq):
            arp.add(VGroup(Circle(radius=0.28, fill_color=SKY, fill_opacity=0.9, stroke_width=0), T(n, 28, BG, weight=BOLD)).move_to([-0.8 + i * 1.5, pos[n], 0]))
        lines = VGroup(*[Line(arp[i].get_center(), arp[i + 1].get_center(), stroke_width=3, color=SKY, buff=0.28) for i in range(3)])
        al = T("arpeggio: one after another", 24, SKY, weight=BOLD).move_to([1.7, -2.55, 0])
        self.play(LaggedStart(*[FadeIn(a, scale=0.5) for a in arp], lag_ratio=0.3), Create(lines), FadeIn(al), run_time=1.2)


class S_thirds(VScene):
    def build(self):
        self.speaker("Professor Finch")
        self.heading("Harmony a third above", PINK)
        letters = ["C", "D", "E", "F", "G", "A", "B", "C"]
        x = lambda i: -4.9 + i * 1.4
        row = VGroup(*[VGroup(RoundedRectangle(width=1.05, height=0.8, corner_radius=0.12, fill_color=PANEL, fill_opacity=1, stroke_color=DIM, stroke_width=2), T(l, 34, INK, weight=BOLD)).move_to([x(i), 0.2, 0]) for i, l in enumerate(letters)])
        self.play(LaggedStart(*[FadeIn(r, shift=UP * 0.2) for r in row], lag_ratio=0.08), run_time=0.8)
        mel = VGroup(Circle(radius=0.3, fill_color=CORAL, fill_opacity=1, stroke_width=0), T("1", 26, BG, weight=BOLD)).move_to([x(0), 1.5, 0])
        har = VGroup(Circle(radius=0.3, fill_color=AMBER, fill_opacity=1, stroke_width=0), T("2", 26, BG, weight=BOLD)).move_to([x(2), -1.1, 0])
        ml = T("melody", 22, CORAL, weight=BOLD).next_to(mel, RIGHT, buff=0.15)
        hl = T("harmony", 22, AMBER, weight=BOLD).next_to(har, RIGHT, buff=0.15)
        self.word("count", 1)
        self.play(FadeIn(mel, scale=0.5), FadeIn(ml), run_time=0.4)
        cnt = VGroup(*[T(str(k + 1), 28, SKY, weight=BOLD).move_to([x(k), -0.55, 0]) for k in range(3)])
        self.play(LaggedStart(*[FadeIn(c, scale=1.5) for c in cnt], lag_ratio=0.3), run_time=0.9)
        self.play(FadeIn(har, scale=0.5), FadeIn(hl), run_time=0.4)
        third = T("a third: C, D, E", 28, SKY, weight=BOLD).move_to([0.0, 2.3, 0])
        self.play(FadeIn(third, shift=DOWN * 0.2), run_time=0.4)
        self.play(FadeOut(cnt), FadeOut(ml), FadeOut(hl), run_time=0.3)
        self.word("parallel", 1)
        for i in (1, 2, 3, 4):
            self.play(mel.animate.move_to([x(i), 1.5, 0]), har.animate.move_to([x(i + 2), -1.1, 0]), run_time=0.45)
            self.hold(0.15)
        ok = pill("parallel thirds: sweet", TEAL, 28).move_to([-2.6, -2.1, 0])
        self.play(FadeIn(ok, shift=UP * 0.2), run_time=0.4)
        self.word("avoid", 1)
        self.play(FadeOut(ok), mel.animate.move_to([x(0), 1.5, 0]), har.animate.move_to([x(1), -1.1, 0]), run_time=0.7)
        clash = pill("a step above: clash!", CORAL, 28).move_to([-2.6, -2.1, 0])
        self.play(FadeIn(clash, shift=UP * 0.2), Wiggle(har), run_time=0.6)


class S_drums(VScene):
    def build(self):
        self.speaker("Aria")
        self.heading("Drums", CORAL)
        rt = ["%%MIDI drummap C 36", "%%MIDI drummap c 38", "%%MIDI drummap ^g 42", 'V:2 clef=perc name="Drums"', "K:clef=perc", "%%MIDI channel 10", "[C^g] ^g [c^g] ^g"]
        cols = [DIM, DIM, DIM, SKY, VIOLET, AMBER, INK]
        rows = VGroup(*[T(s, 26, c, font=MONO) for s, c in zip(rt, cols)]).arrange(DOWN, aligned_edge=LEFT, buff=0.14)
        pn = panel(rows.width + 0.6, rows.height + 0.5, PANEL, DIM).move_to([-3.45, 0.1, 0])
        rows.move_to(pn)
        self.play(FadeIn(pn), run_time=0.3)
        self.play(AddTextLetterByLetter(rows, time_per_char=0.02), run_time=1.4)
        self.word("perc", 1)
        b = box(VGroup(rows[3], rows[4]), VIOLET)
        self.play(Create(b), run_time=0.4)
        self.word("channel", 1)
        b2 = box(rows[5], AMBER)
        self.play(Transform(b, b2), run_time=0.4)
        cards = []
        defs = [("C", "36", "KICK", CORAL, 1.55), ("c", "38", "SNARE", AMBER, 0.6), ("^g", "42", "HI-HAT", TEAL, -0.35)]
        for sym, num, name, col, y in defs:
            card = panel(4.6, 0.8, PANEL, col).move_to([4.5, y, 0])
            c = VGroup(T(sym, 34, col, font=MONO, weight=BOLD), T(f"= {num}", 30, INK, font=MONO), T(name, 30, col, weight=BOLD)).arrange(RIGHT, buff=0.3).move_to(card)
            cards.append(VGroup(card, c))
        self.word("drum", 1)
        self.word("kick", 1)
        bm = box(VGroup(rows[0], rows[1], rows[2]), DIM)
        self.play(Transform(b, bm), FadeIn(cards[0], shift=LEFT * 0.3), run_time=0.5)
        self.word("snare", 1)
        self.play(FadeIn(cards[1], shift=LEFT * 0.3), run_time=0.5)
        self.word("forty", 1)
        self.play(FadeIn(cards[2], shift=LEFT * 0.3), run_time=0.5)
        self.word("chord", 1)
        bc = box(rows[6], CORAL)
        self.play(Transform(b, bc), run_time=0.4)
        ch = pill("kick + hi-hat together = a chord", CORAL, 24).move_to([4.2, -1.45, 0])
        self.play(FadeIn(ch, shift=UP * 0.2), run_time=0.4)


class S_drumtip(VScene):
    def build(self):
        self.speaker("Leo")
        self.heading("Drum voice: one more line", AMBER)
        rt = ["V:2", "K:clef=perc", "%%MIDI channel 10", "[C^g] ^g [c^g] ^g"]
        rows = VGroup(*[T(s, 36, c, font=MONO) for s, c in zip(rt, [CORAL, TEAL, AMBER, INK])]).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        pn = panel(rows.width + 0.8, rows.height + 0.6, PANEL, DIM).move_to([0, 0.5, 0])
        rows.move_to(pn)
        ghost = RoundedRectangle(width=rows[1].width + 0.3, height=0.6, corner_radius=0.1, stroke_color=DIM, stroke_width=3).move_to(rows[1])
        self.play(FadeIn(pn), FadeIn(rows[0]), FadeIn(rows[2]), FadeIn(rows[3]), Create(ghost), run_time=0.7)
        self.word("must", 1)
        self.play(FadeOut(ghost), AddTextLetterByLetter(rows[1], time_per_char=0.05), run_time=0.8)
        self.play(Create(box(rows[1], TEAL)), run_time=0.4)
        self.word("without", 1)
        warn = pill("\u26A0  drum map ignored", CORAL, 30).move_to([0, -1.9, 0])
        self.play(rows[1].animate.set_color(DIM), FadeIn(warn, shift=UP * 0.3, scale=0.9), run_time=0.5)
        self.play(Wiggle(warn), run_time=0.6)
