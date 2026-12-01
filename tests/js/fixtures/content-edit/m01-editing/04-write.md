---
id: m1-l4
title: Write your own
module: 1
order: 4
kind: lesson
prereqs: [m1-l3]
objectives: ["Write four bars that add up"]
---
## Key point
The header lines are given. Write the music under them.

```exercise
type: write
id: m1-l4-s1
prompt: "Write at least two bars in 4/4 that add up. A rest earns a bonus."
abc: |
  X:1
  T:My tune
  M:4/4
  L:1/4
  K:C
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
rubric:
  - {check: bars.min, args: {min: 2}, weight: 1, label: "At least two bars", failMessage: "Write two bars or more.", required: true}
  - {check: bars.match, weight: 2, label: "Every bar adds up", failMessage: "Every bar needs four beats."}
  - {check: has.rest, weight: 1, label: "Uses a rest", failMessage: "Try a rest, written z.", stretch: true}
solution: |
  X:1
  T:My tune
  M:4/4
  L:1/4
  K:C
  C D E z | G A B c |]
hints: ["Four quarter notes make a bar.", "A bar line is |."]
```
