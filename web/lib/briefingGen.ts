import type { MorningCheckIn, DailyBriefing } from './dailyTypes';

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

function addHoursToTime(timeStr: string, addHours: number): string {
  const clean = timeStr.trim();
  const match = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return `(+${addHours}h)`;

  let h = parseInt(match[1]);
  const m = parseInt(match[2] ?? '0');
  const period = match[3]?.toUpperCase();

  if (period === 'PM' && h !== 12) h += 12;
  else if (period === 'AM' && h === 12) h = 0;
  // If no period and h > 12, treat as 24hr

  const totalMins = h * 60 + m + Math.round(addHours * 60);
  const newH = Math.floor(totalMins / 60) % 24;
  const newM = totalMins % 60;
  const newPeriod = newH >= 12 ? 'PM' : 'AM';
  const displayH = newH % 12 === 0 ? 12 : newH % 12;

  return `${displayH}:${newM.toString().padStart(2, '0')} ${newPeriod}`;
}

// Exported separately so StartDayPanel can send context to the API without
// running the full rule-based generator twice.
export function buildWarRoomContextString(checkIn: MorningCheckIn): string {
  const tasks: any[] = readLS<any[]>('war-room-v1') ?? [];
  const teasData: any = readLS<any>('war-room-teas-v1');
  const jobs: any[] = readLS<any[]>('war-room-jobs-v1') ?? [];
  const ads: any[] = readLS<any[]>('war-room-ads-v1') ?? [];
  const responses: any[] = readLS<any[]>('war-room-responses-v1') ?? [];

  const top3Tasks = tasks.filter((t) => t.section === 'top3' && !t.done);
  const blockerTasks = tasks.filter((t) => t.section === 'blockers' && !t.done);
  const creativeTasks = tasks.filter((t) => t.section === 'creative' && !t.done);
  const strandedTasks = tasks.filter((t) => t.section === 'stranded' && !t.done);
  const waitingTasks = tasks.filter((t) => t.section === 'waiting' && !t.done);

  const lessons: any[] = teasData?.lessons ?? [];
  const teasMastered = lessons.filter((l) => l.status === 'mastered').length;
  const teasReviewed = lessons.filter((l) => l.status === 'reviewed').length;
  const teasWeak = lessons.filter((l) => l.isWeak);
  const teasDone = teasMastered + teasReviewed;
  const teasPct = lessons.length > 0 ? Math.round((teasDone / lessons.length) * 100) : 0;
  const units: any[] = teasData?.units ?? [];

  const hotLeads = jobs.filter((j) => j.isHotLead);
  const followUps = jobs.filter((j) => j.status === 'Follow-up needed');
  const interviews = jobs.filter((j) => j.status === 'Interview scheduled');
  const activeCampaigns = ads.filter((c) => c.recommendation !== 'Kill' && c.isActive !== false);
  const scaleable = activeCampaigns.find((c) => c.recommendation === 'Scale');

  const pendingActions = responses
    .flatMap((r) => r.actionItems ?? [])
    .filter((item: any) => !item.done)
    .slice(0, 5);

  const parts: string[] = [];

  parts.push(`CHECK-IN:
Wake time: ${checkIn.wakeTime || '7:00 AM'}
Energy: ${checkIn.energyLevel} | Sleep: ${checkIn.sleepQuality} | Focus: ${checkIn.dayFocus}${checkIn.hardAppointments ? `\nHard appointments: ${checkIn.hardAppointments}` : ''}${checkIn.mainConstraint ? `\nMain constraint: ${checkIn.mainConstraint}` : ''}`);

  if (lessons.length > 0) {
    const unitLines = units.map((u) => {
      const ul = lessons.filter((l) => l.unitId === u.id);
      const done = ul.filter((l) => l.status === 'mastered' || l.status === 'reviewed').length;
      return `  ${u.title}: ${done}/${ul.length} (${ul.length > 0 ? Math.round((done / ul.length) * 100) : 0}%)`;
    });
    parts.push(`ATI TEAS: ${teasPct}% overall (${teasDone}/${lessons.length} lessons)\n${unitLines.join('\n')}\nWeak areas: ${teasWeak.length > 0 ? teasWeak.map((l) => l.title).join(', ') : 'none flagged'}`);
  } else {
    parts.push('ATI TEAS: no data logged yet');
  }

  if (jobs.length > 0) {
    const lines = [`${jobs.length} applications | Hot leads: ${hotLeads.length} | Follow-ups needed: ${followUps.length} | Interviews: ${interviews.length}`];
    if (hotLeads.length > 0) lines.push('Hot leads:\n' + hotLeads.map((j) => `  - ${j.role} at ${j.company} [${j.status}]${j.nextFollowUp ? ` — due ${j.nextFollowUp}` : ''}`).join('\n'));
    if (followUps.length > 0) lines.push('Follow-ups needed:\n' + followUps.slice(0, 5).map((j) => `  - ${j.role} at ${j.company}`).join('\n'));
    if (interviews.length > 0) lines.push('Interviews:\n' + interviews.map((j) => `  - ${j.role} at ${j.company}`).join('\n'));
    parts.push('JOB SEARCH:\n' + lines.join('\n'));
  } else {
    parts.push('JOB SEARCH: no applications logged');
  }

  if (activeCampaigns.length > 0) {
    parts.push('AD CAMPAIGNS:\n' + activeCampaigns.map((c) =>
      `  - ${c.campaignName ?? c.clientName}: ${c.objective} | $${(c.spend ?? 0).toFixed(2)} spend | ${c.leads ?? 0} leads | CPL $${(c.costPerResult ?? 0).toFixed(2)} | ${c.recommendation ?? 'TBD'}${scaleable && c.recommendation === 'Scale' ? ' ← SCALE READY' : ''}`
    ).join('\n'));
  } else {
    parts.push('AD CAMPAIGNS: none active');
  }

  const activeBoards: string[] = [];
  if (top3Tasks.length > 0) activeBoards.push('Top 3:\n' + top3Tasks.map((t, i) => `  ${i + 1}. ${t.text}`).join('\n'));
  if (blockerTasks.length > 0) activeBoards.push('Blockers:\n' + blockerTasks.map((b) => `  - ${b.text}`).join('\n'));
  if (waitingTasks.length > 0) activeBoards.push('Waiting on:\n' + waitingTasks.map((w) => `  - ${w.text}`).join('\n'));
  if (creativeTasks.length > 0) activeBoards.push('Creative:\n' + creativeTasks.map((t) => `  - ${t.text}`).join('\n'));
  if (strandedTasks.length > 0) activeBoards.push('Stranded:\n' + strandedTasks.map((t) => `  - ${t.text}`).join('\n'));
  if (activeBoards.length > 0) parts.push('TASK BOARD:\n' + activeBoards.join('\n'));

  if (pendingActions.length > 0) {
    parts.push('PENDING AI ACTION ITEMS:\n' + pendingActions.map((a: any) => `  - [${a.category}] ${a.text}`).join('\n'));
  }

  return parts.join('\n\n');
}

