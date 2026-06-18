// ─── Task types ───────────────────────────────────────────────────────────────
export type Priority = 'high' | 'medium' | 'low';
export type DueDate = 'today' | 'tomorrow' | 'this-week' | 'backlog';
export type Section =
  | 'top3' | 'teas' | 'jobs' | 'clients' | 'ads'
  | 'stranded' | 'creative' | 'blockers' | 'waiting' | 'finished';

export interface Task {
  id: string;
  text: string;
  done: boolean;
  priority: Priority;
  section: Section;
  dueDate: DueDate;
  createdAt: string;
  completedAt?: string;
  // Calendar scheduling — exact date override for calendar display (YYYY-MM-DD)
  scheduledDate?: string;
  // Source metadata — where this task came from
  sourceType?: 'local-search' | 'prospect' | 'outreach' | 'analytics-intake' | 'client' | 'manual';
  sourceId?: string;
  sourceLabel?: string;
  linkedClientId?: string;
  linkedProspectId?: string;
}

// ─── Client / CRM types ───────────────────────────────────────────────────────
export type ClientType = 'E-commerce' | 'SMS / Email' | 'Meta Ads' | 'Creative Assets' | 'Website / Landing Page' | 'Other';
export type Platform = 'Meta' | 'Instagram' | 'TikTok' | 'Google' | 'Shopify' | 'Postscript' | 'Klaviyo' | 'Other';
export type ClientStatus = 'Lead' | 'Active' | 'Waiting on client' | 'Paused' | 'Completed';

export interface ClientNote {
  id: string;
  text: string;
  createdAt: string;
  important: boolean;
}

export interface Client {
  id: string;
  name: string;
  brand: string;
  clientTypes: ClientType[];
  goal: string;
  offer: string;
  platforms: Platform[];
  status: ClientStatus;
  lastRecommendation: string;
  nextAction: string;
  nextCheckIn: string;
  notes: string;
  priority: Priority;
  // CRM analysis fields
  targetCustomer: string;
  funnelStage: string;
  whatIsWorking: string;
  whatIsBroken: string;
  whatIsMissing: string;
  recommendedMove: string;
  clientMessageDraft: string;
  // Activity log
  activityNotes: ClientNote[];
  createdAt: string;
  updatedAt: string;
  // RIO Agency linkage
  linkedProspectId?: string;
  linkedSearchSessionId?: string;
}

// ─── Job Search types ─────────────────────────────────────────────────────────
export type JobStatus = 'Applied' | 'Waiting' | 'Follow-up needed' | 'Interview scheduled' | 'Rejected' | 'Offer';

export interface JobApplication {
  id: string;
  role: string;
  company: string;
  status: JobStatus;
  priority: Priority;
  dateApplied: string;
  nextFollowUp: string;
  notes: string;
  isHotLead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JobManualStats {
  totalApplications: number;
  confirmedInterviews: number;
  hotLeadsOverride: number;
  followUpsPending: number;
}

// ─── Ads / Campaign types ─────────────────────────────────────────────────────
export type MetaObjective = 'Awareness' | 'Traffic' | 'Engagement' | 'Leads' | 'App promotion' | 'Sales';
export type BudgetType = 'ABO' | 'CBO' | 'ACB';
export type ConversionLocation = 'Website' | 'App' | 'Messaging apps' | 'Instant forms' | 'Calls' | 'Website and app' | 'Instagram profile' | 'Facebook page' | 'Other';
export type PlacementType = 'Advantage+ placements' | 'Manual placements';
export type AdFormat = 'Single image' | 'Video' | 'Carousel' | 'Collection' | 'Reel' | 'Story';
export type DataQuality = 'Strong' | 'Limited' | 'Too early' | 'Unknown';
export type AdRecommendation = 'Keep running' | 'Kill' | 'Scale' | 'Duplicate / test' | 'Needs more data';

export interface AdCampaign {
  id: string;
  clientId: string;
  clientName: string;

  // Campaign level
  campaignName: string;
  objective: MetaObjective;
  buyingType: string;
  budgetType: BudgetType;
  dailyBudget: number;
  lifetimeBudget: number;

  // Ad Set level
  conversionLocation: ConversionLocation;
  performanceGoal: string;
  attribution: string;
  audience: string;
  placementType: PlacementType;
  startDate: string;
  endDate: string;

  // Ad level
  creativeName: string;
  adFormat: AdFormat;
  ctaButton: string;
  destinationUrl: string;
  postId: string;
  hook: string;
  offerText: string;

  // Metrics
  spend: number;
  reach: number;
  impressions: number;
  frequency: number;
  cpm: number;
  cpc: number;
  ctr: number;
  linkClicks: number;
  landingPageViews: number;
  leads: number;
  purchases: number;
  costPerResult: number;
  revenue: number;
  engagements: number;
  videoViews: number;
  appInstalls: number;

  // Analysis
  diagnosis: string;
  dataQuality: DataQuality;
  recommendation: AdRecommendation;
  nextCheckIn: string;
  notes: string;

  // External conversion tracking (for off-Meta attribution like Postscript, Klaviyo, etc.)
  externalTrackedConversions?: number;
  externalSourceName?: string;
  trackingCaveat?: string;

  createdAt: string;
  updatedAt: string;
}
