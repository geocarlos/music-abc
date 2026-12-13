---
id: m6-l2
title: Slurs, articulation and dynamics
module: 6
order: 2
kind: lesson
estimatedMinutes: 9
objectives: ["Tell a tie from a slur", "Add dynamics and staccato and hear them", "Know which marks are only drawn, not played"]
outcomes: [O1, O2]
glossary: [slur, tie, staccato, accent, dynamics, trill, grace-note, fermata]
---
## Key point
A tie and a slur both look like a curve, but they mean different things. A **tie** joins two notes of the *same* pitch into one longer note: `c-c` is one c held for two beats. A **slur** is a curve over notes of *different* pitches, written with round brackets: `(c d e)`. Every note still sounds. The slur asks a singer or player to connect them smoothly, in one breath or one bow. This app barely changes the sound for it, but the curve tells a player how to play.

```abc
X:1
T:Tie and Slur
M:4/4
L:1/4
K:C
c-c d e | (c d e) f |]
```

```exercise
type: fix
id: m6-l2-s1
prompt: "Hyphens are ties, and a tie needs two notes of the same pitch. In each bar the first three notes are different, so a slur is right and a tie is not. Change the hyphens into slurs: use round brackets in each bar, and remove the hyphens."
abc: |
  X:1
  T:Smooth
  M:4/4
  L:1/4
  K:C
  G-A-B c | c-B-A G |]
defects:
  - {id: noties, label: "No tie joins different notes", check: {name: tie.samePitch}}
  - {id: slurs, label: "Both bars have a slur", check: {name: has.slur, min: 2}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Smooth
  M:4/4
  L:1/4
  K:C
  (G A B) c | (c B A) G |]
hints: ["A slur is a pair of round brackets around the notes: `(G A B)`.", "Remove the hyphens: they would join different notes."]
success: "A slur connects different notes; a tie holds one note."
```

## Key point
A **decoration** is a mark that goes directly before the note it belongs to. These are all played in this app. **Dynamics** set the volume and stay until the next one: `!pp!` `!p!` `!mp!` `!mf!` `!f!` `!ff!`, from very soft to very loud. `!crescendo(!` starts a gradual rise and `!crescendo)!` ends it. A dot, as in `.C`, makes a note short and detached (**staccato**). `!accent!` stresses a note. Unmarked music already plays at about `!f!`, so `!f!` is only heard after a softer mark. Do not write `!staccato!`: the player ignores it.

```abc
X:1
T:Expression
M:4/4
L:1/4
K:D
!p! D F A d | .d .A .F D | !f! d2 A2 |]
```

```exercise
type: live
id: m6-l2-s2
prompt: "The tune starts soft with `!p!`. Play it as it is. Then put a dot (`.`) before the four notes of bar 1 and `!f!` before the first note of bar 2, and play it again to hear the difference. Press **Check**."
task: "Add four staccato dots and one !f!."
abc: |
  X:1
  T:Try It
  M:4/4
  L:1/4
  K:D
  !p! D F A d | A F D2 |]
goal:
  checks:
    - {name: has.decoration, decoration: staccato, min: 4}
    - {name: has.decoration, decoration: f}
    - {name: has.decoration, decoration: p}
    - {name: notes.letters, sequence: [D, "F#", A, D, A, "F#", D], mode: exact}
    - {name: bars.match}
    - {name: parse.noWarnings}
hints: ["A dot goes straight before the note: `.D .F .A .d`.", "`!f!` goes before the first note of bar 2: `!f! A F D2`."]
success: "Staccato notes are short, and !f! makes the notes after it louder than !p!."
```

## Key point
Ornaments are played too: `!trill!`, `!mordent!`, `!turn!` and `!roll!`. So are **grace notes**, small quick notes in curly brackets before the main note: `{e}d2`. Two marks are only drawn: the **fermata** `!fermata!` (also written `H`) and the Irish roll `~`. A fermata asks a player to hold a note longer, but this app draws the sign and plays the note at its written length.

```abc
X:1
T:Ornaments
M:4/4
L:1/4
K:D
!p! D F A d | .d .A .F D | !f! {e}d2 !fermata!A2 |]
```

```exercise
type: match
id: m6-l2-s3
prompt: "Match each mark to what it does."
pairs:
  - {left: "!p!", right: "Play softly"}
  - {left: ".C", right: "Short and detached"}
  - {left: "!crescendo(!", right: "Start getting louder"}
  - {left: "{g}A", right: "A quick small note before A"}
  - {left: "!trill!", right: "Alternate quickly with the note above"}
  - {left: "!fermata!", right: "Hold sign: drawn, not played"}
hints: ["Dynamics are letters from the word piano (soft) and forte (loud).", "The fermata is one of the two marks that are only drawn."]
success: "Each mark has its own job."
```

```exercise
type: fill
id: m6-l2-s4
prompt: "Make bar 3 loud: type the decoration `!f!` in the blank, right before the first note of bar 3."
abc: |
  X:1
  T:Expression
  M:4/4
  L:1/4
  K:D
  !p! D F A d | .d .A .F D | @{loud} d2 A2 |]
blanks:
  loud:
    accept: ["!f!"]
    normalize: [trim]
hints: ["Dynamics are written between exclamation marks: `!f!` is forte, loud."]
success: "Bar 3 now starts loud."
```

```exercise
type: qc
id: m6-l2-s5
prompt: "A `!fermata!` is written over a note. What does this app do with it?"
mode: single
options:
  - {id: drawn, text: "It draws the sign above the note and plays the note at its written length", explain: "Right. The fermata is for the eye. The app shows it but does not hold the note longer."}
  - {id: long, text: "It plays the note twice as long", explain: "A fermata asks a player to hold the note, but this app does not change the length."}
  - {id: loud, text: "It plays the note louder", explain: "Loudness comes from dynamics such as !f! or from !accent!, not from a fermata."}
answer: [drawn]
hints: ["Two marks look different but sound the same as plain notes: the fermata and the Irish roll."]
success: "A fermata is drawn, not played."
```
