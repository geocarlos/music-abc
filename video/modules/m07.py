"""Module 7 - Voices and instruments. Pure data; see m01.py for the keys.

Multi-voice examples: `abc` is what is rendered to audio (the renderer takes `program=` / `drums=1` on the V: line), `show` is what the
course teaches (`%%MIDI program` under the V: line, `K:clef=perc` in the drum voice) and what the code panel displays. Same notes, same timing.
"""


def tune(title, voices, audio, q="1/4=80", unit="1/4", score=None, meter="4/4", head=""):
    """voices: list of (id, clef, name, program or None, body). audio=True writes program= on the V: line; False writes %%MIDI lines."""
    ids = " ".join(v[0] for v in voices)
    lines = ["X:1", f"T:{title}", f"M:{meter}", f"L:{unit}", f"Q:{q}"]
    if len(voices) > 1:
        lines.append(f"%%score {score or ids}")
    if head and not audio:
        lines += head.split("\n")
    for vid, clef, name, prog, body in voices:
        extra = ""
        if audio and prog == "drums":
            extra = " drums=1"
        elif audio and prog is not None:
            extra = f" program={prog}"
        lines.append(f'V:{vid} clef={clef} name="{name}"{extra}')
    lines.append("K:C")
    for vid, clef, name, prog, body in voices:
        if len(voices) > 1:
            lines.append(f"V:{vid}")
        if not audio and prog is not None and prog != "drums":
            lines.append(f"%%MIDI program {prog}")
        if prog == "drums":
            if not audio:
                lines += ["K:clef=perc", "%%MIDI channel 10"]
        lines.append(body)
    return "\n".join(lines)


def part(label, voices, **kw):
    return dict(abc=tune("Voices", voices, True, **kw), show=tune("Voices", voices, False, **kw), label=label)


MEL = "c e g e | c f a f |]"
HAR = "G2 E2 | A2 F2 |]"
BAS = "C,2 G,2 | F,2 C,2 |]"
V1 = ("1", "treble", "Melody", None, MEL)
V2 = ("2", "treble", "Harmony", None, HAR)
V3 = ("3", "bass", "Bass", None, BAS)


def prog(v, p):
    return (v[0], v[1], v[2], p, v[4])


DRUM_KEYS = "c2 e2 g2 e2 | B2 d2 g2 d2 |]"
DRUMS_SHOW = "[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |\n[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]"
DRUMS_AUDIO = "[C,,^F,,] ^F,, [D,,^F,,] ^F,, [C,,^F,,] ^F,, [D,,^F,,] ^F,, | [C,,^F,,] ^F,, [D,,^F,,] ^F,, [C,,^F,,] ^F,, [D,,^F,,] ^F,, |]"


def drum_part(label, with_drums):
    keys = ("1", "treble", "Keys", 0, DRUM_KEYS)
    q = "1/4=96"
    if not with_drums:
        return dict(abc=tune("Groove", [keys], True, q=q, unit="1/8"), show=tune("Groove", [keys], False, q=q, unit="1/8"), label=label)
    head = "%%MIDI drummap C 36\n%%MIDI drummap c 38\n%%MIDI drummap ^g 42"
    show = tune("Groove", [keys, ("2", "perc", "Drums", "drums", DRUMS_SHOW)], False, q=q, unit="1/8", head=head)
    audio = tune("Groove", [keys, ("2", "perc", "Drums", "drums", DRUMS_AUDIO)], True, q=q, unit="1/8")
    return dict(abc=audio, show=show, label=label)


