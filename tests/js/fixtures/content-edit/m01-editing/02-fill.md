---
id: m1-l2
title: Fill the blanks
module: 1
order: 2
kind: lesson
prereqs: [m1-l1]
objectives: ["Complete a tune header and a bar"]
---
## Key point
A header line is `letter:value`. Capital letters matter in notes: `F` and `f` are different notes.

```exercise
type: fill
id: m1-l2-s1
prompt: "Complete the title, the meter, the key and the missing note."
abc: |
  X:1
  T:@{title}
  M:@{meter}
  L:1/4
  K:@{key}
  C D E @{note} | G A B c |]
blanks:
  title: {accept: ["Morning Walk", "Morning walk"], normalize: [trim, collapse-space]}
  meter: {choices: ["3/4", "4/4", "6/8"], accept: ["4/4"]}
  key: {accept: ["C"]}
  note: {accept: ["F", "G"]}
hints: ["Four quarter notes fill a 4/4 bar.", "Notes are capital letters here."]
success: "The header and the bar are complete."
```

```exercise
type: fill
id: m1-l2-s2
prompt: "Write the last note so that bar 2 holds four beats."
abc: |
  X:1
  T:Long finish
  M:4/4
  L:1/4
  K:C
  C D E F | G A @{last} |]
blanks:
  last: {accept: ["B2", "c2"]}
hints: ["Two quarter notes plus a half note make four beats."]
```
