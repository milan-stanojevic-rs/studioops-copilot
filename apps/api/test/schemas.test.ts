import { CreateTitleInput, ExtractedBrief, UpdateTitleInput } from '@studioops/shared';
import { describe, expect, it } from 'vitest';

const brief: ExtractedBrief = {
  title: 'Test Title',
  contentType: 'FILM',
  targetLaunchDate: '2027-02-28',
  targetMarkets: ['PL', 'DE'],
  requiredLocales: ['pl-PL', 'es-419', 'zh-Hant-TW'],
  ageRating: null,
  risks: [],
  dependencies: [],
  legalCleared: false,
  localization: [],
};

describe('ExtractedBrief', () => {
  it('accepts a complete payload', () => {
    expect(ExtractedBrief.safeParse(brief).success).toBe(true);
  });

  it.each([
    ['an impossible date', { targetLaunchDate: '2027-02-30' }],
    ['a country name as market', { targetMarkets: ['Poland'] }],
    ['a malformed locale', { requiredLocales: ['polish'] }],
    ['duplicate markets', { targetMarkets: ['PL', 'PL'] }],
    ['an unknown content type', { contentType: 'PODCAST' }],
    ['an extra key', { confidence: 0.9 }],
    ['a dropped nullable field', { ageRating: undefined }],
  ])('rejects %s', (_label, patch) => {
    expect(ExtractedBrief.safeParse({ ...brief, ...patch }).success).toBe(false);
  });
});

describe('title inputs', () => {
  it('never assumes legal clearance', () => {
    expect(CreateTitleInput.parse({ title: 'A', contentType: 'GAME' }).legalCleared).toBe(false);
  });

  it('rejects an empty update', () => {
    expect(UpdateTitleInput.safeParse({}).success).toBe(false);
  });
});
