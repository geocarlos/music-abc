---
id: m1-l1
title: Organise a book
module: 1
order: 1
kind: lesson
objectives: ["Put the tunes of a book in order and number them"]
---
## Key point
Every tune in a book has its own `X:` number. Reorder the tunes, then renumber so the numbers run 1, 2, 3.

```exercise
type: book
id: m1-l1-s1
prompt: "Put the tunes in title order and give them the numbers 1, 2, 3."
task: "Open the list, move the tunes into title order, then use Renumber X: so every tune has its own number."
file: messy-set.abc
tools: [reorder, rename, delete, duplicate, split, renumber]
rubric:
  - {check: book.tuneCount, args: {count: 3}, weight: 1, label: "Three tunes", failMessage: "The book should still have three tunes.", required: true}
  - {check: book.xUnique, weight: 1, label: "Every X: is unique", failMessage: "Two tunes share an X: number."}
  - {check: book.xConsecutive, weight: 1, label: "Numbered 1, 2, 3", failMessage: "Number the tunes 1, 2, 3."}
  - {check: book.sorted, args: {by: [title]}, weight: 1, label: "In title order", failMessage: "Put the tunes in title order."}
hints: ["Use Renumber X: after you reorder."]
```

```exercise
type: book
id: m1-l1-s2
prompt: "Rename a tune so the titles are in alphabetical order."
task: "Rename the first tune so it comes before the second one in the alphabet."
startingAbc: |
  X:1
  T:Zebra Dance
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]

  X:2
  T:Apple Tune
  M:3/4
  L:1/4
  K:G
  G A B | d B G |]
tools: [rename]
rubric:
  - {check: book.tuneCount, args: {count: 2}, weight: 1, label: "Two tunes", failMessage: "The book should keep two tunes.", required: true}
  - {check: book.sorted, args: {by: [title]}, weight: 1, label: "In alphabetical order", failMessage: "The titles are not in alphabetical order yet."}
hints: ["Choose Rename next to the first tune."]
```
