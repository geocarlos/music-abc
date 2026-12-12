---
id: m2-l2
title: "Octaves: capitals, lowercase, commas, apostrophes"
module: 2
order: 2
kind: lesson
prereqs: [m2-l1]
estimatedMinutes: 7
objectives: ["Write notes in different octaves", "Know that C is middle C"]
outcomes: [O1, O2]
glossary: [octave, middle-c, pitch]
---
## Key point
The same letter can sound in different **octaves**: an octave is the next note with the same name, higher or lower. `C` is middle C, `c` is the C an octave above and `c'` is two octaves above. A comma drops a note one octave: `C,` is below middle C. Other tools write middle C as C4, so `C,` is C3 and `c` is C5.

```abc
X:1
T:Octaves
M:4/4
L:1/4
K:C
C, C c c' | c' c C C, |]
```

```exercise
type: listen
id: m2-l2-s1
prompt: "Play the two notes. Do they have the same letter name?"
clip:
  abc: |
    X:1
    T:Clip A
    M:3/4
    L:1/4
    K:C
    C c2 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: same, text: "Yes, the same note name", explain: "Right. Both are C, an octave apart, so they sound alike."}
    - {id: different, text: "No, different note names", explain: "They are both C: the second is just an octave higher."}
  answer: [same]
audioAlt: "A middle C, then the C an octave above it. They sound like the same note, one higher."
hints: ["Notes an octave apart sound like the same note at two heights."]
success: "An octave keeps the name and changes the height."
```

```exercise
type: listen
id: m2-l2-s2
prompt: "Now these two. Same letter name or different?"
clip:
  abc: |
    X:1
    T:Clip B
    M:3/4
    L:1/4
    K:C
    C G2 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: same, text: "The same note name", explain: "No. These are C and G."}
    - {id: different, text: "Different note names", explain: "Right. C and G are different notes, they do not blend into one."}
  answer: [different]
audioAlt: "A middle C, then the G above it. They sound like two different notes."
hints: ["Compare it with the octave you just heard."]
success: "Different letters, different notes."
```

## Key point
Each `,` after a letter drops it one octave and each `'` raises it one. A missing mark puts the note in the wrong octave, and the melody leaps.

```exercise
type: fix
id: m2-l2-s3
prompt: "This low line jumps up in bar 2. Fix the one note in the wrong octave."
abc: |
  X:1
  T:Low Walk
  M:4/4
  L:1/4
  K:C
  C, D, E, F, | G, A B, C |]
defects:
  - {id: octave, label: "One note is an octave too high", check: {name: notes.inRange, low: "C,", high: "C"}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Low Walk
  M:4/4
  L:1/4
  K:C
  C, D, E, F, | G, A, B, C |]
hints: ["Find the note that leaps up. What mark does it need to stay low?"]
success: "A comma brought the note back down."
```

```exercise
type: live
id: m2-l2-s4
prompt: "Change the last `c` to `c'`, then press **Play** to hear four Cs, each an octave above the one before. Then press **I tried it**. Without sound, compare the heights in the staff."
task: "Raise the last note by one octave."
abc: |
  X:1
  T:Octave Stack
  M:4/4
  L:1/4
  K:C
  C, C c c |]
ack: true
hints: ["Put an apostrophe right after the last c."]
success: "Each mark moves the same letter to another octave."
```

```exercise
type: fill
id: m2-l2-s5
prompt: "Climb from the C below middle C up to middle C. Fill in the first and the last note."
abc: |
  X:1
  T:One Octave
  M:4/4
  L:1/4
  K:C
  @{low} D, E, F, | G, A, B, @{top} |]
blanks:
  low:
    accept: ["C,"]
    choices: ["C,", "C", "c"]
  top:
    accept: ["C"]
    choices: ["C,", "C", "c"]
hints: ["The comma means below middle C. The last note is middle C itself."]
success: "A full octave, from C, up to C."
```
