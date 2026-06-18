---
name: war-room-design-system
description: >
  Use this skill whenever modifying the War Room UI, visual identity, dashboard layout,
  Jarvis Command Center, sidebar, cards, logs, agents, task boards, or any user-facing design.
  Loads the full War Room design language so every change looks intentional, premium, and cohesive.
---

# War Room Design System

Roland's War Room is a personal command center. Every UI decision must reinforce the identity: **operator, not user**.

---

## 1. Identity

This is not a SaaS dashboard. This is not a productivity app template.

This is Roland's mission control. Think:
- Jarvis / Iron Man HUD
- Creative director war room
- Media buyer analytics room
- Nursing applicant command center
- Cybernetic operator terminal

**Keywords:** cinematic · tactical · calm · futuristic · disciplined · premium · cybernetic · dark · focused · personal

**Never:** generic Tailwind SaaS · colorful startup dashboard · childish gradients · clutter · weak spacing · boring cards · copy-pasted components

---

## 2. Color palette

```
Background:      #0a0e17   (body)
Card surface:    #0d1320   (panels, cards)
Raised surface:  #0f1828   (elevated panels)
Deep surface:    #070b10   (sidebar, chrome)

Accent:          #22d3ee   (cyan-400) — primary HUD accent
Accent dim:      rgba(34,211,238,0.15)
Accent glow:     rgba(34,211,238,0.08)

Border normal:   rgba(6,182,212,0.12)   (cyan-900/30 equiv)
Border active:   rgba(6,182,212,0.35)
Border faint:    rgba(14,58,74,0.6)

Text primary:    #e2e8f0   (slate-200)
Text secondary:  #64748b   (slate-500)
Text tertiary:   #334155   (slate-700 — labels, micro)
Text accent:     #67e8f9   (cyan-300)

Status green:    #4ade80   (green-400)
Status yellow:   #facc15   (yellow-400)
Status red:      #f87171   (red-400)
Status purple:   #c084fc   (purple-400)
```

---

## 3. Typography

```
Body font:   'Exo 2' — clean, technical, slightly futuristic
Mono font:   'JetBrains Mono' — labels, data, IDs, codes, chips
```

**Hierarchy rules:**
- Page title: `text-2xl font-bold text-white tracking-tight`
- Section title: `text-[10px] font-mono text-cyan-500/60 uppercase tracking-[0.2em]` (card-label)
- Body copy: `text-sm text-slate-300 leading-relaxed`
- Data value: `text-sm font-mono text-slate-200`
- Micro label: `text-[10px] font-mono text-slate-600 uppercase tracking-widest`
- Status indicator: `text-[11px] font-mono`

---

## 4. Component patterns

### Panels / Cards
```css
/* Standard card */
.card { bg-[#0d1320] border border-cyan-900/30 rounded-xl p-5 }

/* Raised panel (Jarvis, modals, detail panes) */
.panel-raised { bg-[#0f1828] border border-cyan-900/20 rounded-2xl }

/* HUD module (top-level dashboard blocks) */
border border-cyan-900/30 bg-[#040b16] rounded-2xl

/* Active / selected card */
border-cyan-700/50 bg-cyan-500/[0.04]
```

**Card anatomy:**
1. `card-label` — section label above content
2. Primary value or content
3. Actions row at bottom (ghost buttons, never heavy)

### Buttons

```css
/* Primary action */
.btn-primary {
  bg-cyan-500/15 text-cyan-300 border border-cyan-600/40 rounded-lg
  hover:bg-cyan-500/25 hover:border-cyan-500/60
  font-medium text-sm
}

/* Ghost (secondary) */
.btn-ghost {
  text-slate-400 border border-slate-700/60 rounded-lg
  hover:text-slate-200 hover:border-slate-600
  font-medium text-sm
}

/* Danger */
.btn-danger {
  text-red-400 border border-red-900/40 rounded-lg
  hover:bg-red-950/20 hover:border-red-700/50
}

/* Confirm (destructive, pending) */
yellow-400 text-color, border-yellow-700/50, bg-yellow-500/10
```

**Never:** `bg-cyan-500` (solid fills look cheap), blue default buttons, unstyled `<button>`

### Badges
```
Active:   bg-green-500/10  text-green-400  border-green-500/20
Waiting:  bg-yellow-500/10 text-yellow-400 border-yellow-500/20
Hot:      bg-cyan-500/10   text-cyan-400   border-cyan-500/20
Danger:   bg-red-500/10    text-red-400    border-red-500/20
Purple:   bg-purple-500/10 text-purple-400 border-purple-500/20
Neutral:  bg-slate-700/30  text-slate-400  border-slate-700/40
```

All badges: `inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium`

### Empty states
```css
/* Standard empty state */
py-10 text-center
- Icon or glyph: text-2xl text-slate-800 mb-2
- Label: text-sm text-slate-600 italic
- Optional CTA: btn-ghost btn-sm mt-3
```

### Section headers (page-level)
```
Page header block:
- card-label (module name)
- h1: text-2xl font-bold text-white tracking-tight (or text-3xl on dashboard)
- subtitle row: status dot + date/count/badge + actions
```

