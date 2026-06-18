'use client';

import { useState, useEffect, useCallback } from 'react';
import type { AgentPanel, AgentId, AgentConfidence, AgentDataQuality, PromptEntry } from './agentTypes';

const KEY = 'war-room-agents-v1';

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

// ─── Rule-based recommendation generators ─────────────────────────────────────

type GenResult = {
  recommendation: string;
  confidence: AgentConfidence;
  dataQuality: AgentDataQuality;
  verifiedData: string;
  assumptions: string;
  unknowns: string;
};

function genChiefOfStaff(): GenResult {
  const tasks = readLS<any[]>('war-room-v1') ?? [];
  const teas = readLS<any>('war-room-teas-v1');
  const jobs = readLS<any[]>('war-room-jobs-v1') ?? [];
  const ads = readLS<any[]>('war-room-ads-v1') ?? [];

  const top3 = tasks.filter((t) => t.section === 'top3' && !t.done);
  const blockers = tasks.filter((t) => t.section === 'blockers' && !t.done);
  const hotLeads = jobs.filter((j) => j.isHotLead);
  const lessons = teas?.lessons ?? [];
  const teasPct =
    lessons.length > 0
      ? Math.round(
          (lessons.filter((l: any) => l.status === 'mastered' || l.status === 'reviewed').length /
            lessons.length) *
            100
        )
      : 0;
  const weakLessons = lessons.filter((l: any) => l.isWeak).length;
  const activeCampaigns = ads.filter((c) => c.recommendation !== 'Kill');

  const lines: string[] = ['TODAY\'S PRIORITY READ:'];
  if (top3.length > 0) {
    top3.slice(0, 3).forEach((t, i) => lines.push(`${i + 1}. ${t.text}`));
  } else {
    lines.push('No top-3 tasks set — add them on the Dashboard.');
  }
  lines.push('');
  lines.push(
    `ATI TEAS: ${teasPct}% complete${weakLessons > 0 ? ` — ${weakLessons} weak area${weakLessons > 1 ? 's' : ''} need attention` : ', no weak areas flagged'}.`
  );
  lines.push(
    `Job Search: ${jobs.length} application${jobs.length !== 1 ? 's' : ''} tracked${hotLeads.length > 0 ? ` — ${hotLeads.length} hot lead${hotLeads.length > 1 ? 's' : ''} need follow-up` : ''}.`
  );
  if (activeCampaigns.length > 0) {
    const withCPL = activeCampaigns.find((c) => c.costPerResult > 0);
    lines.push(
      `Ads: ${activeCampaigns.length} active campaign${activeCampaigns.length > 1 ? 's' : ''}${withCPL ? ` — CPL $${withCPL.costPerResult.toFixed(2)}` : ''}.`
    );
  }
  if (blockers.length > 0) {
    lines.push('');
    lines.push(`BLOCKERS (${blockers.length}):`);
    blockers.slice(0, 4).forEach((b) => lines.push(`- ${b.text}`));
  }
  lines.push('');
  lines.push('SEQUENCE: TEAS first → Job follow-up second → Ads check third → Creative only if above is done.');

  const verified = [
    top3.length > 0 ? `${top3.length} top-3 task(s) active` : 'Top-3 not set',
    `${jobs.length} job application(s) tracked`,
    `TEAS ${teasPct}% complete (${lessons.length} lessons total)`,
    `${activeCampaigns.length} active ad campaign(s)`,
  ].join('\n');
  const assumptions =
    'Top-3 reflects current priorities\nJob tracker is up to date\nTEAS progress matches ATI platform status';
  const unknowns = [
    hotLeads.length === 0 ? 'No hot leads — is the job tracker updated?' : '',
    'NursingCAS application deadlines not in app',
    'Employer response rates not tracked',
  ]
    .filter(Boolean)
    .join('\n') || 'None identified';

  const confidence: AgentConfidence =
    top3.length > 0 && jobs.length > 0 && teas ? 'High' : top3.length > 0 ? 'Medium' : 'Low';
  const dataQuality: AgentDataQuality =
    top3.length > 0 && jobs.length > 0 && teas ? 'Strong' : 'Limited';

  return { recommendation: lines.join('\n'), confidence, dataQuality, verifiedData: verified, assumptions, unknowns };
}

