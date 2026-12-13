---
id: m7-l1
title: Voices and texture
module: 7
order: 1
kind: lesson
estimatedMinutes: 8
objectives: ["Name the jobs of the melody, the bass line and the accompaniment", "Count how many voices you hear", "Mute a voice to hear what it adds, and remove it from the tune"]
outcomes: [O5]
glossary: [voice, melody, bass-line, accompaniment, texture, monophony, homophony, polyphony]
---
## Key point
So far every tune had one line of notes. Most music has several lines that play at the same time. Each line is a **voice**: its own notes, labelled with its own `V:` in ABC. Three jobs come up again and again. The **melody** is the tune you could sing. The **bass line** is the lowest voice, the floor of the music. The **accompaniment** is everything else that supports the melody, such as chords or a slower line in the middle. This tune has three voices. See the [cheat sheet](#/cheatsheet/m07).

```abc
X:1
T:Three Voices
M:4/4
L:1/4
Q:1/4=80
V:1 clef=treble name="Melody"
V:2 clef=treble name="Harmony"
V:3 clef=bass name="Bass"
K:C
V:1
c e g e | c f a f | d g b g | c4 |]
V:2
G2 E2 | A2 F2 | B2 G2 | E4 |]
V:3
C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
```

```exercise
type: listen
id: m7-l1-s1
prompt: "Play the clip and count the separate lines you hear at the same time."
clip:
  abc: |
    X:1
    T:Three Voices
    M:4/4
    L:1/4
    Q:1/4=80
    %%score 1 2 3
    V:1 clef=treble name="Melody"
    V:2 clef=treble name="Harmony"
    V:3 clef=bass name="Bass"
    K:C
    V:1
    c e g e | c f a f | d g b g | c4 |]
    V:2
    G2 E2 | A2 F2 | B2 G2 | E4 |]
    V:3
    C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
  voicesOff: [1, 2]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: one, text: "One line", explain: "Right. Only the melody plays: a steady line of quarter notes that ends on one long note."}
    - {id: two, text: "Two lines", explain: "Listen again: nothing plays under the steady line of quarter notes."}
    - {id: three, text: "Three lines", explain: "Listen again: there is no slow line under the melody and no low line either."}
  answer: [one]
audioAlt: "Only the melody plays. It is a steady line of quarter notes that jumps up and down through the notes of C, F and G chords and ends on one long C. Nothing plays under it, so there is one line."
hints: ["Listen for notes that last longer than the steady beat. There are none here."]
success: "One voice: the melody on its own."
```

```exercise
type: listen
id: m7-l1-s2
prompt: "Play the clip. Now count the lines again."
clip:
  abc: |
    X:1
    T:Three Voices
    M:4/4
    L:1/4
    Q:1/4=80
    %%score 1 2 3
    V:1 clef=treble name="Melody"
    V:2 clef=treble name="Harmony"
    V:3 clef=bass name="Bass"
    K:C
    V:1
    c e g e | c f a f | d g b g | c4 |]
    V:2
    G2 E2 | A2 F2 | B2 G2 | E4 |]
    V:3
    C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
  voicesOff: [2]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: one, text: "One line", explain: "Listen again: a slower line of half notes plays under the quarter notes."}
    - {id: two, text: "Two lines", explain: "Right. The melody of quarter notes and a slower middle line of half notes."}
    - {id: three, text: "Three lines", explain: "Listen again: there is no low line yet."}
  answer: [two]
audioAlt: "The melody of quarter notes plays, and under it a slower middle line of half notes: G E, A F, B G, then one long E. There is no low line. That makes two lines."
hints: ["One line moves with every beat. The other changes only every two beats."]
success: "Two voices: the melody and a slower middle line."
```

```exercise
type: listen
id: m7-l1-s3
prompt: "Play the clip. Count the lines one more time."
clip:
  abc: |
    X:1
    T:Three Voices
    M:4/4
    L:1/4
    Q:1/4=80
    %%score 1 2 3
    V:1 clef=treble name="Melody"
    V:2 clef=treble name="Harmony"
    V:3 clef=bass name="Bass"
    K:C
    V:1
    c e g e | c f a f | d g b g | c4 |]
    V:2
    G2 E2 | A2 F2 | B2 G2 | E4 |]
    V:3
    C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
  programFromAbc: true
question:
  mode: single
  options:
    - {id: one, text: "One line", explain: "Listen again: the low notes alone make a second line, and there is a third."}
    - {id: two, text: "Two lines", explain: "Listen again: there is a low line under the other two."}
    - {id: three, text: "Three lines", explain: "Right. The melody on top, the middle line and the low bass line."}
  answer: [three]
audioAlt: "All three voices play together. The melody of quarter notes is on top, the middle line of half notes is under it, and a low bass line of half notes (C G, F C, G D, then one long C) is at the bottom. That makes three lines."
hints: ["Listen for the lowest notes. They were missing in the last clip."]
success: "Three voices: melody, middle line and bass."
```

## Key point
A tune with more than one voice gets a button for each voice in the player bar. Press a voice's button to mute it: you hear the tune without that voice. Press it again to unmute. At least one voice always stays on. Muting changes only what you hear and leaves the ABC alone. The next step is to take a voice out of the ABC itself.

```exercise
type: live
id: m7-l1-s4
prompt: "Press **Play**. While it plays, press the buttons in the player bar to mute and unmute Melody, Harmony and Bass one at a time, and listen to what each one adds. Then remove the Harmony voice for good: delete its `V:2` line in the header, and its `V:2` line and notes in the body. Keep the Melody and the Bass. Press **Check**."
task: "Mute each voice to hear it, then delete the Harmony voice from the ABC."
abc: |
  X:1
  T:Three Voices
  M:4/4
  L:1/4
  Q:1/4=80
  V:1 clef=treble name="Melody"
  V:2 clef=treble name="Harmony"
  V:3 clef=bass name="Bass"
  K:C
  V:1
  c e g e | c f a f | d g b g | c4 |]
  V:2
  G2 E2 | A2 F2 | B2 G2 | E4 |]
  V:3
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
goal:
  checks:
    - {name: voices.count, count: 2}
    - {name: bass.belowMelody, bass: "3", melody: "1"}
    - {name: notes.letters, voice: "1", sequence: [C, E, G, E, C, F, A, F, D, G, B, G, C], mode: exact}
    - {name: voices.aligned}
    - {name: prescan.clean, codes: [VOICE_NOT_DECLARED]}
    - {name: parse.noWarnings}
hints: ["Muting only changes the sound. To remove a voice from the music, delete its lines from the ABC.", "Delete the header line that starts with `V:2`. In the body, delete the line `V:2` and the line of notes under it."]
success: "Two voices are left: the melody and the bass. Every voice is its own V: label and its own line of notes."
```

## Key point
**Texture** is how the voices of a piece are layered. One voice alone is **monophony**: a person whistling a tune. A melody with an accompaniment is **homophony**: a singer with a guitar, or the Three Voices tune, where one voice leads and the others support it. Several voices that are all equally important and weave around each other are **polyphony**: a round, such as "Row, row, row your boat", is an example.

```exercise
type: qc
id: m7-l1-s5
prompt: "A choir sings a tune while a piano plays chords under it. Which texture is this?"
mode: single
options:
  - {id: mono, text: "Monophony", explain: "Monophony is one line alone. Here the piano adds a second layer."}
  - {id: homo, text: "Homophony", explain: "Right. One layer carries the tune and the other accompanies it."}
  - {id: poly, text: "Polyphony", explain: "Polyphony needs several equally important lines that weave. Here the piano only supports the tune."}
answer: [homo]
hints: ["Ask which voice leads and which one supports it."]
success: "A melody with an accompaniment is homophony."
```
