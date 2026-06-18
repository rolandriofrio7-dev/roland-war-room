export type SearchProvider = 'Google Places' | 'Manual';

export interface OpportunitySearchQuery {
  query: string;
  city: string;
  niche: string;
  serviceAngle: string;
  maxResults: number;
  provider: SearchProvider;
}

export interface OpportunitySearchResult {
  id: string;
  source: 'Google Places' | 'Manual';
  businessName: string;
  categories: string[];
  primaryCategory: string;
  formattedAddress: string;
  website: string;
  phone: string;
  rating: number | null;
  reviewCount: number;
  placeId: string;
  businessStatus: string;
  mapsUri: string;
  rawSummary: string;
  leadQuality: 'high' | 'medium' | 'low' | 'unknown';
  serviceFit: string;
  outreachAngle: string;
  nextAction: string;
}

export interface SearchSession {
  id: string;
  timestamp: string;
  query: string;
  city: string;
  niche: string;
  serviceAngle: string;
  provider: SearchProvider;
  results: OpportunitySearchResult[];
  importedResultIds: string[];
  status: 'pending' | 'complete' | 'error';
}
