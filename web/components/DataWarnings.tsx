'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface Warning {
  id: string;
  text: string;
  href: string;
  linkLabel: string;
}

function readLS<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export default function DataWarnings() {
  const [warnings, setWarnings] = useState<Warning[]>([]);

  useEffect(() => {
    const found: Warning[] = [];

    // TEAS: no assessment logged
    const teas: any = readLS<any>('war-room-teas-v1');
    const lessons: any[] = teas?.lessons ?? [];
    const assessments: any[] = teas?.assessments ?? [];
    if (lessons.length === 0) {
      found.push({ id: 'teas-empty', text: 'TEAS: no lessons logged', href: '/teas', linkLabel: 'Add lessons' });
    }
    if (assessments.length === 0) {
      found.push({ id: 'teas-assessment', text: 'TEAS: no assessment score recorded', href: '/teas', linkLabel: 'Log score' });
    }

    // Jobs: no hot leads
    const jobs: any[] = readLS<any[]>('war-room-jobs-v1') ?? [];
    if (jobs.length === 0) {
      found.push({ id: 'jobs-empty', text: 'Job tracker is empty', href: '/jobs', linkLabel: 'Add jobs' });
    }

    // Ads: no campaigns
    const ads: any[] = readLS<any[]>('war-room-ads-v1') ?? [];
    const activeCampaigns = ads.filter((c) => c.isActive !== false);
    if (ads.length > 0 && activeCampaigns.length === 0) {
      found.push({ id: 'ads-inactive', text: 'Ads: no active campaigns', href: '/ads', linkLabel: 'Review' });
    }
    if (ads.length > 0) {
      const noData = activeCampaigns.filter((c) => !c.spend || c.spend === 0);
      if (noData.length > 0) {
        found.push({ id: 'ads-nodata', text: `Ads: ${noData.length} campaign${noData.length > 1 ? 's' : ''} with no spend data`, href: '/ads', linkLabel: 'Update data' });
      }
    }

    // NursingCAS deadline check (always warn)
    const clients: any[] = readLS<any[]>('war-room-clients-v1') ?? [];
    const nursingCAS = clients.find((c: any) =>
      (c.brand ?? c.name ?? '').toLowerCase().includes('nursing')
    );
    if (!nursingCAS) {
      found.push({ id: 'nursingcas', text: 'NursingCAS deadline unknown — verify this week', href: '/clients', linkLabel: 'Check' });
    }

    setWarnings(found);
  }, []);

  if (warnings.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {warnings.map((w) => (
        <div
          key={w.id}
          className="flex items-center gap-2 border border-yellow-900/30 bg-yellow-500/5 rounded-lg px-3 py-1.5"
        >
          <span className="text-yellow-600 text-[10px]">⚠</span>
          <span className="text-[11px] text-yellow-700">{w.text}</span>
          <Link
            href={w.href}
            className="text-[10px] text-yellow-500 hover:text-yellow-300 transition-colors underline underline-offset-2"
          >
            {w.linkLabel}
          </Link>
        </div>
      ))}
    </div>
  );
}
