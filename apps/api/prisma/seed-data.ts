import type { AssetStatus, BlockerCategory, ContentType, Severity } from '@studioops/shared';

export interface Resolution {
  daysAgo: number;
  by: string;
  note: string;
}

export interface SeedRisk {
  category: BlockerCategory;
  severity: Severity;
  description: string;
  locale?: string;
  resolved?: Resolution;
}

export interface SeedTitle {
  title: string;
  contentType: ContentType;
  launchInDays: number;
  markets: string[];
  /** [subtitles, dub] per required locale */
  locales: Record<string, [AssetStatus, AssetStatus]>;
  ageRating: string | null;
  dependencies: string[];
  legalCleared: boolean;
  risks: SeedRisk[];
  /** Resolutions for rule-opened blockers, keyed by locale or "LEGAL" */
  resolutions?: Record<string, Resolution>;
  createdDaysAgo: number;
  createdBy: string;
  /** Present when the title came in through AI intake */
  brief?: string;
  reschedule?: { daysAgo: number; by: string; previousLaunchInDays: number };
}

export const seedTitles: SeedTitle[] = [
  {
    title: 'The Salt Cartographer',
    contentType: 'SERIES',
    launchInDays: 9,
    markets: ['US', 'GB', 'DE', 'PL'],
    locales: { 'en-US': ['READY', 'NOT_REQUIRED'], 'de-DE': ['READY', 'IN_PROGRESS'], 'pl-PL': ['IN_PROGRESS', 'MISSING'] },
    ageRating: '16+',
    dependencies: ['Final picture lock for episode 8'],
    legalCleared: true,
    risks: [],
    resolutions: { 'de-DE': { daysAgo: 2, by: 'lena.hartmann', note: 'German dub delivered and passed QC' } },
    createdDaysAgo: 41,
    createdBy: 'marta.nowak',
    brief:
      'SALT CARTOGRAPHER S1 (8 eps). Day-and-date US/UK/DE/PL, 16+. Clearances signed off by legal. German subs are in, dub still recording. Polish subs in progress. No Polish dub vendor booked yet!! Waiting on ep 8 picture lock.',
  },
  {
    title: 'Night Ferry to Ustka',
    contentType: 'FILM',
    launchInDays: 21,
    markets: ['PL', 'DE'],
    locales: { 'pl-PL': ['READY', 'NOT_REQUIRED'], 'de-DE': ['IN_PROGRESS', 'READY'] },
    ageRating: '12+',
    dependencies: [],
    legalCleared: false,
    risks: [],
    resolutions: {
      LEGAL: { daysAgo: 11, by: 'james.okafor', note: 'Signed music licence received' },
      'de-DE': { daysAgo: 6, by: 'lena.hartmann', note: 'German subtitles approved' },
    },
    createdDaysAgo: 35,
    createdBy: 'marta.nowak',
    brief:
      'Night Ferry to Ustka, feature, 104 min. Poland + Germany release, rated 12+. Polish original audio, PL subs done. German dub finished, DE subs with the vendor. End credits song licence still unsigned.',
  },
  {
    title: 'Hollow Circuit',
    contentType: 'GAME',
    launchInDays: 12,
    markets: ['US', 'JP', 'DE'],
    locales: { 'en-US': ['READY', 'READY'], 'ja-JP': ['READY', 'READY'], 'de-DE': ['READY', 'NOT_REQUIRED'] },
    ageRating: '16+',
    dependencies: ['Day-one patch 1.0.2'],
    legalCleared: true,
    risks: [
      { category: 'TECHNICAL', severity: 'HIGH', description: 'Android build fails certification: crash when resuming from background' },
      { category: 'MARKETING', severity: 'LOW', description: 'Japanese store screenshots still use the beta HUD' },
    ],
    createdDaysAgo: 52,
    createdBy: 'priya.raman',
    brief:
      'Hollow Circuit mobile launch US/JP/DE. 16+. All loc complete (EN/JA voiced, DE text only). Legal OK. Problem: Android cert failed again, app crashes on resume from background. Needs patch 1.0.2. JP store screenshots show old beta HUD, minor.',
  },
  {
    title: 'Paper Lantern District',
    contentType: 'SERIES',
    launchInDays: 45,
    markets: ['JP', 'KR', 'US'],
    locales: { 'ja-JP': ['READY', 'NOT_REQUIRED'], 'ko-KR': ['IN_PROGRESS', 'IN_PROGRESS'], 'en-US': ['READY', 'READY'] },
    ageRating: '13+',
    dependencies: ['Korean dub casting approval'],
    legalCleared: true,
    risks: [],
    createdDaysAgo: 28,
    createdBy: 'priya.raman',
  },
  {
    title: 'Meridian Nine',
    contentType: 'FILM',
    launchInDays: 33,
    markets: ['US', 'CA', 'FR'],
    locales: { 'en-US': ['READY', 'NOT_REQUIRED'], 'fr-FR': ['READY', 'READY'], 'fr-CA': ['READY', 'READY'] },
    ageRating: '13+',
    dependencies: ['Archive footage licence'],
    legalCleared: false,
    risks: [
      { category: 'DEPENDENCY', severity: 'MEDIUM', description: 'Archive footage licence covers the US only; Canada and France are still being negotiated' },
    ],
    createdDaysAgo: 30,
    createdBy: 'james.okafor',
    brief:
      'Meridian Nine (sci-fi feature, 13+). US, Canada, France. All subs and dubs delivered incl. Quebec French. NOT cleared yet: archive footage licence is US only, CA and FR under negotiation with the archive.',
  },
  {
    title: 'Kitchen of Small Wars',
    contentType: 'SERIES',
    launchInDays: 17,
    markets: ['BR', 'MX', 'ES'],
    locales: { 'pt-BR': ['READY', 'READY'], 'es-419': ['READY', 'READY'], 'es-ES': ['READY', 'IN_PROGRESS'] },
    ageRating: '10+',
    dependencies: [],
    legalCleared: true,
    risks: [],
    resolutions: { 'es-ES': { daysAgo: 4, by: 'sofia.mendes', note: 'Castilian dub approved' } },
    createdDaysAgo: 33,
    createdBy: 'sofia.mendes',
  },
  {
    title: 'Tidebreakers Online',
    contentType: 'GAME',
    launchInDays: 60,
    markets: ['US', 'GB', 'AU'],
    locales: { 'en-US': ['READY', 'READY'] },
    ageRating: null,
    dependencies: ['Rating board submission', 'Matchmaking load test'],
    legalCleared: true,
    risks: [
      { category: 'RATING', severity: 'MEDIUM', description: 'Rating submission is on hold until the chat moderation policy is final' },
      {
        category: 'TECHNICAL',
        severity: 'HIGH',
        description: 'Matchmaking times out above 20,000 concurrent players',
        resolved: { daysAgo: 5, by: 'priya.raman', note: 'Load test passed at 35,000 concurrent players' },
      },
    ],
    createdDaysAgo: 24,
    createdBy: 'priya.raman',
    brief:
      'Tidebreakers Online: co-op naval game, US/UK/AU, English only at launch, VO done, legal cleared. No age rating yet, submission on hold until chat moderation policy is final. Load test: matchmaking times out above 20k concurrent players.',
  },
  {
    title: 'The Quiet Auditor',
    contentType: 'FILM',
    launchInDays: 75,
    markets: ['GB', 'IE', 'NL'],
    locales: { 'en-GB': ['READY', 'NOT_REQUIRED'], 'nl-NL': ['READY', 'NOT_REQUIRED'] },
    ageRating: '12+',
    dependencies: [],
    legalCleared: true,
    risks: [{ category: 'MARKETING', severity: 'LOW', description: 'Alternate key art for the Netherlands is in design review' }],
    createdDaysAgo: 19,
    createdBy: 'james.okafor',
    reschedule: { daysAgo: 8, by: 'james.okafor', previousLaunchInDays: 61 },
  },
  {
    title: 'Ashfall Protocol',
    contentType: 'GAME',
    launchInDays: 26,
    markets: ['DE', 'FR', 'IT'],
    locales: { 'de-DE': ['MISSING', 'NOT_REQUIRED'], 'fr-FR': ['READY', 'NOT_REQUIRED'], 'it-IT': ['IN_PROGRESS', 'NOT_REQUIRED'] },
    ageRating: '18+',
    dependencies: ['German text export from the build team'],
    legalCleared: true,
    risks: [],
    createdDaysAgo: 22,
    createdBy: 'lena.hartmann',
    brief:
      'Ashfall Protocol, 18+, DE/FR/IT. No dubbing for this one, text only. French done, Italian in translation. German strings have not been exported from the build yet so nothing has started. Legal cleared.',
  },
  {
    title: 'Daughters of the Lower Vistula',
    contentType: 'SERIES',
    launchInDays: 38,
    markets: ['PL', 'DE', 'CZ'],
    locales: { 'pl-PL': ['READY', 'NOT_REQUIRED'], 'de-DE': ['READY', 'MISSING'], 'cs-CZ': ['READY', 'NOT_REQUIRED'] },
    ageRating: '16+',
    dependencies: ['Trailer sound mix'],
    legalCleared: true,
    risks: [{ category: 'MARKETING', severity: 'MEDIUM', description: 'Trailer misses the partner delivery slot unless the sound mix lands this week' }],
    createdDaysAgo: 14,
    createdBy: 'marta.nowak',
    reschedule: { daysAgo: 3, by: 'marta.nowak', previousLaunchInDays: 24 },
  },
];

