---
id: m1-l1
title: Write a prompt
module: 1
order: 1
kind: lesson
objectives: ["Ask an AI for a tune with every ingredient"]
---
## Key point
A good prompt is specific and checkable: style, key, meter, tempo, length, voices, limits, format and a title.

Write a prompt for a {{style}} tune played on {{instrument}}.

```exercise
type: prompt
id: m1-l1-s1
prompt: "Write a prompt that asks for a {{style}} tune. The checklist shows what it already says."
mode: write
task: "You want a short {{style}} tune for {{instrument}}. Ask for it."
checklist: [goal-style, key-mode, meter-tempo, length-form, voices-programs, constraints, format, metadata, extras]
requiredItems: [key-mode, format]
passAt: 0.7
referencePrompt: "Write one original tune in ABC notation (ABC 2.1). Style: calm acoustic ballad. Key: D major, meter 3/4, tempo about 72 bpm (Q:1/4=72). Form: A A B A, 8 bars each part (32 bars). Two voices: melody (V:1, flute, %%MIDI program 73) and bass (V:2, acoustic bass or cello). Melody range D4 to B5, stepwise with some leaps up to a 5th, add chord symbols. Output only the ABC inside a single code block, starting with X:1, include T: and C:. Make sure every bar adds up to 3 quarter notes."
hints: ["Name the key and the mode, for example D major.", "Ask for only ABC in one code block, starting with X:1."]
```