function genTEASCoach(): GenResult {
  const teas = readLS<any>('war-room-teas-v1');

  if (!teas?.lessons?.length) {
    return {
      recommendation:
        'No TEAS data found. Open the ATI TEAS page and track lessons to get coaching recommendations.',
      confidence: 'Low',
      dataQuality: 'Unknown',
      verifiedData: 'No TEAS data loaded',
      assumptions: 'TEAS tracking not yet started in app',
      unknowns:
        'All lesson progress, weak areas, flashcard scores, and assessment results',
    };
  }

  const lessons: any[] = teas.lessons;
  const mastered = lessons.filter((l) => l.status === 'mastered').length;
  const reviewed = lessons.filter((l) => l.status === 'reviewed').length;
  const weak = lessons.filter((l) => l.isWeak);
  const notStarted = lessons.filter((l) => l.status === 'not-started').length;
  const flashcards: any[] = teas.flashcards ?? [];
  const masteredCards = flashcards.filter((f) => f.status === 'mastered').length;
  const units: any[] = teas.units ?? [];
  const todayTasks = (teas.studyTasks ?? []).filter(
    (t: any) => t.scheduledFor === 'today' && !t.done
  );

  const lines: string[] = [
    `TEAS PROGRESS: ${mastered + reviewed}/${lessons.length} lessons started`,
    `${mastered} mastered · ${reviewed} reviewed · ${notStarted} not started`,
    '',
    'UNIT BREAKDOWN:',
  ];
  units.forEach((u) => {
    const ul = lessons.filter((l) => l.unitId === u.id);
    const done = ul.filter((l) => l.status === 'mastered' || l.status === 'reviewed').length;
    const pct = ul.length > 0 ? Math.round((done / ul.length) * 100) : 0;
    lines.push(`${u.title}: ${pct}% (${done}/${ul.length})`);
  });
  lines.push('');
  if (weak.length > 0) {
    lines.push(`WEAK AREAS (${weak.length}):`);
    weak.slice(0, 5).forEach((l) => lines.push(`- [${l.id}] ${l.title}`));
    if (weak.length > 5) lines.push(`  ...and ${weak.length - 5} more`);
    lines.push('');
  } else {
    lines.push('No weak areas flagged yet. Mark lessons weak to track them here.');
    lines.push('');
  }
  lines.push(`FLASHCARDS: ${masteredCards}/${flashcards.length} mastered`);
  lines.push('');
  if (todayTasks.length > 0) {
    lines.push("TODAY'S STUDY PLAN:");
    todayTasks.forEach((t: any) => lines.push(`- ${t.text}`));
  } else {
    lines.push('No study tasks scheduled today. Add some in the TEAS planner.');
  }

  const pct =
    lessons.length > 0
      ? Math.round(((mastered + reviewed) / lessons.length) * 100)
      : 0;
  const confidence: AgentConfidence = pct > 60 ? 'High' : pct > 30 ? 'Medium' : 'Low';

  return {
    recommendation: lines.join('\n'),
    confidence,
    dataQuality: 'Strong',
    verifiedData: [
      `${lessons.length} lessons tracked across 4 units`,
      `${mastered} mastered, ${reviewed} reviewed`,
      `${weak.length} weak areas flagged`,
      `${flashcards.length} flashcards, ${masteredCards} mastered`,
    ].join('\n'),
    assumptions:
      'Lesson statuses match ATI platform\nWeak areas are manually flagged or auto-detected\nFlashcard mastery reflects recent study sessions',
    unknowns: [
      'ATI TEAS 7 practice test scores not in app',
      teas.studyStreak === 0 ? 'Study streak not started — consistency matters' : '',
      'Exact ATI module completion dates not synced',
    ]
      .filter(Boolean)
      .join('\n') || 'None identified',
  };
}

