# Token-Saving Routine

> The token problem is never CLAUDE.md or skills (~6k/session). It is chat history:
> full-file reads, screenshot reviews, and re-pasted explanations. Control those.

## Before any major prompt
1. Run `/context`. Look at one number: **Messages %**.
2. Under 40% → proceed.
3. 40–60% → proceed only if you're mid-phase. Don't start a new phase here.
4. Over 60% → run `/wr-context-check`, get the continuation packet, start fresh.

## During a phase
- If Messages is the biggest category, **stop feeding more explanations**. Claude has the context; repeating it costs tokens twice (your paste + its echo).
- Ask for code by file/line, not by re-explaining the whole feature.
- Tell Claude to read files with offset/limit, not whole files, when files are big.
- Screenshot review: 2–3 key shots max. Let the QA script's text assertions carry the rest.

## At phase boundaries (the big one)
- **Every phase = fresh session.** Run `/wr-phase-packet <next phase>` at the end of a phase, save the packet, open a new session, paste packet + spec.
- Never paste old chat history or giant handoffs. CLAUDE.md + memory + packet is the whole handoff.

## Standing rules
- Keep CLAUDE.md behavioral only (voice, priorities, standards). Phase status and data values go in memory/notes, not CLAUDE.md.
- One compact continuation summary beats ten "remember when we..." messages.
- If Claude starts re-reading files it already edited this session, call it out.
