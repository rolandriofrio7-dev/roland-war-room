# Local Jarvis / War Room Spec for Claude

## Goal
Create a local assistant workflow that reads these project files and produces a daily morning briefing plus project updates.

## Folder structure expected
- README.md
- 00_SYSTEM_PROMPT_FOR_CLAUDE.md
- 01_DAILY_BRIEFING_TEMPLATE.md
- 02_MASTER_CONTEXT.md
- 03_PROJECTS/
- 04_DAILY_OPERATING_SYSTEM.md
- 05_ACTIVE_TASKS_BOARD.md

## Desired local behavior
Each morning, Claude should:
1. Read all files in this folder.
2. Summarize current active priorities.
3. Ask for:
   - wake-up time
   - sleep quality
   - hard appointments today
   - energy level
4. Generate a time-blocked plan.
5. Warn if Roland is trying to do too many projects.
6. Keep project context updated when Roland reports progress.

## Suggested command prompt to Claude

"Read this folder as my war room context. Act as my daily operating system. Start by giving me today's briefing using the daily briefing template. Prioritize nursing/TEAS, healthcare jobs, money, and active creative exports. Do not give generic advice. Keep me focused and call out when I am starting too many projects."

## Optional future integrations
Claude/local assistant could eventually integrate with:
- Local file system project folders
- Calendar
- Gmail
- Notion/Obsidian
- Todoist
- Windows Task Scheduler
- A startup script that opens briefing each morning
- Project folder watchers for AE/Blender renders

## Safety note
Do not give Claude access to credentials, school accounts, banking, or private healthcare data without careful controls.
