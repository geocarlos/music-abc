---
id: m1-l1
title: Multiple choice
module: 1
order: 1
kind: lesson
estimatedMinutes: 5
objectives: ["Answer choice questions"]
outcomes: [O1]
---
## Key point
A whole note lasts four beats in 4/4 time.

```exercise
type: qc
id: m1-l1-s1
prompt: "How many beats does a whole note last in 4/4?"
mode: single
options:
  - {id: a, text: "Two beats", explain: "That is a half note."}
  - {id: b, text: "Four beats", explain: "A whole note fills a 4/4 bar."}
  - {id: c, text: "One beat", explain: "That is a quarter note."}
answer: [b]
hints: ["Count a whole bar of 4/4."]
success: "Right, four beats."
```

```exercise
type: qc
id: m1-l1-s2
prompt: "Which of these are letter names of notes? Choose all that apply."
mode: multi
options:
  - {id: a, text: "C", explain: "C is a note name."}
  - {id: b, text: "H", explain: "ABC notation has no note called H."}
  - {id: c, text: "G", explain: "G is a note name."}
  - {id: d, text: "K", explain: "K: is a header field, not a note."}
answer: [a, c]
```

```exercise
type: qc
id: m1-l1-s3
prompt: "What style of music do you want your examples to lean toward?"
mode: preference
stores: style
options:
  - {id: a, text: "jazz", explain: "Examples will mention jazz."}
  - {id: b, text: "folk", explain: "Examples will mention folk music."}
  - {id: c, text: "pop"}
```

```exercise
type: qc
id: m1-l1-s4
prompt: "Which instrument do you play most?"
mode: preference
stores: instrument
options:
  - {id: "24", text: "Nylon guitar"}
  - {id: "0", text: "Acoustic grand piano"}
  - {id: "40", text: "Violin"}
```

```exercise
type: qc
id: m1-l1-s5
prompt: "Look and listen: how many notes does this phrase have?"
mode: single
clip:
  abc: |
    X:1
    M:4/4
    L:1/4
    K:C
    C D E F |]
  play: true
audioAlt: "The phrase climbs four steps: C, D, E, F."
options:
  - {id: a, text: "Three"}
  - {id: b, text: "Four", explain: "C D E F are four notes."}
  - {id: c, text: "Five"}
answer: [b]
```
