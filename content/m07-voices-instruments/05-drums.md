---
id: m7-l5
title: Drums and rhythm section basics
module: 7
order: 5
kind: lesson
optional: true
prereqs: [m7-l4]
estimatedMinutes: 10
objectives: ["Add a drum voice with the right lines", "Map note letters to a kick, a snare and a hi-hat", "Write a two-bar drum groove"]
outcomes: [O5]
glossary: [percussion, drum-map, backbeat]
---
## Key point
Drums are written like a voice, but the notes are not pitches: each note letter is mapped to one drum. A drum voice is declared with `clef=perc`. In its body it needs two lines: `K:clef=perc` and `%%MIDI channel 10`, the General MIDI drum channel. The `%%MIDI drummap` lines, written before the first voice, say which letter is which drum: 36 is the kick (bass drum), 38 the snare and 42 the closed hi-hat. A voice plays one note at a time, so a kick and a hi-hat together are written as a chord, `[C^g]`.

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
c2 e2 g2 e2 | B2 d2 g2 d2 |]
V:2
K:clef=perc
%%MIDI channel 10
[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
```

```exercise
type: listen
id: m7-l5-s1
prompt: "Play the clip: only the drums play. The hi-hat ticks on every eighth note. Which drum hits on beats 2 and 4, the sharp crack that is called the backbeat?"
clip:
  abc: |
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
    c2 e2 g2 e2 | B2 d2 g2 d2 |]
    V:2
    K:clef=perc
    %%MIDI channel 10
    [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
  voicesOff: [0]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: kick, text: "The kick", explain: "The kick is the deep thud, and it falls on beats 1 and 3."}
    - {id: snare, text: "The snare", explain: "Right. The snare is the sharp crack on beats 2 and 4."}
    - {id: hat, text: "The hi-hat", explain: "The hi-hat is the thin tick that sounds on every eighth note, not only on beats 2 and 4."}
  answer: [snare]
