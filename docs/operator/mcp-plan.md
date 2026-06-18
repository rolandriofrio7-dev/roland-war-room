# MCP / Integration Plan (future — nothing wired yet)

> Rule: no integration ships as a fake. Each one starts with a
> `war-room-integration-research` pass against OFFICIAL docs, then a real wiring
> phase with explicit approval gates. Order matters: read-only before write-capable.

| Integration | Why War Room needs it | Docs to check | Data safety risk | Before/after Agent Team MVP |
|---|---|---|---|---|
| **Google Calendar** | Real schedule into morning briefing + time-blocked plan; TEAS/check-in deadlines become live. | Google Calendar API (OAuth scopes, free tier quotas); MCP server options. | Low–medium: read-only scope is safe; write scope can create/modify events — keep read-only first. | **Before** — highest daily value, lowest risk read-only. |
| **Gmail** | Job-search responses + client replies surface in briefing; "check email" becomes automated signal. | Gmail API scopes (`gmail.readonly` first), push vs poll, quota. | Medium–high: inbox is sensitive; never send mail without per-message approval. | **Before** (read-only); send-mail **after** MVP with approval gates. |
| **Meta Ads API** | Replaces pasted CSVs — snapshots become real `future-api` source; readout schema is already shaped for it. | Marketing API access levels (dev vs standard), app review, ad account permissions, insights endpoints, rate limits. | Medium: read-only insights is safe; campaign mutation endpoints must stay unwired. Token storage is the real risk. | **After** — app review takes time; CSV flow works today. Research can start before. |
| **Postscript** | True SMS signup counts replace manual `externalTrackedConversions`; cost/signup always current. | Postscript API docs (API key auth, subscriber endpoints, rate limits). | Low–medium: subscriber PII — pull counts only, never store subscriber lists. | **After** MVP, but early — it's Acme's real KPI. |
| **Shopify / Klaviyo** | Revenue + email attribution for the purchases side of the funnel; ROAS becomes real. | Shopify Admin API (orders read scope), Klaviyo API (metrics). | Medium: order data is client-confidential. Read-only aggregates only. | **After** — only matters once a sales campaign is live. |
| **Google Drive** | Creative production tracker links real files; client deliverables findable from War Room. | Drive API read-only scope; MCP server availability. | Low: read-only listing/links. | **After** — convenience, not leverage. |
| **Push notifications** | Briefing-ready ping, check-in reminders, "campaign needs attention" alerts on phone. | Web Push/PWA notifications (app already has PWA shell) — no third party needed first; ntfy/Pushover as alternatives. | Low: outbound-only, no data ingestion. | **Before or with** MVP — it's the agent team's output channel. |

## Sequencing summary
1. **Pre-MVP (read-only, low risk):** Google Calendar → Gmail read-only → push notifications.
2. **MVP:** Agent Team proposes actions from existing local data + the above signals.
3. **Post-MVP:** Postscript → Meta Ads API (research early, wire after app review) → Shopify/Klaviyo → Drive.
