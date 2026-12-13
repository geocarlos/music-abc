---
id: m8-l1
title: "Many tunes, one file"
module: 8
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Put several tunes in one file with their own X: numbers", "Separate tunes with a blank line and keep blank lines out of a tune", "Fix a missing blank line and a repeated X: number"]
outcomes: [O6]
glossary: [tune-book, tune, reference-number, header]
---
## Key point
A **tune book** is one `.abc` file that holds many tunes. Each tune starts with its own `X:` line, and the number in it must be different in every tune of the file. A blank line ends a tune, so put one blank line between two tunes and none inside a tune. Comments at the very top of the file, before the first `X:`, form an optional **file header**: leave one blank line between them and the first tune.

```abc
% Three tunes in three meters, written for this course

X:1
T:Harbour Lilt
M:6/8
L:1/8
K:D
D2 F A2 F | d3 A3 | B2 d A2 F | D6 |]

X:2
T:Garden Waltz
M:3/4
L:1/4
K:G
G B d | g2 d | e d B | G3 |]

X:3
T:Brass Steps
M:4/4
L:1/4
K:F
F A c f | e c A F | G B d B | F4 |]
```

## Key point
The next exercises show a book as a list of tunes, one row per tune. **Preview** on each row draws that tune. **Renumber X:** gives every tune its own number, from 1. **Edit file text** opens the whole file as plain text, where you can type and delete lines. **Merge...**, next to a **Merge with** list, adds that book's tunes to this one and renumbers them.

First, put two tunes in one file. The book below has one tune. If you saved a tune to My Tune Book in lesson 1.3, merge it in. If you did not, My Tune Book is empty and merging it says there are no tunes to merge: type a second tune yourself instead.

```exercise
type: book
id: m8-l1-s1
prompt: "Make a book of two tunes. If you saved a tune in lesson 1.3: choose My Tune Book in the **Merge with** list, then press **Merge...**. The merge renumbers the tunes for you. If you did not save a tune in lesson 1.3, merging My Tune Book says there are no tunes to merge. Then press **Edit file text**, add a blank line at the end, then type a second tune of your own with `X:2`, `T:`, `M:`, `L:`, `K:` and at least one bar of notes. When you are done, press **Check**."
task: "Add a second tune to the book, so the file holds two tunes numbered 1 and 2."
startingAbc: |
  % My practice book

  X:1
  T:Lantern Walk
  M:4/4
  L:1/4
  K:C
  C D E G | A G E C | G A c A | G4 |]
tools: [merge, renumber]
# The learner's own tune from lesson 1.3 cannot be graded by name: the rubric asks for any second tune that is clean. The merge brings a tune in from the workspace book (when there is one); the fallback is typing the tune.
rubric:
  - {check: book.tuneCount, args: {min: 2}, weight: 1, label: "At least two tunes", failMessage: "The book needs a second tune.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Lantern Walk
          M:4/4
          L:1/4
          K:C
          C D E G | A G E C | G A c A | G4 |]
    weight: 1
    label: "Lantern Walk is still in the book"
    failMessage: "Keep the tune that was already in the book, with its title and notes."
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1, 2, ...", failMessage: "Number the tunes 1, 2, ... in file order. Renumber X: does it for you."}
  - {check: parse.noPrescanErrors, weight: 1, label: "Tunes are separated by a blank line", failMessage: "Put one blank line between tunes and none inside a tune."}
  - {check: book.allRender, weight: 1, label: "Every tune renders", failMessage: "Fix what the checker lists: each tune needs a K: line and notes that abcjs can read."}
solution: |
  % My practice book

  X:1
  T:Lantern Walk
  M:4/4
  L:1/4
  K:C
  C D E G | A G E C | G A c A | G4 |]

  X:2
  T:Second Walk
  M:4/4
  L:1/4
  K:C
  E G c G | F A d A | G B d B | c4 |]
hints: ["With a saved tune: choose My Tune Book in the Merge with list, then press Merge... If it says there are no tunes to merge, use Edit file text and write the second tune below the first, after one blank line.", "A tune needs at least X:, T:, M:, L:, K: and a line of notes, for example `E G c G | F A d A | G B d B | c4 |]`.", "If two tunes have the same X: number, press Renumber X: in the tune list."]
success: "Two tunes in one file, numbered 1 and 2."
```

## Key point
Two mistakes show up all the time in books. The first is a missing blank line: the next `X:` follows the last line of music at once, so the first tune never properly ends. The second is a repeated `X:` number: every tune needs its own. The checker reports both, and the tune list flags a repeated number with a warning on the row.

