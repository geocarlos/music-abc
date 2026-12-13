---
id: m7-l4
title: "Harmony that works: bass lines, arpeggios and thirds"
module: 7
order: 4
kind: lesson
estimatedMinutes: 10
objectives: ["Write a bass line from chord roots", "Turn a chord into an arpeggio", "Add a harmony voice a third above a melody and hear a clash"]
outcomes: [O5]
glossary: [bass-line, arpeggio, parallel-thirds, root]
---
## Key point
A bass line usually plays the **root** of the chord, the note the chord is named after, on beat 1 of each bar. The chord symbols over this melody are C, F, G and C, so the bass plays C, F, G and C. The symbols also make the player add its own chords. In the exercise below, the **Chords** button in the player bar switches them off, so you hear only your voices.

```abc
X:1
T:Bass From Chords
M:4/4
L:1/4
Q:1/4=90
%%score 1 2
V:1 clef=treble name="Melody"
V:2 clef=bass name="Bass"
K:C
V:1
"C"c e g e | "F"c f a f | "G"d g b g | "C"c4 |]
V:2
C,4 | F,4 | G,4 | C,4 |]
```

```exercise
type: write
id: m7-l4-s1
prompt: "Write the bass voice for the same melody: replace the rests of voice 2 with four bars of notes. Start each bar on the root of its chord: C, F, G and C. Keep the bass low, under the melody. Keep the chord symbols as they are."
abc: |
  X:1
  T:Your Bass
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  "C"c e g e | "F"c f a f | "G"d g b g | "C"c4 |]
  V:2
  z4 | z4 | z4 | z4 |]
lockedLines: ["^[^z]"]
# No passAt: the step is all-or-nothing on purpose. Every criterion is a stated requirement of the prompt. A rest on beat 1 fails the root check, and the melody and its chord symbols are locked and also checked. One note per bar is a valid bass line, so a bar of one whole note passes.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4, voice: "2"}, weight: 1, label: "Four bars in the bass", failMessage: "Write exactly four bars in voice 2.", required: true}
  - {check: voices.aligned, weight: 1, label: "Every bar has the same length in both voices", failMessage: "Each bar of the bass needs four beats, like the melody."}
  - {check: bass.rootOnBeatOne, args: {voice: "2"}, weight: 3, label: "Every bar starts on the root of its chord", failMessage: "Start each bar on a note, not a rest, with the root of the chord: C, F, G, C."}
  - {check: bass.belowMelody, args: {bass: "2", melody: "1"}, weight: 1, label: "The bass is lower than the melody", failMessage: "Write the bass in the low octaves, below the melody."}
  - {check: bar.startsWithChordTone, args: {voice: "1", chords: [C, F, G, C]}, weight: 1, label: "The chord symbols are kept", failMessage: "Keep the chord symbols C, F, G and C above the melody."}
solution: |
  X:1
  T:Your Bass
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  "C"c e g e | "F"c f a f | "G"d g b g | "C"c4 |]
  V:2
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
hints: ["The root of C is C, of F is F and of G is G.", "A comma after a letter makes the note lower: `C,` is the C below middle C.", "One whole note a bar works: `C,4 | F,4 | G,4 | C,4 |]`."]
success: "A bass line that follows the chords."
```

## Key point
An **arpeggio** plays the notes of a chord one after another instead of all at once. It makes an accompaniment that moves. The accompaniment voice below plays each chord as a block: all three notes together. Turn each block into four quarter notes, the chord's notes in order and then back to the second note: C E G E for C, F A C A for F, and G B D B for G.

```exercise
type: live
id: m7-l4-s2
prompt: "Press **Play** to hear the blocks. Then rewrite voice 2 so that each bar is an arpeggio, exactly `C, E, G, E, | F, A, C A, | G, B, D B, | C, E, G, E, |]`. Play it again and compare, then press **Check**."
task: "Turn the block chords of voice 2 into arpeggios."
abc: |
  X:1
  T:Arpeggio
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Accompaniment"
  K:C
  V:1
  c2 e2 | c2 a2 | d2 b2 | c4 |]
  V:2
  [C,E,G,]4 | [F,A,C]4 | [G,B,D]4 | [C,E,G,]4 |]
goal:
  checks:
    - {name: notes.letters, voice: "2", sequence: [C, E, G, E, F, A, C, A, G, B, D, B, C, E, G, E], mode: exact}
    - {name: bars.match}
    - {name: voices.aligned}
    - {name: parse.noWarnings}
hints: ["Delete the brackets and write the four notes of each bar one after another, each a quarter note.", "Bar 1 is `C, E, G, E,`: the commas keep the notes in the low octave."]
success: "Same chords, but the notes now come one after another."
```

