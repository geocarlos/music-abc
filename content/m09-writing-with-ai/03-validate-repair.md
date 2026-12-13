---
id: m9-l3
title: "Validate and repair an AI answer"
module: 9
order: 3
kind: lesson
prereqs: [m9-l2]
estimatedMinutes: 10
objectives: ["Check an AI answer step by step before trusting it", "Remove the fences and chatter, and repair bars by hand", "Decide when to fix an answer yourself and when to ask again, and write a repair prompt"]
outcomes: [O3, O4]
glossary: [code-fence, validation, hallucination]
---
## Key point
Check every AI answer in the same order. First, strip it: AI answers often come inside a **code fence** (three backticks on their own line) with chatter such as "Here is your tune!" around it. In an answer box, **Remove fences and extra text** deletes both, and **Check output** lists what is wrong in plain words. Then check the bars, then the header, then listen. Below, remove them by hand.

````exercise
type: fix
id: m9-l3-s1
prompt: "This is a raw AI answer. Delete the code fence lines (the lines with three backticks) and the two lines of chatter, so that only the tune is left. In an answer box, one press of **Remove fences and extra text** does this."
expect: [CODE_FENCE, CHATTER]
abc: |
  Sure! Here is a gentle waltz in G major for you:

  ```abc
  X:1
  T:Garden Waltz
  M:3/4
  L:1/4
  K:G
  G B d | g2 d | e c A | D3 |
  B d g | a2 f | g d B | G3 |]
  ```

  I hope you enjoy it! Let me know if you would like any changes.
defects:
  - {id: wrapper, label: "No code fence and no chatter", check: {name: prescan.clean, codes: [CODE_FENCE, CHATTER]}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Garden Waltz
  M:3/4
  L:1/4
  K:G
  G B d | g2 d | e c A | D3 |
  B d g | a2 f | g d B | G3 |]
hints: ["Delete the first line, the two fence lines and the last line. Keep every line from `X:1` to the final `|]`."]
success: "Only the tune is left. The answer box does this in one press."
````

## Key point
Next, the bars. The checker tells you how many beats a bar has, and you decide the fix. Repair by hand when one or two bars are wrong. Below, bar 2 has five beats and bar 3 has three. Fix both: delete the last note of bar 2, the `d`, then add a `G` at the end of bar 3.

```exercise
type: fix
id: m9-l3-s2
prompt: "Repair the two bars. Delete the `d` at the end of bar 2, and add a `G` at the end of bar 3. Then press **Check**."
expect: [BAR_LENGTH]
abc: |
  X:1
  T:Lantern Walk
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c d | c B A |
  G F E D | C4 |]
defects:
  - {id: bar2, label: "Bar 2 has four beats", check: {name: bar.duration, bar: 2, beats: 4}}
  - {id: bar3, label: "Bar 3 has four beats", check: {name: bar.duration, bar: 3, beats: 4}}
compareToSolution:
  ignore: [beaming]
solution: |
  X:1
  T:Lantern Walk
  M:4/4
  L:1/4
  K:C
  C D E F | G A B c | c B A G |
  G F E D | C4 |]
hints: ["Bar 2 is `G A B c d`: five notes. Delete the `d`.", "Bar 3 is `c B A`: three notes. Write `c B A G`."]
success: "Both bars hold four beats. Two small repairs were quicker by hand than asking again."
```

## Key point
Not every problem is worth repairing by hand. Fix by hand when one or two bars, a stray line or a made-up decoration is wrong. Ask the AI again when the **structure** is wrong: a missing voice, the wrong key, far too short or too long, or many bars that do not add up. Repairing a wrong structure bar by bar takes longer than a new prompt, and your fixes may not match the rest.

```exercise
type: match
id: m9-l3-s3
prompt: "Sort these problems: which would you fix by hand, and which would you ask the AI to redo?"
categories:
  - id: hand
    label: "Fix by hand"
    items: ["One bar is a beat short", "A decoration that does not exist", "A repeated K: line"]
  - id: again
    label: "Ask the AI again"
    items: ["You asked for two voices and the tune has one", "Most bars do not add up", "You asked for D major and the tune is in another key"]
hints: ["Ask yourself: can I fix it by changing one or two lines? If the tune needs a different shape, ask again."]
success: "Small slips by hand, wrong structure by a new prompt."
```

## Key point
A **repair prompt** asks the AI to correct one answer. It has three parts. It **quotes the problem**: which bar is wrong and how ("bar 2 has 5 beats but the meter is 4/4"). It says to **keep everything else unchanged**. And it asks for **only the ABC** again. Under the prompt box, **Send to Claude** has a tick box, **Include the tune from the answer box**. It starts unticked here: tick it so Claude sees the tune, or paste the tune into your prompt. Claude's new answer replaces the one in the box, so check it the same way.

```exercise
type: prompt
id: m9-l3-s4
prompt: "The answer in the box is the Lantern Walk tune with the bar problems from before. Read the report, then write a repair prompt: quote the bars that are wrong, ask to keep the rest unchanged, and ask for only the ABC in one code block."
mode: repair
task: "Ask the AI to fix the bars of the tune in the box."
checklist: [repair-quote, repair-keep, format]
requiredItems: [repair-quote, repair-keep, format]
outputSamples: [bars-over-under]
referencePrompt: "Bar 2 has 5 beats and bar 3 has only 3, but the meter is 4/4. Fix only those two bars and keep everything else unchanged. Output only the ABC in one code block."
hints: ["Say which bars are wrong and why: for example bar 2 has too many beats.", "Add a sentence that says to keep everything else unchanged.", "End with: output only the ABC in one code block."]
success: "A repair prompt names the problem, protects the rest and asks for ABC only. Check the new answer like the first."
```
