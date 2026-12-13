---
id: m8-l4
title: "Splitting, merging, cleaning"
module: 8
order: 4
kind: lesson
prereqs: [m8-l3]
estimatedMinutes: 9
objectives: ["Take one tune out of a book as a file of its own", "Merge two books so that every X: is unique and no tune is lost", "Clean a messy file: a blank line inside a tune, a repeated X: and a missing K:"]
outcomes: [O6]
glossary: [split, merge, renumbering, lint]
---
## Key point
To **split** a book, cut it at the `X:` lines: each tune, with the file header, becomes a file of its own. In the Tune Books screen (**Tune Books** in the top bar), **Split to new file** on a tune row copies that tune into a new book and leaves the original as it is. In the exercises there is only one text, so **Split to new file** there keeps the tune you choose and removes the others. Choose with care: to get the others back, leave the lesson and open it again.

```exercise
type: book
id: m8-l4-s1
prompt: "Take Garden Waltz out of the book: press **Split to new file** on its row and confirm. Check that one tune is left, then press **Check**."
task: "Keep only Garden Waltz."
file: three-tunes.abc
tools: [split]
# The widget can grade one output file: the book that remains. It must hold exactly one tune, and it must be Garden Waltz with its notes unchanged. Splitting into several files is done in the Tune Books screen, not here.
rubric:
  - {check: book.tuneCount, args: {count: 1}, weight: 1, label: "Exactly one tune", failMessage: "The new file should hold exactly one tune, with one X: line.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:2
          T:Garden Waltz
          M:3/4
          L:1/4
          K:G
          G B d | g2 d | e d B | G3 |]
    weight: 2
    label: "The tune is Garden Waltz, unchanged"
    failMessage: "Keep Garden Waltz, the 3/4 tune, with its title and notes."
  - {check: book.xUnique, weight: 1, label: "One X: line", failMessage: "The file needs exactly one X: line."}
  - {check: parse.noPrescanErrors, weight: 1, label: "The file is clean", failMessage: "Fix what the checker lists."}
solution: |
  % Three tunes in three meters, written for this course

  X:2
  T:Garden Waltz
  M:3/4
  L:1/4
  K:G
  G B d | g2 d | e d B | G3 |]
hints: ["Press Split to new file on the Garden Waltz row, the tune in 3/4.", "If you kept the wrong tune, leave the lesson and open it again to get the whole book back (or, after three failed checks, Skip with help shows Try again)."]
success: "A file with exactly one tune. In the Tune Books screen the original book would still be there too."
```

## Key point
To **merge** two books, put the tunes of both in one file. Both books number their tunes from 1, so after a merge the `X:` numbers clash. Renumber the merged book from 1. The **Merge...** button does this for you. Also check that no tune went missing: the merged book should hold every tune of both.

The exercise below starts with the first book, which has two tunes. Next to **Merge with** you will find a book named `merge-second`: choose it and press **Merge...**.

```exercise
type: book
id: m8-l4-s2
prompt: "Merge the second book into this one: choose `merge-second` in the **Merge with** list and press **Merge...**. The book should end up with four tunes, numbered 1 to 4. Then press **Check**."
task: "Merge two books of two tunes each into one book of four."
file: merge-first.abc
mergeFile: merge-second.abc
tools: [merge, renumber]
# The second book is a fixture offered by the widget (mergeFile), so every learner merges the same two books. preserved holds both originals: a merge that drops a tune fails it, and a hand merge that leaves the X: numbers repeated fails xUnique.
rubric:
  - {check: book.tuneCount, args: {count: 4}, weight: 1, label: "Four tunes", failMessage: "Two books of two tunes make a book of four.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Clock Tower
          M:4/4
          L:1/4
          K:C
          E G c G | F A d A | G B d B | c4 |]

          X:2
          T:Moss Path
          M:3/4
          L:1/4
          K:D
          F A d | A2 F | G B d | A3 |]
        - |
          X:1
          T:Quay Side
          M:6/8
          L:1/8
          K:G
          B2 d g2 d | e3 B3 | A2 c e2 c | G6 |]

          X:2
          T:Hill Top
          M:4/4
          L:1/4
          K:F
          A c f c | B d g d | c e a e | f4 |]
    weight: 2
    label: "All four original tunes are there"
    failMessage: "Every tune of both books must be in the merged book, with its title and notes."
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1 to 4", failMessage: "Renumber X: so the tunes are 1, 2, 3, 4."}
  - {check: parse.noPrescanErrors, weight: 1, label: "The file is clean", failMessage: "Fix what the checker lists: tunes need a blank line between them."}
solution: |
  % First book: two tunes

  X:1
  T:Clock Tower
  M:4/4
  L:1/4
  K:C
  E G c G | F A d A | G B d B | c4 |]

  X:2
  T:Moss Path
  M:3/4
  L:1/4
  K:D
  F A d | A2 F | G B d | A3 |]

  X:3
  T:Quay Side
  M:6/8
  L:1/8
  K:G
  B2 d g2 d | e3 B3 | A2 c e2 c | G6 |]

  X:4
  T:Hill Top
  M:4/4
  L:1/4
  K:F
  A c f c | B d g d | c e a e | f4 |]
hints: ["Merge with is a list next to the Merge... button. It holds one book, merge-second.", "The merge renumbers for you. After it, the list should show four tunes."]
success: "Four tunes, four different numbers, and nothing lost."
```

