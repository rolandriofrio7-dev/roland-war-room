<div align="center">

<img src="assets/logo.png" alt="War Room logo" width="120" height="120" />

# War Room

**A local-first personal command center with a built-in AI assistant — a fun side project, fork it and make it yours.**

![status](https://img.shields.io/badge/status-side%20project%20(unmaintained)-orange)
![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=nextdotjs)
![Claude](https://img.shields.io/badge/AI-Claude%20API-d97757)
![Google Places](https://img.shields.io/badge/Google-Places%20API-4285F4?logo=googlemaps&logoColor=white)
![license](https://img.shields.io/badge/license-MIT-blue)

</div>

## What this actually is

War Room is a single-operator dashboard for keeping a busy life in one place — tasks, study tracking, client/ads notes, and a creative pipeline — with a Jarvis-style assistant ("the command center") wired to the Claude API for briefings and natural-language commands. It also has a local-business prospecting tool built on Google Places. It's a local-first Next.js app: your data lives in your browser (localStorage) with JSON export/import, and nothing is hosted by default.

This is a personal side project, not a product. It's shared because some of the parts are genuinely worth stealing.

## Features — the parts worth stealing

- **Jarvis command center** — a voice/text assistant that takes natural-language commands ("start my day", "show campaign performance", "what should I do next") and generates morning briefings via the Claude API. Falls back gracefully when no API key is set.
- **Local prospecting** — a Google Places text search that pulls real local businesses (rating, review count, website, phone), scores each as a lead, infers a service fit, and turns them into prospects → opportunities → tasks.
- **Study mode** — a TEAS/exam tracker with lessons, flashcards, and weak-area surfacing.
- **Tactical-HUD UI** — a dark, monospace, "neural core" aesthetic across the dashboard, brain map, and mythos-lab prototypes.
- **Local-first data** — everything persists in localStorage with additive JSON import/export, so your data is never trapped in one browser and import never wipes stores it doesn't recognize.

## Tech stack

- **Next.js 14** (App Router) · **React 18** · **TypeScript 5**
- **Tailwind CSS 3**
- **Claude API** via [`@anthropic-ai/sdk`](https://www.npmjs.com/package/@anthropic-ai/sdk) (server-side API routes)
- **Google Maps Platform** — Places API (v2 text search)
- Runs entirely **local** — `npm run dev`, no backend to deploy

## Getting started

### Prerequisites

- **Node.js 18.17+** (Next.js 14 requirement) and npm
- A **Claude API key** (optional, for the assistant) and a **Google Maps API key** (optional, for prospecting) — the app runs without them, those features just stay disabled

### Install & run

```bash
git clone https://github.com/rolandriofrio7-dev/roland-war-room.git
cd roland-war-room/web
npm install

# set up your keys (both optional — see Configuration)
cp .env.local.example .env.local
#   then open .env.local and fill in the two keys

npm run dev
```

Open the localhost URL printed in the terminal (usually <http://localhost:3000>).

### First run

1. **Open the command center** — the dashboard loads with seed/demo data already in place.
2. **Give Jarvis a command** — type or speak something like `start my day` or `show tasks`. With a Claude key set, it generates a real briefing; without one, it tells you the key is missing and still runs the local commands.
3. **Run a Places search** — go to the prospecting/opportunities view, enter a niche + city (e.g. "coffee shops in Austin"), and the app pulls live local businesses, scores them, and lets you save them as prospects and turn them into tasks.

All your edits stay in your browser. Use the data controls to export a JSON backup any time.

## Configuration

Both keys go in `web/.env.local` (copied from `.env.local.example`). They are read **server-side only** and are **never committed** — `.env.local` is gitignored; only the empty `.env.local.example` template ships.

| Variable | What it's for | Where to get it |
|----------|---------------|-----------------|
| `ANTHROPIC_API_KEY` | Powers the Jarvis assistant + briefings | [Anthropic Console](https://console.anthropic.com/) |
| `GOOGLE_MAPS_API_KEY` | Powers local-business prospecting | [Google Cloud Console](https://console.cloud.google.com/) — create a key and **enable the Places API** |

Leave either blank and the app runs fine; that feature just reports "not configured."

## Project structure

```
web/
  app/            Next.js App Router — pages + API routes (api/agents, api/daily, api/opportunities)
  lib/            App logic — stores, Claude prompts, parsers, scoring, briefing generation
  components/     React UI — command center, dashboard cards, forms, HUD/mythos prototypes
  docs/           Operating notes and design docs
  public/         Icons + PWA manifest
.claude/          Claude Code skills used while building this
assets/           Repo logo
docs/             Project docs
```

## Forking / contributing

This is an **unmaintained personal project**. There's no roadmap and no support — but it's MIT licensed, so fork it, rip out the parts you like, and make it your own. PRs may sit; forks are encouraged.

## License

[MIT](LICENSE) — © 2026 Roland (Rio)

---

<div align="center">
Built by Roland (Rio) · <a href="https://github.com/rolandriofrio7-dev">github.com/rolandriofrio7-dev</a>
</div>
