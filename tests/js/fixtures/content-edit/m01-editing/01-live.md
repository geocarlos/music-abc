---
id: m1-l1
title: Try it live
module: 1
order: 1
kind: lesson
objectives: ["Change a tune and hear what happens"]
---
## Key point
The `K:` line names the key. Change it and the same letters sound different.

```abc
X:1
T:Garden path
M:4/4
L:1/4
Q:1/4=90
K:C
C E G E | F A c A | G B d B | c4 |]
```

```exercise
type: live
id: m1-l1-s1
prompt: "Change the key to **D**, then press Play to hear it."
task: "Make the tune sound higher by writing K:D."
abc: |
  X:1
  T:Garden path
  M:4/4
  L:1/4
  K:C
  C E G E | F A c A | G B d B | c4 |]
goal:
  checks:
    - {name: header.equals, field: K, value: D}
solution: |
  X:1
  T:Garden path
  M:4/4
  L:1/4
  K:D
  C E G E | F A c A | G B d B | c4 |]
hints: ["Only the K: line has to change."]
success: "Same letters, new key."
```

```exercise
type: live
id: m1-l1-s2
prompt: "Make it faster by raising the number after `=` in the `Q:` line."
task: "Raise the tempo."
abc: |
  X:1
  T:Garden path
  M:4/4
  L:1/4
  Q:1/4=90
  K:C
  C E G E | F A c A | G B d B | c4 |]
goal:
  checks:
    - {name: tempo.faster}
    - {name: source.changed}
hints: ["Try 120."]
```

```exercise
type: live
id: m1-l1-s3
prompt: "Change any note you like, listen, then press **I tried it**."
task: "Experiment."
abc: |
  X:1
  T:Garden path
  M:4/4
  L:1/4
  K:C
  C E G E | F A c A | G B d B | c4 |]
ack: true
```
