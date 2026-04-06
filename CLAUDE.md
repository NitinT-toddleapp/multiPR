# Claude Instructions

## Skill Discovery (Required at Session Start)

At the start of every session, and before starting any new task:

1. Check `.claude/skills/` for available skills
2. Invoke the `find-skills` skill if the task involves a domain that might have an installable skill (testing, deployment, code review, design, documentation, etc.)
3. Use relevant skills automatically — do not wait for the user to ask

The `find-skills` skill searches the open agent skills ecosystem (`npx skills find`) and recommends installable skills that enhance your capabilities for the current task.

## Project

This is a VS Code extension for multi-PR agentic capabilities.
