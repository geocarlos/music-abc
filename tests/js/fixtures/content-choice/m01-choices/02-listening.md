---
id: m1-l2
title: Listening
module: 1
order: 2
kind: lesson
estimatedMinutes: 5
objectives: ["Answer a question about a clip"]
outcomes: [O1]
---
## Key point
Listen first, then answer. The text description is always available.

```exercise
type: listen
id: m1-l2-s1
prompt: "Does the melody go up or down?"
clip:
  abc: |
    X:1
    M:4/4
    L:1/4
    K:C
    C D E G |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: up, text: "Up", explain: "Each note is higher than the one before."}
    - {id: down, text: "Down", explain: "The notes rise, they do not fall."}
  answer: [up]
audioAlt: "The melody climbs from C to G in four notes."
```

```exercise
type: listen
id: m1-l2-s2
prompt: "Chords are muted. Which note does the melody start on?"
clip:
  abc: |
    X:1
    M:4/4
    L:1/4
    K:C
    "C"E F G c |]
  chordsOff: true
  programFromAbc: true
question:
  mode: single
  options:
    - {id: e, text: "E"}
    - {id: g, text: "G"}
  answer: [e]
audioAlt: "The melody starts on E, then F, G and a high C."
```

```exercise
type: listen
id: m1-l2-s3
prompt: "The first voice is muted. Which of these do you hear?"
clip:
  abc: |
    X:1
    M:4/4
    L:1/4
    V:1
    V:2 clef=bass
    K:C
    V:1
    c d e f |]
    V:2
    C,2 G,,2 |]
  voicesOff: [0]
  programFromAbc: true
question:
  mode: multi
  options:
    - {id: a, text: "A low, slow line"}
    - {id: b, text: "A fast high line"}
  answer: [a]
audioAlt: "Only the bass voice plays: two long low notes."
```
