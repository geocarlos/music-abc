---
id: m9-l4
title: "Iterating with targeted follow-ups"
module: 9
order: 4
kind: lesson
prereqs: [m9-l3]
estimatedMinutes: 10
objectives: ["Change one thing at a time with a follow-up prompt", "Name the target bars, keep the header and ask for the whole tune back", "Apply an AI's answer in the editor and compare it with the original"]
outcomes: [O4]
glossary: [follow-up-prompt, iteration]
---
## Key point
You like most of a tune and want one change. Do not ask for a new tune: it throws away what you liked. Send a **follow-up prompt** that changes one thing, such as "make bar 4 a run down", "add a bass voice" or "use longer notes in bars 5 and 6". Change one thing at a time, so that if something breaks you know which change did it. This way of improving a tune in small checked steps is called **iteration**.

## Key point
A good follow-up has three parts. It **names the target**: bar 4, or bars 5 and 6, or the last bar. It says what to **keep**: `X:`, `T:`, `K:` and `M:` and everything it does not mention. And it asks for the **full tune back**, so you can paste the answer straight into the editor. The AI also needs to see the tune. In the steps below the box shows **The current tune**, and **Include the tune from the answer box** starts ticked, so **Send to Claude** sends it along. With another assistant, paste the tune into your prompt.

```exercise
type: prompt
id: m9-l4-s1
prompt: "The tune in the box is Kite Hill. Bar 4 is one long note. Write a follow-up that asks for a short run down in bar 4, in place of the long note. Name the bar, say what to keep, and ask for the whole tune."
mode: followup
task: "Ask the AI to change bar 4 only."
checklist: [followup-target, followup-preserve, followup-full]
requiredItems: [followup-target, followup-preserve, followup-full]
outputSamples: [lantern-path]
referencePrompt: "In bar 4, replace the long note with a run of four quarter notes going down: c B A G. Keep X:, T:, K: and M: as they are, and return the full tune."
hints: ["Say which bar to change, for example bar 4.", "Say what to keep: the tune number, title, key and meter (X:, T:, K:, M:).", "Ask for the whole tune, not only the changed bar."]
success: "One bar named, the header protected, the full tune requested."
```

```exercise
type: prompt
id: m9-l4-s2
prompt: "Now a different change to the same tune. Bars 5 and 6 are busy: they use four quarter notes each. Ask for two half notes in each of those bars. Name the bars, say what to keep, and ask for the whole tune."
mode: followup
task: "Ask the AI to use longer notes in bars 5 and 6."
checklist: [followup-target, followup-preserve, followup-full]
requiredItems: [followup-target, followup-preserve, followup-full]
outputSamples: [lantern-path]
referencePrompt: "In bars 5 and 6, use two half notes in each bar instead of four quarter notes. Keep X:, T:, K: and M: as they are, and return the whole tune."
hints: ["Write the bar numbers, for example bars 5 and 6.", "Keep the header: say to keep X:, T:, K: and M:.", "End with: return the whole tune."]
success: "A different change, the same three parts."
```

```exercise
type: prompt
id: m9-l4-s3
prompt: "A third change: add a second voice, a bass, with one whole note in each of bars 1 to 8. The melody must stay as it is. Name the bars, say what to keep, and ask for the complete tune."
mode: followup
task: "Ask the AI to add a bass voice, V:2, under the melody."
checklist: [followup-target, followup-preserve, followup-full]
requiredItems: [followup-target, followup-preserve, followup-full]
outputSamples: [lantern-path]
referencePrompt: "Add a second voice, V:2, a bass with one whole note in each of bars 1 to 8. Keep the melody, X:, T:, K: and M: as they are, and return the complete tune."
hints: ["Name the bars the new voice covers: bars 1 to 8.", "Say to keep the melody and the header lines.", "Ask for the complete tune, with both voices."]
success: "Three follow-ups, three small changes, each easy to check."
```

## Key point
Never paste an answer in blind. Put it in the editor, play the old and the new version, and check the bars. Here is what an AI sent back for the first request. Make the same change in the editor below: play the tune, change bar 4, play it again and compare. When the goal is reached, the step shows **What you changed**, line by line.

```abc
X:1
T:Kite Hill
C:Anonymous
R:march
M:4/4
L:1/4
Q:1/4=90
K:C
C E G E | F A c A | G B d B | c B A G |
e d c B | A G F E | D F A F | C4 |]
```

```exercise
type: live
id: m9-l4-s4
prompt: "Change bar 4 to `c B A G`, as in the AI's answer in the lesson. Press **Play**, listen to the run down, then press **Check**."
task: "Apply the AI's change to bar 4."
abc: |
  X:1
  T:Kite Hill
  C:Anonymous
  R:march
  M:4/4
  L:1/4
  Q:1/4=90
  K:C
  C E G E | F A c A | G B d B | c4 |
  e d c B | A G F E | D F A F | C4 |]
goal:
  checks:
    - {name: notes.letters, sequence: [C, E, G, E, F, A, C, A, G, B, D, B, C, B, A, G, E, D, C, B, A, G, F, E, D, F, A, F, C], mode: exact}
    - {name: bars.match}
    - {name: parse.noWarnings}
hints: ["Bar 4 is `c4`. Replace it with `c B A G`: four quarter notes going down.", "Leave every other bar as it is."]
success: "The same tune with one bar changed. You checked the answer before you kept it."
```

```exercise
type: qc
id: m9-l4-s5
prompt: "You want bar 6 of a tune to end on a higher note. Which follow-up prompt is best?"
mode: single
options:
  - {id: vague, text: "Make the tune better.", explain: "Too vague: no target, nothing to check, and nothing says to keep the rest."}
  - {id: good, text: "Change the last note of bar 6 to a higher note. Keep X:, T:, K: and M: as they are, and return the full tune.", explain: "Right: one target, what to keep, and the whole tune back."}
  - {id: new, text: "Write a new tune like this one, but with a higher bar 6.", explain: "No: a new tune throws away the bars you liked, and the AI may change them all."}
answer: [good]
hints: ["Look for the prompt that names the bar, says what to keep and asks for the whole tune."]
success: "Small, targeted and checkable."
```
