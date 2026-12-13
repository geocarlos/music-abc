---
id: m7-cp
title: Voices and instruments checkpoint
module: 7
order: 1
kind: checkpoint
estimatedMinutes: 12
objectives: ["Write a tune with three voices", "Give each voice its own instrument", "Keep the voices in step and the bass below the melody"]
outcomes: [O5]
---
## Key point
Show what you learned by writing a short piece for three voices: a melody, a bass and a pad. The checkpoint is one step, so it is worth 100%. You need every item to pass, and you can retry as often as you like.

```exercise
type: write
id: m7-cp-s1
prompt: "Write four bars in 4/4 for three voices. Voice 1 is the melody. Voice 2 is the bass. Voice 3 is a pad: slow chords or long notes, lower than the melody and higher than the bass. Declare the voices in the header with ids 1, 2 and 3, a name each (a good habit: the treble clef for the melody and the pad, the bass clef for the bass), and add `%%score 1 2 3`. Under each body `V:` line add a `%%MIDI program` line: each voice needs a different instrument from the table in lesson 3 or the cheat sheet. Every bar of every voice holds four beats and has notes in it, not only rests."
abc: |
  X:1
  T:My Trio
  M:4/4
  L:1/4
  Q:1/4=90
  K:C
lockedLines: ["^X:", "^T:", "^M:", "^L:", "^Q:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every graded criterion is a stated requirement of the prompt. The clefs are advice only and are not graded. The three bass.belowMelody items fix the order bass, pad, melody by average pitch, so two voices that copy each other at the same pitch, fail. A copy moved by an octave still passes. The structure.relation item (a section against itself) is used only for its rule that a rest-only bar fails, so no bar of any voice is silent. The rubric cannot judge taste or whether an instrument suits its role, so the prompt does not ask for that. The third voice is a pad, not drums, because no check can see a drum voice's channel line.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: parse.noPrescanErrors, weight: 1, label: "No structure errors", failMessage: "Fix the problems the checker lists, for example a blank line inside the tune.", required: true}
  - {check: voices.count, args: {count: 3}, weight: 1, label: "Three voices", failMessage: "Write three voices with music: V:1, V:2 and V:3.", required: true}
  - {check: score.directive, weight: 1, label: "A %%score line names every voice", failMessage: "Add `%%score 1 2 3` in the header, above `K:`."}
  - {check: structure.relation, args: {a: 1, b: 1, relation: same, barsPerPart: 4}, weight: 1, label: "Every bar of every voice has notes", failMessage: "Write notes in every bar of every voice: a bar of rests does not count."}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars in every voice", failMessage: "Write exactly four bars in each voice."}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: voices.aligned, weight: 1, label: "The voices are in step bar by bar", failMessage: "Each bar of voices 2 and 3 needs the same length as the same bar of voice 1."}
  - {check: midi.programs.distinct, args: {min: 3}, weight: 2, label: "Each voice has its own instrument", failMessage: "Give each voice its own `%%MIDI program` number, in the body right under that voice's `V:` line, not in the header."}
  - {check: midi.programs.inBank, weight: 1, label: "Every number is one of the app's instruments", failMessage: "Use only numbers from the table in lesson 3 or the cheat sheet."}
  - {check: bass.belowMelody, args: {bass: "2", melody: "1"}, weight: 1, label: "The bass is lower than the melody", failMessage: "Write voice 2 in the low octaves, below the melody (voice 1)."}
  - {check: bass.belowMelody, args: {bass: "3", melody: "1"}, weight: 1, label: "The pad is lower than the melody", failMessage: "Write the pad (voice 3) lower than the melody (voice 1)."}
  - {check: bass.belowMelody, args: {bass: "2", melody: "3"}, weight: 1, label: "The bass is lower than the pad", failMessage: "Write the bass (voice 2) lower than the pad (voice 3)."}
solution: |
  X:1
  T:My Trio
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2 3
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  V:3 clef=treble name="Pad"
  K:C
  V:1
  %%MIDI program 71
  e g e c | f a f c | g b g d | c4 |]
  V:2
  %%MIDI program 42
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
  V:3
  %%MIDI program 89
  [CEG]4 | [FAc]4 | [GBd]4 | [CEG]4 |]
points: 1
hints: ["The header needs `%%score 1 2 3` and three `V:` lines (`V:1 clef=treble name=\"Melody\"`, `V:2 clef=bass name=\"Bass\"`, `V:3 clef=treble name=\"Pad\"`) before `K:C`.", "After `K:C`, write `V:1`, then `%%MIDI program` with a number, then the four bars. Do the same for `V:2` and `V:3`.", "Chords such as `[CEG]4` fill a bar with one note value. A bass like `C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]` stays low."]
success: "Three voices, three instruments, in step, with the bass at the bottom."
```
