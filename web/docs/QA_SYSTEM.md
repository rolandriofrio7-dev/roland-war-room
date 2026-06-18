# QA System

## Standard QA Proof

Every coding phase must produce QA proof before it is declared done. No exceptions.

---

## Code Phase QA Checklist

Run and confirm all of these after code changes:

| Check | Command | Pass Condition |
|-------|---------|----------------|
| TypeScript clean | `npx tsc --noEmit` | Zero errors |
| Build clean | `npm run build` | Successful build, no errors |
| Route smoke tests | Manual — visit every main route | No crashes, no blank pages |
| Mobile visual check | Resize browser or use DevTools mobile | Layout is usable, not broken |
| Desktop visual check | Normal browser view | Layout looks correct |
| Git status | `git status` | Clean or intentional files listed |

All checks must pass before reporting a phase complete.

---

## Local-First App QA

For any app that uses localStorage or JSON as its data store, also verify:

| Check | What to Verify |
|-------|---------------|
| Export works | DataControls export produces a valid, complete JSON file |
| Import restores data | Importing the exported file on a fresh state restores all data |
| Import is additive | Importing does not erase stores that are missing from the imported file |
| Existing data preserved | localStorage data from before the change is still intact after the change |
| No store keys removed | Confirm no localStorage keys were deleted or silently renamed |
| No store keys renamed silently | Any key rename was explicitly approved and migrated |
| Missing data is labeled | Any unavailable data is shown as "Not reported" or "Not available" — never faked |
| One master device | Confirm the correct master War Room browser/device holds the authoritative data |

---

## Visual QA (UI Phases)

For any phase that changes the visual UI:

- Take a screenshot of the relevant page before and after.
- Compare spacing, layout, card sizes, typography, color, and alignment.
- Check that no other routes regressed.
- Confirm mobile layout is still intact.

When automated screenshots are not available, tell Roland exactly which pages to check and what to look for.

---

## Rollback Plan

Before any major change, define the rollback:

- What is the current working git commit?
- Has it been committed before the change starts?
- Is there a JSON export of all localStorage data saved externally?
- If the change breaks the app, what is the exact command or action to undo it?

Do not start a major change without a confirmed rollback path.

---

## Docs-Only QA

When a task involves only documentation (no app code):

1. Run `git status`.
2. Confirm that only files inside `docs/` changed.
3. Confirm no app code, config, or package files changed.
4. Do not run `npm run build` — it is not required.
5. Report that no app behavior was changed.

**Docs-only QA is complete when git status shows only docs/ files changed.**

---

## What "Done" Means

A phase is only done when:

- All relevant QA checks passed and were confirmed
- Exact files changed are listed
- Roland knows what to manually test
- Git is in a known good state
- No data was silently lost, renamed, or corrupted

Saying "it should work" without running the checks is not done.
