---
id: m6-l5
title: Phrase and form
module: 6
order: 5
kind: lesson
estimatedMinutes: 12
objectives: ["Name phrases, cadences and the sections of a tune", "Label sections with P: lines", "Write a 16-bar tune in the form A A' B A"]
outcomes: [O1, O3]
glossary: [phrase, cadence, form, variation, contrast, part]
---
## Key point
A **phrase** is a musical sentence, usually two or four bars long. It ends with a **cadence**, like a full stop or a comma: a rest, or a landing on a stable note such as the home note. The **form** of a tune is its map, written in letters. A is the first section and B is a new one, so AABA means A, A again, B, then A. A good tune uses three ingredients: repetition (the same music again), variation (the same music with a change) and contrast (new music). See the [cheat sheet](#/cheatsheet/m06).

```abc
X:1
T:One Phrase
M:4/4
L:1/4
K:C
C E G E | F A G2 | E G c G | A F C2 |]
```

```exercise
type: order
id: m6-l5-s1
prompt: "Play this 16-bar tune. It has four sections of four bars each. Put the descriptions in the order you hear the sections."
abc: |
  X:1
  T:Sixteen Bars
  M:4/4
  L:1/4
  K:C
  C E G E | F A G2 | E G c G | A F C2 |
  C E G E | F A G2 | G c e c | A F C2 |
  c e g e | d B G2 | A c f c | B d g2 |
  C E G E | F A G2 | E G c G | A F C2 |]
playback: true
items:
  - {id: main, text: "The main tune"}
  - {id: changed, text: "The main tune again, with one bar changed"}
  - {id: new, text: "A new, contrasting tune"}
  - {id: back, text: "The main tune returns exactly as at the start"}
answer: [main, changed, new, back]
audioAlt: "The tune has four sections of four bars. The first section ends on the home note C. The second section is the same tune, but its third bar is different. The third section is new: it starts higher and ends high on G without settling. The fourth section brings back the first section note for note."
hints: ["Section 2 sounds like section 1 except for one bar.", "Section 3 is the only one that sounds new."]
success: "That is the form A A' B A: the tune, the tune varied, something new, the tune again."
```

## Key point
Letters name the sections, and in ABC you can label them: a `P:` line before each section, such as `P:A` or `P:A'`, prints its name above the music. The prime mark in A' means "A with a change". Here are the same sixteen bars with labels. A phrase often has two halves: bars 1 and 2 ask, bars 3 and 4 answer. In this tune the answer in bar 4 lands on the home note C, which is its cadence.

```abc
X:1
T:Sixteen Bars
M:4/4
L:1/4
K:C
P:A
C E G E | F A G2 | E G c G | A F C2 |
P:A'
C E G E | F A G2 | G c e c | A F C2 |
P:B
c e g e | d B G2 | A c f c | B d g2 |
P:A
C E G E | F A G2 | E G c G | A F C2 |]
```

```exercise
type: live
id: m6-l5-s2
prompt: "The second phrase below is an exact copy of the first. Turn it into a variation: change the notes of its third bar (bar 7) and keep the other bars the same. Play it, then press **Check**."
task: "Change only bar 7."
abc: |
  X:1
  T:Copy
  M:4/4
  L:1/4
  K:C
  P:A
  C E G E | F A G2 | E G c G | A F C2 |
  P:A'
  C E G E | F A G2 | E G c G | A F C2 |]
goal:
  checks:
    - {name: structure.relation, a: 1, b: 2, relation: varied, differ: "3"}
    - {name: bars.count, count: 8}
    - {name: bars.match}
    - {name: parse.noWarnings}
hints: ["Bar 7 is the third bar of the second line: `E G c G`.", "Try other notes of the scale, for example `G c e c`."]
success: "The same tune with one bar changed: a variation."
```

## Key point
Plan the tune before you write it. Make section A four bars, with a question in bars 1 and 2 and an answer in bars 3 and 4. Write A' by copying A and changing a bar or more. Write B as new music: different notes, perhaps higher. Finish with A again, an exact copy of the first one. The last note of the tune is the home note, C. Keep the `P:` lines: they hold the structure, and you fill in only the melody.

```exercise
type: write
id: m6-l5-s3
prompt: "Write a 16-bar tune in the form A A' B A, four bars in each section. Replace each rest bar with four beats of notes. Keep the `P:` lines. Make A' a variation of A (some bars the same, some changed), B new music with no bar the same as in A, and the last section an exact copy of the first. End on C."
abc: |
  X:1
  T:My Sixteen Bars
  M:4/4
  L:1/4
  K:C
  P:A
  z4 | z4 | z4 | z4 |
  P:A'
  z4 | z4 | z4 | z4 |
  P:B
  z4 | z4 | z4 | z4 |
  P:A
  z4 | z4 | z4 | z4 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:", "^P:"]
# The P: lines are locked by the editor (lockedLines); the grader itself does not enforce it. No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. The sections are compared by the pitches and lengths of their bars, and rest-only bars fail, so empty sections cannot pass. The rubric does not judge whether the tune is any good.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 16}, weight: 1, label: "Sixteen bars", failMessage: "Write exactly sixteen bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: structure.form, args: {parts: 4, barsPerPart: 4}, weight: 1, label: "Four sections of four bars", failMessage: "Write four sections of four bars each.", required: true}
  - {check: structure.relation, args: {a: 1, b: 2, relation: varied}, weight: 2, label: "A' is a variation of A", failMessage: "Section 2 should keep some bars of section 1 and change others."}
  - {check: structure.relation, args: {a: 1, b: 3, relation: different}, weight: 2, label: "B differs from A in every bar", failMessage: "Section 3 should differ from section 1 in every bar: no bar may be the same as the bar in the same place in section 1."}
  - {check: structure.relation, args: {a: 1, b: 4, relation: same}, weight: 2, label: "The last A repeats the first A", failMessage: "Section 4 should be an exact copy of section 1."}
  - {check: notes.endsOn, args: {on: tonic}, weight: 1, label: "Ends on C", failMessage: "End the last bar on C, the home note."}
  - {check: variation.maxIdenticalBars, args: {max: 2}, weight: 1, label: "No bar is repeated more than twice in a row", failMessage: "Change a note or the rhythm so that no more than two bars in a row are the same."}
  - {check: notes.inRange, args: {low: "C,", high: "c''"}, weight: 1, label: "The tune has notes", failMessage: "Write some notes, not only rests.", required: true}
solution: |
  X:1
  T:My Sixteen Bars
  M:4/4
  L:1/4
  K:C
  P:A
  C E G E | F A G2 | E G c G | A F C2 |
  P:A'
  C E G E | F A G2 | G c e c | A F C2 |
  P:B
  c e g e | d B G2 | A c f c | B d g2 |
  P:A
  C E G E | F A G2 | E G c G | A F C2 |]
hints: ["Write section A first. Then copy it into the A' and last A sections, and change a bar of A'.", "Write B from scratch, with different notes in every bar.", "The last note of the last bar is C."]
success: "A tune with repetition, variation and contrast."
```