## Key point
A harmony voice can sing along with the melody a **third** above it. Count the letters: above C the third is E, and above D it is F. Moving both voices by the same steps gives parallel thirds, which sound sweet together. A sixth works too: it is a third turned upside down. Two voices can also move in **contrary motion**, one up while the other goes down. Avoid a note a step above the melody on a strong beat: the two notes rub against each other and clash.

```exercise
type: listen
id: m7-l4-s3
prompt: "Play the clip. A harmony voice sings along with the melody. In which half does the harmony clash with the melody?"
clip:
  abc: |
    X:1
    T:Harmony Clash
    M:4/4
    L:1/4
    Q:1/4=80
    %%score 1 2
    V:1 clef=treble name="Melody"
    V:2 clef=treble name="Harmony"
    K:C
    V:1
    c e g e | d f a f | c e g e | d f a f |]
    V:2
    e g b g | f a c' a | d f a f | e g b g |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: first, text: "Bars 1 and 2", explain: "Listen again: here the harmony is a third above the melody, and the two blend."}
    - {id: second, text: "Bars 3 and 4", explain: "Right. Here the harmony is only a step above the melody, so the notes rub against each other."}
  answer: [second]
audioAlt: "The melody plays four bars: C E G E, D F A F, C E G E, D F A F. In bars 1 and 2 the harmony plays a third above each note (E G B G, then F A C A) and the two voices blend smoothly. In bars 3 and 4 the harmony plays only a step above each note (D F A F, then E G B G), and the two notes of each pair rub against each other, which sounds harsh."
hints: ["Listen for the half where the two notes sound sour together."]
success: "Thirds blend; a note a step above the melody clashes."
```

```exercise
type: write
id: m7-l4-s4
prompt: "Write a harmony voice a third above the melody. Replace the rests of voice 2 with four bars of notes. For each melody note write the note two letters above it: above C write E, above D write F, and so on. Write notes in every bar."
abc: |
  X:1
  T:Thirds
  M:4/4
  L:1/4
  Q:1/4=80
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=treble name="Harmony"
  K:C
  V:1
  c d e c | d e f d | e f g e | c4 |]
  V:2
  z4 | z4 | z4 | z4 |]
lockedLines: ["^[^z]"]
# No passAt: the step is all-or-nothing on purpose. Every criterion is a stated requirement of the prompt. harmony.thirdAbove has its own 80% share built in (default). It only compares notes that start together, so a harmony of whole notes under the first note of each bar also passes, which is a sound harmony. Rests in the harmony are not compared, so structure.relation (a section against itself) is used only for its rule that a rest-only bar fails: it makes sure every bar of voice 2 has notes.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4, voice: "2"}, weight: 1, label: "Four bars in the harmony", failMessage: "Write exactly four bars in voice 2.", required: true}
  - {check: voices.aligned, weight: 1, label: "Every bar has the same length in both voices", failMessage: "Each bar of the harmony needs four beats, like the melody."}
  - {check: structure.relation, args: {a: 1, b: 1, relation: same, barsPerPart: 4, voice: "2"}, weight: 1, label: "Every bar of the harmony has notes", failMessage: "Write notes in every bar of voice 2: a bar of rests is not a harmony."}
  - {check: harmony.thirdAbove, args: {melody: "1", harmony: "2"}, weight: 4, label: "Most notes are a third (or a sixth) above the melody", failMessage: "Write each harmony note two letters above its melody note, at the same time: C gets E, D gets F, E gets G, F gets A, G gets B."}
solution: |
  X:1
  T:Thirds
  M:4/4
  L:1/4
  Q:1/4=80
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=treble name="Harmony"
  K:C
  V:1
  c d e c | d e f d | e f g e | c4 |]
  V:2
  e f g e | f g a f | g a b g | e4 |]
hints: ["The letters two steps above are C to E, D to F, E to G, F to A, G to B.", "Bar 1 of the harmony is `e f g e`."]
success: "A harmony voice in parallel thirds."
```