```exercise
type: qc
id: m8-l4-s3
prompt: "You merged two books and both started at X:1. Why does the merged book need renumbering?"
mode: single
options:
  - {id: unique, text: "So that every tune has its own X: number. Two tunes with X:1 in one file clash.", explain: "Right. X: must be different in every tune of a file, so the merged tunes are numbered again from 1."}
  - {id: order, text: "So that the tunes play in the order of their numbers.", explain: "No: tunes sit in the file in the order you put them. The number identifies a tune, it does not play it in sequence."}
  - {id: sound, text: "So that the tunes sound higher.", explain: "No: the number says nothing about the music. Pitch comes from K: and the notes."}
answer: [unique]
hints: ["Think about two tunes that both say `X:1` in one file."]
success: "Renumber after every merge, then check that no tune is missing."
```

## Key point
Cleaning a book means finding the defects the checker lists and fixing each one. Three are common: a blank line in the middle of a tune, two tunes with the same `X:` number, and a tune with no `K:` line. Before a bulk change, keep a backup: the Tune Books screen makes a copy of the file, with `.bak` at the end of its name, before it writes.

```exercise
type: book
id: m8-l4-s4
prompt: "This book has three problems. One tune is cut in two by a blank line. Two tunes are numbered `X:1`. The third tune, Cobble Street, has no `K:` line: its home note is C and it has no sharps or flats, so add `K:C` as the last line of its header, above the notes. Fix all three with **Edit file text** or **Renumber X:**, then press **Check**."
task: "Fix the blank line, the repeated X: and the missing K:."
file: messy-three.abc
expect: [BLANK_IN_TUNE, X_DUPLICATE, K_MISSING]
tools: [renumber]
# Three seeded defects, each its own rubric item. preserved keeps all notes and titles, so deleting the lines after the blank line, or a tune, fails; K:C and K:Am both leave the notes as written.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should still hold three tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Fern Walk
          M:4/4
          L:1/4
          K:C
          C E G E | D F A F | E G c G | C4 |]

          X:2
          T:Reed Dance
          M:3/4
          L:1/4
          K:Am
          A B c | e2 c | B A ^G | A3 |]

          X:3
          T:Cobble Street
          M:4/4
          L:1/4
          K:C
          C D E G | A G E C | D E F D | C4 |]
    weight: 1
    label: "All three tunes keep their notes"
    failMessage: "Keep every tune with its title and all its notes. Fix the problems without cutting any music."
  - {check: book.noBlankInTune, weight: 1, label: "No blank line inside a tune", failMessage: "Remove the blank line inside Fern Walk."}
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes still share an X: number."}
  - {check: book.allRender, weight: 1, label: "Every tune has K: and renders", failMessage: "Give Cobble Street its `K:C` line."}
  - {check: parse.noPrescanErrors, weight: 1, label: "No structure errors are left", failMessage: "Fix what the checker lists."}
solution: |
  % Three tunes with three problems

  X:1
  T:Fern Walk
  M:4/4
  L:1/4
  K:C
  C E G E | D F A F |
  E G c G | C4 |]

  X:2
  T:Reed Dance
  M:3/4
  L:1/4
  K:Am
  A B c | e2 c | B A ^G | A3 |]

  X:3
  T:Cobble Street
  M:4/4
  L:1/4
  K:C
  C D E G | A G E C | D E F D | C4 |]
hints: ["Delete the empty line inside Fern Walk, so its music is one block.", "Change the second `X:1` to `X:2`, or press Renumber X: once the other problems are fixed.", "Cobble Street needs `K:C` after its `L:1/4` line."]
success: "A clean book: no blank line in a tune, a number for every tune and a key for every tune."
```
