// Analytics Intake — type definitions

export type IntakePlatform = 'meta' | 'instagram' | 'tiktok' | 'google' | 'shopify' | 'postscript' | 'klaviyo' | 'manual';

export const PLATFORM_LABELS: Record<IntakePlatform, string> = {
  meta: 'Meta Ads',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  google: 'Google Ads',
  shopify: 'Shopify',
  postscript: 'Postscript',
  klaviyo: 'Klaviyo',
  manual: 'Manual Notes',
};

export interface ParsedMetrics {
  campaignName?: string;
  adSetName?: string;
  adName?: string;
  objective?: string;
  optimizationEvent?: string;
  destination?: string;
  spend?: number;
  budget?: number;
  dailyBudget?: number;
  impressions?: number;
  reach?: number;
  frequency?: number;
  cpm?: number;
  cpc?: number;
  ctr?: number;
  linkClicks?: number;
  landingPageViews?: number;
  leads?: number;
  smsSignups?: number;
  purchases?: number;
  revenue?: number;
  cpl?: number;
  cpa?: number;
  roas?: number;
  targetCpl?: number;
  targetCplMax?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  follows?: number;
  profileVisits?: number;
  websiteTaps?: number;
  rawNotes?: string;
  missingFields?: string[];
}

export type DiagnosisVerdict =
  | 'scale'
  | 'scale-cautiously'
  | 'hold'
  | 'cut'
  | 'creative-fatigue'
  | 'wrong-objective'
  | 'weak-hook'
  | 'low-intent-traffic'
  | 'landing-page-friction'
  | 'sms-signup-friction'
  | 'social-proof-strong'
  | 'insufficient-data'
  | 'tracking-issue'
  | 'budget-too-low'
  | 'needs-24h-check';

export type DiagnosisPriority = 'scale' | 'hold' | 'cut' | 'monitor';

export interface Diagnosis {
  verdict: DiagnosisVerdict;
  label: string;
  reasoning: string;
  priority: DiagnosisPriority;
  confidence: 'high' | 'medium' | 'low';
}

export interface SuggestedTask {
  id: string;
  text: string;
  section: 'ads' | 'clients' | 'creative';
  selected: boolean;
}

export interface IntakeSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  platform: IntakePlatform;
  clientName?: string;
  clientId?: string;
  rawText: string;
  parsedMetrics: ParsedMetrics;
  diagnoses: Diagnosis[];
  suggestedTasks: SuggestedTask[];
  clientUpdate?: string;
  linkedCampaignId?: string;
  linkedProspectId?: string;
  linkedOpportunityId?: string;
  status: 'new' | 'reviewed' | 'archived';
}
