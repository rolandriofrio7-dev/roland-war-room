# MCP Research Checklist

> **Nothing wired. No `.mcp.json` exists.** This is the research gate in front of
> `mcp-plan.md` (sequencing strategy lives there — this file is the per-integration
> checklist the `war-room-integration-researcher` subagent works through).
> Iron rules: official docs only · read-only scopes first · no credential stored
> until the wiring phase is explicitly approved · one integration at a time.

Checklist per integration before any wiring phase:
☐ official docs read · ☐ auth model + minimal scopes named · ☐ read-only endpoint path confirmed
☐ rate limits/quotas noted · ☐ MCP server option evaluated (official > maintained > build)
☐ risk register written · ☐ go/no-go decision recorded

## Google Calendar
- **Why War Room needs it:** Real schedule lands in the morning briefing and time-blocked plan; TEAS deadlines and check-ins become live signals instead of typed ones.
- **Official docs:** Google Calendar API reference (OAuth consent, `calendar.readonly` scope, quotas); Google's MCP server options.
- **Data risk:** Low — calendar metadata only.
- **Write-risk:** Medium if write scope granted (can create/move real events). Don't grant it.
- **Read-only first:** ✅ Yes — `calendar.readonly` only.
- **Before/after Agent Team MVP:** **Before** — highest daily value, lowest risk.

## Gmail
- **Why:** Job-search responses and client replies surface in the briefing; "check email" becomes a signal, not a chore.
- **Official docs:** Gmail API scopes (`gmail.readonly` first), push vs poll, quota units per method.
- **Data risk:** High — full inbox is sensitive (clients, healthcare, personal).
- **Write-risk:** High — send/modify scopes can email real people. Send stays unwired; per-message approval forever.
- **Read-only first:** ✅ Yes — `gmail.readonly`, ideally label-filtered queries only.
- **Before/after MVP:** **Before** (read-only). Send capability: **after**, gated.

## Meta Ads API
- **Why:** Replaces pasted CSVs — campaign snapshots become a real `future-api` source; the readout schema (`lib/adsReadout.ts`) is already shaped for it.
- **Official docs:** Meta Marketing API — access levels (dev vs standard), app review process, ad account permissions, Insights endpoints, rate limiting.
- **Data risk:** Medium — client ad performance data is confidential (Acme).
- **Write-risk:** High if campaign-mutation endpoints ever wired (real money). Insights endpoints only.
- **Read-only first:** ✅ Yes — Insights read only; mutation endpoints permanently out of scope until a dedicated approval.
- **Before/after MVP:** **After** (app review takes weeks — start the research before, wire after).

## Postscript
- **Why:** True SMS signup counts replace manual `externalTrackedConversions`; cost-per-signup always current — it's Acme's actual KPI.
- **Official docs:** Postscript API (API-key auth, subscriber/keyword endpoints, rate limits).
- **Data risk:** Medium — subscriber lists are PII. Pull aggregate counts only; never store subscriber rows.
- **Write-risk:** Medium — API can message subscribers. Counts endpoints only.
- **Read-only first:** ✅ Yes — aggregate reads only.
- **Before/after MVP:** **After**, but first in the post-MVP queue.

## Shopify / Klaviyo
- **Why:** Revenue + email attribution for the purchase side of the funnel; ROAS becomes real instead of inferred.
- **Official docs:** Shopify Admin API (`read_orders` scope, API versioning), Klaviyo API (metrics/aggregates endpoints).
- **Data risk:** Medium-high — order data is client-confidential, includes customer PII. Aggregates only.
- **Write-risk:** High if write scopes granted (orders, discounts, flows). Never needed — don't request.
- **Read-only first:** ✅ Yes — read scopes only, aggregate queries only.
- **Before/after MVP:** **After** — only matters once a sales campaign is live.

## Google Drive
- **Why:** Creative production tracker links real deliverable files; client assets findable from War Room.
- **Official docs:** Drive API `drive.readonly` / `drive.metadata.readonly` scopes; official MCP server availability.
- **Data risk:** Low-medium — file listings can expose client folder names; metadata scope preferred.
- **Write-risk:** Medium if write scope granted (could modify client deliverables). Don't grant.
- **Read-only first:** ✅ Yes — metadata/links only.
- **Before/after MVP:** **After** — convenience, not leverage.

## GitHub
- **Why:** War Room repo now has git; GitHub gives offsite backup for the code (complementing JSON data backups), PR-based review for risky phases, and later lets agents read issues/PRs as work queues.
- **Official docs:** GitHub MCP server (official, exists today), fine-grained PAT scopes (`contents:read`, `metadata:read` first), REST rate limits.
- **Data risk:** Low — own repo. Real risk is pushing something with secrets in history; pre-push secret scan first.
- **Write-risk:** Medium — push/PR/issue writes are reversible but public-ish. Start `contents:read`; `push` only from the human, not agents.
- **Read-only first:** ✅ Yes — read-only PAT; human-only pushes.
- **Before/after MVP:** **Before** — it's operator infrastructure, not a data integration. First candidate overall: official server exists and the repo is the least sensitive surface.

## Research order
1. **GitHub** (operator infra, official MCP server, lowest blast radius)
2. **Google Calendar** → 3. **Gmail read-only** (pre-MVP signal pair)
4. **Meta Ads API** (research early, wire post-review) → 5. **Postscript** → 6. **Shopify/Klaviyo** → 7. **Drive**