export const pendingBrief = {
  daysAgo: 1,
  text: 'Glass Harbour, 6-part thriller, 16+. Targeting Poland and Germany. PL subs ready (Polish original). German subs in progress, no dub planned. Legal still waiting on the location release for the harbour scenes.',
  launchInDays: 52,
};

export const rejectedBrief = {
  daysAgo: 10,
  text: 'Kitchen of Small Wars S1, cooking competition, Brazil, Mexico and Spain. 10+. All subs ready, PT-BR and LATAM dubs done, Castilian dub in progress. Cleared.',
  reason: 'Duplicate of Kitchen of Small Wars, already tracked',
};

export const failedBriefs = [
  {
    daysAgo: 20,
    text: 'untitled mobile puzzle thing, maybe spring, all of Europe? ask Tom for the details, he has the deck',
    errors: [
      { path: 'title', message: 'Too small: expected string to have >=1 characters' },
      { path: 'targetMarkets.0', message: 'Use an ISO 3166 code such as PL' },
    ],
  },
  {
    daysAgo: 13,
    text: 'Podcast companion for Meridian Nine. Six short audio episodes for the US, released weekly after the film premiere.',
    errors: [{ path: 'contentType', message: 'Invalid option: expected one of "SERIES"|"FILM"|"GAME"' }],
  },
];
