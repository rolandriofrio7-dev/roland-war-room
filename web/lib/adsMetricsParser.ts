// Shared ads metrics parsing utilities
// Reuses analyticsParser for freeform text. Adds CSV/table parsing.

export { parseAnalyticsText } from './analyticsParser';
export { runDiagnosis, buildSuggestedTasks } from './analyticsDiagnosis';

import type { ParsedCsvRow, CsvImportLevel, AdSetImportRow, CreativeImportRow } from './adsCampaignTypes';
import type { AdSetStatus, CreativeStatus, CreativeType } from './adsCampaignTypes';

// ── Column name normalizer ────────────────────────────────────────────────────

// Maps lowercase column header → ParsedCsvRow key
const COLUMN_MAP: Record<string, keyof ParsedCsvRow> = {
  // structure names
  'campaign': 'campaign', 'campaign name': 'campaign', 'campaign_name': 'campaign',
  'ad set': 'adSet', 'ad set name': 'adSet', 'adset': 'adSet', 'adset name': 'adSet',
  'ad': 'creative', 'ad name': 'creative', 'creative': 'creative', 'creative name': 'creative',
  // status / delivery
  'status': 'status', 'delivery': 'status', 'ad set delivery': 'status',
  'ad delivery': 'status',
  // notes
  'notes': 'notes', 'note': 'notes',
  // attribution
  'attribution setting': 'attribution', 'attribution': 'attribution',
  // budget (ad set level)
  'ad set budget': 'adSetBudget', 'budget': 'adSetBudget',
  'ad set budget type': 'adSetBudgetType', 'budget type': 'adSetBudgetType',
  // spend
  'spend': 'spend', 'amount spent': 'spend', 'amount_spent': 'spend', 'cost': 'spend',
  // results / leads
  'results': 'leads', 'leads': 'leads', 'lead': 'leads', 'signups': 'leads',
  'sms signups': 'leads', 'conversions': 'leads', 'meta leads': 'leads',
  // cost per result
  'cost per result': 'cpl', 'cost per results': 'cpl', 'cpl': 'cpl',
  'cost per lead': 'cpl', 'cost/lead': 'cpl', 'cost per conversion': 'cpl',
  // clicks
  'clicks': 'clicks', 'link clicks': 'clicks', 'link_clicks': 'clicks',
  // impressions
  'impressions': 'impressions',
  // reach (separate from impressions)
  'reach': 'reach',
  // frequency
  'frequency': 'frequency',
  // landing page views
  'landing page views': 'landingPageViews', 'lpv': 'landingPageViews',
  'landing_page_views': 'landingPageViews',
  // CTR
  'ctr': 'ctr', 'ctr (link click-through rate)': 'ctr', 'link ctr': 'ctr',
  'click-through rate': 'ctr',
  // CPC
  'cpc': 'cpc', 'cost per click': 'cpc', 'cost per link click': 'cpc',
  // CPM
  'cpm': 'cpm', 'cost per 1,000 impressions': 'cpm', 'cost per thousand impressions': 'cpm',
  // purchases / revenue
  'purchases': 'purchases', 'purchase': 'purchases', 'orders': 'purchases',
  'revenue': 'revenue', 'purchase value': 'revenue', 'total value': 'revenue',
  'roas': 'roas', 'return on ad spend': 'roas',
};

// String-valued columns (not treated as numbers)
const STRING_COLS = new Set<keyof ParsedCsvRow>([
  'campaign', 'adSet', 'creative', 'status', 'notes', 'attribution', 'adSetBudgetType',
]);

function normalizeHeader(h: string): keyof ParsedCsvRow | null {
  const lower = h.trim().toLowerCase().replace(/_/g, ' ');
  return COLUMN_MAP[lower] ?? null;
}

function parseNum(s: string): number | undefined {
  if (!s || s.trim() === '' || s.trim() === '-' || s.trim() === '—') return undefined;
  const cleaned = s.replace(/[$,%\s]/g, '').trim();
  const n = parseFloat(cleaned);
  return isNaN(n) ? undefined : n;
}

// Detect the delimiter: tab, comma, or pipe
function detectDelimiter(line: string): string {
  const tabs = (line.match(/\t/g) ?? []).length;
  const commas = (line.match(/,/g) ?? []).length;
  const pipes = (line.match(/\|/g) ?? []).length;
  if (tabs >= commas && tabs >= pipes) return '\t';
  if (pipes > commas && !line.includes(',')) return '|';
  return ',';
}

// Proper quoted CSV splitter — handles "field, with, commas" correctly
function splitCsvLine(line: string, delimiter: string): string[] {
  if (delimiter !== ',') {
    // For tab/pipe delimiters, simple split is fine
    return line.split(delimiter).map(c => c.trim().replace(/^"|"$/g, ''));
  }
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; } // escaped quote
      else inQuotes = !inQuotes;
    } else if (!inQuotes && ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvOrTable(rawText: string): ParsedCsvRow[] {
  const lines = rawText.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delim = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delim);
  const mappedCols = headers.map(normalizeHeader);

  if (!mappedCols.some(c => c !== null)) return [];

  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delim);
    if (cells.length < 2) continue;

    const row: ParsedCsvRow = {};
    let hasData = false;

    cells.forEach((cell, idx) => {
      const col = mappedCols[idx];
      if (!col) return;
      if (STRING_COLS.has(col)) {
        if (cell) { row[col] = cell; hasData = true; }
      } else {
        const n = parseNum(cell);
        if (n !== undefined) { row[col] = n; hasData = true; }
      }
    });

    if (hasData) rows.push(row);
  }

  return rows;
}

