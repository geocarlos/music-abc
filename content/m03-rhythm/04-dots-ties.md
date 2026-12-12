---
id: m3-l4
title: Dots, ties and dotted rhythm
module: 3
order: 4
kind: lesson
prereqs: [m3-l3]
estimatedMinutes: 8
objectives: ["Write a note one and a half times as long", "Write a dotted rhythm with > and <", "Join two notes of the same pitch with a tie"]
outcomes: [O1, O2, O3]
glossary: [dotted-note, tie]
---
## Key point
A dot adds half of the note's own length, so a **dotted note** lasts one and a half times as long. A **dotted rhythm** pairs a long dotted note with a short one, long-short, long-short. In ABC with `L:1/4`, `A3/2` is a dotted quarter (one and a half beats) and `B/` an eighth, so `A3/2 B/` fills two beats. With `L:1/8`, the same dotted quarter is written `A3` (three eighths).

```exercise
type: listen
id: m3-l4-s1
prompt: "Listen to the first four notes. Are they even, or in a long-short pattern?"
clip:
  abc: |
    X:1
    T:Clip A
    M:4/4
    L:1/8
    K:C
    c d e f g4 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: even, text: "Even: every note the same length", explain: "Right. Plain eighth notes are all the same length."}
    - {id: dotted, text: "Long-short, long-short", explain: "The four notes are all equal here, with no long-short pairs."}
  answer: [even]
audioAlt: "The first four notes are all the same length, like steady ticks, then one long note. In the score they are plain eighth notes without dots."
hints: ["Tap along with the first four notes: do they feel like equal ticks?"]
success: "That is a straight rhythm."
```

```exercise
type: listen
id: m3-l4-s2
prompt: "Now the same notes with a dotted rhythm. Even, or long-short?"
clip:
  abc: |
    X:1
    T:Clip B
    M:4/4
    L:1/8
    K:C
    c>d e>f g4 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: even, text: "Even: every note the same length", explain: "Listen again: the notes come in uneven pairs."}
    - {id: dotted, text: "Long-short, long-short", explain: "Right. Each pair is a long dotted note and a short one, a bouncing, uneven feel."}
  answer: [dotted]
audioAlt: "The first four notes come in two uneven pairs: a long note then a short one, twice. In the score the pairs are written with the ABC sign > between the letters."
hints: ["Compare it with the even clip you just heard."]
success: "That is a dotted rhythm."
```

## Key point
`>` is the shorthand: `A>B` means the first note is dotted and the second short, the same as `A3/2 B/`. `A<B` is the other way round: short, then dotted. The two notes together last as long as they would without the sign.

```exercise
type: fill
id: m3-l4-s3
prompt: "`A3/2 B/` and `A>B` sound the same. Write the shorthand in place of `A3/2 B/`."
abc: |
  X:1
  T:Shorthand
  M:4/4
  L:1/4
  K:C
  @{pair} c2 | d4 |]
blanks:
  pair:
    accept: ["A>B"]
hints: ["Keep the two letters and put one sign between them: the arrow points at the short note."]
success: "A>B is a dotted A and a short B."
```

```exercise
type: live
id: m3-l4-s4
prompt: "Press **Play**, change both `>` signs to `<`, play again and listen to the long and short notes trade places. Then press **I tried it**. Without sound, compare the notes in the score: the short note now comes first."
task: "Swap the long-short pairs to short-long."
abc: |
  X:1
  T:Turn Around
  M:4/4
  L:1/4
  K:C
  A>B c>d | e4 |]
ack: true
hints: ["Only the sign between the letters changes: < instead of >."]
success: "The same two notes, with the short one first."
```

## Key point
A **tie** `-` joins two notes of the same pitch into one longer note. It works across a bar line too, which is how you hold a note past the end of a bar. Here `g4` is tied to `g2`, so the g is held for six eighth notes.

```abc
X:1
T:Dotted
M:4/4
L:1/8
K:C
c>d e>f g4- | g2 c2 e2 z2 |]
```

```exercise
type: fix
id: m3-l4-s5
prompt: "The two `g` notes at the bar line should be one held note, but the tie is missing. Add it."
abc: |
  X:1
  T:Held Note
  M:4/4
  L:1/8
  K:C
  c>d e>f g4 | g2 c2 e2 z2 |]
defects:
  - {id: tie, label: "The two g notes are not tied", check: {name: has.tie}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Held Note
  M:4/4
  L:1/8
  K:C
  c>d e>f g4- | g2 c2 e2 z2 |]
hints: ["A tie is a hyphen right after the first note, before the bar line."]
success: "One g, held across the bar line."
```