function genJobOperator(): GenResult {
  const jobs = readLS<any[]>('war-room-jobs-v1') ?? [];
  const stats = readLS<any>('war-room-jobs-stats-v1');
  const total = stats?.totalApplications ?? jobs.length;
  const hotLeads = jobs.filter((j) => j.isHotLead);
  const interviews = jobs.filter((j) => j.status === 'Interview scheduled');
  const followUps = jobs.filter((j) => j.status === 'Follow-up needed');
  const waiting = jobs.filter((j) => j.status === 'Waiting');
  const rejected = jobs.filter((j) => j.status === 'Rejected');

  const lines: string[] = [
    'JOB SEARCH STATUS:',
    `${total} total applications · ${interviews.length} interview(s) scheduled · ${hotLeads.length} hot lead(s) · ${followUps.length} follow-up(s) needed`,
    '',
  ];
  if (hotLeads.length > 0) {
    lines.push('HOT LEADS — ACT ON THESE FIRST:');
    hotLeads.forEach((j) =>
      lines.push(`- ${j.role} at ${j.company} [${j.status}]${j.nextFollowUp ? ` — Due: ${j.nextFollowUp}` : ''}`)
    );
    lines.push('');
  }
  if (followUps.length > 0) {
    lines.push(`FOLLOW-UPS DUE (${followUps.length}):`);
    followUps.slice(0, 5).forEach((j) =>
      lines.push(`- ${j.role} at ${j.company}${j.nextFollowUp ? ` — ${j.nextFollowUp}` : ''}`)
    );
    if (followUps.length > 5) lines.push(`  ...and ${followUps.length - 5} more`);
    lines.push('');
  }
  lines.push('RECOMMENDED NEXT ACTIONS:');
  let n = 1;
  if (hotLeads.length > 0) lines.push(`${n++}. Follow up on ${hotLeads[0].role} at ${hotLeads[0].company} today`);
  if (followUps.length > 0) lines.push(`${n++}. Send follow-up emails for top ${Math.min(followUps.length, 3)} overdue applications`);
  lines.push(`${n++}. Apply to 1–2 new strong-fit roles (patient services, scheduling, behavioral health)`);
  if (interviews.length > 0) lines.push(`${n++}. Prep for scheduled interview${interviews.length > 1 ? 's' : ''}`);

  return {
    recommendation: lines.join('\n'),
    confidence: total > 10 && hotLeads.length > 0 ? 'High' : total > 0 ? 'Medium' : 'Low',
    dataQuality: total > 0 ? 'Strong' : 'Unknown',
    verifiedData: [
      `${total} applications submitted`,
      `${hotLeads.length} hot lead(s) identified`,
      `${interviews.length} interview(s) scheduled`,
      `${rejected.length} rejection(s) received`,
      `${waiting.length} awaiting response`,
    ].join('\n'),
    assumptions:
      'All applications are logged in the tracker\nHot lead status is current\nFollow-up dates are accurate',
    unknowns: [
      total === 0 ? 'No jobs tracked — add applications to Job Search first' : '',
      'Recruiter/HR responses outside the app not captured',
      'Salary expectations and culture fit not tracked',
    ]
      .filter(Boolean)
      .join('\n') || 'None identified',
  };
}

function genAdsStrategist(): GenResult {
  const campaigns = readLS<any[]>('war-room-ads-v1') ?? [];
  const clients = readLS<any[]>('war-room-clients-v1') ?? [];

  if (campaigns.length === 0) {
    return {
      recommendation:
        'No campaigns tracked. Add campaigns in Ads Analytics to get strategic recommendations.',
      confidence: 'Low',
      dataQuality: 'Unknown',
      verifiedData: 'No campaign data loaded',
      assumptions: 'No active campaigns in app',
      unknowns: 'All campaign metrics, objectives, and performance data',
    };
  }

  const lines: string[] = [`CAMPAIGN ANALYSIS (${campaigns.length} campaign${campaigns.length > 1 ? 's' : ''}):`];
  lines.push('');
  campaigns.forEach((c) => {
    lines.push(`── ${c.campaignName ?? c.clientName} ──`);
    lines.push(`Objective: ${c.objective} | Spend: $${(c.spend ?? 0).toFixed(2)}`);
    if (c.leads > 0 || c.costPerResult > 0)
      lines.push(`Results: ${c.leads ?? 0} leads | CPL: $${(c.costPerResult ?? 0).toFixed(2)}`);
    if (c.purchases > 0) lines.push(`Purchases: ${c.purchases}`);
    if (c.objective === 'Leads' && c.costPerResult > 0) {
      if (c.costPerResult <= 4) lines.push(`✓ CPL IN TARGET ($2–$4 range)`);
      else if (c.costPerResult <= 6) lines.push(`⚠ CPL ABOVE TARGET — watch closely`);
      else lines.push(`✗ CPL TOO HIGH — review creative and audience`);
    }
    lines.push(`Status: ${c.recommendation ?? 'Needs assessment'} | Data: ${c.dataQuality ?? 'Unknown'}`);
    lines.push('');
  });

  const activeClients = clients.filter((cl) => cl.status === 'Active');
  if (activeClients.length > 0) {
    lines.push(`ACTIVE CLIENTS: ${activeClients.map((cl) => cl.brand || cl.name).join(', ')}`);
    lines.push('');
  }

  const scaleable = campaigns.filter(
    (c) => c.recommendation === 'Scale' || (c.objective === 'Leads' && c.costPerResult > 0 && c.costPerResult <= 4)
  );
  if (scaleable.length > 0) {
    lines.push(`SCALE CANDIDATES: ${scaleable.map((c) => c.clientName || c.campaignName).join(', ')}`);
    lines.push('+15% budget if CPL holds over next 24hrs. Same destination URL. Compare creatives.');
    lines.push('');
  }
  lines.push('META REMINDER: Objective → Optimization Event → Audience → Creative → Funnel → Result');
  lines.push('Cheap clicks ≠ quality traffic. Engagement ≠ conversion intent.');

  return {
    recommendation: lines.join('\n'),
    confidence: campaigns.some((c) => c.spend > 50 && c.costPerResult > 0) ? 'High' : 'Medium',
    dataQuality: campaigns.some((c) => c.reach > 0 && c.cpm > 0) ? 'Strong' : 'Limited',
    verifiedData: campaigns
      .map(
        (c) =>
          `${c.clientName}: $${(c.spend ?? 0).toFixed(2)} spend | ${c.leads ?? 0} leads | $${(c.costPerResult ?? 0).toFixed(2)} CPL`
      )
      .join('\n'),
    assumptions:
      'Pixel and lead events firing correctly\n7-day click / 1-day view attribution\nCreatives tested against same destination URL',
    unknowns:
      campaigns
        .flatMap((c) => {
          const items: string[] = [];
          if (!c.reach) items.push(`${c.clientName}: reach not logged`);
          if (!c.cpm) items.push(`${c.clientName}: CPM not logged`);
          if (!c.ctr) items.push(`${c.clientName}: CTR not logged`);
          return items;
        })
        .join('\n') || 'All key metrics tracked',
  };
}

