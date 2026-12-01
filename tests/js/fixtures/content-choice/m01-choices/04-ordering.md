---
id: m1-l4
title: Ordering
module: 1
order: 4
kind: lesson
estimatedMinutes: 5
objectives: ["Put steps in order"]
outcomes: [O1]
---
## Key point
A tune starts with the header and ends with the music.

```exercise
type: order
id: m1-l4-s1
prompt: "Put the lines of an ABC tune in the usual order."
items:
  - {id: x, text: "X: reference number"}
  - {id: t, text: "T: title"}
  - {id: m, text: "M: meter"}
  - {id: k, text: "K: key"}
  - {id: n, text: "The music lines"}
answer: [x, t, m, k, n]
hints: ["K: is the last header line."]
```

```exercise
type: order
id: m1-l4-s2
prompt: "Put the steps in an order that works. Several orders are fine."
items:
  - {id: a, text: "Write the notes"}
  - {id: b, text: "Write the header"}
  - {id: c, text: "Listen to the result"}
  - {id: d, text: "Share the tune"}
constraints:
  - {before: b, after: a}
  - {before: a, after: c}
  - {before: c, after: d}
```

```exercise
type: order
id: m1-l4-s3
prompt: "Listen to the tune, then put its bars in the order you hear them."
abc: |
  X:1
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c | c B A G |]
playback: true
audioAlt: "Three bars: a rising run, a higher rising run, then a falling run."
items:
  - {id: one, text: "Bar with C D E F"}
  - {id: two, text: "Bar with G A B c"}
  - {id: three, text: "Bar with c B A G"}
answer: [one, two, three]
```
