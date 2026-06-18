export const warRoomData = {
  date: 'June 8, 2026',
  lastUpdated: '3:00 AM — June 8, 2026',

  scoreboard: [
    { lane: 'ATI TEAS', status: '18/30 Science done. English + assessment pending.', momentum: 'active' as const },
    { lane: 'Nursing Applications', status: 'NursingCAS deadlines unconfirmed. Silent risk.', momentum: 'stalled' as const },
    { lane: 'Healthcare Jobs', status: '28 apps out. Sample Clinic is hot lead. No interview yet.', momentum: 'waiting' as const },
    { lane: 'Acme Ads', status: '23 SMS signups / $76. CPL ~$3.30. Campaign running.', momentum: 'active' as const },
    { lane: 'Stranded Brand', status: 'Paused. No post live. Concept in planning loop.', momentum: 'paused' as const },
    { lane: 'Creative / Blender', status: 'Backrooms render done. AE import unconfirmed. Not exported.', momentum: 'paused' as const },
  ],

  nonNegotiables: [
    'Complete English ATI module + run post-assessment',
    'Check email/Indeed — send Sample Clinic follow-up if not done',
    'Acme 24hr check — scale 15% if CPL $2-4, cut dead ads',
  ],

  timeBlocks: [
    { block: 'Morning', time: 'On wake-up', task: 'Email + Indeed check. Sample Clinic follow-up if needed. 10 min max.' },
    { block: 'Block 1', time: 'First working hour', task: 'English ATI module → post-assessment → log weak areas.' },
    { block: 'Block 2', time: 'After TEAS', task: 'Acme numbers check. Message Alex with one-line update.' },
    { block: 'Block 3', time: 'Only if 1-2 done', task: 'Optional: Stranded or Backrooms. Finish something. No new concepts.' },
    { block: 'Night', time: 'Before sleep', task: "Write tomorrow's top 3. Back up exports." },
  ],

  blockers: [
    { item: '4 Science modules need revisit', lane: 'ATI TEAS', action: 'Schedule revisit block this week' },
    { item: 'Sample Clinic follow-up not sent yet', lane: 'Job Search', action: 'Write and send today — warmest lead' },
    { item: 'NursingCAS deadlines unknown', lane: 'Nursing Apps', action: 'Confirm this week — silent risk' },
    { item: 'AE import step not confirmed', lane: 'Backrooms/Blender', action: 'Confirm PNG sequence or video format' },
  ],

  doNotTouch: [
    'Backrooms / Blender workflow (unless all 3 non-negotiables done)',
    'Stranded reintroduction video planning',
    'NursingCAS full application deep dive',
    'New AE or Blender learning outside active projects',
    'Any new projects, tools, or systems',
  ],

  teas: {
    scienceCompleted: 18,
    scienceTotal: 30,
    scienceNeedReview: 4,
    totalModulesCompleted: 65,
    pretest: {
      science: 63.6,
      english: 60.6,
      math: 82.0,
      reading: 82.0,
    },
    workflow: 'ATI tutorial → matching study guide → assessment',
    status: 'active' as const,
    pendingTasks: [
      { task: 'Complete English ATI module', done: false, priority: 'today' },
      { task: 'Run English post-assessment', done: false, priority: 'today' },
      { task: 'Log weak areas from English assessment', done: false, priority: 'today' },
      { task: 'Revisit 4 skipped Science modules', done: false, priority: 'this-week' },
      { task: 'Run full Science assessment after revisit', done: false, priority: 'this-week' },
    ],
    targetPrograms: [
      'Target Nursing Program A',
      'Target Nursing Program B',
    ],
  },

  jobs: {
    totalApplications: 28,
    confirmedInterviews: 0,
    hotLeads: 1,
    applications: [
      { role: 'Patient Service Coordinator', company: 'Sample Health Clinic', status: 'hot' as const, note: 'Messaged for updated resume — follow-up needed TODAY' },
      { role: 'Front Office Medical Receptionist', company: '—', status: 'pending' as const, note: '' },
      { role: 'Patient Financial Advocacy Coordinator', company: '—', status: 'pending' as const, note: '' },
      { role: 'Behavioral Health Liaison', company: '—', status: 'pending' as const, note: '' },
      { role: 'Bilingual Clinical Scheduling Assistant', company: '—', status: 'pending' as const, note: '' },
      { role: 'Eligibility Specialist Bilingual', company: '—', status: 'pending' as const, note: '' },
      { role: 'Medical Receptionist Full-Time Bilingual', company: '—', status: 'pending' as const, note: '' },
      { role: 'Bilingual Patient Support Representative', company: '—', status: 'pending' as const, note: '' },
      { role: 'Patient Verification Specialist', company: '—', status: 'pending' as const, note: '' },
      { role: 'Scheduling Coordinator', company: '—', status: 'pending' as const, note: '' },
      { role: 'Prior Auth / Insurance Verification', company: 'Lymphedema Therapy Specialists', status: 'stretch' as const, note: 'Applied but lower fit match' },
    ],
    bestFitRoles: ['Patient Services', 'Scheduling Coordinator', 'Medical Receptionist', 'Behavioral Health Liaison', 'Community Health'],
    dailyTask: 'Check Indeed/email. Respond to messages. Apply to 1-3 quality roles if inbox clear.',
  },

  clients: [
    {
      id: 'acme',
      name: 'Alex',
      brand: 'Acme',
      status: 'active' as const,
      goal: 'Grow SMS subscriber list via Postscript. Convert subscribers to buyers.',
      campaign: {
        platform: 'Meta Ads',
        objective: 'Traffic / Lead (switched from Engagement)',
        offer: '10% off via Postscript SMS signup popup',
        popupTrigger: '3 seconds on site',
        creativeStrategy: '2-3 creatives, same destination link, let winners emerge',
        liveSince: 'June 5, 2026 at 6am',
      },
      metrics: {
        smsSignups: 23,
        totalSpend: 76,
        cpl: 3.3,
        cplTarget: '2–4',
        cplStatus: 'in-range' as const,
      },
      previousCampaign: {
        objective: 'Engagement',
        clicks: 85,
        cpc: 0.15,
        signups: 2,
        diagnosis: 'Engagement objective finds people who click, not sign up. Wrong objective for SMS growth.',
      },
      fixesApplied: [
        'Switched campaign objective to Traffic/Lead',
        'Fixed site',
        'Corrected lead event firing',
        'Fixed popup',
        'Fixed embed form',
        'Set up automations',
      ],
      lastRecommendation: 'Scale 15% every 24hrs if CPL stays $2-4. Pause any creative above $4. Keep same destination URL so creatives compete cleanly.',
      nextCheckin: 'Pull 24hr metrics. Compare CPL to target range. Scale or cut.',
      actionsNeeded: [
        'Pull Acme metrics at 24hr mark',
        'If CPL $2–4: scale budget by 15%',
        'If CPL >$4: identify lagging creative, pause it',
        'Send Alex one-line update on status',
      ],
    },
  ],

  stranded: {
    status: 'paused' as const,
    concept: 'Reintroduction video / brand re-entry post',
    assets: [
      { item: 'Hoodie', ready: true },
      { item: 'Sweats', ready: true },
      { item: 'Sample photos organized', ready: false },
      { item: 'Sample videos organized', ready: false },
      { item: 'Logo assets organized', ready: false },
    ],
    contentIdeas: [
      'Reintroduction video (full)',
      'Simplified fit montage with hoodie and sweats',
      'Single clean product post',
    ],
    decision: 'Choose ONE: reintro video OR simple fit post. Commit. Do not replan.',
    blockers: [
      'Concept keeps getting replanned instead of executed',
      'No post has gone live from this planning cycle',
    ],
    networking: 'Light artist/brand outreach only. Do not let this eat TEAS time.',
  },

  creative: {
    aeProjects: [
      {
        name: 'Backrooms Clip',
        status: 'in-progress' as const,
        blocker: 'AE import not confirmed — gating all downstream steps',
        steps: [
          { task: 'Confirm rendered PNG sequence or video import in AE', done: false },
          { task: 'Add 3D tracked text or subtle environment text', done: false },
          { task: 'Add VHS / grain / chromatic aberration', done: false },
          { task: 'Export 5-10 second clip', done: false },
          { task: 'Post or save as portfolio proof', done: false },
        ],
      },
    ],
    blenderProjects: [
      {
        name: 'Backrooms Environment',
        status: 'render-complete' as const,
        notes: 'Render done. Need to confirm export format for AE handoff.',
      },
    ],
    rule: 'AE/Blender learning through active projects only — no standalone tutorial sessions.',
  },
};

export type Momentum = 'active' | 'waiting' | 'stalled' | 'paused';
export type JobStatus = 'hot' | 'pending' | 'stretch';
export type ClientStatus = 'active' | 'paused';
export type CplStatus = 'in-range' | 'high' | 'low';