// Summarize parsed CSV rows into a plain-English string
export function summarizeCsvRows(rows: ParsedCsvRow[]): string {
  if (rows.length === 0) return 'No rows parsed.';
  const totalSpend = rows.reduce((s, r) => s + ((r.spend as number) ?? 0), 0);
  const totalLeads = rows.reduce((s, r) => s + ((r.leads as number) ?? 0), 0);
  const level = detectCsvLevel(rows);
  const parts: string[] = [`${rows.length} row${rows.length !== 1 ? 's' : ''} (${level} level)`];
  if (totalSpend > 0) parts.push(`$${totalSpend.toFixed(2)} total spend`);
  if (totalLeads > 0) parts.push(`${totalLeads} leads`);
  return parts.join(' · ');
}

// ── Level detection ───────────────────────────────────────────────────────────

export function detectCsvLevel(rows: ParsedCsvRow[]): CsvImportLevel {
  if (rows.length === 0) return 'campaign';
  const first = rows[0];
  // Creative column present → creative level
  if (first.creative !== undefined) return 'creative';
  // Ad set column present → ad set level
  if (first.adSet !== undefined) return 'adset';
  return 'campaign';
}

// ── Ad Set import builder ─────────────────────────────────────────────────────

function parseAdSetStatus(raw?: string): AdSetStatus {
  const s = raw?.toLowerCase() ?? '';
  if (s.includes('active')) return 'active';
  if (s.includes('paused')) return 'paused';
  if (s.includes('inactive')) return 'paused';
  if (s.includes('archived')) return 'archived';
  return 'active';
}

export function buildAdSetImports(rows: ParsedCsvRow[]): AdSetImportRow[] {
  return rows
    .filter(r => typeof r.adSet === 'string' && (r.adSet as string).trim().length > 0)
    .map(r => {
      const name = r.adSet as string;
      const status = parseAdSetStatus(r.status as string | undefined);
      const cpl = r.cpl ?? (r.spend && r.leads && (r.leads as number) > 0
        ? +((r.spend as number) / (r.leads as number)).toFixed(2)
        : undefined);
      return {
        name,
        data: {
          name,
          status,
          notes: '',
          audience: undefined,
          placement: undefined,
          optimizationEvent: undefined,
          attribution: r.attribution as string | undefined,
          budget: r.adSetBudget as number | undefined,
          budgetType: r.adSetBudgetType as string | undefined,
          targetCpl: cpl,
          // Snapshot metrics
          spend: r.spend as number | undefined,
          leads: r.leads as number | undefined,
          cpl,
          clicks: r.clicks as number | undefined,
          impressions: r.impressions as number | undefined,
          reach: r.reach as number | undefined,
          frequency: r.frequency as number | undefined,
          ctr: r.ctr as number | undefined,
          cpc: r.cpc as number | undefined,
          cpm: r.cpm as number | undefined,
          landingPageViews: r.landingPageViews as number | undefined,
        },
      };
    });
}

// ── Creative import builder ───────────────────────────────────────────────────

function parseCreativeStatus(raw?: string): CreativeStatus {
  const s = raw?.toLowerCase() ?? '';
  if (s.includes('active')) return 'active';
  if (s.includes('paused')) return 'paused';
  if (s.includes('inactive')) return 'paused';
  if (s.includes('archived')) return 'archived';
  if (s.includes('winner')) return 'winner';
  if (s.includes('loser')) return 'loser';
  return 'testing';
}

export function buildCreativeImports(rows: ParsedCsvRow[]): CreativeImportRow[] {
  return rows
    .filter(r => typeof r.creative === 'string' && (r.creative as string).trim().length > 0)
    .map(r => {
      const name = r.creative as string;
      const spend = (r.spend as number) ?? 0;
      const leads = (r.leads as number) ?? 0;
      const cpl = (r.cpl as number) ?? (spend > 0 && leads > 0 ? parseFloat((spend / leads).toFixed(2)) : 0);
      const status = parseCreativeStatus(r.status as string | undefined);

      // Infer type: "carousel" in notes or name → carousel, else video
      const notesStr = (r.notes as string ?? '').toLowerCase();
      const nameStr = name.toLowerCase();
      let type: CreativeType = 'video';
      if (notesStr.includes('carousel') || nameStr.includes('carousel')) type = 'carousel';
      else if (notesStr.includes('image') || nameStr.includes('image') || nameStr.includes('static')) type = 'image';

      return {
        name,
        data: {
          name,
          type,
          status,
          spend,
          impressions: (r.impressions as number) ?? 0,
          clicks: (r.clicks as number) ?? 0,
          landingPageViews: (r.landingPageViews as number) ?? 0,
          leads,
          purchases: (r.purchases as number) ?? 0,
          revenue: (r.revenue as number) ?? 0,
          cpl,
          cpc: (r.cpc as number) ?? 0,
          cpm: (r.cpm as number) ?? 0,
          ctr: (r.ctr as number) ?? 0,
          roas: (r.roas as number) ?? 0,
          notes: (r.notes as string) ?? '',
        },
      };
    });
}
