'use client';

import { useState, useEffect, useCallback } from 'react';
import type { AdSet, Creative, MetricUpdate } from './adsCampaignTypes';

const STRUCTURE_KEY = 'war-room-ads-structure-v1';
const UPDATES_KEY = 'war-room-ads-updates-v1';

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

interface AdsStructure {
  adSets: AdSet[];
  creatives: Creative[];
}

function loadStructure(): AdsStructure {
  try {
    const raw = localStorage.getItem(STRUCTURE_KEY);
    if (!raw) return { adSets: [], creatives: [] };
    const parsed = JSON.parse(raw) as Partial<AdsStructure>;
    return {
      adSets: Array.isArray(parsed.adSets) ? parsed.adSets : [],
      creatives: Array.isArray(parsed.creatives) ? parsed.creatives : [],
    };
  } catch {
    return { adSets: [], creatives: [] };
  }
}

function loadUpdates(): MetricUpdate[] {
  try {
    const raw = localStorage.getItem(UPDATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Migration: ensure all existing records have updateMode
    return (parsed as Array<Partial<MetricUpdate> & Record<string, unknown>>).map(u => ({
      ...u,
      updateMode: u.updateMode ?? 'snapshot',
    } as MetricUpdate));
  } catch { return []; }
}

// ── Ad Sets ──────────────────────────────────────────────────────────────────

export function useAdSets(campaignId?: string) {
  const [adSets, setAdSets] = useState<AdSet[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const s = loadStructure();
    setAdSets(s.adSets);
    setLoaded(true);
  }, []);

  const save = useCallback((next: AdSet[]) => {
    setAdSets(next);
    const s = loadStructure();
    s.adSets = next;
    localStorage.setItem(STRUCTURE_KEY, JSON.stringify(s));
  }, []);

  const addAdSet = useCallback((data: Omit<AdSet, 'id' | 'createdAt' | 'updatedAt'>) => {
    const item: AdSet = { ...data, id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const s = loadStructure();
    const next = [item, ...s.adSets];
    save(next);
    return item;
  }, [save]);

  const updateAdSet = useCallback((id: string, data: Partial<Omit<AdSet, 'id' | 'createdAt'>>) => {
    const s = loadStructure();
    const next = s.adSets.map(a => a.id === id ? { ...a, ...data, updatedAt: new Date().toISOString() } : a);
    save(next);
  }, [save]);

  const deleteAdSet = useCallback((id: string) => {
    const s = loadStructure();
    const next = s.adSets.filter(a => a.id !== id);
    save(next);
    // Also remove creatives in that ad set
    const nextCreatives = s.creatives.filter(c => c.adSetId !== id);
    s.creatives = nextCreatives;
    s.adSets = next;
    localStorage.setItem(STRUCTURE_KEY, JSON.stringify(s));
  }, [save]);

  const filtered = campaignId ? adSets.filter(a => a.campaignId === campaignId) : adSets;
  return { adSets: filtered, allAdSets: adSets, loaded, addAdSet, updateAdSet, deleteAdSet };
}

// ── Creatives ────────────────────────────────────────────────────────────────

export function useCreatives(campaignId?: string, adSetId?: string) {
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const s = loadStructure();
    setCreatives(s.creatives);
    setLoaded(true);
  }, []);

  const save = useCallback((next: Creative[]) => {
    setCreatives(next);
    const s = loadStructure();
    s.creatives = next;
    localStorage.setItem(STRUCTURE_KEY, JSON.stringify(s));
  }, []);

  const addCreative = useCallback((data: Omit<Creative, 'id' | 'createdAt' | 'updatedAt'>) => {
    const item: Creative = { ...data, id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const s = loadStructure();
    const next = [item, ...s.creatives];
    save(next);
    return item;
  }, [save]);

  const updateCreative = useCallback((id: string, data: Partial<Omit<Creative, 'id' | 'createdAt'>>) => {
    const s = loadStructure();
    const next = s.creatives.map(c => c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString() } : c);
    save(next);
  }, [save]);

  const deleteCreative = useCallback((id: string) => {
    const s = loadStructure();
    save(s.creatives.filter(c => c.id !== id));
  }, [save]);

  let filtered = creatives;
  if (campaignId) filtered = filtered.filter(c => c.campaignId === campaignId);
  if (adSetId) filtered = filtered.filter(c => c.adSetId === adSetId);

  return { creatives: filtered, allCreatives: creatives, loaded, addCreative, updateCreative, deleteCreative };
}

// ── Metric Updates ───────────────────────────────────────────────────────────

