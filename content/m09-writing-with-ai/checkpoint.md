---
id: m9-cp
title: "Writing ABC with AI checkpoint"
module: 9
order: 1
kind: checkpoint
estimatedMinutes: 10
objectives: ["Write a prompt for a two-voice tune that covers at least 7 of the 9 ingredients", "Check an AI answer: two voices, bars that add up, a proper header"]
outcomes: [O4]
---
## Key point
Show what you learned in one step: write a prompt, then check the answer. The checkpoint is one step, so it is worth 100%. You can retry as often as you like. A provided answer is already in the answer box, so the step is finishable without a key. If you send your prompt to Claude, or paste an answer from another assistant, that answer replaces it and is checked in the same way.

```exercise
type: prompt
id: m9-cp-s1
prompt: "Write a prompt for a tune with two voices: a melody played by {{instrument}} and a bass, in {{style}} style. Your prompt must cover at least 7 of the 9 checklist items. The answer in the box must have exactly two voices with music, at least four bars with notes in both voices, `T:`, `M:` and `K:` in its header, and every bar adding up in both voices. Then press **Check**."
mode: write
task: "Ask for a two-voice {{style}} tune and check the answer in the box."
checklist: [goal-style, key-mode, meter-tempo, length-form, voices-programs, constraints, format, metadata, extras]
passAt: 0.77
paste: true
outputSamples: [two-voice-walk]
# No requiredItems: the criterion is "at least 7 of the 9 items" (7/9 = 0.778 passes, 6/9 = 0.667 does not). The output must also validate without an error (a missing X: or K:, a repeated K:, a bar that does not add up, voices out of step) and meet the rubric below. The rubric cannot judge taste, only the structure the prompt lists.
outputRubric:
  - {check: voices.count, args: {count: 2}, weight: 1, label: "Exactly two voices", failMessage: "The tune needs exactly two voices with music: V:1 and V:2.", required: true}
  - {check: bars.min, args: {min: 4}, weight: 1, label: "At least four bars", failMessage: "The tune needs at least four bars."}
  - {check: notes.inRange, args: {low: "C,,,,", high: "c'''"}, weight: 1, label: "Both voices have notes", failMessage: "Both voices need notes in them, not only rests, between a very low and a very high pitch."}
  - {check: bars.match, weight: 1, label: "Every bar adds up", failMessage: "Every bar must hold the number of beats of the meter."}
  - {check: voices.aligned, weight: 1, label: "The voices are in step", failMessage: "Each bar of voice 2 needs the same length as the same bar of voice 1."}
  - {check: header.required, args: {fields: [T, M, K]}, weight: 1, label: "T:, M: and K: are in the header", failMessage: "The header needs a title, a meter and a key."}
referencePrompt: "Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes."
points: 1
hints: ["Cover the nine items: goal and style, key and mode, meter and tempo, length and form, voices and instruments, constraints, output format, title and metadata, extras.", "Ask for two voices by name: a melody and a bass, with an instrument for each.", "If the answer in the box fails, read the problems under it: you can edit the text in the box, send your prompt again, or bring the provided answer back: Try again (shown once the step is finished) or leaving and reopening the checkpoint both reload it, and clear your prompt."]
success: "A prompt with the ingredients, and an answer you checked: two voices, bars that add up, a proper header."
```
