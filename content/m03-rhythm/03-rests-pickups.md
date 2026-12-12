---
id: m3-l3
title: Rests and pickups
module: 3
order: 3
kind: lesson
prereqs: [m3-l2]
estimatedMinutes: 7
objectives: ["Write silence with z", "Complete a bar with a rest", "Recognize a pickup bar and the bar that completes it"]
outcomes: [O1, O2, O3]
glossary: [rest, pickup]
---
## Key point
A **rest** is a silence that still takes time. In ABC, `z` is a rest and it takes lengths like a note: `z` lasts the default length, `z2` twice that. `Z` is a whole bar of rest, and `x` is an invisible rest that takes time but draws nothing. Rests count in the bar total like any note.

```abc
X:1
T:Rest Here
M:4/4
L:1/4
K:C
C D z E | F2 z2 | Z |]
```

```exercise
type: listen
id: m3-l3-s1
prompt: "Each bar has four beats and one of them is silent. Which beat is the gap on?"
clip:
  abc: |
    X:1
    T:Find the Gap
    M:4/4
    L:1/4
    K:C
    C D z F | G A z c |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: b1, text: "Beat 1", explain: "The bar starts with a note. Count again: ONE two three four."}
    - {id: b2, text: "Beat 2", explain: "Beats 1 and 2 are both notes. Count again."}
    - {id: b3, text: "Beat 3", explain: "Right. Two notes, a silent third beat, then one more note."}
    - {id: b4, text: "Beat 4", explain: "The bar ends with a note. The silence comes earlier."}
  answer: [b3]
audioAlt: "In each bar you hear two notes, then a silent beat, then one note: the gap is on beat 3. In the score it is the rest z."
hints: ["Count ONE two three four with the tune and notice which number has no sound."]
success: "The gap is on beat 3, and it still counts as a beat."
```

```exercise
type: fill
id: m3-l3-s2
prompt: "Complete each bar to four beats with a rest."
abc: |
  X:1
  T:Add the Rests
  M:4/4
  L:1/4
  K:C
  C D E @{one} | G A @{two} |]
blanks:
  one:
    accept: ["z"]
    choices: ["z", "z2", "z4"]
  two:
    accept: ["z2", "z z"]
hints: ["Bar 1 has three notes, so one beat is missing. Bar 2 has two notes, so two beats are missing."]
success: "Rests fill the bar just like notes do."
```

```exercise
type: live
id: m3-l3-s3
prompt: "Turn the note `E` into a rest by writing `z` in its place, then press **Play**. Keep every other note and four beats in each bar. Without sound, look for the rest sign in the score."
task: "Replace the E with a rest."
abc: |
  X:1
  T:Breathe
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]
goal:
  checks:
    - {name: has.rest}
    - {name: bars.match}
    - {name: bars.count, count: 2}
    - {name: notes.letters, sequence: [C, D, F, G, A, B, C], mode: exact}
hints: ["Swap the letter E for z. The length stays the same, so the bar still adds up."]
success: "A rest takes a beat of silence out of the melody."
```

## Key point
A **pickup** (anacrusis) is a short first bar, played before the first full bar. The bar lines still count from the first full bar, and the **last bar compensates**: the pickup and the last bar together make one full bar. Here the pickup `D2` is two eighths and the last bar `G6` is six.

```abc
X:1
T:Pickup
M:4/4
L:1/8
K:G
D2 | G2 B2 d2 B2 | A4 z2 D2 | G2 B2 d2 B2 | G6 |]
```

```exercise
type: qc
id: m3-l3-s4
prompt: "A 4/4 tune with `L:1/8` starts with a pickup of two eighth notes. How long must its last bar be?"
mode: single
options:
  - {id: full, text: "A full bar, eight eighths", explain: "The last bar is short on purpose. A full last bar would make the tune one pickup too long."}
  - {id: six, text: "Six eighths", explain: "Right. Two eighths in the pickup plus six in the last bar make a full bar of eight."}
  - {id: two, text: "Two eighths", explain: "Two plus two is only four eighths, half a bar."}
answer: [six]
hints: ["The pickup and the last bar share one bar of eight eighths."]
success: "Pickup plus last bar equals one full bar."
```
