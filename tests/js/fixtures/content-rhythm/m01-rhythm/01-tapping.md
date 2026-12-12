---
id: m1-l1
title: Tapping a rhythm
module: 1
order: 1
kind: lesson
estimatedMinutes: 5
objectives: ["Tap a short rhythm along with a click"]
outcomes: [O1]
---
## Key point
Tap on each note, not on the rests. If you cannot tap, pick the matching pattern instead; both answer the step.

```exercise
type: rhythm
id: m1-l1-s1
prompt: "Tap this rhythm: two quarter notes, a quarter rest and a quarter note."
abc: |
  X:1
  M:4/4
  L:1/4
  K:C
  C C z C |]
meter: "4/4"
tempo: 80
bars: 1
countIn: 1
fallbackOptions:
  - id: a
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C z C |]
  - id: b
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C z C C |]
  - id: c
    abc: |
      X:1
      M:4/4
      L:1/4
      K:C
      C C C C |]
fallbackAnswer: a
audioAlt: "Two beats, a silent beat, then one more beat: tap on beats 1, 2 and 4."
```

```exercise
type: rhythm
id: m1-l1-s2
prompt: "Tap the pattern: beats 1, 2, the 'and' of 3 and beat 4, in each of two bars."
pattern: [0, 1, 2.5, 3]
meter: "4/4"
tempo: 70
bars: 2
countIn: 1
tolerance: 140
minHitRatio: 0.8
fallbackOptions:
  - id: x
    abc: |
      X:1
      M:4/4
      L:1/8
      K:C
      C2 C2 z C C2 | C2 C2 z C C2 |]
  - id: y
    abc: |
      X:1
      M:4/4
      L:1/8
      K:C
      C2 z C C2 C2 | C2 z C C2 C2 |]
fallbackAnswer: x
audioAlt: "In each bar tap on beat 1, beat 2, halfway between beats 3 and 4, and on beat 4."
```
