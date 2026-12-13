---
id: m8-l3
title: "Organizing: order, numbering, indexing"
module: 8
order: 3
kind: lesson
prereqs: [m8-l2]
estimatedMinutes: 8
objectives: ["Reorder the tunes of a book and renumber them", "Choose three contrasting tunes and order them as a set", "Write an index in the file header"]
outcomes: [O6]
glossary: [renumbering, index, contrast]
---
## Key point
The `X:` number identifies a tune. It is not a rank, and moving a tune does not change it. But many readers show it as the tune's number, so after you reorder a book, renumber it from 1 so the numbers follow the order of the file.

In the exercise below, each row of the tune list has a drag handle, a **Move up** button and a **Move down** button. Drag a row by its handle, or use the buttons. **Renumber X:** gives every tune its number, from 1.

```exercise
type: book
id: m8-l3-s1
prompt: "Put the four tunes in title order, A to Z, then renumber them 1 to 4. Use the Move up and Move down buttons or drag the rows. Then press **Check**."
task: "Sort the tunes by title and renumber them."
file: shelf.abc
tools: [reorder, renumber]
# The numbers in the starting book are unique but out of order. Reordering alone leaves them out of order; renumbering alone leaves the titles unsorted; both are checked.
rubric:
  - {check: book.tuneCount, args: {count: 4}, weight: 1, label: "Four tunes", failMessage: "The book should still hold four tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Pine Hill
          M:4/4
          L:1/4
          K:G
          G B d g | f d B G | A c e c | G4 |]

          X:2
          T:Amber Gate
          M:3/4
          L:1/4
          K:D
          D F A | d2 A | B A F | D3 |]

          X:3
          T:Delta Road
          M:6/8
          L:1/8
          K:A
          A2 c e2 c | a3 e3 | f2 e c2 B | A6 |]

          X:4
          T:Birch Walk
          M:4/4
          L:1/4
          K:C
          C E G c | B G E C | D F A F | C4 |]
    weight: 1
    label: "All four tunes are unchanged"
    failMessage: "Keep every tune with its title and notes."
  - {check: book.sorted, args: {by: [title]}, weight: 2, label: "In title order, A to Z", failMessage: "Put the titles in alphabetical order: Amber Gate, Birch Walk, Delta Road, Pine Hill."}
  - {check: book.xConsecutive, weight: 2, label: "Numbered 1 to 4", failMessage: "Renumber X: so the tunes are 1, 2, 3, 4 in file order."}
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
solution: |
  % Four tunes, numbered but out of order

  X:1
  T:Amber Gate
  M:3/4
  L:1/4
  K:D
  D F A | d2 A | B A F | D3 |]

  X:2
  T:Birch Walk
  M:4/4
  L:1/4
  K:C
  C E G c | B G E C | D F A F | C4 |]

  X:3
  T:Delta Road
  M:6/8
  L:1/8
  K:A
  A2 c e2 c | a3 e3 | f2 e c2 B | A6 |]

  X:4
  T:Pine Hill
  M:4/4
  L:1/4
  K:G
  G B d g | f d B G | A c e c | G4 |]
hints: ["Alphabetical order starts with Amber Gate, then Birch Walk.", "Press Renumber X: last, after the rows are in order."]
success: "Sorted by title and numbered 1 to 4."
```

## Key point
When you play several tunes in a row, a **set**, let them **contrast**: change the key and the meter from one tune to the next, so each tune sounds new. Here are five tunes. Choose three for a set in which no two tunes share a key and no two share a meter.

```exercise
type: match
id: m8-l3-s2
prompt: "Sort the five tunes: three go in the set, two are left out. In the set, no two tunes may share a meter, and no two may share a key."
categories:
  - id: inset
    label: "In the set"
    items: ["Copper Steps: 4/4, C major, quick", "Garden Waltz: 3/4, G major, medium", "Harbour Lilt: 6/8, D major, slow"]
  - id: out
    label: "Left out"
    items: ["Plain Steps: 4/4, G major, quick", "Dock Walk: 4/4, D major, medium"]
hints: ["List the meters: 4/4, 3/4, 6/8, 4/4, 4/4. Only one 4/4 tune can go in.", "Plain Steps shares its key (G) with Garden Waltz, and Dock Walk shares its key (D) with Harbour Lilt."]
success: "Three meters and three keys: Copper Steps, Garden Waltz and Harbour Lilt make a set that keeps changing."
```

```exercise
type: order
id: m8-l3-s3
prompt: "Now order the set: open with the quickest tune and finish with the slowest."
items:
  - {id: harbour, text: "Harbour Lilt: 6/8, D major, slow"}
  - {id: copper, text: "Copper Steps: 4/4, C major, quick"}
  - {id: garden, text: "Garden Waltz: 3/4, G major, medium"}
answer: [copper, garden, harbour]
hints: ["Quick first, medium in the middle, slow last."]
success: "Quick, medium, slow: the set opens bright and ends calm."
```

## Key point
An **index** is a list of the tunes in a book. Write it in the file header as a comment block: a line `% INDEX`, then one comment line per tune, with its number, a dot, a space and its title, for example `% 1. Harbour Lilt`. Comments are ignored when the music is read, so the index changes nothing about the tunes. Keep it in step with the book: if a tune is renamed or renumbered, the index needs the same change.

```exercise
type: book
id: m8-l3-s4
prompt: "Write the index. Press **Edit file text**. Under the `% INDEX` line, add one comment line per tune in book order, such as `% 1. Harbour Lilt`, with the number and the title of the tune. Keep the blank line before `X:1`. Then press **Check**."
task: "List the three tunes in a % INDEX comment block."
startingAbc: |
  % INDEX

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
tools: [renumber]
# book.indexMatches reads the comment block under `% INDEX` in the file header and compares it with the tunes: titles (and numbers when they are given), in book order. The count and preserved checks stop a learner from deleting tunes to make the index easy.
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should still hold three tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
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
    weight: 1
    label: "The tunes are unchanged"
    failMessage: "Keep the three tunes as they are. Only the index is new."
  - {check: book.indexMatches, args: {ordered: true}, weight: 3, label: "The index lists every tune, in order", failMessage: "Add one line `% 1. Title` for each tune, under `% INDEX`, in book order."}
  - {check: parse.noPrescanErrors, weight: 1, label: "A blank line separates the header from the first tune", failMessage: "Keep one blank line between the index and `X:1`."}
solution: |
  % INDEX
  % 1. Harbour Lilt
  % 2. Garden Waltz
  % 3. Brass Steps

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
hints: ["The first index line is `% 1. Harbour Lilt`.", "Number the lines 1, 2 and 3, the same as the X: numbers, and keep the book's order."]
success: "The index lists every tune by number and title."
```
