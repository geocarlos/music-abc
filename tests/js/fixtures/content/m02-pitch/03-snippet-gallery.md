---
id: m2-l3
title: Snippet gallery
module: 2
order: 3
kind: lesson
estimatedMinutes: 10
objectives: ["Recognize fifteen short ABC examples"]
prereqs: [m2-l2]
glossary: [bar]
---
## Key point
A short tune: header lines first, then the notes after the key line.

```abc
X:1
T:First Steps
M:4/4
L:1/4
K:C
C D E F | G2 E2 | F E D C | C4 |]
```

```abc
X:1
T:Anatomy
M:4/4
L:1/4
K:G
% the music starts after K:
G A B c | d4 |]
```

```exercise
type: qc
id: m2-l3-s1
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
Commas and apostrophes move a letter by an octave; digits and slashes change lengths.

```abc
X:1
T:Octaves
M:4/4
L:1/4
K:C
C, C c c' | c C C, z |]
```

```abc
X:1
T:Lengths
M:4/4
L:1/4
K:C
C C2 C/2C/2 | C4 |]
```

```exercise
type: qc
id: m2-l3-s2
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
Three beats a bar, and a short first bar before the first full one.

```abc
X:1
T:Waltz Bar
M:3/4
L:1/4
K:C
C E G | c2 G | E C2 | C3 |]
```

```abc
X:1
T:Pickup
M:4/4
L:1/8
K:G
D2 | G2 B2 d2 B2 | A4 z2 D2 | G2 B2 d2 B2 | G6 |]
```

```exercise
type: qc
id: m2-l3-s3
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
A long-short pair with a greater-than sign, and a scale up and back.

```abc
X:1
T:Dotted
M:4/4
L:1/8
K:C
c>d e>f g4- | g2 c2 e2 z2 |]
```

```abc
X:1
T:G Major Scale
M:4/4
L:1/4
K:G
G A B c | d e f g | g f e d | c B A G |]
```

```exercise
type: qc
id: m2-l3-s4
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
Notes in brackets sound together; names in quotes label the chords.

```abc
X:1
T:Triads
M:4/4
L:1/2
K:C
[CEG] [FAc] | [GBd] [CEG] |]
```

```abc
X:1
T:Symbols
M:4/4
L:1/4
K:C
"C"E G c G | "F"A c f c | "G7"B d g d | "C"c4 |]
```

```exercise
type: qc
id: m2-l3-s5
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
A repeat with two endings, then loudness marks and short dots.

```abc
X:1
T:Repeats
M:4/4
L:1/4
K:G
|: G B d B | c A F2 |1 G B d g :|2 G A B2 |]
```

```abc
X:1
T:Expression
M:4/4
L:1/4
K:D
!p! D F A d | .d .A .F D | !f! {e}d2 !fermata!A2 |]
```

```exercise
type: qc
id: m2-l3-s6
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
One word for each note, and two staves that play together.

```abc
X:1
T:Words
M:4/4
L:1/4
K:C
C D E F | G2 A2 |]
w:Up and up the stair-way
```

```abc
X:1
T:Two Voices
M:4/4
L:1/4
Q:1/4=90
%%score 1 2
V:1 clef=treble name="Melody"
V:2 clef=bass name="Bass"
K:C
V:1
e d c B | c4 |]
V:2
C, G, C, G, | C,4 |]
```

```exercise
type: qc
id: m2-l3-s7
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```

## Key point
A drum line next to a melody line.

```abc
X:1
T:Groove
M:4/4
L:1/8
Q:1/4=100
%%MIDI drummap C 36
%%MIDI drummap c 38
%%MIDI drummap ^g 42
%%score 1 2
V:1 clef=treble name="Keys"
V:2 clef=perc name="Drums"
K:C
V:1
%%MIDI program 0
"C"c2 e2 g2 e2 | "G"B2 d2 g2 d2 |]
V:2
K:clef=perc
%%MIDI channel 10
[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
```

```exercise
type: qc
id: m2-l3-s8
prompt: "Did the example above show a tune?"
mode: single
options:
  - {id: a, text: "Yes"}
  - {id: b, text: "No"}
answer: [a]
success: "Right."
```
