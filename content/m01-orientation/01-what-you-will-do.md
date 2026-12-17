---
id: m1-l1
title: What you will do here
module: 1
order: 1
kind: lesson
estimatedMinutes: 5
objectives: ["Know that ABC is plain text that becomes sheet music and sound", "Use the player and the editor", "Choose a style and an instrument for later suggestions and prompts"]
outcomes: [O1, O2]
glossary: [abc-notation, tune]
---
## Key point
ABC is a way of writing music as plain text. In this course you will write music, not only read it. The same text becomes sheet music and sound, and it works for any style.

```abc
X:1
T:First Steps
M:4/4
L:1/4
Q:1/4=96
K:C
C D E F | G2 E2 | F E D C | C4 |]
```

```exercise
type: listen
id: m1-l1-s1
prompt: "Press **Play** on the example in the lesson, or use the **Play the clip** button. What do you hear? Choose all that apply."
clip:
  abc: |
    X:1
    T:First Steps
    M:4/4
    L:1/4
    Q:1/4=96
    K:C
    C D E F | G2 E2 | F E D C | C4 |]
  programFromAbc: true
question:
  mode: multi
  options:
    - {id: pulse, text: "A steady pulse I could tap along to", explain: "Yes. Every bar has four steady beats."}
    - {id: melody, text: "A melody that moves up and down", explain: "Yes. The notes climb and then come back down."}
    - {id: words, text: "Someone singing words", explain: "No. There are only notes, no words."}
    - {id: drums, text: "A drum kit", explain: "No. Only one instrument plays."}
  answer: [pulse, melody]
audioAlt: "The tune has four bars of four steady beats. It climbs from C up to G, then steps back down to C and holds that last note."
hints: ["Listen for what stays steady, and for what changes."]
success: "That is all there is to it: a steady pulse and a melody."
```

## Key point
ABC is plain-text notation. You type letters and symbols; the app draws the sheet music and plays it. It is not a programming language and not an audio format.

```exercise
type: qc
id: m1-l1-s2
prompt: "What is ABC?"
mode: single
options:
  - {id: a, text: "A programming language", explain: "No. It describes music, it does not run programs."}
  - {id: b, text: "Plain-text music notation", explain: "Right. Text in, sheet music and sound out."}
  - {id: c, text: "An audio file format", explain: "No. It holds no sound, only the instructions for the notes."}
answer: [b]
hints: ["Look at the example: it is only letters, numbers and bar lines."]
success: "Right: plain text that turns into music."
```

## Key point
The editor is on one side; the sheet music and the player are on the other. Change the text and the sheet changes with it. Try it, then press Play.

```exercise
type: live
id: m1-l1-s3
prompt: "Change one note letter in the tune, watch the sheet music update, then press **Play**. When you have heard the change, press **I tried it**. Without sound, the change is still visible in the score."
task: "Change one letter and listen."
abc: |
  X:1
  T:First Steps
  M:4/4
  L:1/4
  Q:1/4=96
  K:C
  C D E F | G2 E2 | F E D C | C4 |]
ack: true
hints: ["Try turning the G in the second bar into a C."]
success: "You just changed the music by changing the text."
```

## Key point
Your choices below shape the suggestions and prompts later in the course. Nothing here is graded and you can change it later.

```exercise
type: qc
id: m1-l1-s4
prompt: "Which style would you like your examples to lean toward?"
mode: preference
stores: style
options:
  - {id: folk, text: "folk"}
  - {id: jazz, text: "jazz"}
  - {id: classical, text: "classical"}
  - {id: pop, text: "pop"}
  - {id: film, text: "film score"}
```

```exercise
type: qc
id: m1-l1-s5
prompt: "Which instrument should we suggest in your prompts later?"
mode: preference
stores: instrument
options:
  - {id: "0", text: "Acoustic grand piano"}
  - {id: "24", text: "Nylon guitar"}
  - {id: "40", text: "Violin"}
  - {id: "73", text: "Flute"}
  - {id: "71", text: "Clarinet"}
```
