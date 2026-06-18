# Remote Dev Setup

## Roland's Current Development Environment

---

## Machines and Roles

| Machine | Role |
|---------|------|
| **PC** | Main dev machine. All code runs here. |
| **Mac** | Secondary access only. Connects to PC via VS Code Remote Tunnel. |
| **Phone** | Visual review and reference. Not a dev machine. |

---

## How Remote Access Works

### VS Code Remote Tunnel

- The Mac connects to the PC through VS Code Remote Tunnel.
- The VS Code terminal on the Mac runs commands **on the PC**, not locally.
- File paths starting with `D:\` confirm you are on the PC.
- Do not assume the Mac has its own copy of the repo unless explicitly set up.

### Chrome Remote Desktop

- Chrome Remote Desktop controls the PC desktop visually from the Mac or phone.
- Use it for visual review, running the browser, and checking the UI.
- The dev server running on the PC is visible through Chrome Remote Desktop.

---

## Code and Data Sync

| System | What It Syncs |
|--------|---------------|
| **GitHub** | Code — single source of truth for all app files |
| **Google Drive** | JSON data backups — localStorage exports stored here |

**Never rely on one machine's localStorage as the only copy of important data.** Export to JSON and save to Google Drive regularly.

---

## localStorage Is Per-Browser and Per-Device

This is critical:

- Mac localhost and PC localhost are **completely separate**.
- Running the app on the Mac browser and the PC browser creates two different localStorage environments.
- **Use one master War Room browser at a time.** Do not split data across browsers or devices without a sync system.
- When transferring JSON data, always export from the master browser and import on the target browser.

---

## PC Repo Path

```
D:\CLAUDE PROJECTS. D\roland-war-room\web
```

All commands assume you are running from this directory on the PC.

---

## Running the Dev Server

### Standard start

```
npm run dev
```

### If PowerShell blocks npm or npx

Use the `.cmd` variants:

```
npm.cmd run dev
npx.cmd tsc --noEmit
```

### Exposing the PC dev server to Mac or phone

To access the PC dev server from another device on the same network:

```
npm run dev -- --hostname 0.0.0.0
```

Then open the PC's local IPv4 address on the other device:

```
http://<PC-IPv4>:3000
```

Find the PC's IPv4 address by running `ipconfig` in PowerShell and looking for the IPv4 address under the active network adapter.

**Do not run Mac and PC dev servers for the same task at the same time** unless there is a specific reason and you know which device holds the authoritative data.

---

## Windows-Specific Command Notes

| Issue | Fix |
|-------|-----|
| PowerShell blocks npm scripts | Use `npm.cmd` and `npx.cmd` instead |
| `tsconfig.tsbuildinfo` changes after build | This is a generated cache file — safe to ignore unless you are tracking it intentionally |
| `npm audit fix --force` | Do not run without approval — it can upgrade or downgrade packages destructively |

---

## Dev Server Ports

- Default Next.js port: `3000`
- If port 3000 is in use, Next.js will try `3001`, `3002`, etc.
- Check the terminal output for the actual URL after `npm run dev`.

---

## PC Host / Mac Fallback Rule

### Preferred Mode — PC Hosts

- PC is the preferred master dev environment when available.
- PC runs the War Room dev server.
- Mac connects to the PC through VS Code Remote Tunnel.
- Phone and Mac can view the PC dev server through the PC IP address when the server is started with `--hostname 0.0.0.0`.
- PC must stay awake while hosting the dev server, VS Code Tunnel, Chrome Remote Desktop, or Claude Code sessions.
- If the PC sleeps, shuts off, loses network, or closes the tunnel, the PC-hosted server and tunnel stop.

Preferred PC host command:

```powershell
cd "D:\CLAUDE PROJECTS. D\roland-war-room\web"
npm.cmd run dev -- --hostname 0.0.0.0
```

Find PC IP command:

```powershell
ipconfig
```

Mac/phone access format:

```text
http://PC-IP-ADDRESS:3000
```

### Fallback Mode — Mac Hosts

- If PC is off, asleep, unavailable, or VS Code Tunnel fails, Mac becomes the active dev machine.
- Before working from Mac, Mac must run `git pull`.
- Mac can run the War Room dev server locally.
- Mac localhost and PC localhost are different.
- When PC is available again, PC must run `git pull` before continuing work.
- Do not edit the Mac repo and PC repo at the same time for the same task.

Mac fallback command:

```bash
cd /Users/your-username/PROJECTS/roland_war_room_project_folder/web
git pull
npm run dev -- --hostname 0.0.0.0
```

### Source of Truth Rule

- GitHub is the code source of truth.
- PC is the preferred dev host, not the permanent source of truth.
- Mac is the fallback dev host.
- Google Drive stores War Room JSON data backups, not app code.
- If switching active War Room data between devices, import/export the latest trusted JSON manually through DataControls.

---

## Deployment

- Current deployment target: **Vercel** (when ready to go live)
- Local dev first — never push to production before local QA passes
- Do not change deployment configuration without explicit approval from Roland
