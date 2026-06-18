# Project Factory

## What This Is

The Project Factory is Roland's repeatable system for building, operating, and maintaining apps. It is not a code generator. It is a software operating system where every app has a clear product spec, data model, protected state, QA system, and handoff plan.

**War Room is the master reference app.** Every future app is built from its lessons.

---

## Core Rules

### Source of Truth

Before touching any app:

1. Identify the **source of truth** — is it localStorage, a JSON file, GitHub, or a database?
2. Identify **protected data** — what must never be wiped or silently overwritten?
3. Know the **QA commands** — what verifies the app is still healthy after a change?
4. Know the **rollback plan** — how do you undo the change if something breaks?

Claude must answer all four before making changes to any app.

### Code Truth

- Every serious app must have **GitHub as its code truth**.
- Commit before major changes. Tag or note the working state.
- Never lose working code by overwriting without a commit.

### Local-First Backup Rules

For local-first apps (localStorage/JSON):

- Always provide **JSON export** so data is never trapped in one browser.
- Always provide **JSON import** that does not erase stores that are missing from the imported file.
- Store JSON backups in Google Drive or another persistent location.
- One master browser/device owns the War Room data at a time. Do not split data across multiple browsers without a sync system.

---

## Future Mini-Apps

War Room is the core. Future apps are smaller, specialized tools that may be standalone or eventually integrated.

| App | Purpose |
|-----|---------|
| CRM | Contacts, leads, follow-ups, pipeline |
| Gym Tracker | Workouts, sets, streaks, weekly plan |
| Calendar | Events, routines, reminders, task links |
| Ad Dashboard | Campaigns, creatives, spend, CPL, CTR |
| Client Portal | Per-client status, notes, next action |
| Intake Tracker | Application status, deadlines, documents |
| Study Tracker | ATI TEAS, review sessions, progress |
| Agency Dashboard | Multi-client overview, invoices, CRM |

Every mini-app starts with a spec before any code is written. See `APP_MODULE_BLUEPRINT.md`.

---

## War Room Customization Roadmap

### Level 1 — Safe Configuration-Based War Room (Build Now)

The app creates customized experiences through **configuration**, not code generation.

Roland can configure:

- tabs
- tasks
- dashboards
- agent roles
- checklists
- prompt templates
- client trackers
- study trackers
- gym trackers
- calendar workflows
- brain rules
- intake flows
- review flows

**Example configuration:**

```json
{
  "modules": ["calendar", "gym", "study", "tasks"],
  "userGoal": "Pass TEAS and build discipline",
  "assistantStyle": "coach",
  "dailyReviewTime": "9 PM"
}
```

The app uses that configuration to build the War Room experience without rewriting the codebase.

**Why Level 1 is the right path now:**

- Fully controlled
- Testable
- Exportable and importable
- Rollback-safe
- No risk of app corruption
- No approval gate complexity

---

### Level 2 — Approved Custom Module Generator (Future)

The app can propose new custom modules from prompts — but does not rewrite code or mutate the app without approval.

**Example user request:** "Create me a meal prep tracker."

The app proposes a module spec:

```
Meal Prep Tracker
Fields:
- meal name
- calories
- protein
- prep date
- grocery list
- weekly goal
```

**Required behavior for Level 2:**

1. Preview the proposed module
2. Show the data fields
3. Show the dashboard card concept
4. Show what storage key or schema would be affected
5. Ask Roland for explicit approval
6. Only apply after approval is confirmed
7. Preserve export/import compatibility
8. Provide rollback path

Level 2 is more advanced but still controlled because it uses previews, approval gates, and safe schema rules.

**Do not build Level 2 until Level 1 is mature and stable.**

---

### Level 3 — Code-Writing / Deployment System (Future / Dangerous)

The app or connected agents can eventually write code and deploy new features.

**This must not be built yet.**

Level 3 requires:

- Cloud backend
- User accounts and permissions
- Code sandbox
- GitHub integration
- Review system
- Rollback system
- Test runner
- Deployment checks
- Audit logs
- Approval gates

**Rule:** Do not build Level 3 until the local-first Project Factory, backup system, QA system, and approval system are mature and proven.

---

## Goal

The goal is not to blindly generate apps.

The goal is a **reusable software operating system** where every app has:

- A clear product spec
- A defined data model
- Protected state that cannot be silently corrupted
- A QA system that proves it works
- A handoff plan that does not lose work