MODULE = dict(
    id="m07",
    number=7,
    title="Music ABC - Module 7 - Voices and instruments",
    tagline="Voices and texture, writing a second voice with V:, instruments with %%MIDI program, bass lines, arpeggios and thirds, and drums.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=7, head="Voices and instruments", sub="Layers, sounds and drums", color="#4CC9F0",
                          motif=[("V1", "#FF6B6B", 4), ("V2", "#FFB703", 2), ("V3", "#2EC4B6", 0)], big=130),
             say="Welcome back! {pause 0.5} So far every tune had a single line of notes. Real music is layered. "
                 "Let's write several voices, give each one an instrument, and add a drum beat.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="voices", who="Aria", bed="light", tr="circleopen", chapter="Voices and texture",
             say="Most music has several lines playing at once. Each line is a voice. "
                 "The melody is the tune you could sing. The bass line is the lowest voice, the floor of the music. "
                 "And the accompaniment supports the melody, with chords, or a slower line in the middle. "
                 "Together they make the texture."),
        dict(id="hear_three", bed="off",
             say="Let's hear it. {pause 0.3}",
             hear=dict(parts=[part("Melody alone", [V1], score="1"),
                              part("All three voices", [V1, V2, V3])],
                       instr="piano", view=dict(title="Three voices", color="#4CC9F0", code_size=34))),
        dict(id="second", who="Professor Finch", bed="light", tr="slideleft", chapter="Writing voices with V:",
             say="Each voice is declared in the header with a V line: an id, then clef equals, for its staff, and name equals, for its label. "
                 "In the body, write V one on its own line, with its notes under it. Then V two, and its notes. "
                 "Every voice needs the same number of bars."),
        dict(id="bars", who="Leo", bed="light", tr="slideup",
             say="Pro tip: count the bars of each voice the same way you count beats. If one voice has a bar fewer, "
                 "its notes stop early, and the voices no longer line up."),
        dict(id="score", who="Aria", bed="light", tr="wiperight", chapter="Drawing the voices with %%score",
             say="The score line says how voices are drawn. Score one two puts voice one on the top staff, and voice two below. "
                 "Score two one swaps them. Brackets put both voices on one staff, with a single clef. "
                 "The sound is the same either way."),
        dict(id="instruments", who="Aria", bed="light", tr="circleopen", chapter="Instruments with %%MIDI program",
             say="A voice plays the piano unless you choose another instrument. MIDI program, and a number, chooses one: "
                 "zero is piano, forty is violin. Write it right under the V line of its voice, in the body. "
                 "Not in the header: there it applies to every voice, and the last one wins."),
        dict(id="hear_instr", bed="off",
             say="Listen. {pause 0.3}",
             hear=dict(parts=[part("Piano, piano, piano", [V1, V2, V3]),
                              part("Flute, strings, bass", [prog(V1, 73), prog(V2, 48), prog(V3, 32)])],
                       instr="piano", view=dict(title="Three instruments", color="#FFB703", code_size=34))),
        dict(id="register", who="Leo", bed="light", tr="slideup",
             say="Choose by job. A melody sits in the middle or high register, with a clear, singing sound. A bass sits low, and deep. "
                 "Accompaniment goes in between. Two similar sounds in the same register blur together."),
        dict(id="roots", who="Aria", bed="light", tr="slideleft", chapter="Bass lines and arpeggios",
             say="A bass line usually plays the root of the chord, the note it is named after, on beat one of each bar. "
                 "The chords C, F, G and C give a bass of C, F, G and C. "
                 "An arpeggio plays the notes of a chord one after another, so the accompaniment moves."),
        dict(id="hear_arp", bed="off",
             say="Listen. {pause 0.3}",
             hear=dict(parts=[dict(abc="X:1\nT:Blocks\nM:4/4\nL:1/4\nQ:1/4=84\nK:C\n[CEG]4 | [FAc]4 |]", label="Block chords: all notes together"),
                              dict(abc="X:1\nT:Arpeggio\nM:4/4\nL:1/4\nQ:1/4=84\nK:C\nC E G E | F A c A |]", label="Arpeggio: one after another")],
                       instr="piano", view=dict(title="Block chord or arpeggio", code=True, code_lines=[6], code_size=40, kb=(60, 72), kb_width=9.0, color="#2EC4B6"))),
        dict(id="thirds", who="Professor Finch", bed="light", tr="wipeleft", chapter="Harmony a third above",
             say="A harmony voice can sing a third above the melody. Count the letters: above C, the third is E. "
                 "Move both voices by the same steps, and you get parallel thirds, sweet together. "
                 "But avoid a note just one step above the melody on a strong beat: they rub against each other, and clash."),
        dict(id="hear_thirds", bed="off",
             say="Listen. {pause 0.3}",
             hear=dict(parts=[part("Parallel thirds: sweet", [("1", "treble", "Melody", 73, "c d e f | g e c2 |]"),
                                                              ("2", "treble", "Harmony", 40, "e f g a | b g e2 |]")], q="1/4=84"),
                              part("A step above: clash", [("1", "treble", "Melody", 73, "c2 e2 | g4 |]"),
                                                           ("2", "treble", "Harmony", 40, "d2 f2 | a4 |]")], q="1/4=84")],
                       instr="piano", view=dict(title="Thirds and a clash", color="#FF8FAB", code_size=34))),
        dict(id="drums", who="Aria", bed="light", tr="circleopen", chapter="Drums",
             say="Drums are written like a voice, but the notes are not pitches: each letter is mapped to one drum. "
                 "The voice has clef equals perc, K clef equals perc, and MIDI channel ten. "
                 "The drum map says which letter is which drum: thirty six is the kick, thirty eight the snare, forty two the hi-hat. "
                 "A kick and a hi-hat together are written as a chord."),
        dict(id="hear_drums", bed="off",
             say="Listen. {pause 0.3}",
             hear=dict(parts=[drum_part("The keys alone", False), drum_part("Keys and drums", True)],
                       instr="piano", view=dict(title="A drum groove", color="#FF6B6B"))),
        dict(id="drumtip", who="Leo", bed="light", tr="slideup",
             say="Pro tip: the K clef equals perc line must be inside the drum voice. Without it, the app warns you that the drum map is ignored."),
        dict(id="quiz", quiz=dict(
            q="Where does %%MIDI program go?", opts=["In the header", "At the very end", "Under its V: line"], correct=2,
            words=["header", "end", "under"], why="%%MIDI program N goes under the voice's V: line", why_word="under",
            say_q="Quiz time! {pause 0.9} To give each voice its own instrument, where do you write the MIDI program line? "
                  "A, in the header. B, at the very end of the tune. Or C, right under its V line, in the body?",
            say_a="The answer is C! In the header, one program line would apply to every voice, and the last one would win. "
                  "Under its own V line, each voice gets its own instrument.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("Voices: melody, bass line, accompaniment", "melody"), ("V: declares a voice; same bars in each", "bars"),
                                            ("%%MIDI program N under V: picks the sound", "instrument"), ("Roots, arpeggios, thirds and a drum map", "drum")],
                        next="NEXT: tune books  \u25B6"),
             say="Let's recap. Music is layered: melody, bass line, accompaniment. V lines declare each voice, with the same bars. "
                 "A MIDI program line under each V line picks its instrument. Bass roots, arpeggios, thirds and a drum map finish the job. "
                 "Now write your own trio in the checkpoint! Next: tune books!"),
        dict(id="outro", outro=dict(title="Next: Module 8", subtitle="Tune books", accent="#FF6B6B")),
    ],
)
