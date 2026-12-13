---
id: m6-l4
title: "Lyrics with w:"
module: 6
order: 4
kind: lesson
estimatedMinutes: 10
objectives: ["Put one syllable under each note with w:", "Count syllables with hyphens, _ and *", "Add a second verse and know what W: does"]
outcomes: [O2, O3]
glossary: [lyrics, syllable]
---
## Key point
Add words with a **`w:`** line directly under the music line. Each **syllable** goes under one note, and you separate syllables with spaces. A hyphen splits a word across notes: `stair-way` is two syllables, so it takes two notes. Here six notes carry six syllables: Up, and, up, the, stair and way. See the [cheat sheet](#/cheatsheet/m06).

```abc
X:1
T:Words
M:4/4
L:1/4
K:C
C D E F | G2 A2 |]
w:Up and up the stair-way
```

```exercise
type: fill
id: m6-l4-s1
prompt: "The song says 'Homeward bound, the bells ring'. Type the two missing syllables so that every note has one."
abc: |
  X:1
  T:Homeward
  M:4/4
  L:1/4
  K:C
  E G c G | E2 C2 |]
  w:Home-@{a} bound the @{b} ring
blanks:
  a:
    accept: ["ward"]
    normalize: [trim]
  b:
    accept: ["bells"]
    normalize: [trim]
hints: ["Count the notes: there are six, so the line needs six syllables.", "Home-ward is one word over two notes."]
success: "Six notes, six syllables."
```

```exercise
type: fix
id: m6-l4-s2
prompt: "This tune has six notes but seven syllables. abcjs does not warn about that, so count them yourself, then fix the words. Do not change the notes."
abc: |
  X:1
  T:Sunlight
  M:4/4
  L:1/4
  K:C
  G G A B | c2 G2 |]
  w:Sing a song of sun-light now
defects:
  - {id: count, label: "Every note has one syllable and none are left over", check: {name: lyrics.slotsMatchNotes}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Sunlight
  M:4/4
  L:1/4
  K:C
  G G A B | c2 G2 |]
  w:Sing a song of sun-light
hints: ["Count the notes: G G A B c G is six. Then count the syllables: Sing, a, song, of, sun, light, now.", "Remove one syllable."]
success: "Six notes and six syllables."
```

## Key point
Two marks use up a note without a new syllable. An underscore `_` holds the last syllable over the next note, as when one word is sung over two notes. A star `*` skips a note, so that note has no word. Write each one as its own word, with spaces around it. Each one counts as one note, just like a syllable. Below, the notes C E G c d c B carry: Sun, rise, hold, high, skip, a, bove.

```abc
X:1
T:Held and Skipped
M:4/4
L:1/4
K:C
C E G c | d c B2 |]
w:Sun-rise _ high * a-bove
```

```exercise
type: fix
id: m6-l4-s3
prompt: "This tune has seven notes, but the words cover only five of them. The `_` takes a note too. Add words, `_` or `*` so that every note is covered. Do not change the notes."
abc: |
  X:1
  T:Bells
  M:4/4
  L:1/4
  K:C
  E G c G | c d e2 |]
  w:Let the bells _ ring
defects:
  - {id: count, label: "Every note has one syllable or mark and none are left over", check: {name: lyrics.slotsMatchNotes}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Bells
  M:4/4
  L:1/4
  K:C
  E G c G | c d e2 |]
  w:Let the bells _ ring out *
hints: ["Count each token: Let, the, bells, _, ring are five. The tune has seven notes.", "Add two more: a word or `_` or `*` for each of the last two notes."]
success: "Every note is covered."
```

## Key point
Write a second **verse** as a second `w:` line right under the first. A `|` in a `w:` line jumps to the next bar line, so notes left over in that bar get no word. A capital **`W:`** is different: it prints words after the tune and does not line them up with notes, so it is for a poem or a whole text. In this tune the verses line up with the notes, and `W:` shows the full text below.

```abc
X:1
T:Two Verses
M:4/4
L:1/4
K:C
C D E F | G2 A2 |]
w:Up and up the stair-way
w:Down and down the hill-side
W:Up and up the stairway, down and down the hillside.
```

```exercise
type: live
id: m6-l4-s4
prompt: "Add a second verse: write a second `w:` line right under the first, with one syllable for each of the six notes. Press **Check**."
task: "Add a second w: line."
abc: |
  X:1
  T:Words
  M:4/4
  L:1/4
  K:C
  C D E F | G2 A2 |]
  w:Up and up the stair-way
goal:
  checks:
    - {name: lyrics.slotsMatchNotes}
    - {name: has.lyrics, min: 12}
    - {name: notes.letters, sequence: [C, D, E, F, G, A], mode: exact}
    - {name: parse.noWarnings}
hints: ["Start a new line with `w:` and type six syllables, for example `w:Down and down the hill-side`.", "A hyphen splits a word, so hill-side takes two notes."]
success: "Two verses, each lined up with the notes."
```

```exercise
type: qc
id: m6-l4-s5
prompt: "Which line puts the words under the notes, one syllable for each note?"
mode: single
options:
  - {id: lower, text: "w: with a small w", explain: "Right. The small w: line lines the syllables up with the notes."}
  - {id: upper, text: "W: with a capital W", explain: "W: prints words after the tune. It does not line them up with the notes."}
answer: [lower]
hints: ["The capital W: is for words printed below the whole tune."]
success: "w: is for lyrics under the notes."
```

```exercise
type: write
id: m6-l4-s6
prompt: "Write four bars of four beats, replacing each rest with notes, and add a `w:` line under them with your own words. Every note needs one syllable, `_` or `*`, and the `_` and `*` marks use up a note each."
abc: |
  X:1
  T:My Words
  M:4/4
  L:1/4
  K:C
  z4 | z4 | z4 | z4 |]
lockedLines: ["^X:", "^M:", "^L:", "^K:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt. No check counts the notes; a bar of one long note passes, as long as the words match it.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: lyrics.slotsMatchNotes, weight: 3, label: "Every note has a syllable, a _ or a *", failMessage: "Count the notes and the syllables again. Each _ and * uses up a note."}
  - {check: has.lyrics, args: {min: 4}, weight: 1, label: "At least four syllables", failMessage: "Write some words on the w: line, at least four syllables."}
  - {check: notes.inRange, args: {low: "C,", high: "c''"}, weight: 1, label: "The tune has notes", failMessage: "Write some notes, not only rests.", required: true}
solution: |
  X:1
  T:My Words
  M:4/4
  L:1/4
  K:C
  E G c G | E2 C2 | D F A F | G4 |]
  w:Walk-ing home to-night * | Sing a song to moon
hints: ["Write the notes first, then count them: a 4-beat bar of quarter notes has four notes, and `C2` is one note.", "The w: line goes directly under the music line. Write one syllable per note; a hyphen splits a word."]
success: "A tune with its own words."
```
