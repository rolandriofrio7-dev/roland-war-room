import { NextRequest, NextResponse } from 'next/server';

// GET — health check (is key configured?)
export async function GET() {
  return NextResponse.json({ configured: !!process.env.GOOGLE_MAPS_API_KEY });
}

// ─── Google Places API v2 types ───────────────────────────────────────────────
interface PlaceResult {
  id?: string;
  displayName?: { text: string };
  formattedAddress?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  primaryTypeDisplayName?: { text: string };
  businessStatus?: string;
  googleMapsUri?: string;
  types?: string[];
}

function estimateLeadQuality(p: PlaceResult): 'high' | 'medium' | 'low' | 'unknown' {
  const rating = p.rating ?? 0;
  const reviews = p.userRatingCount ?? 0;
  const hasWebsite = !!p.websiteUri;
  if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') return 'low';
  if (rating >= 4.0 && reviews >= 50 && hasWebsite) return 'high';
  if (rating >= 3.5 && reviews >= 20) return 'medium';
  if (reviews < 10 && !hasWebsite) return 'low';
  return 'medium';
}

function inferServiceFit(serviceAngle: string): string {
  const a = serviceAngle.toLowerCase();
  if (a.includes('short-form') || a.includes('reel') || a.includes('content')) return 'Short-Form Content';
  if (a.includes('paid') || a.includes('ads') || a.includes('meta')) return 'Meta Ads';
  if (a.includes('growth') || a.includes('performance')) return 'Growth & Performance';
  if (a.includes('brand') || a.includes('film')) return 'Brand Film';
  if (a.includes('web') || a.includes('site')) return 'Web Design';
  return 'Not Sure';
}

// POST — run a Google Places text search
export async function POST(req: NextRequest) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Google Places API key not configured. Add GOOGLE_MAPS_API_KEY to .env.local to enable live local search.' },
      { status: 503 },
    );
  }

  let body: { query?: string; city?: string; niche?: string; serviceAngle?: string; maxResults?: number };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Invalid request body' }, { status: 400 }); }

  const { query, city, niche, serviceAngle = '', maxResults = 10 } = body;
  const searchQuery = query?.trim()
    || (niche && city ? `${niche} in ${city}` : niche || city || 'local businesses');
  const cap = Math.min(Math.max(1, maxResults ?? 10), 20);

  let placesRes: Response;
  try {
    placesRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.websiteUri',
          'places.nationalPhoneNumber',
          'places.rating',
          'places.userRatingCount',
          'places.primaryTypeDisplayName',
          'places.businessStatus',
          'places.googleMapsUri',
          'places.types',
        ].join(','),
      },
      body: JSON.stringify({ textQuery: searchQuery, maxResultCount: cap }),
    });
  } catch {
    return NextResponse.json({ error: 'Could not reach Google Places API. Check network connectivity.' }, { status: 502 });
  }

  if (!placesRes.ok) {
    const errText = await placesRes.text();
    let errMsg = `Google Places API error (${placesRes.status})`;
    try { errMsg = (JSON.parse(errText) as { error?: { message?: string } }).error?.message ?? errMsg; } catch {}
    return NextResponse.json({ error: errMsg }, { status: 502 });
  }

  const data = await placesRes.json() as { places?: PlaceResult[] };
  const places = data.places ?? [];
  const now = Date.now();
  const sf = inferServiceFit(serviceAngle);

  const results = places.map((p, i) => {
    const lq = estimateLeadQuality(p);
    return {
      id: `place-${now}-${i}`,
      source: 'Google Places' as const,
      businessName: p.displayName?.text ?? 'Unknown Business',
      categories: p.types ?? [],
      primaryCategory: p.primaryTypeDisplayName?.text ?? '',
      formattedAddress: p.formattedAddress ?? '',
      website: p.websiteUri ?? '',
      phone: p.nationalPhoneNumber ?? '',
      rating: p.rating ?? null,
      reviewCount: p.userRatingCount ?? 0,
      placeId: p.id ?? '',
      businessStatus: p.businessStatus ?? '',
      mapsUri: p.googleMapsUri ?? '',
      rawSummary: `${p.displayName?.text} — ${p.formattedAddress}${p.rating ? ` — ★${p.rating}` : ''}`,
      leadQuality: lq,
      serviceFit: sf,
      outreachAngle: 'Research needed: Instagram/content quality unknown. Start with website audit + Google Maps reviews.',
      nextAction: lq === 'high' ? 'Outreach now' : lq === 'medium' ? 'Research first, then outreach' : 'Research needed before qualifying',
    };
  });

  return NextResponse.json({ results, query: searchQuery, count: results.length });
}
