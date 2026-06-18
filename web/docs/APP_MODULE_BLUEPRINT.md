# App Module Blueprint

## Reusable Blueprint for Every Mini-App

Every app — whether a full product or a War Room module — must be designed against this blueprint before any code is written.

---

## Standard Blueprint Components

| Component | Description |
|-----------|-------------|
| **Dashboard** | Top-level overview: key metrics, status cards, recent activity |
| **Data Model** | Defined fields, types, relationships, and storage keys |
| **CRUD Flows** | Create, read, update, delete for every entity |
| **Import/Export** | JSON export and safe import for all local-first apps |
| **Search/Filter** | Filter by status, date, tag, name, or category |
| **Mobile Layout** | Responsive and usable on phone — verified, not assumed |
| **Empty States** | What the app shows when there is no data yet |
| **QA Checklist** | Smoke tests, build checks, data integrity checks |
| **Protected Data Rules** | What must never be deleted, reset, or silently renamed |
| **Rollback/Export Plan** | How to undo a change or recover from a bad migration |

---

## Pre-Code Spec Checklist

Before writing a single line of code for any new app or module, document:

- [ ] App purpose — one sentence
- [ ] Target user — who uses this?
- [ ] Core modules — what are the main sections?
- [ ] Data fields — what data does it store?
- [ ] Protected stores — what must never be wiped?
- [ ] Import/export needs — does it need JSON backup?
- [ ] Mobile requirements — must it work on phone?
- [ ] QA proof — how do you know it works?
- [ ] Next safe phase — what is the first small deliverable?

---

## Example App Blueprints

---

### Mini CRM App

**Purpose:** Track contacts, leads, and client relationships.

**Modules:**

- Contacts
- Leads
- Follow-ups
- Notes
- Pipeline status
- Client status
- Next action
- Import/Export JSON
- Dashboard
- Search/Filter

**Data Fields (Contact):**

```
- id
- name
- company
- email
- phone
- status (lead | active | inactive | closed)
- pipelineStage
- lastContact (date)
- nextAction
- notes (array)
- createdAt
- updatedAt
```

**Protected Stores:** Contact history, notes, pipeline history — never wipe on import.

**Import/Export:** Full JSON export of all contacts and notes. Import must merge, not overwrite.

**Mobile:** Contact list and follow-up view must be usable on phone.

---

### Mini Gym App

**Purpose:** Track workouts, progress, and streaks.

**Modules:**

- Workouts
- Exercises
- Sets / Reps / Weight
- Weekly plan
- Progress history
- Check-in history
- Streaks
- Import/Export JSON

**Data Fields (Session):**

```
- id
- date
- workoutName
- exercises (array)
  - exerciseName
  - sets (array)
    - reps
    - weight
    - unit (lbs | kg)
- duration (minutes)
- notes
- mood (optional)
```

**Protected Stores:** All historical sessions — never delete on import.

**Import/Export:** Full history JSON export. Import appends new sessions, does not overwrite existing ones.

**Mobile:** Daily check-in and session logging must work on phone.

---

### Mini Calendar App

**Purpose:** Manage events, routines, and task-linked scheduling.

**Modules:**

- Events
- Daily view
- Weekly view
- Task linking
- Reminders
- Routines
- Import/Export JSON

**Data Fields (Event):**

```
- id
- title
- date
- startTime
- endTime
- type (event | routine | task)
- linkedTaskId (optional)
- repeat (none | daily | weekly)
- reminder (boolean)
- notes
```

**Protected Stores:** All events and routines — never wipe without explicit approval.

**Import/Export:** Full calendar JSON export. Import should not duplicate existing events by id.

**Mobile:** Daily and weekly views must be fully usable on phone.

---

### Ads Dashboard

**Purpose:** Track campaign performance, creatives, and client ad accounts.

**Modules:**

- Campaigns
- Ad sets
- Creatives
- Snapshots
- Spend / Leads / CPL / CTR / CPC
- Missing-data logic
- History / Comparison
- External attribution sources (e.g. Postscript SMS signups)
- Import/Export JSON

**Data Fields (Campaign Snapshot):**

```
- id
- clientId
- campaignName
- objective
- optimizationEvent
- adSetBudget
- spend
- impressions
- CPM
- CPC
- CTR
- linkClicks
- landingPageViews
- leads
- purchases
- costPerResult
- externalSignups (from Postscript or other sources)
- snapshotDate
- notes
- dataComplete (boolean)
```

**Missing Data Logic:**

- If a metric is unavailable, label it explicitly as "Not reported" — never fake or guess it.
- Missing Postscript data must be flagged, not estimated.
- If data volume is too low to judge, say so.

**Protected Stores:** All historical snapshots — never delete on import.

**Import/Export:** Full snapshot history JSON. Import appends new snapshots, does not overwrite existing history.

**Mobile:** Dashboard summary view must be readable on phone even if detailed tables are desktop-only.

---

## Standard QA Before Launch

For every app or module:

- [ ] TypeScript clean (`npx tsc --noEmit`)
- [ ] Build clean (`npm run build`)
- [ ] All main routes load without errors
- [ ] CRUD works — create, edit, delete an item
- [ ] Export produces valid JSON
- [ ] Import on a fresh state restores data correctly
- [ ] Import on an existing state does not erase unrelated stores
- [ ] Empty states render correctly
- [ ] Mobile layout verified
- [ ] No console errors in production build
- [ ] Git committed at working state
