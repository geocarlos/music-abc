"""Module 8 - Tune books. Pure data; see m01.py for the keys."""


def tune(title, body, key="C", meter="4/4", unit="1/4", q="1/4=96", x=1):
    return f"X:{x}\nT:{title}\nM:{meter}\nL:{unit}\nQ:{q}\nK:{key}\n{body}"


MODULE = dict(
    id="m08",
    number=8,
    title="Music ABC - Module 8 - Tune books",
    tagline="Many tunes in one file: X numbers and blank lines, metadata, order and numbering, splitting, merging and cleaning.",
    intro_s=3.6,
    bpm=120,
    scenes=[
        dict(id="title", who="Aria", bed="intro", chapter="Welcome back",
             opening=dict(num=8, head="Tune books", sub="Many tunes, one file", color="#B5E48C",
                          motif=[("1", "#B5E48C", 1), ("2", "#4CC9F0", 3), ("3", "#FF8FAB", 5)], big=150),
             say="Welcome back! {pause 0.5} So far, you wrote one tune at a time. Now let's put many tunes in one file, "
                 "and keep that file tidy.",
             sfx=[dict(sound="gen:impact", offset=0.2, gain_db=-8), dict(sound="gen:pop", offset=1.6, gain_db=-10),
                  dict(sound="gen:pop", offset=2.1, gain_db=-10), dict(sound="gen:pop", offset=2.6, gain_db=-10)]),
        dict(id="book", who="Aria", bed="light", tr="circleopen", chapter="Many tunes, one file",
             say="A tune book is just one ABC file that holds many tunes. Each tune starts with its own X line, a reference number, "
                 "and that number must be different in every tune of the file. "
                 "Comments at the very top, before the first X, make an optional file header."),
        dict(id="hear_book", bed="off",
             hear=dict(parts=[dict(abc=tune("Harbour Lilt", "D2 F A2 F | d3 A3 | B2 d A2 F | D6 |]", key="D", meter="6/8", unit="1/8", q="3/8=80", x=1),
                                   label="X:1  Harbour Lilt"),
                              dict(abc=tune("Garden Waltz", "G B d | g2 d | e d B | G3 |]", key="G", meter="3/4", q="1/4=108", x=2),
                                   label="X:2  Garden Waltz")],
                       instr="piano", view=dict(title="Two tunes from one book", code=True, code_lines=[0, 1, 6], code_size=34, color="#B5E48C"))),
        dict(id="rules", who="Professor Finch", bed="light", tr="slideleft", chapter="Blank lines and X numbers",
             say="Tunes are separated by blank lines. A blank line ends a tune, so put exactly one between two tunes, and none inside a tune. "
                 "And never repeat an X number. The checker flags both mistakes: a blank line in the middle of a tune, and the same X twice."),
        dict(id="meta", who="Aria", bed="light", tr="wiperight", chapter="Metadata",
             say="Information fields tell a reader about a tune before the first note. T is the title, and a second T line gives another name for the same tune. "
                 "C is the composer, and R is the rhythm, the kind of tune, such as waltz, march or ballad. "
                 "O is the origin, S the source, B the book it comes from, G a group name you choose, and Z who transcribed it. "
                 "Keep every field above the K line."),
        dict(id="consistent", who="Leo", bed="light", tr="slideup",
             say="Pro tip: spell your fields the same way in every tune. If one waltz says waltz, and another says capital Waltz, "
                 "a search or a sort treats them as two kinds of tune. Pick one spelling, and use it everywhere."),
        dict(id="order", who="Aria", bed="light", tr="circleopen", chapter="Order and numbering",
             say="The X number identifies a tune. It is not a rank, and moving a tune does not change it. "
                 "Watch: sort the tunes by title, A to Z, and each X stays with its tune. "
                 "But many readers show it as the tune's number, so after you reorder a book, renumber it from one."),
        dict(id="set", who="Leo", bed="light", tr="slideleft",
             say="To build a set, choose three tunes that contrast, with different meters and keys, and put them in a good order. "
                 "You can even write an index in the file header: comments before the first X, listing the tunes."),
        dict(id="hear_set", bed="off",
             hear=dict(parts=[dict(abc=tune("Birch Walk", "C E G c | B G E C | D F A F | C4 |]", key="C", meter="4/4", q="1/4=104", x=1),
                                   label="1  Birch Walk: 4/4 in C"),
                              dict(abc=tune("Amber Gate", "D F A | d2 A | B A F | D3 |]", key="D", meter="3/4", q="1/4=112", x=2),
                                   label="2  Amber Gate: 3/4 in D")],
                       instr="guitar", view=dict(title="A set that contrasts", code=True, code_lines=[0, 1, 6], code_size=34, color="#FF8FAB"))),
        dict(id="splitmerge", who="Professor Finch", bed="light", tr="wipeleft", chapter="Splitting and merging",
             say="To split a book, cut it at the X lines: each tune, with the file header, becomes a file of its own. "
                 "In the Tune Books screen, Split to new file copies a tune into a new book and leaves the original as it is. "
                 "To merge two books, put the tunes of both in one file. Both books count from one, so the X numbers clash. "
                 "Renumber the merged book, and check that no tune went missing."),
        dict(id="clean", who="Leo", bed="light", tr="slideup", chapter="Cleaning",
             say="Cleaning a book means finding the defects the checker lists, and fixing each one. Three are common: "
                 "a blank line in the middle of a tune, two tunes with the same X number, and a tune with no K line. "
                 "Before a bulk change, keep a backup: the Tune Books screen makes a copy with dot bak at the end of its name. "
                 "In the checkpoint, you tidy one messy book from start to finish."),
        dict(id="quiz", quiz=dict(
            q="What must be different in every tune of a book?",
            opts=["The number after X:", "The title", "The key"], correct=0,
            words=["number", "title", "key"], why="Every X: number is unique in the file", why_word="unique",
            say_q="Quiz time! {pause 0.9} In a tune book, what must be different in every tune? A, the number after X. B, the title. Or C, the key?",
            say_a="The answer is A! Each tune starts with its own X number, and the numbers must be unique in the file. "
                  "Two tunes can share a title or a key, but never an X.")),
        dict(id="recap", who="Aria", bed="light", tr="slideleft", chapter="Recap",
             recap=dict(title="Recap", items=[("One file, many tunes: a unique X: each, a blank line between", "book"),
                                            ("Fields T, C and R, spelled the same way", "fields"),
                                            ("Reorder, then renumber from 1", "order"),
                                            ("Split, merge and clean, with a backup", "split")],
                        next="NEXT: writing with AI  \u25B6"),
             say="Let's recap. A tune book is one file with many tunes, each with its own X, and one blank line between them. "
                 "Title, composer and rhythm help you find things, so spell them the same way. Reorder, then renumber from one. "
                 "Split, merge and clean, and keep a backup. Next: writing with AI!"),
        dict(id="outro", outro=dict(title="Next: Module 9", subtitle="Writing with AI", accent="#B5E48C")),
    ],
)
