// Analytics Intake — paste/text parser
// Extracts structured metrics from freeform pasted data: Meta Ads exports, IG insights,
// manual notes, CSV rows, screenshot text, etc.

import type { ParsedMetrics } from './analyticsTypes';

function extractNum(text: string, patterns: RegExp[]): number | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      for (let i = 1; i < m.length; i++) {
        if (m[i] !== undefined && m[i] !== null) {
          const cleaned = m[i].replace(/[$,%\s,]/g, '');
          const n = parseFloat(cleaned);
          if (!isNaN(n) && isFinite(n)) return n;
        }
      }
    }
  }
  return undefined;
}

function extractStr(text: string, patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

// Detect a range like "$2-$4" or "2–4" and return [min, max]
function extractRange(text: string, patterns: RegExp[]): [number, number] | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1] && m?.[2]) {
      const a = parseFloat(m[1].replace(/[$,]/g, ''));
      const b = parseFloat(m[2].replace(/[$,]/g, ''));
      if (!isNaN(a) && !isNaN(b)) return [Math.min(a, b), Math.max(a, b)];
    }
  }
  return undefined;
}

export function parseAnalyticsText(rawText: string): ParsedMetrics {
  const t = rawText;

  const metrics: ParsedMetrics = { rawNotes: rawText };
  const missing: string[] = [];

  // ── Campaign / ad identity ──
  metrics.campaignName = extractStr(t, [
    /campaign(?:\s+name)?[:\s]+(.+)/i,
    /^([A-Z].{5,60}(?:Campaign|SMS|Signup|Ads?|Test|Launch))/m,
  ]);
  metrics.adSetName = extractStr(t, [/ad[\s_-]?set(?:\s+name)?[:\s]+(.+)/i]);
  metrics.adName    = extractStr(t, [/(?:^|\n)ad(?:\s+name)?[:\s]+(.+)/i]);

  // ── Objective / optimization ──
  metrics.objective = extractStr(t, [
    /objective[:\s]+([A-Za-z ]+)/i,
    /(?:campaign\s+)?goal[:\s]+([A-Za-z ]+)/i,
  ]);
  metrics.optimizationEvent = extractStr(t, [
    /optimization(?:\s+event)?[:\s]+([A-Za-z ]+)/i,
    /optimized?\s+for[:\s]+([A-Za-z ]+)/i,
  ]);
  metrics.destination = extractStr(t, [
    /destination(?:\s+url)?[:\s]+(\S+)/i,
    /landing\s+page[:\s]+(\S+)/i,
  ]);

  // ── Spend / budget ──
  metrics.spend = extractNum(t, [
    /(?:total\s+)?spend[:\s]+\$?([\d,]+\.?\d*)/i,
    /spent[:\s]+\$?([\d,]+\.?\d*)/i,
    /\$?([\d,]+\.?\d*)\s+(?:spent|spend)/i,
    /amount\s+spent[:\s]+\$?([\d,]+\.?\d*)/i,
  ]);
  metrics.budget = extractNum(t, [
    /(?:total\s+)?budget[:\s]+\$?([\d,]+\.?\d*)/i,
  ]);
  metrics.dailyBudget = extractNum(t, [
    /daily\s+budget[:\s]+\$?([\d,]+\.?\d*)/i,
  ]);

  // ── Delivery ──
  metrics.impressions = extractNum(t, [
    /impressions?[:\s]+([\d,]+)/i,
    /([\d,]+)\s+impressions?/i,
  ]);
  metrics.reach = extractNum(t, [
    /reach[:\s]+([\d,]+)/i,
    /([\d,]+)\s+(?:people\s+)?reached/i,
  ]);
  metrics.frequency = extractNum(t, [
    /frequency[:\s]+([\d.]+)/i,
  ]);
  metrics.cpm = extractNum(t, [
    /cpm[:\s]+\$?([\d.]+)/i,
    /cost\s+per\s+(?:1000\s+)?(?:thousand\s+)?impressions?[:\s]+\$?([\d.]+)/i,
  ]);

  // ── Clicks ──
  metrics.cpc = extractNum(t, [
    /cpc[:\s]+\$?([\d.]+)/i,
    /cost\s+per\s+(?:link\s+)?click[:\s]+\$?([\d.]+)/i,
  ]);
  metrics.ctr = extractNum(t, [
    /ctr[:\s]+([\d.]+)%?/i,
    /click[\s-]through(?:\s+rate)?[:\s]+([\d.]+)%?/i,
  ]);
  metrics.linkClicks = extractNum(t, [
    /link\s+clicks?[:\s]+([\d,]+)/i,
    /clicks?[:\s]+([\d,]+)(?!\s*per)/i,
    /([\d,]+)\s+(?:link\s+)?clicks?/i,
  ]);
  metrics.landingPageViews = extractNum(t, [
    /(?:landing\s+page\s+)?(?:lp\s+)?views?[:\s]+([\d,]+)/i,
    /lpv[:\s]+([\d,]+)/i,
    /([\d,]+)\s+(?:landing\s+page\s+|lp\s+)?views?/i,
  ]);

  // ── Conversions ──
  metrics.leads = extractNum(t, [
    /leads?[:\s]+([\d,]+)/i,
    /([\d,]+)\s+leads?/i,
    /(?:number\s+of\s+)?lead(?:s)?[:\s]+([\d,]+)/i,
  ]);
  metrics.smsSignups = extractNum(t, [
    /sms\s+sign[\s-]?ups?[:\s]+([\d,]+)/i,
    /sign[\s-]?ups?[:\s]+([\d,]+)/i,
    /([\d,]+)\s+sms\s+sign[\s-]?ups?/i,
    /subscribers?[:\s]+([\d,]+)/i,
  ]);
  metrics.purchases = extractNum(t, [
    /purchases?[:\s]+([\d,]+)/i,
    /([\d,]+)\s+purchases?/i,
    /(?:total\s+)?sales?[:\s]+([\d,]+)(?!\s*\$)/i,
  ]);
  metrics.revenue = extractNum(t, [
    /revenue[:\s]+\$?([\d,]+\.?\d*)/i,
    /(?:total\s+)?(?:purchase\s+)?value[:\s]+\$?([\d,]+\.?\d*)/i,
    /\$?([\d,]+\.?\d*)\s+revenue/i,
  ]);

  // ── Cost per result ──
  metrics.cpl = extractNum(t, [
    /cpl[:\s]+\$?([\d.]+)/i,
    /cost\s+per\s+lead[:\s]+\$?([\d.]+)/i,
    /cost\/lead[:\s]+\$?([\d.]+)/i,
  ]);
  // Calculate CPL if not explicit but spend+leads available
  if (!metrics.cpl && metrics.spend && metrics.leads && metrics.leads > 0) {
    metrics.cpl = parseFloat((metrics.spend / metrics.leads).toFixed(2));
  }

  metrics.cpa = extractNum(t, [
    /cpa[:\s]+\$?([\d.]+)/i,
    /cost\s+per\s+(?:acquisition|purchase|action|conversion)[:\s]+\$?([\d.]+)/i,
  ]);
  metrics.roas = extractNum(t, [
    /roas[:\s]+([\d.]+)x?/i,
    /return\s+on\s+ad\s+spend[:\s]+([\d.]+)x?/i,
  ]);
  // Calculate ROAS if not explicit
  if (!metrics.roas && metrics.revenue && metrics.spend && metrics.spend > 0) {
    metrics.roas = parseFloat((metrics.revenue / metrics.spend).toFixed(2));
  }

  // ── Target CPL range ──
  const cplRange = extractRange(t, [
    /target\s+cpl[:\s]+\$?([\d.]+)[\s-–—]+\$?([\d.]+)/i,
    /goal\s+cpl[:\s]+\$?([\d.]+)[\s-–—]+\$?([\d.]+)/i,
    /cpl\s+goal[:\s]+\$?([\d.]+)[\s-–—]+\$?([\d.]+)/i,
    /target[:\s]+\$?([\d.]+)[\s-–—]+\$?([\d.]+)/i,
  ]);
  if (cplRange) {
    metrics.targetCpl = cplRange[0];
    metrics.targetCplMax = cplRange[1];
  } else {
    metrics.targetCpl = extractNum(t, [
      /target\s+cpl[:\s]+\$?([\d.]+)/i,
      /goal\s+cpl[:\s]+\$?([\d.]+)/i,
      /cpl\s+(?:goal|target)[:\s]+\$?([\d.]+)/i,
    ]);
  }

  // ── Engagement ──
  metrics.likes = extractNum(t, [/likes?[:\s]+([\d,]+)/i, /([\d,]+)\s+likes?/i]);
  metrics.comments = extractNum(t, [/comments?[:\s]+([\d,]+)/i, /([\d,]+)\s+comments?/i]);
  metrics.shares = extractNum(t, [/shares?[:\s]+([\d,]+)/i, /([\d,]+)\s+shares?/i]);
  metrics.saves = extractNum(t, [/saves?[:\s]+([\d,]+)/i, /([\d,]+)\s+saves?/i]);
  metrics.follows = extractNum(t, [/follows?[:\s]+([\d,]+)/i, /([\d,]+)\s+follows?/i]);
  metrics.profileVisits = extractNum(t, [
    /profile\s+visits?[:\s]+([\d,]+)/i,
    /([\d,]+)\s+profile\s+visits?/i,
  ]);
  metrics.websiteTaps = extractNum(t, [
    /website\s+(?:taps?|clicks?)[:\s]+([\d,]+)/i,
    /([\d,]+)\s+website\s+(?:taps?|clicks?)/i,
  ]);

  // ── Determine missing critical fields ──
  if (!metrics.spend) missing.push('spend');
  if (!metrics.leads && !metrics.purchases && !metrics.smsSignups) missing.push('conversion count');
  if (!metrics.cpl && !metrics.cpa) missing.push('cost per result');
  if (!metrics.objective) missing.push('objective');

  if (missing.length > 0) metrics.missingFields = missing;

  return metrics;
}
