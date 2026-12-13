---
id: m7-l3
title: "Instruments with %%MIDI program"
module: 7
order: 3
kind: lesson
estimatedMinutes: 9
objectives: ["Choose an instrument for a voice with %%MIDI program", "Use only the instruments the app has", "Pick instruments and registers that suit the role of each voice"]
outcomes: [O5]
glossary: [general-midi, program-number, register]
---
## Key point
A voice plays the piano unless you choose another instrument. `%%MIDI program N` chooses it, where N is a General MIDI **program number**: 0 is piano, 40 is violin. Write the line in the body, right under the `V:` line of its voice, so each voice gets its own. Do not write it in the header: a program line there applies to every voice, and the last one wins. This tune gives three voices three instruments: a flute (73), a string ensemble (48) and an acoustic bass (32).

```abc
X:1
T:Three Instruments
M:4/4
L:1/4
Q:1/4=90
%%score 1 2 3
V:1 clef=treble name="Melody"
V:2 clef=treble name="Harmony"
V:3 clef=bass name="Bass"
K:C
V:1
%%MIDI program 73
c e g e | c f a f | d g b g | c4 |]
V:2
%%MIDI program 48
G2 E2 | A2 F2 | B2 G2 | E4 |]
V:3
%%MIDI program 32
C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
```

```exercise
type: live
id: m7-l3-s1
prompt: "Both voices play the flute (73), so the bass is hard to tell from the melody. Press **Play**. Change the number under `V:2` to a different instrument, such as 32 (acoustic bass) or 42 (cello). Play it again and compare the two sounds, then press **Check**."
task: "Give the two voices different instruments."
abc: |
  X:1
  T:Same Sound
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2
  V:1 clef=treble name="Melody"
  V:2 clef=bass name="Bass"
  K:C
  V:1
  %%MIDI program 73
  c e g e | c f a f | d g b g | c4 |]
  V:2
  %%MIDI program 73
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
goal:
  checks:
    - {name: midi.programs.distinct, min: 2}
    - {name: midi.programs.inBank}
    - {name: voices.aligned}
    - {name: parse.noWarnings}
hints: ["Only the number after `%%MIDI program` changes.", "32 is an acoustic bass and 42 is a cello; the cheat sheet lists all 26 instruments."]
success: "Each voice now has its own instrument, so you can follow both."
```

## Key point
The app has 26 instruments plus a drum kit. Here are a few of them; the cheat sheet lists all.

| Number | Instrument |
|---|---|
| 24 | Nylon guitar |
| 32 | Acoustic bass |
| 40 | Violin |
| 42 | Cello |
| 48 | String ensemble |
| 73 | Flute |

Use only the 26 on the cheat sheet: another number sounds like the nearest of them. Choose by job. A melody sits in the middle or high **register** (how high or low the notes lie) with a clear, singing sound. A bass sits low with a deep sound. Accompaniment goes between. Two similar sounds in the same register blur together.

```exercise
type: match
id: m7-l3-s2
prompt: "Match each job to an instrument that suits it."
pairs:
  - {left: "A high, singing melody", right: "Flute (73)"}
  - {left: "A low bass line", right: "Acoustic bass (32)"}
  - {left: "Soft chords that hold underneath", right: "String ensemble (48)"}
  - {left: "Plucked chords with a strummed feel", right: "Nylon guitar (24)"}
hints: ["The bass is the voice with the deepest sound.", "Strings can hold a long note smoothly; a guitar is plucked."]
success: "Each job has an instrument that fits it."
```

```exercise
type: qc
id: m7-l3-s3
prompt: "Voice 3 is the bass line. Which choice works best for it?"
mode: single
options:
  - {id: low, text: "An acoustic bass or a cello, with the notes written in the low octaves under the other voices", explain: "Right. A deep sound in the lowest register gives the music a floor and leaves room for the others."}
  - {id: same, text: "The same flute as the melody, written in the same octave as the melody", explain: "The two lines would blur: same sound, same register. You could not tell which voice you were hearing."}
  - {id: high, text: "A whistle, written higher than the melody", explain: "A bass line belongs at the bottom. Above the melody it would pull the ear away from the tune."}
answer: [low]
hints: ["Think of the bass as the floor of the music."]
success: "A bass line is low in sound and low in register."
```

## Key point
Now put it together. The tune below has three voices and no instruments yet. Under each `V:` line in the body, replace the comment with a `%%MIDI program` line. Give each voice its own number, and use only numbers from the table or the cheat sheet. The music is locked: your job is the instruments.

```exercise
type: write
id: m7-l3-s4
prompt: "Give each of the three voices its own instrument. Under each body `V:` line, replace the comment with `%%MIDI program` and a number from the table or the cheat sheet. No two voices may share a number."
abc: |
  X:1
  T:Three Instruments
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2 3
  V:1 clef=treble name="Melody"
  V:2 clef=treble name="Harmony"
  V:3 clef=bass name="Bass"
  K:C
  V:1
  % the melody's instrument goes here
  c e g e | c f a f | d g b g | c4 |]
  V:2
  % the harmony's instrument goes here
  G2 E2 | A2 F2 | B2 G2 | E4 |]
  V:3
  % the bass's instrument goes here
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
lockedLines: ["^[^%]", "^%%score"]
# No passAt: the step is all-or-nothing on purpose. Every criterion is a stated requirement of the prompt. The notes are locked, so the music cannot be changed. The rubric cannot judge whether an instrument suits a role, so the prompt does not ask for that.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: voices.count, args: {count: 3}, weight: 1, label: "Three voices", failMessage: "Keep all three voices.", required: true}
  - {check: midi.programs.distinct, args: {min: 3}, weight: 2, label: "Each voice has its own instrument", failMessage: "Give each voice its own number, and write each `%%MIDI program` line in the body right under that voice's `V:` line, not in the header."}
  - {check: midi.programs.inBank, weight: 2, label: "Every number is one of the app's instruments", failMessage: "Use only numbers from the table or the cheat sheet."}
solution: |
  X:1
  T:Three Instruments
  M:4/4
  L:1/4
  Q:1/4=90
  %%score 1 2 3
  V:1 clef=treble name="Melody"
  V:2 clef=treble name="Harmony"
  V:3 clef=bass name="Bass"
  K:C
  V:1
  %%MIDI program 40
  c e g e | c f a f | d g b g | c4 |]
  V:2
  %%MIDI program 24
  G2 E2 | A2 F2 | B2 G2 | E4 |]
  V:3
  %%MIDI program 42
  C,2 G,2 | F,2 C,2 | G,2 D,2 | C,4 |]
hints: ["Write `%%MIDI program 40` for a violin, for example, on its own line under `V:1`.", "Three different numbers: for example 40, 24 and 42.", "Put each program line in the body, under the `V:` line of its own voice."]
success: "Three voices, three instruments."
```
