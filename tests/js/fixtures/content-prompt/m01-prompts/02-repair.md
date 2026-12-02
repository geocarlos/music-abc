---
id: m1-l2
title: Repair an AI answer
module: 1
order: 2
kind: lesson
prereqs: [m1-l1]
objectives: ["Read the report, then ask for a repair"]
---
## Key point
Quote the bar that is wrong, ask to keep everything else unchanged, and ask for ABC only.

```exercise
type: prompt
id: m1-l2-s1
prompt: "The AI's answer has problems. Read the report, try Fix it, then write a repair prompt."
mode: repair
task: "Ask the AI to fix the tune below."
checklist: [repair-quote, repair-keep, format]
requiredItems: [repair-quote]
outputSamples: [fenced-bars, two-keys]
referencePrompt: "Bar 2 has 5 beats but the meter is 4/4, and bar 3 is one beat short. Fix only those bars and keep everything else unchanged. Output only the ABC in one code block."
```
