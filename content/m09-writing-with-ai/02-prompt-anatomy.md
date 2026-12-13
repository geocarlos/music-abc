---
id: m9-l2
title: "Prompt anatomy: what to ask for"
module: 9
order: 2
kind: lesson
prereqs: [m9-l1]
estimatedMinutes: 10
objectives: ["Name the nine ingredients of a good prompt for a tune", "Write a specific, checkable prompt in your own style", "Put the parts of a prompt in a useful order"]
outcomes: [O4]
glossary: [prompt, constraint, output-format]
---
## Key point
A **prompt** is the instruction you give an AI. A good prompt for a tune is **specific** and **checkable**: afterwards you can look at the answer and say whether it did what you asked. Nine ingredients make it so:

1. goal and style or mood
2. key and mode
3. meter and tempo
4. length in bars, and form
5. voices and instruments
6. constraints, such as a note range or simple rhythm
7. output format
8. title and metadata, the `T:` and `C:` lines
9. extras, such as chord symbols

## Key point
One prompt with all nine follows. Its last sentences, the **output format**, keep chatter and fences out.

> Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes.

## Key point
Type your prompt in the box. The **Prompt checklist** under it marks each ingredient it finds as you type. The score only coaches. **Check** shows a hint for each missing one. Under the box, **Send to Claude** sends your prompt to Claude (made by Anthropic). It needs a Claude API key, for example one added in **Settings**; without one the button is off and a notice points there. The first time you send, the app asks your permission. Claude's answer appears in an answer box below. **Copy prompt** lets you paste the prompt into any other assistant instead. You never need a key: **Show solution** fills in a reference prompt, and **Skip with help** is offered after three failed checks.

```exercise
type: prompt
id: m9-l2-s1
prompt: "Write a prompt for a {{style}} tune with a part for {{instrument}}. Use as many of the nine ingredients as you can. To pass, the two items marked essential, Key and mode and Output format, must be there, and at least 7 of the 9 items."
mode: write
task: "Ask an AI for a short {{style}} tune. Put {{instrument}} in your prompt."
checklist: [goal-style, key-mode, meter-tempo, length-form, voices-programs, constraints, format, metadata, extras]
requiredItems: [key-mode, format]
passAt: 0.7
referencePrompt: "Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes."
hints: ["Name the key and the mode, for example D major.", "Ask for only ABC, in one code block, starting with X:1.", "Add a meter such as 3/4 and a tempo such as 72 bpm."]
success: "A specific prompt. Each ingredient is something you can check in the answer."
```

```exercise
type: match
id: m9-l2-s2
prompt: "Each vague request leaves out one ingredient of the checklist. Match each request with the item it misses."
pairs:
  - {left: "Make it sound nice.", right: "Goal and style"}
  - {left: "Put it in a good key.", right: "Key and mode"}
  - {left: "Not too fast and not too slow.", right: "Meter and tempo"}
  - {left: "Make it fairly long.", right: "Length and form"}
  - {left: "Use whatever instruments you like.", right: "Voices and instruments"}
  - {left: "Keep it playable.", right: "Constraints"}
hints: ["\"Fairly long\" is not a number of bars. Which item asks for the length?", "\"Playable\" needs a limit such as a note range or simple rhythm."]
success: "Each vague wish becomes a checkable ingredient: a style, a key, a tempo, a number of bars, named voices, a limit."
```

```exercise
type: order
id: m9-l2-s3
prompt: "A prompt reads best in a sensible order: purpose first, the details in the middle, the output format last. Put these five parts in that order. The three details in the middle can go in any order."
items:
  - {id: format, text: "Output only the ABC, in one code block, starting with X:1."}
  - {id: limits, text: "Melody between D4 and B5, mostly stepwise."}
  - {id: purpose, text: "A calm tune for sight-reading practice."}
  - {id: voices, text: "Two voices: flute melody and cello bass."}
  - {id: facts, text: "D major, 3/4, about 72 bpm."}
constraints:
  - {before: purpose, after: facts}
  - {before: purpose, after: voices}
  - {before: purpose, after: limits}
  - {before: facts, after: format}
  - {before: voices, after: format}
  - {before: limits, after: format}
hints: ["Start with what the tune is for. End with how the answer must look."]
success: "Purpose first and format last: the format line is then easy to find and to check."
```
