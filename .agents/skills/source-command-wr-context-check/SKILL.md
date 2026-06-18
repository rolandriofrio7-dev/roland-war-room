---
name: "source-command-wr-context-check"
description: "Check context health, summarize current phase, and recommend continue vs fresh session"
---

# source-command-wr-context-check

Use this skill when the user asks to run the migrated source command `wr-context-check`.

## Command Template

You are running a War Room context health check. Be direct — no padding.

1. **Context numbers.** If Roland pasted `/context` output above or with this command, use it. If not, tell him to run `/context` and paste the result, then continue with what you can see.

2. **Diagnose the usage:**
   - What fraction is conversation history vs AGENTS.md/skills/system?
   - Is the history dominated by full-file reads, screenshots, QA logs, or repeated explanations?
   - Name the 2–3 biggest avoidable token sinks in this session.

3. **Phase status summary (compact).** In 10 lines or fewer: what phase is active, what is done, what is verified (tsc/build/QA), what remains, and any hard constraints in effect (no localStorage reset, no store key changes, no auto-sync, approval-gated writes).

4. **Verdict.** One of:
   - **CONTINUE** — context is healthy, keep working in this session.
   - **WRAP** — finish the current step, then produce a compact continuation summary and stop.
   - **FRESH SESSION** — past a phase boundary or >60% used with a new phase ahead. Output a continuation packet: current status, next objective, files to read (with line ranges where known), and constraints. Maximum 30 lines.

Never recommend pasting old chat history into the new session. The packet + AGENTS.md + memory is the whole handoff.