function genCreativeDirector(): GenResult {
  const tasks = readLS<any[]>('war-room-v1') ?? [];
  const creative = tasks.filter((t) => t.section === 'creative' && !t.done);
  const stranded = tasks.filter((t) => t.section === 'stranded' && !t.done);
  const done = tasks.filter((t) => (t.section === 'creative' || t.section === 'stranded') && t.done);

  const lines: string[] = [];
  if (creative.length === 0 && stranded.length === 0) {
    lines.push('No active creative tasks tracked. Add tasks in the Dashboard (creative + stranded sections).');
    lines.push('');
  }
  if (creative.length > 0) {
    lines.push(`AE / BLENDER / EXPORT (${creative.length} open):`);
    creative.forEach((t) => lines.push(`- [${(t.priority ?? 'med').toUpperCase().slice(0, 3)}] ${t.text}`));
    lines.push('');
  }
  if (stranded.length > 0) {
    lines.push(`STRANDED BRAND (${stranded.length} open):`);
    stranded.forEach((t) => lines.push(`- [${(t.priority ?? 'med').toUpperCase().slice(0, 3)}] ${t.text}`));
    lines.push('');
  }
  if (done.length > 0) {
    lines.push(`COMPLETED: ${done.length} creative task${done.length > 1 ? 's' : ''} done.`);
    lines.push('');
  }
  lines.push('CREATIVE DIRECTION:');
  lines.push('1. Finish Backrooms AE export before starting any new project.');
  lines.push('2. Stranded: pick ONE — reintro video OR fit post. Commit.');
  lines.push('3. Creative blocks happen AFTER TEAS + job tasks. Not before.');
  lines.push('4. Ref: Adrian Per, Joel Roac, Zresinn. Edit-forward. Not explanatory.');

  return {
    recommendation: lines.join('\n'),
    confidence: creative.length > 0 || stranded.length > 0 ? 'Medium' : 'Low',
    dataQuality: creative.length > 0 || stranded.length > 0 ? 'Limited' : 'Unknown',
    verifiedData: [
      `${creative.length} AE/Blender/export tasks open`,
      `${stranded.length} Stranded brand tasks open`,
      `${done.length} creative tasks completed`,
    ].join('\n'),
    assumptions:
      'Task list reflects actual project state\nNo undocumented renders in progress\nStranded is deprioritized until TEAS + job work is done',
    unknowns:
      'AE/Blender project files not linked in app\nContent performance metrics not tracked\nCollaboration status with other creatives',
  };
}

// ─── Exported helpers ──────────────────────────────────────────────────────────

