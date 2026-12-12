---
id: m4-cp
title: Accidentals, keys and scales checkpoint
module: 4
order: 1
kind: checkpoint
estimatedMinutes: 10
objectives: ["Build a major scale with the whole and half step pattern", "Repair a wrong key line", "Write four bars in a minor key"]
outcomes: [O1, O2, O3]
---
## Key point
Show what you learned: build a major scale, fix a key line and write four bars in a minor key. You need 70% to pass and you can retry.

```exercise
type: build
id: m4-cp-s1
prompt: "Build the B flat major scale: press the keys in order, starting on B flat. Use the pattern W W H W W W H. The same note can be named A sharp or B flat, and either name is accepted."
target: {kind: scale, root: Bb, pattern: [0, 2, 4, 5, 7, 9, 11]}
input: keyboard
octaveAgnostic: false
points: 3
hints: ["Start on B flat, then a whole step up to C.", "B flat major has two flats: B flat and E flat. The other notes are plain."]
success: "B flat major: B flat C D E flat F G A."
```

```exercise
type: fix
id: m4-cp-s2
prompt: "This tune writes a flat on every B, E and A, but its key line says `K:C`. Change the key line to the major key with these three flats. You may then delete the `_` signs; the music sounds the same either way."
abc: |
  X:1
  T:Three Flats
  M:4/4
  L:1/4
  K:C
  _E F G _A | _B c d _e | _B _A G F | _E4 |]
defects:
  - {id: key, label: "The key line is the major key with three flats", check: {name: header.equals, field: K, value: Eb}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Three Flats
  M:4/4
  L:1/4
  K:Eb
  E F G A | B c d e | B A G F | E4 |]
points: 3
hints: ["Three flats means B, E and A flat. Which flat key has them?", "The flat keys are F, Bb, Eb and Ab, with one to four flats."]
success: "K:Eb supplies the three flats."
```

```exercise
type: write
id: m4-cp-s3
prompt: "Write four bars in a minor key. Change the `K:` line to a minor key, such as `K:Am` or `K:Em`. Put four beats in each bar, end on the home note of your key, and use at least one accidental from the minor scale, for example `^g` in A minor."
abc: |
  X:1
  T:My Minor Tune
  M:4/4
  L:1/4
  K:C
lockedLines: ["^X:", "^M:", "^L:"]
# No passAt: the step is all-or-nothing on purpose, because every criterion is a stated requirement of the prompt.
rubric:
  - {check: parse.noWarnings, weight: 1, label: "The tune parses cleanly", failMessage: "Fix the warnings the checker lists.", required: true}
  - {check: header.matches, args: {field: K, pattern: "^[A-G][#b]?\\s*(m|min|minor)(\\s|$)"}, weight: 2, label: "The key is minor", failMessage: "Write a minor key, such as K:Am."}
  - {check: bars.count, args: {count: 4}, weight: 1, label: "Four bars", failMessage: "Write exactly four bars.", required: true}
  - {check: bars.match, weight: 1, label: "Every bar holds four beats", failMessage: "Count again: each bar needs four beats."}
  - {check: notes.endsOn, args: {on: tonic}, weight: 2, label: "Ends on the home note", failMessage: "End on the home note of your key, the note the key is named after."}
  - {check: notes.hasAccidentalInScale, weight: 2, label: "An accidental from the minor scale", failMessage: "Raise a note of your minor scale with a sign, for example ^g in A minor."}
solution: |
  X:1
  T:My Minor Tune
  M:4/4
  L:1/4
  K:Am
  A B c e | d c B A | c B ^G B | A4 |]
points: 4
hints: ["Start the key line like this: K:Am.", "In A minor the seventh note is G. Write ^g or ^G to raise it.", "The last note is the home note: A in A minor."]
success: "A tune in a minor key, ending at home."
```
