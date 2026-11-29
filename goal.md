# Goal

Create an interactive Music Theory with ABC Notation tutorial. Likely a regular web application or Python application on pywebview.

# What to teach

- Basic music theory
- Basic understanding of ABC music notation

# How to teach

- Concise and straighforward presentation
- Practical interactive learning
- Hands-on opportunities interweaved in the content

# What this is not about

- Full music formation
- Software development with ABC Python or JavaScript
- Long teaching sections followed by separated practice sections
- Make anyone professional musician

# Expected outcome

Learners who complete the tutorial should be able to:
- Understand the basics of music theory
- Understand the basics of ABC Notation
- Write or edit tunes correctly using ABC Notation
- Write good AI prompts for ABC tune generation using a tool like Claude or Gemini
- Put voices and instruments together in harmonny
- Manage ABC tune books

# References for the plan

To build a learning plan, refer to the documents in this repo and the site [Nota ABC](https://notabc.app/abc/).

To plan the application and functionalities such as audio play and ABC Notation rendering as sheet music, refer to the repo "C:\Users\geocarlos\workspace\wildcat-abc-notation".

The ZIP files serve as examples of music pieces in ABC Notation. None of the themes in them must be taken as something to tie to the application — it is supposed to be an application for music in general according to the user's interests, not focused in any specific type of music or songs.

# Execution

## Planning

Plannig session spawns agents to:
- Write the learning content plan
- Review the learning content plan
- Write the application plan in general, including definition of the tech stack
- Review the plan
- Write a detailed plan with the defition of tasks:
```md
## 1. TaskDescriptiveName
Task summary

Description of what to do

## 2. TaskDescriptiveName
Task summary

Description of what to do
... and so on
```
- Write a handoff doc for the implementation session

## Implementation

For each task, the implementation session spwans agents to:
- Execute each task in sequence — implementer
- Review the result of the executed task — reviewer

# Version control

- Use conventional commits
- Every completed, reviewed and approved task must be commited
- Push and open PR to `main` for every fully committed task