function genRioOperator(): GenResult {
  const prospects = readLS<Array<{ businessName: string; status: string; priority: string; serviceFit: string; nextFollowUp?: string }>>('war-room-prospects-v1') ?? [];
  const hot = prospects.filter(p => p.priority === 'high' && !['Won', 'Lost', 'Not Fit'].includes(p.status));
  const today = new Date().toISOString().split('T')[0];
  const due = prospects.filter(p => p.nextFollowUp && p.nextFollowUp <= today && !['Won', 'Lost', 'Not Fit'].includes(p.status));
  const lines: string[] = [];
  lines.push(`PROSPECTS: ${prospects.length} total | Hot: ${hot.length} | Follow-ups due: ${due.length}`);
  if (hot.length > 0) lines.push(`Hot: ${hot.slice(0, 4).map(p => `${p.businessName} (${p.serviceFit})`).join(', ')}`);
  if (due.length > 0) lines.push(`Follow-ups due: ${due.slice(0, 4).map(p => `${p.businessName} — ${p.nextFollowUp}`).join(', ')}`);
  return {
    recommendation: lines.join('\n'),
    confidence: prospects.length > 0 ? 'Medium' : 'Low',
    dataQuality: prospects.length > 0 ? 'Limited' : 'Unknown',
    verifiedData: `${prospects.length} prospects tracked`,
    assumptions: 'Prospect data reflects manual entries only',
    unknowns: 'No live lead scoring or external data',
  };
}

const GENERATORS: Record<AgentId, () => GenResult> = {
  'chief-of-staff': genChiefOfStaff,
  'teas-coach': genTEASCoach,
  'job-operator': genJobOperator,
  'ads-strategist': genAdsStrategist,
  'creative-director': genCreativeDirector,
  'rio-operator': genRioOperator,
};

export function generateByID(id: AgentId): GenResult {
  return GENERATORS[id]();
}

const AGENT_IDS: AgentId[] = [
  'chief-of-staff',
  'teas-coach',
  'job-operator',
  'ads-strategist',
  'creative-director',
  'rio-operator',
];

function makeDefaultPanel(id: AgentId): AgentPanel {
  return {
    id,
    fields: {},
    recommendation: 'Click "Update" to generate insights from your War Room data.',
    confidence: 'Low',
    dataQuality: 'Unknown',
    notes: '',
    verifiedData: '',
    assumptions: '',
    unknowns: '',
    actioned: false,
    lastUpdated: new Date().toISOString(),
    promptHistory: [],
  };
}

// ─── Hook ──────────────────────────────────────────────────────────────────────

export function useAgents() {
  const [panels, setPanels] = useState<AgentPanel[]>(() => AGENT_IDS.map(makeDefaultPanel));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored) {
        const raw = JSON.parse(stored) as AgentPanel[];
        const migrated = AGENT_IDS.map((id) => {
          const found = raw.find((p) => p.id === id);
          if (found) return { ...found, promptHistory: found.promptHistory ?? [] };
          return makeDefaultPanel(id);
        });
        setPanels(migrated);
      } else {
        // First time: seed from existing localStorage data
        const seeded = AGENT_IDS.map((id) => {
          const gen = GENERATORS[id]();
          return { ...makeDefaultPanel(id), ...gen };
        });
        setPanels(seeded);
      }
    } catch {
      setPanels(AGENT_IDS.map(makeDefaultPanel));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(panels));
  }, [panels, loaded]);

  const updatePanel = useCallback((id: AgentId, patch: Partial<AgentPanel>) => {
    setPanels((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, lastUpdated: new Date().toISOString() } : p))
    );
  }, []);

  const refreshPanel = useCallback((id: AgentId) => {
    const gen = GENERATORS[id]();
    setPanels((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              recommendation: gen.recommendation,
              confidence: gen.confidence,
              dataQuality: gen.dataQuality,
              verifiedData: gen.verifiedData,
              assumptions: gen.assumptions,
              unknowns: gen.unknowns,
              lastUpdated: new Date().toISOString(),
            }
          : p
      )
    );
  }, []);

  const toggleActioned = useCallback((id: AgentId) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              actioned: !p.actioned,
              actionedAt: !p.actioned ? new Date().toISOString() : undefined,
            }
          : p
      )
    );
  }, []);

  const savePrompt = useCallback((id: AgentId, entry: PromptEntry) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, promptHistory: [entry, ...(p.promptHistory ?? [])].slice(0, 30) }
          : p
      )
    );
  }, []);

  const deletePrompt = useCallback((id: AgentId, promptId: string) => {
    setPanels((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, promptHistory: (p.promptHistory ?? []).filter((e) => e.id !== promptId) }
          : p
      )
    );
  }, []);

  return { panels, loaded, updatePanel, refreshPanel, toggleActioned, savePrompt, deletePrompt };
}
