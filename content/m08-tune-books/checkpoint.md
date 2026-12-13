---
id: m8-cp
title: "Tune books checkpoint"
module: 8
order: 1
kind: checkpoint
estimatedMinutes: 10
objectives: ["Clean a messy tune book from start to finish", "Give every tune a number, the required fields and a place in the order", "Keep every tune in the book"]
outcomes: [O6]
---
## Key point
Show what you learned by tidying one messy book. The checkpoint is a single step, so it is worth 100%. You need every item to pass, and you can retry as often as you like. Use the tune list for reordering and renumbering, and **Edit file text** for everything you type.

```exercise
type: book
id: m8-cp-s1
prompt: "This book has four tunes and several problems. Deliver a clean book. Every tune must have its own `X:` number, counting 1, 2, 3, 4 in file order. Every tune must have `T:`, `C:` and `R:` in its header, above `K:`, and the rhythm of tunes of the same kind must be spelled the same way. No tune may have a blank line inside it. The tunes must be in order, either by title (A to Z) or by key (C, D, F, G), whichever you choose. Every tune must render, and all four must still be there with their notes. For a missing composer, use your own name or any name you like; for a missing rhythm, use `march`, `waltz` or `ballad`."
task: "Number, complete, order and clean the four tunes."
file: checkpoint-messy.abc
expect: [X_DUPLICATE, BLANK_IN_TUNE, HEADER_FIELD_IN_BODY]
tools: [reorder, rename, renumber]
# book.preserved compares titles and notes, not M: or L:. No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. The sorted check accepts title order or key order (letter order or pitch order), so the learner chooses. preserved stops deleting a tune or its notes. The rhythm of Lamp Walk is not pinned: march, waltz or ballad all pass, which is why the prompt only offers the three words (the rubric cannot tell which kind of tune a meter makes).
rubric:
  - {check: book.tuneCount, args: {count: 4}, weight: 1, label: "Four tunes", failMessage: "The book should hold four tunes.", required: true}
  - check: book.preserved
    args:
      originals:
        - |
          X:1
          T:Slow Tide
          M:3/4
          L:1/4
          K:D
          D F A | d2 A | B A F | D3 |]

          X:2
          T:Ridge Path
          M:4/4
          L:1/4
          K:F
          F A c f | e c A F | G B d B | F4 |]

          X:3
          T:Copper Steps
          M:4/4
          L:1/4
          K:C
          C E G c | B G E C | D F A F | C4 |]

          X:4
          T:Lamp Walk
          M:6/8
          L:1/8
          K:G
          G2 B d2 B | g3 d3 | e2 d B2 A | G6 |]
    weight: 1
    label: "All four tunes keep their titles and notes"
    failMessage: "Keep every tune with its title and all its notes."
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1 to 4", failMessage: "Renumber X: so the tunes are 1, 2, 3, 4 in file order."}
  - {check: book.required, args: {fields: [T, C, R]}, weight: 1, label: "Every tune has T:, C: and R: in its header", failMessage: "Add the missing field to the header of the tune, above `K:`."}
  - {check: book.consistentField, args: {field: R}, weight: 1, label: "R: is spelled the same way everywhere", failMessage: "Two tunes of the same kind spell their rhythm differently. Use one spelling."}
  - {check: book.noBlankInTune, weight: 1, label: "No blank line inside a tune", failMessage: "Remove the blank line inside the tune."}
  - {check: parse.noPrescanErrors, args: {severity: warn}, weight: 1, label: "No structure problem and no field below K:", failMessage: "Fix what the checker lists, and move every information line above `K:`."}
  - {check: book.sorted, args: {by: [title, key]}, weight: 1, label: "In order by title or by key", failMessage: "Put the tunes in order: by title, A to Z, or by key, C D F G."}
  - {check: book.allRender, weight: 1, label: "Every tune renders", failMessage: "Fix what the checker lists."}
solution: |
  % Checkpoint book: four tunes to tidy

  X:1
  T:Copper Steps
  C:Course exercise
  R:march
  M:4/4
  L:1/4
  K:C
  C E G c | B G E C |
  D F A F | C4 |]

  X:2
  T:Lamp Walk
  C:Course exercise
  R:ballad
  M:6/8
  L:1/8
  K:G
  G2 B d2 B | g3 d3 | e2 d B2 A | G6 |]

  X:3
  T:Ridge Path
  C:Course exercise
  R:march
  M:4/4
  L:1/4
  K:F
  F A c f | e c A F | G B d B | F4 |]

  X:4
  T:Slow Tide
  C:Course exercise
  R:waltz
  M:3/4
  L:1/4
  K:D
  D F A | d2 A | B A F | D3 |]
points: 1
hints: ["Work in this order: remove the blank line, move the `C:` line above `K:`, add the missing `C:` and `R:` lines and fix the spelling of `R:`, put the tunes in order, then press Renumber X:.", "Renumber last, so the numbers follow the final order.", "Two tunes are marches, but one spells the rhythm with a capital letter. Make them match."]
success: "A clean book: numbered, complete, in order and every tune intact."
```
