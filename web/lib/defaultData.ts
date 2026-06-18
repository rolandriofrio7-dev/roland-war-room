import type { Task } from './types';

const now = new Date().toISOString();

export const defaultTasks: Task[] = [
  // Top 3
  { id: 'top3-1', text: 'Complete English ATI module + run post-assessment', done: false, priority: 'high', section: 'top3', dueDate: 'today', createdAt: now },
  { id: 'top3-2', text: 'Check email/Indeed — send Sample Clinic follow-up', done: false, priority: 'high', section: 'top3', dueDate: 'today', createdAt: now },
  { id: 'top3-3', text: 'Acme 24hr check — scale 15% if CPL $2-4, cut dead ads', done: false, priority: 'high', section: 'top3', dueDate: 'today', createdAt: now },

  // TEAS
  { id: 'teas-1', text: 'Complete English ATI module', done: false, priority: 'high', section: 'teas', dueDate: 'today', createdAt: now },
  { id: 'teas-2', text: 'Run English post-assessment + log weak areas', done: false, priority: 'high', section: 'teas', dueDate: 'today', createdAt: now },
  { id: 'teas-3', text: 'Revisit 4 skipped Science modules', done: false, priority: 'medium', section: 'teas', dueDate: 'this-week', createdAt: now },
  { id: 'teas-4', text: 'Run full Science assessment after revisit', done: false, priority: 'medium', section: 'teas', dueDate: 'this-week', createdAt: now },
  { id: 'teas-5', text: 'Confirm NursingCAS requirements and deadlines', done: false, priority: 'high', section: 'teas', dueDate: 'this-week', createdAt: now },

  // Jobs
  { id: 'jobs-1', text: 'Send Sample Clinic Fertility follow-up email with updated resume', done: false, priority: 'high', section: 'jobs', dueDate: 'today', createdAt: now },
  { id: 'jobs-2', text: 'Check Indeed + email for new responses', done: false, priority: 'high', section: 'jobs', dueDate: 'today', createdAt: now },
  { id: 'jobs-3', text: 'Apply to 1-2 more strong-fit roles (Patient Services / Scheduling)', done: false, priority: 'medium', section: 'jobs', dueDate: 'today', createdAt: now },
  { id: 'jobs-4', text: 'Track all 28 applications in spreadsheet with status', done: false, priority: 'low', section: 'jobs', dueDate: 'this-week', createdAt: now },

  // Clients
  { id: 'clients-1', text: 'Pull Acme metrics at 24hr mark', done: false, priority: 'high', section: 'clients', dueDate: 'today', createdAt: now },
  { id: 'clients-2', text: 'If CPL $2-4: scale budget by 15%', done: false, priority: 'high', section: 'clients', dueDate: 'today', createdAt: now },
  { id: 'clients-3', text: 'If CPL >$4: identify lagging creative and pause it', done: false, priority: 'medium', section: 'clients', dueDate: 'today', createdAt: now },
  { id: 'clients-4', text: 'Send Alex one-line campaign status update', done: false, priority: 'medium', section: 'clients', dueDate: 'today', createdAt: now },

  // Ads
  { id: 'ads-1', text: 'Check Acme CPL vs $2-4 target range', done: false, priority: 'high', section: 'ads', dueDate: 'today', createdAt: now },
  { id: 'ads-2', text: 'Confirm Traffic/Lead objective is live (not Engagement)', done: false, priority: 'medium', section: 'ads', dueDate: 'today', createdAt: now },
  { id: 'ads-3', text: 'Compare CPL by creative — cut underperformer', done: false, priority: 'medium', section: 'ads', dueDate: 'today', createdAt: now },
  { id: 'ads-4', text: '48hr review after scale decision', done: false, priority: 'low', section: 'ads', dueDate: 'this-week', createdAt: now },

  // Stranded
  { id: 'stranded-1', text: 'Choose: reintro video OR simple fit post — commit to one', done: false, priority: 'medium', section: 'stranded', dueDate: 'this-week', createdAt: now },
  { id: 'stranded-2', text: 'Organize sample photos/videos into one folder', done: false, priority: 'low', section: 'stranded', dueDate: 'this-week', createdAt: now },
  { id: 'stranded-3', text: 'Organize logo assets', done: false, priority: 'low', section: 'stranded', dueDate: 'this-week', createdAt: now },

  // Creative
  { id: 'creative-1', text: 'Confirm Backrooms PNG sequence or video import in AE', done: false, priority: 'high', section: 'creative', dueDate: 'this-week', createdAt: now },
  { id: 'creative-2', text: 'Add 3D tracked text or subtle environment text', done: false, priority: 'medium', section: 'creative', dueDate: 'this-week', createdAt: now },
  { id: 'creative-3', text: 'Add VHS / grain / chromatic aberration', done: false, priority: 'medium', section: 'creative', dueDate: 'this-week', createdAt: now },
  { id: 'creative-4', text: 'Export 5-10 second Backrooms clip', done: false, priority: 'medium', section: 'creative', dueDate: 'this-week', createdAt: now },
  { id: 'creative-5', text: 'Post or save as portfolio proof', done: false, priority: 'low', section: 'creative', dueDate: 'this-week', createdAt: now },

  // Blockers
  { id: 'blocker-1', text: '4 Science modules need revisit — schedule block this week', done: false, priority: 'high', section: 'blockers', dueDate: 'today', createdAt: now },
  { id: 'blocker-2', text: 'Sample Clinic follow-up not sent — warmest lead at risk', done: false, priority: 'high', section: 'blockers', dueDate: 'today', createdAt: now },
  { id: 'blocker-3', text: 'NursingCAS deadlines unknown — silent risk', done: false, priority: 'high', section: 'blockers', dueDate: 'today', createdAt: now },
  { id: 'blocker-4', text: 'AE import not confirmed — gating Backrooms export', done: false, priority: 'medium', section: 'blockers', dueDate: 'today', createdAt: now },

  // Waiting on
  { id: 'waiting-1', text: 'Sample Clinic — response after follow-up email', done: false, priority: 'high', section: 'waiting', dueDate: 'today', createdAt: now },
  { id: 'waiting-2', text: 'Indeed/employer responses (28 apps out)', done: false, priority: 'medium', section: 'waiting', dueDate: 'today', createdAt: now },
  { id: 'waiting-3', text: 'Acme 24hr data window (live since June 5)', done: false, priority: 'high', section: 'waiting', dueDate: 'today', createdAt: now },

  // Finished
  { id: 'done-1', text: 'Submitted 28 healthcare job applications', done: true, priority: 'high', section: 'finished', dueDate: 'today', createdAt: now, completedAt: now },
  { id: 'done-2', text: 'Fixed Acme site (lead event, popup, embed form, automations)', done: true, priority: 'high', section: 'finished', dueDate: 'today', createdAt: now, completedAt: now },
  { id: 'done-3', text: 'Diagnosed Engagement vs Traffic objective mismatch', done: true, priority: 'medium', section: 'finished', dueDate: 'today', createdAt: now, completedAt: now },
  { id: 'done-4', text: 'Switched Acme to Traffic/Lead objective', done: true, priority: 'medium', section: 'finished', dueDate: 'today', createdAt: now, completedAt: now },
  { id: 'done-5', text: 'Completed 18/30 Science ATI modules (65 total)', done: true, priority: 'high', section: 'finished', dueDate: 'today', createdAt: now, completedAt: now },
];
