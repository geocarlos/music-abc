---
id: m1-l4
title: Prompt and validate
module: 1
order: 4
kind: lesson
prereqs: [m1-l3]
objectives: ["Prompt and validate in one go"]
---
## Key point
Write a prompt for a two-voice tune, then paste what the AI gave you. The tune must have two voices and bars that add up.

```exercise
type: prompt
id: m1-l4-s1
prompt: "Write a prompt for a two-voice tune in {{style}}, then paste the AI's answer."
mode: write
task: "Ask for a two-voice {{style}} tune and paste the answer."
checklist: [goal-style, key-mode, meter-tempo, length-form, voices-programs, constraints, format, metadata, extras]
passAt: 0.77
paste: true
outputRubric:
  - {check: voices.count, args: {count: 2}, weight: 1, label: "Two voices", failMessage: "The tune needs two voices.", required: true}
  - {check: bars.match, weight: 2, label: "Every bar adds up", failMessage: "Every bar must add up."}
