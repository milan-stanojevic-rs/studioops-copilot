import { describe, expect, it } from 'vitest';
import { deriveIntakeBlockers, evaluateReadiness, type OpenBlocker, type ReadinessInput } from '../src/domain/readiness';

const now = new Date('2027-01-01T18:30:00Z');
const inDays = (n: number) => new Date(Date.UTC(2027, 0, 1 + n));

const blocker = (over: Partial<OpenBlocker> = {}): OpenBlocker => ({
  id: 'b1',
  category: 'TECHNICAL',
  severity: 'HIGH',
  description: 'Issue',
  ...over,
});

const evaluate = (over: Partial<ReadinessInput> = {}) =>
  evaluateReadiness(
    {
      targetLaunchDate: inDays(60),
      targetMarkets: ['PL'],
      requiredLocales: ['pl-PL'],
      ageRating: '16+',
      openBlockers: [],
      ...over,
    },
    now,
  );

describe('evaluateReadiness', () => {
  it('is READY with complete metadata and no blockers', () => {
    expect(evaluate()).toEqual({ status: 'READY', flags: [] });
  });

  it('blocks on missing legal clearance at any distance from launch', () => {
    const result = evaluate({ openBlockers: [blocker({ category: 'LEGAL', severity: 'LOW' })] });
    expect(result.status).toBe('BLOCKED');
    expect(result.flags[0]).toMatchObject({ code: 'LEGAL_CLEARANCE_MISSING', blockerId: 'b1' });
  });

  it.each([
    [14, 'BLOCKED'],
    [15, 'NEEDS_REVIEW'],
  ])('high-severity risk %i days before launch is %s', (days, status) => {
    expect(evaluate({ targetLaunchDate: inDays(days), openBlockers: [blocker()] }).status).toBe(status);
  });

  it.each([
    [30, 'HIGH', 'BLOCKED'],
    [31, 'HIGH', 'NEEDS_REVIEW'],
    [5, 'MEDIUM', 'NEEDS_REVIEW'],
  ] as const)('localization gap at %i days with %s severity is %s', (days, severity, status) => {
    const openBlockers = [blocker({ category: 'LOCALIZATION', severity })];
    expect(evaluate({ targetLaunchDate: inDays(days), openBlockers }).status).toBe(status);
  });

  it('keeps the localization cause visible close to launch', () => {
    const openBlockers = [blocker({ category: 'LOCALIZATION' })];
    const { flags } = evaluate({ targetLaunchDate: inDays(5), openBlockers });
    expect(flags).toMatchObject([{ code: 'LOCALIZATION_INCOMPLETE', level: 'BLOCKING' }]);
  });

  it('ignores low-severity blockers', () => {
    expect(evaluate({ openBlockers: [blocker({ severity: 'LOW' })] }).status).toBe('READY');
  });

  it('flags every missing field', () => {
    const result = evaluate({ targetLaunchDate: null, ageRating: null, targetMarkets: [], requiredLocales: [] });
    expect(result.status).toBe('NEEDS_REVIEW');
    expect(result.flags.map((f) => f.code)).toEqual([
      'LAUNCH_DATE_MISSING',
      'AGE_RATING_MISSING',
      'MARKETS_MISSING',
      'LOCALES_MISSING',
    ]);
  });

  it('treats launch day as not passed, whatever the time', () => {
    expect(evaluate({ targetLaunchDate: inDays(0) }).status).toBe('READY');
    expect(evaluate({ targetLaunchDate: inDays(-1) }).flags[0]?.code).toBe('LAUNCH_DATE_PASSED');
  });
});

describe('deriveIntakeBlockers', () => {
  it('opens nothing when everything is confirmed', () => {
    expect(
      deriveIntakeBlockers({
        legalCleared: true,
        requiredLocales: ['pl-PL'],
        localization: [{ locale: 'pl-PL', subtitles: 'READY', dub: 'NOT_REQUIRED' }],
      }),
    ).toEqual([]);
  });

  it('opens blockers for unconfirmed clearance, missing assets and unstated locales', () => {
    const drafts = deriveIntakeBlockers({
      legalCleared: false,
      requiredLocales: ['pl-PL', 'de-DE'],
      localization: [{ locale: 'pl-PL', subtitles: 'READY', dub: 'MISSING' }],
    });
    expect(drafts.map((d) => [d.category, d.severity, d.locale])).toEqual([
      ['LEGAL', 'HIGH', null],
      ['LOCALIZATION', 'HIGH', 'pl-PL'],
      ['LOCALIZATION', 'MEDIUM', 'de-DE'],
    ]);
  });
});
