export interface RioService {
  id: string;
  name: string;
  category: 'growth' | 'creative';
  description: string;
  startingPrice: string;
}

export interface RioCaseStudy {
  client: string;
  industry: string;
  result: string;
  detail: string;
}

export const RIO_PROFILE = {
  brand: 'RIO Creative & Growth Studio',
  shortName: 'Rio',
  tagline: 'Visuals that move markets. Ads that close.',
  location: 'Houston, Texas',
  website: 'https://rioshotit.netlify.app/',
  founder: 'Roland',
  practices: ['Growth & Performance', 'Creative Production'] as const,

  services: [
    {
      id: 'growth-partnership',
      name: 'Growth Partnership',
      category: 'growth',
      description: 'Monthly retainer — paid media management (Meta/Google/TikTok), content production, creative testing systems, strategy and reporting, retention systems.',
      startingPrice: '$999/mo',
    },
    {
      id: 'retention',
      name: 'Retention Systems',
      category: 'growth',
      description: 'SMS/email acquisition and retention — Postscript, Klaviyo, list growth, welcome flows.',
      startingPrice: '$2,500',
    },
    {
      id: 'creative-paid',
      name: 'Creative for Paid Media',
      category: 'creative',
      description: 'Ad-ready photo + video assets built for performance. Hooks, formats, testing angles. Designed to run on Meta/TikTok/IG.',
      startingPrice: '$1,500',
    },
    {
      id: 'paid-media',
      name: 'Paid Media Management',
      category: 'growth',
      description: 'Meta, Google, TikTok campaign build, creative testing, optimization, weekly reporting.',
      startingPrice: 'Included in Growth Partnership',
    },
    {
      id: 'event-coverage',
      name: 'Event Coverage',
      category: 'creative',
      description: 'Nightlife, brand events, product launches — photo and video. Fast turnaround.',
      startingPrice: 'Inquiry',
    },
    {
      id: 'photo-shoot',
      name: 'Photo Shoot',
      category: 'creative',
      description: 'Brand, product, and lifestyle photo shoots. Editorial quality.',
      startingPrice: 'Inquiry',
    },
    {
      id: 'film-edit',
      name: 'Film / Edit',
      category: 'creative',
      description: 'Campaign films, short-form reels, brand films. Edit-forward, internet-native.',
      startingPrice: 'Inquiry',
    },
    {
      id: 'technical-packet',
      name: 'Technical Packet',
      category: 'creative',
      description: 'Spec sheets, lookbooks, brand decks, technical production documents.',
      startingPrice: '$250',
    },
  ] as RioService[],

  caseStudies: [
    {
      client: 'Fashion Brand',
      industry: 'E-commerce / Fashion',
      result: '5.0x blended ROAS — $500 spend → $2,500 revenue. Top ad set: 8.0x ROAS.',
      detail: 'Meta paid media campaign with creative testing system.',
    },
    {
      client: 'Acme',
      industry: 'Streetwear',
      result: 'Brand film + SMS funnel via Postscript. CPL $3.30 (target: $2–$4). 23 signups from $76 spend.',
      detail: 'Brand film production + ongoing Meta paid media. Fixed objective mismatch (Engagement → Leads).',
    },
    {
      client: 'Demo Nightlife Brand',
      industry: 'Nightlife / Events',
      result: 'Nightlife visual coverage for Houston venue.',
      detail: 'Event photography and video.',
    },
    {
      client: 'Demo Health Org',
      industry: 'Government / Healthcare',
      result: 'Professional editorial coverage.',
      detail: 'Institutional editorial photo and video.',
    },
    {
      client: 'Demo Wellness Bar',
      industry: 'Food & Beverage / Health',
      result: 'Brand film production.',
      detail: 'Brand identity film.',
    },
  ] as RioCaseStudy[],

  targetMarkets: [
    'Houston local businesses',
    'Streetwear / fashion brands',
    'Food & beverage / health brands',
    'Nightlife / entertainment venues',
    'E-commerce brands',
    'Professional services',
    'Real estate / luxury',
    'Healthcare / wellness',
  ],

  proof: {
    headline: '5.0x blended ROAS — $500 → $2,500 revenue',
    topAdSet: '8.0x ROAS (top ad set)',
    cpl: 'CPL $3.30 for Acme SMS funnel',
    clientCount: 5,
  },

  outreachRules: [
    'Lead with something specific about their business — not a generic opener.',
    'Keep DMs under 80 words. Emails under 120.',
    'One clear CTA — no "let\'s hop on a call" without context.',
    'Reference actual results, not vague promises.',
    'Sound like a person, not a sales template.',
    'No fake guarantees. No "I can 10x your revenue."',
    'No emoji spam.',
  ],
} as const;

export function getServicesByFit(fit: string): RioService[] {
  const fitMap: Record<string, string[]> = {
    'Growth & Performance':    ['growth-partnership', 'paid-media', 'retention'],
    'Paid Media':              ['paid-media', 'growth-partnership'],
    'Content / Creative':     ['creative-paid', 'film-edit', 'photo-shoot'],
    'Creative Production':    ['creative-paid', 'film-edit', 'photo-shoot', 'event-coverage'],
    'Event Coverage':          ['event-coverage'],
    'Photo Shoot':             ['photo-shoot'],
    'Film/Edit':               ['film-edit'],
    'Retention/SMS/Email':    ['retention'],
    'Technical Packet':        ['technical-packet'],
  };
  const ids = fitMap[fit] ?? RIO_PROFILE.services.map(s => s.id);
  return RIO_PROFILE.services.filter(s => ids.includes(s.id));
}

export function buildRioContextSummary(): string {
  const lines = [
    `RIO AGENCY: ${RIO_PROFILE.brand} — ${RIO_PROFILE.tagline}`,
    `Location: ${RIO_PROFILE.location}`,
    `Proof: ${RIO_PROFILE.proof.headline} | ${RIO_PROFILE.proof.cpl}`,
    `Services: ${RIO_PROFILE.services.map(s => `${s.name} (${s.startingPrice})`).join(' | ')}`,
  ];
  return lines.join('\n');
}
