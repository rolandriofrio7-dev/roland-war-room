export type VoiceStatus = 'idle' | 'listening' | 'processing' | 'responding' | 'error';

export type CommandType =
  // Day workflow
  | 'start-day'
  | 'end-day'
  | 'generate-briefing'
  | 'add-top3-to-board'
  | 'open-today-log'
  | 'reopen-today'
  // Reading
  | 'read-briefing'
  | 'read-top3'
  | 'read-blockers'
  | 'show-tasks'
  | 'show-unfinished'
  | 'show-tomorrow-top3'
  // Tasks
  | 'add-task'
  | 'mark-complete'
  | 'move-unfinished-tomorrow'
  // Logs
  | 'add-note'
  | 'mark-today-important'
  // Agents
  | 'what-next'
  | 'ask-agent'
  | 'reformat-last'
  // Response controls
  | 'replay-voice'
  | 'stop-speaking'
  | 'copy-last'
  | 'save-to-responses'
  | 'regenerate-last'
  | 'continue-last'
  | 'what-was-last'
  | 'open-last-response'
  | 'show-failed-commands'
  // Memory loop
  | 'what-agent-last'
  | 'show-ai-action-items'
  | 'show-ignored'
  | 'show-pushed'
  | 'show-decided'
  // RIO Agency
  | 'open-rio-agency'
  | 'add-prospect'
  | 'what-prospects-to-contact'
  | 'follow-ups-due'
  | 'show-hot-prospects'
  | 'show-outreach-ready'
  | 'show-local-opportunities'
  | 'build-search-brief'
  | 'open-local-search'
  | 'show-latest-search'
  | 'show-search-high-quality'
  | 'what-leads-to-contact-today'
  | 'summarize-agency-pipeline'
  | 'show-prospects-no-followup'
  | 'show-clients-from-rio'
  | 'what-rio-tasks-blocking'
  // RIO Lead Intake
  | 'show-recent-intakes'
  | 'summarize-lead-intakes'
  | 'what-intake-leads-to-contact'
  // RIO Priority Engine
  | 'rank-rio-leads'
  | 'what-rio-leads-to-contact-first'
  | 'show-hot-rio-leads'
  | 'show-warm-rio-leads'
  | 'show-leads-no-next-action'
  | 'closest-to-money'
  | 'what-outreach-today'
  | 'rio-followups-overdue'
  // Knowledge Base
  | 'show-meta-ads-playbook'
  | 'show-rio-agency-playbook'
  | 'show-knowledge-needs-review'
  | 'show-outdated-knowledge'
  | 'show-high-confidence-rules'
  | 'show-knowledge-by-topic'
  | 'what-lead-scoring-rules'
  | 'open-knowledge-base'
  // Analytics Intake
  | 'open-analytics-intake'
  | 'what-changed-ad-check'
  | 'what-ad-tasks'
  | 'generate-client-update'
  | 'what-should-i-tell-client'
  | 'campaigns-need-review'
  // Ads Campaign Intelligence
  | 'show-acme-performance'
  | 'diagnose-acme'
  | 'compare-creatives'
  | 'compare-ad-sets'
  | 'what-ads-to-scale'
  | 'what-ads-to-cut'
  | 'what-campaigns-need-attention'
  | 'summarize-campaign-performance'
  | 'show-update-history'
  | 'show-recent-ad-updates'
  // Knowledge Health
  | 'audit-knowledge-base'
  | 'show-weak-knowledge'
  | 'show-knowledge-duplicates'
  | 'what-knowledge-to-verify'
  | 'strongest-knowledge-rules'
  // Expert Reasoning
  | 'expert-check-knowledge-base'
  | 'show-needs-conditions-knowledge'
  | 'show-too-absolute-knowledge'
  | 'what-knowledge-unsafe-jarvis'
  | 'what-knowledge-needs-verification'
  | 'improve-meta-ads-knowledge'
  | 'audit-reasoning-quality'
  // Knowledge extraction
  | 'extract-knowledge'
  | 'extract-tasks-knowledge'
  | 'open-ai-responses'
  // Calendar
  | 'open-calendar'
  | 'what-is-due-today'
  | 'what-is-overdue'
  | 'what-is-on-calendar-tomorrow'
  | 'show-this-week-calendar'
  | 'summarize-today'
  // Show all (expand last response)
  | 'show-all'
  // Navigation
  | 'navigate'
  // Brain Index
  | 'audit-brain'
  | 'brain-attention'
  | 'brain-active-blockers'
  | 'brain-stale-systems'
  | 'brain-client-priorities'
  | 'brain-campaign-priorities'
  | 'brain-personal-priorities'
  | 'brain-safe-for-jarvis'
  // Assistant Commander
  | 'commander-mode'
  | 'give-next-move'
  | 'decide-next-move'
  | 'command-briefing'
  | 'what-should-first'
  | 'plan-next-2-hours'
  | 'plan-today-from-state'
  // Brain Learning Loop (Phase 3.12E)
  | 'run-brain-scan'
  | 'show-learning-loop'
  | 'what-brain-learned'
  | 'what-learn-next'
  | 'what-is-missing-from-brain'
  // Brain Update
  | 'brain-update'
  | 'show-brain-update-proposals'
  | 'apply-brain-updates'
  | 'correct-brain-update'
  | 'reopen-brain-update'
  | 'extract-brain-context'
  // Guided Brain Update (Phase 3.12G)
  | 'guide-brain-update'
  | 'what-brain-question'
  | 'extract-guided-answer'
  // Phone / PWA
  | 'pwa-status'
  | 'phone-mode'
  | 'install-app'
  | 'how-to-use-on-phone'
  // Wake word only
  | 'wake-ready'
  // Meta
  | 'confirm-destructive'
  | 'help'
  | 'unknown'
  | 'batch';

export interface VoiceSettings {
  voiceEnabled: boolean;
  autoRead: boolean;
  jarvisMode: boolean;
}

export interface VoiceAudit {
  changedData?: boolean;
  requiredConfirmation?: boolean;
  usedApi?: boolean;
}

export interface VoiceEntry {
  id: string;
  utterance: string;
  commandType: CommandType;
  response: string;
  timestamp: string;
  success: boolean;
  // Audit fields
  changedData?: boolean;
  requiredConfirmation?: boolean;
  usedApi?: boolean;
  // Voice style tracking
  responseStyle?: import('./agentVoice').ResponseStyle;
  responseMode?: import('./agentVoice').ResponseMode;
  // Full response fields (Phase 3.6B)
  screenResponse?: string;
  spokenResponse?: string;
  agentId?: string;
  agentName?: string;
  usedContext?: boolean;
  isRegenerated?: boolean;
  continuedFrom?: string;
}

export interface ParsedCommand {
  type: CommandType;
  raw: string;
  agentId?: string;
  question?: string;
  taskText?: string;
  navPath?: string;
  noteText?: string;
  destructiveAction?: string;
  reformatTarget?: import('./agentVoice').ReformatTarget;
  // Intent router fields (Phase 3.11.6K-PREP-C)
  detectedEntities?: string[];
  routerReason?: string;
  wakeStripped?: boolean;
}
