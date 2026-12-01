---
id: m2-l2
title: Counting bars
module: 2
order: 2
kind: lesson
prereqs: [m2-l1]
objectives: ["Count four beats"]
glossary: [bar]
---
## Key point
A 4/4 bar holds four quarter notes. Use `<` freely in code like `a < b`.

```exercise
type: fix
id: m2-l2-s1
prompt: "Bar 2 is one beat short."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Short
  M:4/4
  L:1/4
  K:C
  C D E F | G A B |]
defects:
  - {id: bar2, label: "Bar 2 is short", check: {name: bars.match}}
solution: |
  X:1
  T:Short
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]
hints: ["Count the beats in bar 2."]
```

## Key point
Optional: ask an AI for a tune in {{style}} for {{instrument}}.

```exercise
type: prompt
id: m2-l2-s2
required: false
prompt: "Write a prompt for a {{style}} tune."
mode: write
task: "Ask for a short {{style}} tune for {{instrument}}."
checklist: [key, meter]
outputSamples: [sample-one]
```
