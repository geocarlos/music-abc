---
id: m6-l1
title: Repeats and endings
module: 6
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Write a repeat with |: and :|", "Add a first and a second ending", "Label the parts of a tune and play each part twice"]
outcomes: [O2, O3]
glossary: [repeat, ending, part]
---
## Key point
A **repeat** plays some bars again, so you write them only once. `|:` marks where the repeat starts and `:|` marks where it ends and sends the player back. Every `|:` needs a `:|`. This tune plays bars 1 and 2, then bars 1 and 2 again, then carries on with bars 3 and 4. See the [cheat sheet](#/cheatsheet/m06).

```abc
X:1
T:Repeat
M:4/4
L:1/4
K:C
|: C D E F | G A B c :| E F G A | c4 |]
```

```exercise
type: fix
id: m6-l1-s1
prompt: "This tune opens a repeat with `|:` but never closes it. Add the closing sign so that bars 1 and 2 play twice."
expect: [REPEAT_UNBALANCED]
abc: |
  X:1
  T:Open Repeat
  M:4/4
  L:1/4
  K:C
  |: C D E F | G A B c |
  E F G A | c4 |]
defects:
  - {id: closed, label: "Every repeat is closed", check: {name: repeats.balanced}}
  - {id: twice, label: "Bars 1 and 2 are repeated", check: {name: has.repeat, min: 2}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Open Repeat
  M:4/4
  L:1/4
  K:C
  |: C D E F | G A B c :|
  E F G A | c4 |]
hints: ["The closing sign is `:|` and it goes where the repeated bars end.", "Replace the bar line after `G A B c` with `:|`."]
success: "The repeat is closed, so bars 1 and 2 play twice."
```

## Key point
Sometimes the last bar of a repeat should be different the second time. Mark those bars as **endings**: `[1` starts the first ending and `[2` starts the second one. The first ending finishes with `:|` and sends the player back. The second time, the player skips the first ending and plays the second. The short forms `|1` and `:|2` mean the same.

```abc
X:1
T:Endings
M:4/4
L:1/4
K:G
|: G B d B | c A F2 |[1 G B d g :|[2 G A B2 |]
```

```exercise
type: order
id: m6-l1-s2
prompt: "Play the tune and follow the signs. Put these six pieces in the order the player plays them."
abc: |
  X:1
  T:Endings
  M:4/4
  L:1/4
  K:G
  |: G B d B | c A F2 |[1 G B d g :|[2 G A B2 |]
playback: true
items:
  - {id: a1, text: "Bar 1, first time"}
  - {id: b1, text: "Bar 2, first time"}
  - {id: e1, text: "First ending"}
  - {id: a2, text: "Bar 1, second time"}
  - {id: b2, text: "Bar 2, second time"}
  - {id: e2, text: "Second ending"}
answer: [a1, b1, e1, a2, b2, e2]
audioAlt: "The tune has four pieces: bar 1, bar 2, a first ending and a second ending. It plays bar 1, bar 2 and the first ending, which ends with a repeat sign. That sends it back to the start for bar 1 and bar 2 again. This time it skips the first ending and plays the second ending, then stops. If you cannot hear it, follow the signs in the ABC."
hints: ["The `:|` at the end of the first ending sends the player back to `|:`.", "The second time, the first ending is skipped."]
success: "Bar 1, bar 2, first ending, then bar 1, bar 2 and the second ending."
```

```exercise
type: fill
id: m6-l1-s3
prompt: "Mark the two endings. Type the sign that starts the first ending and the sign that starts the second ending."
abc: |
  X:1
  T:Endings
  M:4/4
  L:1/4
  K:G
  |: G B d B | c A F2 |@{first} G B d g :|@{second} G A B2 |]
blanks:
  first:
    accept: ["[1", "1"]
    normalize: [trim]
  second:
    accept: ["[2", "2"]
    normalize: [trim]
hints: ["The first ending starts with `[1` and the second with `[2`.", "The bracket form is written straight after the bar line: `|[1`."]
success: "Endings are marked with [1 and [2."
```

## Key point
A long tune is built from **parts**. Put a `P:` line before each part to label it. A tune that plays part A twice and then part B twice has the form AABB, which is written with a repeat around each part. Bar lines show the shape too: `||` is a double bar line that ends a part, and `|]` ends the whole tune. Neither of them repeats anything.

```exercise
type: live
id: m6-l1-s4
prompt: "This tune has two parts that each play once. Make it AABB: put `|:` at the start of each part and change each part's closing bar line to `:|`. Press **Play**, then **Check**."
task: "Make each part repeat."
abc: |
  X:1
  T:Two Parts
  M:4/4
  L:1/4
  K:C
  P:A
  C D E F | G2 E2 ||
  P:B
  G A B c | c4 |]
goal:
  checks:
    - {name: has.repeat, min: 4}
    - {name: repeats.balanced}
    - {name: structure.form, parts: 2, barsPerPart: 2}
    - {name: notes.letters, sequence: [C, D, E, F, G, E, G, A, B, C, C], mode: exact}
    - {name: bars.match}
    - {name: parse.noWarnings}
hints: ["Part A becomes `|: C D E F | G2 E2 :|`.", "Do the same for part B: `|: G A B c | c4 :|`."]
success: "Each part now plays twice: AABB."
```
