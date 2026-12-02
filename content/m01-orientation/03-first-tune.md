---
id: m1-l3
title: Your first tune in 5 minutes
module: 1
order: 3
kind: lesson
prereqs: [m1-l2]
estimatedMinutes: 6
objectives: ["Write four bars of your own", "Hear what K: and Q: change", "Save your tune to My Tune Book"]
outcomes: [O2, O3]
glossary: [bar, bar-line, tempo, key]
---
## Key point
Letters are notes. Spaces group them, `|` separates the bars and `|]` ends the piece. With `L:1/4` and `M:4/4`, four plain letters fill one bar.

```abc
X:1
T:Four Steps
M:4/4
L:1/4
K:C
C E G E | D F A F | E G c G | C4 |]
```

```exercise
type: write
id: m1-l3-s1
prompt: "Write your own tune of four bars. Use only the notes `C D E F G A B c`, put four beats in each bar and end with `|]`."
abc: |
  X:1
  T:My First Tune
  M:4/4
  L:1/4
  K:C
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4}, weight: 2, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 2, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: notes.inRange, args: {low: "C", high: "c"}, weight: 1, label: "Only the notes C to c", failMessage: "Stay between C and the high c."}
  - {check: notes.endsOn, weight: 1, label: "Ends on the home note C", failMessage: "End on C to make it sound finished.", stretch: true}
solution: |
  X:1
  T:My First Tune
  M:4/4
  L:1/4
  K:C
  C D E G | A G E C | D F A F | E D C2 |]
saveTo: book
hints: ["A bar of four plain letters is enough: C D E G.", "Put | between the bars and |] at the very end."]
success: "Your first tune works. Save it to My Tune Book, we will use it again later."
```

## Key point
`K:` sets the home note and the set of notes the tune uses, so changing it changes the pitch. `Q:` sets the speed in beats per minute, so changing it changes how fast the tune goes.

```exercise
type: live
id: m1-l3-s2
prompt: "Change `K:C` to `K:D` and raise the tempo in the `Q:` line, for example to 120. Press **Play** to hear both changes, then **Check**. Without sound, read the new key and tempo in the header."
task: "Change the key to D and make the tune faster."
abc: |
  X:1
  T:Four Steps
  M:4/4
  L:1/4
  Q:1/4=80
  K:C
  C E G E | D F A F | E G c G | C4 |]
goal:
  checks:
    - {name: header.equals, field: K, value: D}
    - {name: tempo.faster}
hints: ["Only the K: line and the number after = in the Q: line change."]
success: "Higher and faster, from two header lines."
```

```exercise
type: qc
id: m1-l3-s3
prompt: "Which header line changed how **high** the tune sounds, and which changed how **fast** it goes?"
mode: single
options:
  - {id: a, text: "K: changed the pitch, Q: changed the speed", explain: "Right. The key sets the home note; the tempo sets the speed."}
  - {id: b, text: "Q: changed the pitch, K: changed the speed", explain: "The other way round: K: is the key, Q: is the tempo."}
  - {id: c, text: "Both changed the pitch", explain: "Only K: moved the notes. Q: only changes the speed."}
answer: [a]
hints: ["Think of K as key and Q as quickness."]
success: "Module 1 done: you can write, play and save ABC."
```