export function useMetricUpdates(campaignId?: string) {
  const [updates, setUpdates] = useState<MetricUpdate[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setUpdates(loadUpdates());
    setLoaded(true);
  }, []);

  const saveAll = useCallback((next: MetricUpdate[]) => {
    setUpdates(next);
    localStorage.setItem(UPDATES_KEY, JSON.stringify(next));
  }, []);

  const addUpdate = useCallback((data: Omit<MetricUpdate, 'id' | 'createdAt'>) => {
    const item: MetricUpdate = { ...data, id: uid(), createdAt: new Date().toISOString() };
    const current = loadUpdates();
    saveAll([item, ...current]);
    return item;
  }, [saveAll]);

  const updateUpdate = useCallback((id: string, data: Partial<Omit<MetricUpdate, 'id' | 'createdAt'>>) => {
    const current = loadUpdates();
    const next = current.map(u => u.id === id ? { ...u, ...data } : u);
    saveAll(next);
  }, [saveAll]);

  const deleteUpdate = useCallback((id: string) => {
    const current = loadUpdates();
    saveAll(current.filter(u => u.id !== id));
  }, [saveAll]);

  const filtered = campaignId ? updates.filter(u => u.campaignId === campaignId) : updates;
  return { updates: filtered, allUpdates: updates, loaded, addUpdate, updateUpdate, deleteUpdate };
}

// ── Stat helpers (for system health / Jarvis) ─────────────────────────────────

export function getAdsStructureStats() {
  const s = loadStructure();
  const updates = loadUpdates();
  const screenshotUploads = updates.filter(u => u.sourceType === 'screenshot').length;
  const pastedUpdates = updates.filter(u => u.sourceType === 'pasted-text' || u.sourceType === 'pasted-csv').length;
  const highConfidence = updates.filter(u => u.confidence === 'high').length;
  const lastUpdate = updates[0]?.createdAt;
  return {
    adSets: s.adSets.length,
    creatives: s.creatives.length,
    updates: updates.length,
    screenshotUploads,
    pastedUpdates,
    highConfidence,
    lastUpdate,
  };
}

// ── Campaign linking helpers ──────────────────────────────────────────────────

export function getLinkedCampaignStats(): { linked: number; unlinked: number } {
  try {
    const raw = localStorage.getItem('war-room-ads-v1');
    if (!raw) return { linked: 0, unlinked: 0 };
    const campaigns = JSON.parse(raw) as Array<{ clientId?: string; clientName?: string }>;
    if (!Array.isArray(campaigns)) return { linked: 0, unlinked: 0 };
    let linked = 0, unlinked = 0;
    for (const c of campaigns) {
      if (c.clientId || c.clientName) linked++; else unlinked++;
    }
    return { linked, unlinked };
  } catch { return { linked: 0, unlinked: 0 }; }
}

// ── Ignored/correction stats ──────────────────────────────────────────────────

export function getIgnoredUpdateStats(): { total: number; ignored: number; corrected: number; lastValidDate: string | null } {
  const updates = loadUpdates();
  const ignored = updates.filter(u => u.ignored).length;
  const corrected = updates.filter(u => u.isManualCorrection).length;
  const valid = updates.filter(u => !u.ignored);
  return { total: updates.length, ignored, corrected, lastValidDate: valid[0]?.createdAt ?? null };
}

// ── Snapshot helpers ─────────────────────────────────────────────────────────
// Excluded (ignored) snapshots never drive current truth.
// For richer derived readouts use lib/adsReadout.ts — the canonical read path.

export function getLatestSnapshot(campaignId: string): MetricUpdate | null {
  const all = loadUpdates().filter(u => u.campaignId === campaignId && !u.ignored);
  return all[0] ?? null;
}

export function getPreviousSnapshot(campaignId: string): MetricUpdate | null {
  const all = loadUpdates().filter(u => u.campaignId === campaignId && !u.ignored);
  return all[1] ?? null;
}

export interface SnapshotChange {
  spendChange?: number;
  leadsChange?: number;
  cplChange?: number;
  clicksChange?: number;
  impressionsChange?: number;
}

export function calculateSnapshotChange(latest: MetricUpdate, previous: MetricUpdate): SnapshotChange {
  const delta = (a?: number, b?: number) =>
    a !== undefined && b !== undefined ? +((a - b).toFixed(2)) : undefined;
  return {
    spendChange: delta(latest.spend, previous.spend),
    leadsChange: latest.leads !== undefined && previous.leads !== undefined
      ? latest.leads - previous.leads : undefined,
    cplChange: delta(latest.cpl, previous.cpl),
    clicksChange: latest.clicks !== undefined && previous.clicks !== undefined
      ? latest.clicks - previous.clicks : undefined,
    impressionsChange: latest.impressions !== undefined && previous.impressions !== undefined
      ? latest.impressions - previous.impressions : undefined,
  };
}
