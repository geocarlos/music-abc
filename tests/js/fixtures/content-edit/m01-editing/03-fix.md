---
id: m1-l3
title: Find and fix
module: 1
order: 3
kind: lesson
prereqs: [m1-l2]
objectives: ["Repair three broken tunes"]
---
## Key point
Every tune needs a `K:` line, every bar must add up, and every `[` needs a `]`.

```exercise
type: fix
id: m1-l3-s1
prompt: "This tune has no key. Fix it."
expect: [K_MISSING]
abc: |
  X:1
  T:Little steps
  M:4/4
  L:1/4
  C D E F | G A B c |]
defects:
  - {id: key, label: "The key line is missing", check: {name: header.kLast}}
solution: |
  X:1
  T:Little steps
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c |]
hints: ["K: is the last header line."]
```

```exercise
type: fix
id: m1-l3-s2
prompt: "Two bars of this tune do not add up. Find them."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Garden walk
  M:4/4
  L:1/4
  K:G
  G A B d | e d B G A | B A G | G4 |]
defects:
  - {id: bar2, label: "Bar 2 is too long", check: {name: bar.duration, bar: 2, beats: 4}}
  - {id: bar3, label: "Bar 3 is too short", hidden: true, check: {name: bar.duration, bar: 3, beats: 4}}
solution: |
  X:1
  T:Garden walk
  M:4/4
  L:1/4
  K:G
  G A B d | e d B G | B A G2 | G4 |]
hints: ["Count the beats bar by bar.", "Bar 2 has five notes."]
```

```exercise
type: fix
id: m1-l3-s3
prompt: "A chord is not closed. Find it."
expect: [CHORD_BRACKET_UNCLOSED, ABCJS_WARNING]
abc: |
  X:1
  T:Chords
  M:4/4
  L:1/2
  K:C
  [CEG [FAc] | [GBd] [CEG] |]
defects:
  - {id: bracket, label: "A chord has no closing bracket", check: {name: prescan.clean, codes: [CHORD_BRACKET_UNCLOSED]}}
solution: |
  X:1
  T:Chords
  M:4/4
  L:1/2
  K:C
  [CEG] [FAc] | [GBd] [CEG] |]
compareToSolution:
  ignore: [beaming]
hints: ["Look for a [ without a ]."]
```