```exercise
type: book
id: m8-l1-s2
prompt: "The second tune starts right after the first tune's last line, with no blank line between them. Press **Edit file text**, put one blank line before the `X:2` line, then press **Check**."
task: "Separate the two tunes with a blank line."
file: glued-tunes.abc
expect: [GLUED_TUNES]
tools: [renumber]
# Seeded defect GLUED_TUNES. The pre-scan check fails until the blank line is there; the count and the preserved check stop a fix that removes a tune or changes its notes.
rubric:
  - {check: book.tuneCount, args: {count: 2}, weight: 1, label: "Two tunes", failMessage: "The book should still hold two tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Rooftop Walk
          M:4/4
          L:1/4
          K:C
          C E G c | B G E C |]

          X:2
          T:Stair Steps
          M:3/4
          L:1/4
          K:G
          G A B | d B G | A3 |]
    weight: 1
    label: "Both tunes are unchanged"
    failMessage: "Keep both tunes with their titles and notes. Only add the blank line."
  - {check: parse.noPrescanErrors, weight: 2, label: "A blank line separates the tunes", failMessage: "Put one blank line between the last bar of the first tune and `X:2`."}
solution: |
  % Two tunes where the second one starts with no blank line before it

  X:1
  T:Rooftop Walk
  M:4/4
  L:1/4
  K:C
  C E G c | B G E C |]

  X:2
  T:Stair Steps
  M:3/4
  L:1/4
  K:G
  G A B | d B G | A3 |]
hints: ["Edit file text shows the whole file as text. The new blank line goes between the `|]` line and the `X:2` line.", "Do not remove the X:2 line: both tunes must stay."]
success: "One blank line between the tunes was all it took."
```

```exercise
type: book
id: m8-l1-s3
prompt: "Two tunes in this book are both numbered `X:1`. Give every tune its own number: press **Renumber X:**, or edit the numbers by hand in **Edit file text**. Then press **Check**."
task: "Make every X: number unique, counting 1, 2, 3."
file: repeated-x.abc
expect: [X_DUPLICATE]
tools: [renumber]
# Seeded defect X_DUPLICATE. Either Renumber X: or a hand edit passes; deleting a tune fails the count and the preserved check.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should still hold three tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Paper Boat
          M:3/4
          L:1/4
          K:F
          F A c | f2 c | A G F | F3 |]

          X:2
          T:Tin Roof
          M:4/4
          L:1/4
          K:C
          C D E G | A G E C | D F A F | C4 |]

          X:3
          T:Salt Marsh
          M:6/8
          L:1/8
          K:G
          G2 B d2 B | g3 d3 | e2 d B2 A | G6 |]
    weight: 1
    label: "All three tunes are unchanged"
    failMessage: "Keep every tune with its title and notes. Only the numbers change."
  - {check: book.xUnique, weight: 2, label: "Every X: is unique", failMessage: "Two tunes still share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1, 2, 3", failMessage: "Number the tunes 1, 2, 3 in file order."}
solution: |
  % Three tunes, two of them numbered X:1

  X:1
  T:Paper Boat
  M:3/4
  L:1/4
  K:F
  F A c | f2 c | A G F | F3 |]

  X:2
  T:Tin Roof
  M:4/4
  L:1/4
  K:C
  C D E G | A G E C | D F A F | C4 |]

  X:3
  T:Salt Marsh
  M:6/8
  L:1/8
  K:G
  G2 B d2 B | g3 d3 | e2 d B2 A | G6 |]
hints: ["Renumber X: rewrites every X: line as 1, 2, 3 in the order of the list.", "By hand: the second tune's `X:1` becomes `X:2`."]
success: "Three tunes, three numbers."
```

```exercise
type: qc
id: m8-l1-s4
prompt: "A tune has four lines of music. You want to leave a gap between the second and third line, so you add a blank line there. What happens?"
mode: single
options:
  - {id: ends, text: "The blank line ends the tune. The last two lines are no longer part of it, and the checker reports a blank line inside a tune.", explain: "Right. A blank line always ends a tune, so the music after it is cut off from its header."}
  - {id: fine, text: "Nothing. The tune goes on until the next X: line.", explain: "Not quite: a blank line ends a tune wherever it is. The next X: line is not what ends it."}
  - {id: header, text: "It only matters in the header, not in the music.", explain: "It matters everywhere in a tune. The header and the music are one run of lines, and a blank line cuts them anywhere."}
answer: [ends]
hints: ["Remember the rule: one blank line between tunes, none inside a tune."]
success: "A blank line ends a tune. Keep them between tunes only."
```