audioAlt: "Only the drums play, at a steady moderate tempo. A thin hi-hat ticks eight times in every bar. A deep kick drum thuds on beats 1 and 3. A sharp snare drum cracks on beats 2 and 4, between the kicks. The snare is the backbeat."
hints: ["Count 1 2 3 4 and listen for the sharp crack between the deep thuds."]
success: "The snare plays the backbeat on beats 2 and 4."
```

```exercise
type: fill
id: m7-l5-s2
prompt: "Finish the groove. Write the letter that makes the snare hit on beat 2 and on beat 4 of the first bar. The mapping lines tell you which letter is the snare."
abc: |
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  K:clef=perc
  %%MIDI channel 10
  [C^g] ^g [@{s1}^g] ^g [C^g] ^g [@{s2}^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
blanks:
  s1:
    accept: ["c"]
    normalize: [trim]
  s2:
    accept: ["c"]
    normalize: [trim]
hints: ["`%%MIDI drummap c 38` says the letter `c` is the snare.", "The kick plays on beats 1 and 3 with `C`; the snare takes beats 2 and 4."]
success: "Letter c is the snare, and it plays on beats 2 and 4."
```

## Key point
abcjs applies the drum map only when the percussion clef is set with a `K:clef=perc` line inside the drum voice; `clef=perc` on the `V:` line alone is not enough. Without that line the app warns that the drum map is ignored. This voice has the `%%MIDI channel 10` line but is missing `K:clef=perc`.

```exercise
type: fix
id: m7-l5-s3
prompt: "The drum voice below is missing a line, so its drum map is ignored. Add the missing line inside the drum voice, before its notes. Keep the `%%MIDI channel 10` line: without it the drums play as a piano, and no check sees that line."
expect: [PERC_NEEDS_K_CLEF]
abc: |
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  %%MIDI channel 10
  [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
defects:
  - {id: perc, label: "The drum voice sets its percussion clef with K:clef=perc", check: {name: prescan.clean, codes: [PERC_NEEDS_K_CLEF]}}
  - {id: mapped, label: "Every drum note has a drummap line", check: {name: notes.onlyMappedDrums}}
solution: |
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  K:clef=perc
  %%MIDI channel 10
  [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
hints: ["The missing line is `K:clef=perc`.", "Put it on its own line right under `V:2` in the body."]
success: "With K:clef=perc inside the voice, the drum map works."
```

```exercise
type: live
id: m7-l5-s4
prompt: "Both drum bars are the same. Change the pattern of bar 2: for example, play a kick on beat 4 in place of the snare, or replace a hi-hat with a rest `z`. Use only the letters `C`, `c` and `^g` (kick, snare, hi-hat), and keep eight eighth notes in the bar. Keep the `%%MIDI channel 10` line: without it the drums play as a piano, and no check sees that line. Press **Play**, mute the Keys to hear only the drums, then press **Check**."
task: "Make bar 2 of the drums different from bar 1."
abc: |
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  K:clef=perc
  %%MIDI channel 10
  [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g |]
goal:
  checks:
    - {name: variation.maxIdenticalBars, max: 1, voice: "2"}
    - {name: notes.onlyMappedDrums}
    - {name: bars.match}
    - {name: voices.aligned}
    - {name: parse.noPrescanErrors}
    - {name: parse.noWarnings}
hints: ["For example, change the last four notes of bar 2 to `[C^g] ^g [C^g] ^g`.", "Every bar needs eight eighth notes: count them."]
success: "A different bar 2: a variation keeps a groove from sounding mechanical."
```

```exercise
type: write
id: m7-l5-s5
prompt: "Write your own two-bar groove in voice 2. Replace the rests with notes from the three mapped letters only: `C` the kick, `c` the snare and `^g` the hi-hat. Each bar needs eight eighth notes. The Keys voice and the drum setup lines stay as they are."
abc: |
  X:1
  T:My Groove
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  K:clef=perc
  %%MIDI channel 10
  z8 | z8 |]
lockedLines: ["^[^z]"]
# No passAt: the step is all-or-nothing on purpose. Every criterion is a stated requirement of the prompt. The structure.relation item (a section against itself) is used only for its rule that a rest-only bar fails: it makes sure both drum bars have hits. A groove with some rests, or with one kind of hit only, still passes: the rubric does not judge taste. Every line but the rests is locked, so K:clef=perc and the channel line stay.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: parse.noPrescanErrors, weight: 1, label: "The drum voice is set up correctly", failMessage: "Keep K:clef=perc inside the drum voice.", required: true}
  - {check: bars.count, args: {count: 2, voice: "2"}, weight: 1, label: "Two bars of drums", failMessage: "Write exactly two bars in voice 2."}
  - {check: bars.match, weight: 1, label: "Every bar holds eight eighth notes", failMessage: "Count again: each bar needs eight eighth notes."}
  - {check: voices.aligned, weight: 1, label: "The drums fit the Keys bar by bar", failMessage: "Each drum bar needs the same length as the Keys bar."}
  - {check: structure.relation, args: {a: 1, b: 1, relation: same, barsPerPart: 2, voice: "2"}, weight: 1, label: "Both drum bars have hits", failMessage: "Replace the rests with drum hits: a bar of rests is not a groove."}
  - {check: notes.onlyMappedDrums, args: {voice: "2"}, weight: 2, label: "Only C, c and ^g", failMessage: "Use only the mapped letters: C (kick), c (snare) and ^g (hi-hat)."}
solution: |
  X:1
  T:My Groove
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
  c2 e2 g2 e2 | B2 d2 g2 d2 |]
  V:2
  K:clef=perc
  %%MIDI channel 10
  [C^g] ^g [c^g] [C^g] [C^g] ^g [c^g] ^g | [C^g] ^g [c^g] ^g [C^g] [C^g] [c^g] ^g |]
hints: ["Kick and hi-hat together: `[C^g]`. Snare and hi-hat together: `[c^g]`. Hi-hat alone: `^g`.", "Eight eighth notes a bar: for example `[C^g] ^g [c^g] ^g [C^g] ^g [c^g] ^g`."]
success: "Your own groove, written with the mapped letters."
```