### Command chips (Jarvis, capabilities)
```
px-2.5 py-1.5 rounded-lg border border-cyan-900/40 bg-cyan-500/5
text-[11px] text-cyan-500/80 font-mono
hover:bg-cyan-500/15 hover:text-cyan-300 hover:border-cyan-700/60
```

### Data rows (tables, log entries)
```
border-b border-slate-800/40 py-3
label: text-[10px] font-mono text-slate-600 uppercase
value: text-sm text-slate-300
```

### Glow accents
- `box-shadow: 0 0 20px rgba(34,211,238,0.08)` — subtle module glow
- `box-shadow: 0 0 40px rgba(34,211,238,0.12)` — active/selected
- Animated pulse: only on status indicators and the Jarvis orb
- **Never:** glow on every element, rainbow colors, heavy neon

---

## 5. Layout principles

```
Main grid:     sidebar (224px) + main content (flex-1)
Content max:   max-w-5xl on most pages
Page padding:  p-8 top-level
Section gap:   space-y-8 between major sections
Card gap:      gap-6 in grid layouts
```

**Dashboard = Mission Control:**
- Jarvis Command Center at the top — it IS the brain
- Daily briefing: intel brief, not a widget
- Top 3: priority mission objectives
- Scoreboard: real-time status grid
- Blockers: threat board

**Hierarchy within any page:**
1. Page identity (header, status, primary action)
2. Primary module (most important data/action)
3. Supporting modules
4. Secondary / archive data at bottom

---

## 6. Sidebar rules

- Background: `#070b10` (deepest surface — it's the chrome, not content)
- Logo area: `Roland` (cyan mono micro-label) + `WAR ROOM` (bold white)
- Nav groups with section dividers:
  - **COMMAND** — Dashboard
  - **INTEL** — Agents, AI Responses, Daily Logs
  - **TRACKS** — ATI TEAS, Job Search, Clients, Ads Analytics
  - **PRODUCTION** — Stranded Brand, Creative
- Active state: left 2px border accent (cyan-500) + bg tint
- Inactive: `text-slate-500`, no border
- Icons: unicode glyphs or small mono symbols, `text-slate-600` inactive, `text-cyan-400` active
- Bottom: date display + data controls

---

## 7. Page-specific direction

### Dashboard
- Strong header with real-time day status
- Jarvis at top, always visible
- Top 3 = high-visibility, feels important — not just a list
- Scoreboard = compact mission status grid
- Rollover/archive controls = small, utilitarian

### Daily Logs
- Timeline/archive feel — records, not random cards
- Log entries: date as the primary identifier, status chips, expandable
- Today's log: cyan-bordered, "active session" feel
- Past logs: muted, record-like

### Agent Team
- Specialist operator roster
- Each agent: role + last-response status + clear CTA
- Should feel like a team, not a menu

### AI Responses
- Intelligence archive
- Entries should feel filed/dated
- Filter/search by agent type

### ATI TEAS
- Study cockpit, not a worksheet
- Progress as mission objectives
- Modules as checkpoints, not just checkboxes

### Job Search
- Application pipeline / kanban feel
- Status-driven (applied → response → interview → offer)

### Clients / Ads Analytics
- Media buyer control room
- Data density without clutter
- Client = account file, not a contact card

### Stranded / Creative
- More visual, creator-focused
- Looser grid, brand-identity forward

---

## 8. Interaction rules

- **Every action = feedback.** Button states, saved confirmations, toast-like inline messages.
- **Dangerous actions = confirm gate.** Yellow warning color, explicit confirm/cancel.
- **Saved state = visible.** "✓ Saved" or border change, not silent.
- **Editing = safe.** Cancel always available. No surprise overwrites.
- **Voice commands = intentional.** Jarvis response area confirms every action taken.
- **No surprise resets.** localStorage preserved across sessions.

---

## 9. Do not

- Do not add drop shadows to everything
- Do not use `bg-cyan-500` (solid) — always semi-transparent tints
- Do not use more than 2 accent colors on one screen
- Do not use white backgrounds on any surface
- Do not use default blue link/button colors
- Do not add `rounded-full` to non-circular elements
- Do not build generic-looking beginner-tier UIs

---

## 10. CSS classes already defined (globals.css)

```
.card           — standard dark panel
.card-sm        — compact dark panel
.card-label     — uppercase mono micro-label
.badge          — base badge
.badge-active / waiting / stalled / paused / hot / pending / stretch / in-range
.dot / dot-active / dot-waiting / dot-stalled / dot-paused / dot-hot
.progress-track / progress-fill
.war-table th/td
.check-item / check-box / check-box-done
.glow-hover
.form-input / form-label / form-section
.btn-primary / btn-ghost / btn-danger / btn-sm
.chip / chip-off / chip-on
```

Use these. Extend via Tailwind utilities. Do not hardcode styles that duplicate these classes.

---

## 11. File locations

```
app/globals.css          — all base CSS classes
tailwind.config.ts       — custom colors/fonts
components/Sidebar.tsx   — nav + layout chrome
app/layout.tsx           — root layout
app/page.tsx             — dashboard
components/JarvisCommandCenter.tsx  — Jarvis HUD module
app/daily/page.tsx       — daily logs
components/TaskList.tsx  — task board
components/TaskCard.tsx  — individual task row
```
