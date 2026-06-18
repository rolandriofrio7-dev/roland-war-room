// Ads Campaign Intelligence — hierarchy types
// Extends the flat AdCampaign model with: Ad Sets, Creatives, Metric Updates

export type AdSetStatus = 'testing' | 'active' | 'paused' | 'winner' | 'loser' | 'archived';
export type CreativeType = 'video' | 'image' | 'carousel' | 'copy' | 'landing-page' | 'other';
export type CreativeStatus = 'testing' | 'active' | 'paused' | 'winner' | 'loser' | 'archived';
// 'intake-routed' = approved via Analytics Intake routing; 'future-api' = reserved for real Meta API sync
export type UpdateSourceType = 'manual' | 'pasted-text' | 'pasted-csv' | 'screenshot' | 'analytics-intake' | 'intake-routed' | 'future-api';
export type DataConfidence = 'high' | 'medium' | 'low';

export const ADSET_STATUS_LABELS: Record<AdSetStatus, string> = {
  testing: 'Testing',
  active: 'Active',
  paused: 'Paused',
  winner: 'Winner',
  loser: 'Loser',
  archived: 'Archived',
};

export const CREATIVE_TYPE_LABELS: Record<CreativeType, string> = {
  video: 'Video',
  image: 'Image',
  carousel: 'Carousel',
  copy: 'Copy',
  'landing-page': 'Landing Page',
  other: 'Other',
};

export interface AdSet {
  id: string;
  campaignId: string;
  name: string;
  audience?: string;
  placement?: string;
  optimizationEvent?: string;
  status: AdSetStatus;
  targetCpl?: number;
  targetCpc?: number;
  targetCtr?: number;
  notes: string;
  // Budget info (from Meta ad set CSV import)
  budget?: number;
  budgetType?: string;
  attribution?: string;
  // Snapshot metrics (from latest Meta import)
  spend?: number;
  leads?: number;
  cpl?: number;
  clicks?: number;
  impressions?: number;
  reach?: number;
  frequency?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  landingPageViews?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Creative {
  id: string;
  adSetId: string;
  campaignId: string;
  name: string;
  type: CreativeType;
  hook?: string;
  angle?: string;
  postUrl?: string;
  status: CreativeStatus;
  // Metrics
  spend: number;
  impressions: number;
  clicks: number;
  landingPageViews: number;
  leads: number;
  purchases: number;
  revenue: number;
  cpl: number;
  cpc: number;
  cpm: number;
  ctr: number;
  roas: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedCsvRow {
  campaign?: string;
  adSet?: string;
  creative?: string;
  status?: string;
  notes?: string;
  attribution?: string;
  adSetBudgetType?: string;
  spend?: number;
  leads?: number;
  clicks?: number;
  impressions?: number;
  reach?: number;
  frequency?: number;
  landingPageViews?: number;
  cpl?: number;
  cpc?: number;
  ctr?: number;
  cpm?: number;
  purchases?: number;
  revenue?: number;
  roas?: number;
  adSetBudget?: number;
  [key: string]: string | number | undefined;
}

// ── CSV Import types ──────────────────────────────────────────────────────────

export type CsvImportLevel = 'campaign' | 'adset' | 'creative';

export interface AdSetImportRow {
  name: string;
  data: Omit<AdSet, 'id' | 'createdAt' | 'updatedAt' | 'campaignId'>;
}

export interface CreativeImportRow {
  name: string;
  adSetName?: string;
  data: Omit<Creative, 'id' | 'createdAt' | 'updatedAt' | 'campaignId' | 'adSetId'>;
}

export interface MetricUpdate {
  id: string;
  campaignId: string;
  adSetId?: string;
  creativeId?: string;
  createdAt: string;
  sourceType: UpdateSourceType;
  updateMode: 'snapshot' | 'delta';
  reportingWindowLabel?: string; // e.g. "Jun 1–8" or "Last 7 days"
  // cumulative totals for snapshot mode; period totals for delta mode
  spend?: number;
  leads?: number;
  cpl?: number;
  clicks?: number;
  impressions?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  purchases?: number;
  revenue?: number;
  roas?: number;
  landingPageViews?: number;
  /** Postscript/SMS signups — kept separate from Meta leads (attribution separation). */
  postscriptSignups?: number;
  rawText?: string;
  fileName?: string;
  parsedRows?: ParsedCsvRow[];
  confidence: DataConfidence;
  diagnosisSummary: string;
  warnings: string[];
  nextActions: string[];
  // Correction / exclusion fields
  ignored?: boolean;
  correctionNote?: string;
  isManualCorrection?: boolean;
  correctedAt?: string;
}

export type KpiStatus = 'green' | 'yellow' | 'red' | 'gray';

export interface KpiScore {
  status: KpiStatus;
  label: string;
  reason: string;
}
