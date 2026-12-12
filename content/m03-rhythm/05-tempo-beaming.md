---
id: m3-l5
title: Tempo and beaming
module: 3
order: 5
kind: lesson
prereqs: [m3-l4]
estimatedMinutes: 7
objectives: ["Set the speed with Q:", "Group notes with beams", "Beam in the groups the meter suggests"]
outcomes: [O1, O2, O3]
glossary: [tempo, beam]
---
## Key point
`Q:` sets the tempo, the speed of the beat, in beats per minute. `Q:1/4=100` means 100 quarter notes a minute, so a bigger number is faster. A word can come first, in quotes: `Q:"Allegro" 1/4=140`.

```exercise
type: live
id: m3-l5-s1
prompt: "Slow it down: change the number after `=` to a number between 30 and 69, such as 60. Keep the `1/4=` part. Press **Play** to hear it slow, then **Check**. Without sound, read the new number in the header."
task: "Make the tune slow."
abc: |
  X:1
  T:Slow or Fast
  M:4/4
  L:1/4
  Q:1/4=100
  K:C
  C D E F | G A B c |]
goal:
  checks:
    - {name: header.matches, field: Q, pattern: "^1/4=[3-6][0-9]$"}
hints: ["Write a two-digit number from 30 to 69 after the =, for example Q:1/4=60."]
success: "A smaller number is a slower tune."
```

```exercise
type: live
id: m3-l5-s2
prompt: "Now speed it up: make the number after `=` bigger than 140, such as 160. Keep the `1/4=` part. Press **Play**, then **Check**. Without sound, read the new number in the header."
task: "Make the tune fast."
abc: |
  X:1
  T:Slow or Fast
  M:4/4
  L:1/4
  Q:1/4=100
  K:C
  C D E F | G A B c |]
goal:
  checks:
    - {name: tempo.faster, than: 140}
hints: ["Write a bigger number after the =, for example Q:1/4=160."]
success: "A bigger number is a faster tune."
```

## Key point
**Beaming** joins the flags of short notes with a bar. In ABC, notes written without spaces between them are beamed together. Beaming changes how the music looks, not how it sounds. Groups follow the beat: in 4/4 eighth notes are usually beamed in fours, in 6/8 in two groups of three.

```abc
X:1
T:Beamed
M:4/4
L:1/8
Q:"Allegro" 1/4=140
K:C
ABcd efga | gfed cBAG |]
```

```exercise
type: fill
id: m3-l5-s3
prompt: "Eight eighth notes, `A B c d e f g a`, are written with spaces, so none are beamed. Type the bar again in two beamed groups of four: no spaces inside a group, one space between the groups."
abc: |
  X:1
  T:Beam It
  M:4/4
  L:1/8
  K:C
  @{bar} |]
blanks:
  bar:
    accept: ["ABcd efga"]
    normalize: [trim, collapse-space]
hints: ["The notes are A B c d e f g a. Write the first four together, a space, then the last four together."]
success: "Two beamed groups, one for each half of the bar."
```

```exercise
type: fill
id: m3-l5-s4
prompt: "This 6/8 bar is beamed in pairs (`GA Bc BA`), which hides the two big beats. Type the same six notes in two beamed groups of three."
abc: |
  X:1
  T:Jig Beams
  M:6/8
  L:1/8
  K:G
  @{bar} |]
blanks:
  bar:
    accept: ["GAB cBA"]
    normalize: [trim, collapse-space]
hints: ["The notes are G A B c B A. Three together, a space, then three together."]
success: "Now the two big beats of 6/8 show in the score."
```

```exercise
type: qc
id: m3-l5-s5
prompt: "You remove the spaces from a bar of eighth notes so that they are beamed. What changes?"
mode: single
options:
  - {id: look, text: "Only how the notes look", explain: "Right. Beams are for reading. The notes still sound the same."}
  - {id: sound, text: "The notes sound shorter", explain: "Lengths come from the numbers and L:, not from spaces."}
  - {id: tempo, text: "The tune plays faster", explain: "Speed comes from the Q: line, not from beaming."}
answer: [look]
hints: ["Think about what sets the lengths and the speed. Is it the spaces?"]
success: "Beams help the eye find the beat and do not change the sound."
```