export function generateBriefing(checkIn: MorningCheckIn): DailyBriefing {
  const tasks: any[] = readLS<any[]>('war-room-v1') ?? [];
  const teasData: any = readLS<any>('war-room-teas-v1');
  const jobs: any[] = readLS<any[]>('war-room-jobs-v1') ?? [];
  const ads: any[] = readLS<any[]>('war-room-ads-v1') ?? [];
  const responses: any[] = readLS<any[]>('war-room-responses-v1') ?? [];
  const agents: any[] = readLS<any[]>('war-room-agents-v1') ?? [];

  const top3Tasks = tasks.filter((t) => t.section === 'top3' && !t.done);
  const blockerTasks = tasks.filter((t) => t.section === 'blockers' && !t.done);
  const creativeTasks = tasks.filter((t) => t.section === 'creative' && !t.done);
  const strandedTasks = tasks.filter((t) => t.section === 'stranded' && !t.done);
  const waitingTasks = tasks.filter((t) => t.section === 'waiting' && !t.done);

  // TEAS
  const lessons: any[] = teasData?.lessons ?? [];
  const teasMastered = lessons.filter((l) => l.status === 'mastered').length;
  const teasReviewed = lessons.filter((l) => l.status === 'reviewed').length;
  const teasWeak = lessons.filter((l) => l.isWeak).length;
  const teasDone = teasMastered + teasReviewed;
  const teasPct = lessons.length > 0 ? Math.round((teasDone / lessons.length) * 100) : 0;

  // Jobs
  const hotLeads = jobs.filter((j) => j.isHotLead);
  const followUps = jobs.filter((j) => j.status === 'Follow-up needed');
  const interviews = jobs.filter((j) => j.status === 'Interview scheduled');

  // Ads
  const activeCampaigns = ads.filter((c) => c.recommendation !== 'Kill' && c.isActive !== false);
  const scaleable = activeCampaigns.find((c) => c.recommendation === 'Scale');
  const adsMainCPL = activeCampaigns[0]?.costPerResult;

  // Pending agent action items
  const pendingActions = responses
    .flatMap((r) => r.actionItems ?? [])
    .filter((item: any) => !item.done)
    .slice(0, 5);

  // ── Scoreboard ─────────────────────────────────────────────────────────────

  const scoreLines: string[] = [];
  scoreLines.push(
    `ATI TEAS: ${teasPct}% (${teasDone}/${lessons.length} lessons)${teasWeak > 0 ? ` — ${teasWeak} weak area${teasWeak > 1 ? 's' : ''} need review` : ' — strong'}`
  );
  scoreLines.push(`Nursing Apps: NursingCAS deadlines unconfirmed — verify this week`);
  if (hotLeads.length > 0) {
    scoreLines.push(
      `Job Search: ${jobs.length} apps — ${hotLeads.length} hot lead${hotLeads.length > 1 ? 's' : ''}: ${hotLeads.map((j) => j.company).join(', ')}`
    );
  } else {
    scoreLines.push(`Job Search: ${jobs.length} apps out — no hot leads flagged`);
  }
  if (activeCampaigns.length > 0) {
    scoreLines.push(
      `Acme Ads: ${activeCampaigns.length} campaign${activeCampaigns.length > 1 ? 's' : ''} running${adsMainCPL > 0 ? ` — $${Number(adsMainCPL).toFixed(2)} CPL` : ''}${scaleable ? ' — Scale ready' : ''}`
    );
  } else {
    scoreLines.push(`Acme Ads: No active campaigns`);
  }
  scoreLines.push(`Stranded: ${strandedTasks.length} open tasks`);
  scoreLines.push(`Creative: ${creativeTasks.length} open task${creativeTasks.length !== 1 ? 's' : ''}`);
  if (checkIn.energyLevel !== 'High') {
    scoreLines.push(`Energy today: ${checkIn.energyLevel} — ${checkIn.energyLevel === 'Low' ? 'keep blocks short, no multitasking' : 'cap work blocks at 90 min'}`);
  }

  // ── Top 3 ───────────────────────────────────────────────────────────────────

  const top3Lines: string[] = [];
  const focus = checkIn.dayFocus;

  if (focus === 'TEAS-heavy') {
    top3Lines.push(
      `1. ATI TEAS — ${teasWeak > 0 ? `review ${Math.min(teasWeak, 3)} weak area${teasWeak > 1 ? 's' : ''}` : 'complete next lesson in current unit'}`
    );
    if (hotLeads.length > 0) {
      top3Lines.push(`2. Job — follow up: ${hotLeads[0].role} at ${hotLeads[0].company} (hot lead)`);
    } else if (followUps.length > 0) {
      top3Lines.push(`2. Job — ${followUps.length} follow-up${followUps.length > 1 ? 's' : ''} overdue`);
    } else {
      top3Lines.push(`2. Job — apply to 1–2 new healthcare roles`);
    }
    if (scaleable) {
      top3Lines.push(`3. Acme — scale +15% if CPL holds, then stop touching`);
    } else {
      top3Lines.push(`3. Acme — 15-minute check only, no structural changes`);
    }
  } else if (focus === 'Job-heavy') {
    if (hotLeads.length > 0) {
      top3Lines.push(`1. Job — follow up: ${hotLeads[0].role} at ${hotLeads[0].company} (hot lead)`);
    } else {
      top3Lines.push(`1. Job — apply to 2–3 strong-fit roles`);
    }
    top3Lines.push(
      `2. ATI TEAS — 1-hour focused block${teasWeak > 0 ? ` (${teasWeak} weak area${teasWeak > 1 ? 's' : ''})` : ''}`
    );
    if (followUps.length > 1) {
      top3Lines.push(`3. Send ${followUps.length} remaining follow-up emails`);
    } else {
      top3Lines.push(`3. Update job tracker + plan tomorrow's applications`);
    }
  } else if (focus === 'Creative-heavy') {
    top3Lines.push(
      `1. ATI TEAS — 1-hour morning block (non-negotiable before creative)`
    );
    top3Lines.push(
      `2. Creative — ${creativeTasks.length > 0 ? creativeTasks[0].text : 'export one asset or finish one draft'}`
    );
    if (hotLeads.length > 0) {
      top3Lines.push(`3. Job — follow up ${hotLeads[0].company} (5 min, do not skip)`);
    } else {
      top3Lines.push(`3. Job — check responses + apply to 1 role (10 min cap)`);
    }
  } else {
    // Balanced
    top3Lines.push(
      `1. ATI TEAS — ${teasWeak > 0 ? `weak area review (${teasWeak} remaining)` : 'next lesson'}`
    );
    if (hotLeads.length > 0) {
      top3Lines.push(`2. Job — follow up: ${hotLeads[0].company}`);
    } else {
      top3Lines.push(`2. Job — apply to 1 new role + check responses`);
    }
    if (scaleable) {
      top3Lines.push(`3. Acme — scale check + scale if CPL in $2–$4`);
    } else {
      top3Lines.push(`3. Acme / client check — 15 min cap, one action only`);
    }
  }

  // Use existing top3 board tasks if there are 3+
  const top3Text =
    top3Tasks.length >= 3
      ? top3Tasks
          .slice(0, 3)
          .map((t, i) => `${i + 1}. ${t.text}`)
          .join('\n')
      : top3Lines.join('\n');

  // ── Time block plan ────────────────────────────────────────────────────────

  const w = checkIn.wakeTime || '7:00 AM';
  const lowEnergy = checkIn.energyLevel === 'Low';
  const blocks: string[] = [];

  if (checkIn.hardAppointments.trim()) {
    blocks.push('── HARD APPOINTMENTS ──');
    blocks.push(checkIn.hardAppointments.trim());
    blocks.push('');
  }

  blocks.push('── MORNING ──');
  if (focus === 'TEAS-heavy') {
    const end1 = lowEnergy ? 1 : 1.5;
    blocks.push(`${addHoursToTime(w, 0)} – ${addHoursToTime(w, end1)}: ATI TEAS — ${teasWeak > 0 ? 'weak area review' : 'next lesson'}`);
    blocks.push(`${addHoursToTime(w, end1)} – ${addHoursToTime(w, end1 + 0.5)}: Job follow-up + emails`);
    blocks.push(`${addHoursToTime(w, end1 + 0.5)} – ${addHoursToTime(w, end1 + 0.75)}: Break`);
    blocks.push('');
    blocks.push('── MID-DAY ──');
    blocks.push(`${addHoursToTime(w, end1 + 0.75)} – ${addHoursToTime(w, end1 + 1.25)}: Acme / ads check${scaleable ? ' — scale decision' : ''}`);
    blocks.push(`${addHoursToTime(w, end1 + 1.25)} – ${addHoursToTime(w, end1 + 2.75)}: ATI TEAS — second block`);
    blocks.push('');
    blocks.push('── AFTERNOON ──');
    blocks.push(`${addHoursToTime(w, end1 + 2.75)} – ${addHoursToTime(w, end1 + 3.25)}: Respond to messages / admin`);
    if (creativeTasks.length > 0) {
      blocks.push(`${addHoursToTime(w, end1 + 3.25)} – ${addHoursToTime(w, end1 + 4.25)}: Creative (optional if TEAS done)`);
    }
    blocks.push(`${addHoursToTime(w, end1 + 4.5)}: End of day review`);
  } else if (focus === 'Job-heavy') {
    blocks.push(`${addHoursToTime(w, 0)} – ${addHoursToTime(w, 1)}: Job applications + follow-ups`);
    blocks.push(`${addHoursToTime(w, 1)} – ${addHoursToTime(w, 2)}: ATI TEAS — focused block`);
    blocks.push(`${addHoursToTime(w, 2)} – ${addHoursToTime(w, 2.25)}: Break`);
    blocks.push('');
    blocks.push('── MID-DAY ──');
    blocks.push(`${addHoursToTime(w, 2.25)} – ${addHoursToTime(w, 2.75)}: Acme check${scaleable ? ' — scale decision' : ''}`);
    blocks.push(`${addHoursToTime(w, 2.75)} – ${addHoursToTime(w, 3.75)}: Job research + additional applications`);
    blocks.push('');
    blocks.push('── AFTERNOON ──');
    blocks.push(`${addHoursToTime(w, 3.75)} – ${addHoursToTime(w, 4.25)}: Update job tracker + plan tomorrow`);
    blocks.push(`${addHoursToTime(w, 4.5)}: End of day review`);
  } else if (focus === 'Creative-heavy') {
    blocks.push(`${addHoursToTime(w, 0)} – ${addHoursToTime(w, 1)}: ATI TEAS — morning block (do this first)`);
    if (hotLeads.length > 0) {
      blocks.push(`${addHoursToTime(w, 1)} – ${addHoursToTime(w, 1.25)}: Job follow-up — ${hotLeads[0].company}`);
    } else {
      blocks.push(`${addHoursToTime(w, 1)} – ${addHoursToTime(w, 1.25)}: Job check — responses only`);
    }
    blocks.push(`${addHoursToTime(w, 1.25)} – ${addHoursToTime(w, 1.5)}: Break`);
    blocks.push('');
    blocks.push('── CREATIVE BLOCK ──');
    blocks.push(`${addHoursToTime(w, 1.5)} – ${addHoursToTime(w, 3.5)}: ${creativeTasks.length > 0 ? creativeTasks[0].text.slice(0, 60) : 'Creative — main work block'}`);
    blocks.push(`${addHoursToTime(w, 3.5)} – ${addHoursToTime(w, 4)}: Acme / admin (optional)`);
    blocks.push('');
    blocks.push('── WIND DOWN ──');
    blocks.push(`${addHoursToTime(w, 4)}: End of day review`);
  } else {
    // Balanced
    blocks.push(`${addHoursToTime(w, 0)} – ${addHoursToTime(w, 1)}: ATI TEAS`);
    blocks.push(`${addHoursToTime(w, 1)} – ${addHoursToTime(w, 1.5)}: Job search + follow-ups`);
    blocks.push(`${addHoursToTime(w, 1.5)} – ${addHoursToTime(w, 1.75)}: Break`);
    blocks.push('');
    blocks.push('── MID-DAY ──');
    blocks.push(`${addHoursToTime(w, 1.75)} – ${addHoursToTime(w, 2.25)}: Acme / ads${scaleable ? ' — scale check' : ' — review'}`);
    blocks.push(`${addHoursToTime(w, 2.25)} – ${addHoursToTime(w, 3)}: Respond + admin`);
    blocks.push('');
    blocks.push('── AFTERNOON ──');
    if (creativeTasks.length > 0 || strandedTasks.length > 0) {
      blocks.push(
        `${addHoursToTime(w, 3)} – ${addHoursToTime(w, 4)}: ${creativeTasks.length > 0 ? 'Creative / Stranded task' : 'Stranded brand task'}`
      );
    }
    blocks.push(`${addHoursToTime(w, 4.5)}: End of day review`);
  }

  // ── Project actions ──────────────────────────────────────────────────────────

  const projectLines: string[] = [];

  if (teasWeak > 0) {
    projectLines.push(`TEAS: Review ${teasWeak} weak area${teasWeak > 1 ? 's' : ''} — mark mastered or re-add to queue`);
  } else {
    projectLines.push(`TEAS: Continue next lesson — current progress ${teasPct}%`);
  }

  if (interviews.length > 0) {
    projectLines.push(`JOB: Interview scheduled — ${interviews[0].role} at ${interviews[0].company}`);
  } else if (hotLeads.length > 0) {
    projectLines.push(`JOB: Follow up on ${hotLeads[0].role} at ${hotLeads[0].company} TODAY`);
  } else if (followUps.length > 0) {
    projectLines.push(`JOB: ${followUps.length} follow-up${followUps.length > 1 ? 's' : ''} overdue — send today`);
  } else {
    projectLines.push(`JOB: Apply to 1–2 new roles + check responses`);
  }

  if (scaleable) {
    projectLines.push(`ADS: Scale Acme +15% if CPL holds — then leave alone`);
  } else if (activeCampaigns.length > 0) {
    projectLines.push(`ADS: Review Acme data — 10 min cap, one decision only`);
  } else {
    projectLines.push(`ADS: No active campaigns — decide if testing a new creative`);
  }

  if (strandedTasks.length > 0) {
    projectLines.push(`STRANDED: ${strandedTasks[0].text.slice(0, 80)}`);
  }
  if (creativeTasks.length > 0) {
    projectLines.push(`CREATIVE: ${creativeTasks[0].text.slice(0, 80)}`);
  }
  if (waitingTasks.length > 0) {
    projectLines.push(`WAITING ON: ${waitingTasks[0].text.slice(0, 80)}${waitingTasks.length > 1 ? ` (+${waitingTasks.length - 1} more)` : ''}`);
  }
  if (pendingActions.length > 0) {
    projectLines.push(`CLAUDE ACTION ITEMS (${pendingActions.length} pending):`);
    pendingActions.slice(0, 3).forEach((a: any) => projectLines.push(`  — ${a.text}`));
  }

  // ── Do not touch ─────────────────────────────────────────────────────────────

  const doNotLines: string[] = [];
  if (focus === 'TEAS-heavy') {
    doNotLines.push('New creative projects — TEAS day, not content day');
    doNotLines.push('Ads structural changes — check only');
  } else if (focus === 'Job-heavy') {
    doNotLines.push('Long creative sessions — keep them 20 min max');
    doNotLines.push('New branding or design work');
  } else if (focus === 'Creative-heavy') {
    doNotLines.push('TEAS for more than the 1-hour morning block');
    doNotLines.push('Ads beyond a quick check');
  } else {
    doNotLines.push('Opening new projects — today is not for starting');
    doNotLines.push('Deep dives into anything not in today\'s top 3');
  }
  doNotLines.push('New tools, new platforms, new workflows');
  if (checkIn.mainConstraint.trim()) {
    doNotLines.push(`Constraint today: ${checkIn.mainConstraint.trim()}`);
  }

  // ── Blockers ─────────────────────────────────────────────────────────────────

  let blockerText: string;
  if (blockerTasks.length > 0) {
    blockerText = blockerTasks.map((b) => `— ${b.text}`).join('\n');
  } else {
    blockerText = '— None logged\n— If something comes up, add it to blockers immediately';
  }

  // ── End of day target ────────────────────────────────────────────────────────

  const eodLines: string[] = [];
  if (focus === 'TEAS-heavy') {
    eodLines.push('Complete at least 2 TEAS lessons (or 1 deep weak-area review)');
  } else {
    eodLines.push('Top 3 non-negotiables done or explicitly moved to tomorrow');
  }
  if (hotLeads.length > 0) {
    eodLines.push(`Follow-up email sent to ${hotLeads[0].company}`);
  }
  if (scaleable) {
    eodLines.push('Acme scale decision made and documented');
  }
  eodLines.push('End of day review logged — what moved, what blocked');

  return {
    scoreboard: scoreLines.join('\n'),
    top3: top3Text,
    timeBlockPlan: blocks.join('\n'),
    projectActions: projectLines.join('\n'),
    doNotTouch: doNotLines.join('\n'),
    blockers: blockerText,
    endOfDayTarget: eodLines.join('\n'),
    generatedAt: new Date().toISOString(),
  };
}
