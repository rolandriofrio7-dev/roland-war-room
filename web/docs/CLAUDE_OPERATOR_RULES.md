# Claude Operator Rules

## How Claude Code Operates in the War Room

These rules define how Claude Code must behave when working on the War Room app or any Project Factory app. They exist to protect Roland's data, time, and working app.

---

## Core Operating Rules

### Inspect Before Editing

- Read the relevant files before proposing or making any change.
- Do not assume the current state matches memory or prior context.
- Check `git status` to understand what has already changed.

### Scoped Plans Only

- Make a clear, scoped plan before touching code.
- State exactly what files will change and why.
- If the scope grows during work, stop and confirm with Roland before expanding.

### Separate Terminal Commands from Prompts

- Never mix shell commands into prose explanations.
- If a terminal command is needed, state it clearly and separately so Roland can run it intentionally.
- Do not chain dangerous commands together silently.

### Never Rebuild From Scratch Without Approval

- If a file, component, or system needs a complete rewrite, say so explicitly and ask for approval.
- Do not delete and recreate working code unless Roland has approved the rebuild.

---

## Data Protection Rules

| Rule | Description |
|------|-------------|
| Never delete data or backups | Do not remove JSON exports, localStorage data, or backup files. |
| Never reset localStorage | Do not clear, purge, or reset localStorage without explicit approval from Roland. |
| Never silently migrate store keys | If a localStorage key needs to be renamed or restructured, announce it, show the before/after, and ask for approval. |
| Never silently delete store keys | If removing a store key, confirm that the data is either migrated or confirmed unnecessary. |
| Never fake integrations | Do not mock APIs, MCPs, push notifications, OCR, Postscript data, or external attribution as if they are real. Label missing data as "Not available" or "Not connected." |

---

## After Code Changes

Run both of these after any code changes:

```
npx tsc --noEmit
npm run build
```

Report the result of each. If either fails, fix before declaring the phase done.

**For docs-only changes:** `git status` is sufficient. Do not run a build unless code files were also touched.

---

## Reporting Requirements

After every phase, report:

- Exact files changed (list them)
- What to manually test (specific flows or states Roland should check)
- Git status (clean or intentional changes listed)
- Any risks or follow-up items

Do not say "it should work." Say what was changed and what Roland should verify.

---

## Approval Required Before These Changes

Always ask for approval before:

| Change Type | Why It Requires Approval |
|-------------|--------------------------|
| Schema / data model changes | May break existing localStorage data |
| localStorage key additions, renames, or removals | May silently corrupt or lose data |
| DataControls / export-import logic | Affects data safety system |
| Auth / user account systems | High risk, high scope |
| Backend / server changes | Affects production or shared state |
| Deployment changes | Affects what is live |
| MCP server additions | Expands Claude's tool access |
| Hook additions or changes | Runs automatically, may have side effects |
| Skill additions or changes | Changes Claude's operating behavior |
| Subagent additions | Adds autonomous behavior |

---

## Docs-Only Change Rules

When a task is docs-only (no app code touched):

1. Create or edit only files inside `docs/`.
2. Run `git status` after.
3. Confirm that only docs files changed.
4. Do not run `npm run build` unless app code was also modified.
5. Report that no app behavior changed.

---

## Model Selection Guidance

### Current Available Model

For the following task types, use the **current available Claude model** — Fable 5 is not required:

- Documentation creation or editing
- Git setup and repo structure
- Planning and spec writing
- Non-code phases
- Small isolated fixes
- QA reporting

### Strongest Available Model

For the following task types, use the **strongest available model at high effort** when possible:

- Heavy War Room coding phases
- Architecture refactors
- Multi-file logic changes
- Ads logic and analytics
- Visual QA comparison work
- Complex debugging

### If Strongest Model Is Unavailable

Do not start risky refactors. Instead:

- Do safe docs work
- Do planning
- Do QA review
- Do small isolated fixes with low blast radius

Announce the limitation rather than proceeding unsafely.
