'use client';

import { useState, useEffect, useCallback } from 'react';
import type { AdCampaign, AdRecommendation, DataQuality } from './types';

const KEY = 'war-room-ads-v1';

const now = new Date().toISOString();

export const defaultCampaigns: AdCampaign[] = [
  {
    id: 'campaign-acme-1',
    clientId: 'client-acme',
    clientName: 'Acme',

    // Campaign level
    campaignName: 'Acme SMS Signup — June 2026',
    objective: 'Leads',
    buyingType: 'Auction',
    budgetType: 'ABO',
    dailyBudget: 0,
    lifetimeBudget: 0,

    // Ad Set level
    conversionLocation: 'Website',
    performanceGoal: 'Leads',
    attribution: '7-day click, 1-day view',
    audience: 'Broad / interest-based streetwear audience',
    placementType: 'Advantage+ placements',
    startDate: '2026-06-05',
    endDate: '',

    // Ad level
    creativeName: '',
    adFormat: 'Single image',
    ctaButton: 'Sign Up',
    destinationUrl: '',
    postId: '',
    hook: 'SMS-first offer: get 10% off your order',
    offerText: '10% off first order via SMS signup',

    // Metrics
    spend: 76,
    reach: 0,
    impressions: 0,
    frequency: 0,
    cpm: 0,
    cpc: 0,
    ctr: 0,
    linkClicks: 0,
    landingPageViews: 0,
    leads: 23,
    purchases: 0,
    costPerResult: 3.30,
    revenue: 0,
    engagements: 0,
    videoViews: 0,
    appInstalls: 0,

    // Analysis
    diagnosis: 'Previous Engagement objective was generating clicks ($0.15 CPC) but only 2 signups from 85 clicks. Switched to Leads objective. Fixed site, popup, embed form, lead event, automations. CPL now $3.30 — in $2–4 target range.',
    dataQuality: 'Limited',
    recommendation: 'Scale',
    nextCheckIn: '2026-06-09',
    notes: 'Scale 15% if CPL holds $2–4 after 24hr window. Cut creatives above $4. Same destination URL for clean creative comparison.',
    createdAt: now,
    updatedAt: now,
  },
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULTS: Partial<AdCampaign> = {
  buyingType: 'Auction', budgetType: 'ABO', dailyBudget: 0, lifetimeBudget: 0,
  conversionLocation: 'Website', performanceGoal: '', attribution: '7-day click, 1-day view',
  audience: '', placementType: 'Advantage+ placements', startDate: '', endDate: '',
  creativeName: '', adFormat: 'Single image', ctaButton: '', destinationUrl: '', postId: '', hook: '', offerText: '',
  spend: 0, reach: 0, impressions: 0, frequency: 0, cpm: 0, cpc: 0, ctr: 0,
  linkClicks: 0, landingPageViews: 0, leads: 0, purchases: 0, costPerResult: 0,
  revenue: 0, engagements: 0, videoViews: 0, appInstalls: 0,
  dataQuality: 'Unknown', recommendation: 'Needs more data', nextCheckIn: '', notes: '',
};

function migrate(c: Partial<AdCampaign> & { id: string }): AdCampaign {
  // Map old generic 'objective' string to MetaObjective if needed
  const objectiveMap: Record<string, AdCampaign['objective']> = {
    'Traffic / Lead Generation': 'Leads',
    'Traffic': 'Traffic',
    'Engagement': 'Engagement',
    'Awareness': 'Awareness',
    'Sales': 'Sales',
  };
  const rawObj = c.objective as string;
  const objective = (objectiveMap[rawObj] ?? rawObj) as AdCampaign['objective'];
  return { ...DEFAULTS, ...c, objective } as AdCampaign;
}

export function useAds() {
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      const raw = stored ? JSON.parse(stored) : defaultCampaigns;
      setCampaigns(Array.isArray(raw) ? raw.map(migrate) : defaultCampaigns);
    } catch {
      setCampaigns(defaultCampaigns);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(campaigns));
  }, [campaigns, loaded]);

  const addCampaign = useCallback((data: Omit<AdCampaign, 'id' | 'createdAt' | 'updatedAt'>) => {
    const c: AdCampaign = { ...data, id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setCampaigns((prev) => [c, ...prev]);
    return c;
  }, []);

  const updateCampaign = useCallback((id: string, data: Partial<Omit<AdCampaign, 'id' | 'createdAt'>>) => {
    setCampaigns((prev) => prev.map((c) => c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString() } : c));
  }, []);

  const deleteCampaign = useCallback((id: string) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const setRecommendation = useCallback((id: string, recommendation: AdRecommendation) => {
    setCampaigns((prev) => prev.map((c) => c.id === id ? { ...c, recommendation, updatedAt: new Date().toISOString() } : c));
  }, []);

  const setDataQuality = useCallback((id: string, dataQuality: DataQuality) => {
    setCampaigns((prev) => prev.map((c) => c.id === id ? { ...c, dataQuality, updatedAt: new Date().toISOString() } : c));
  }, []);

  const reset = useCallback(() => setCampaigns(defaultCampaigns), []);

  return { campaigns, loaded, addCampaign, updateCampaign, deleteCampaign, setRecommendation, setDataQuality, reset };
}
