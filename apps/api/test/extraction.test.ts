import { describe, expect, it, vi } from 'vitest';
import { AiError } from '../src/ai/client';
import { parseBrief } from '../src/ai/demo-extraction';
import { type Extractor, runExtraction } from '../src/ai/extraction';

const valid = {
  title: 'Night Ferry',
  contentType: 'FILM',
  targetLaunchDate: '2027-03-12',
  targetMarkets: ['PL'],
  requiredLocales: ['pl-PL'],
  ageRating: null,
  risks: [],
  dependencies: [],
  legalCleared: true,
  localization: [{ locale: 'pl-PL', subtitles: 'READY', dub: 'NOT_REQUIRED' }],
};

const replies = (...texts: string[]) => {
  const extract = vi.fn<Extractor>();
  for (const text of texts) extract.mockResolvedValueOnce({ text, inputTokens: 10, outputTokens: 5 });
  return extract;
};

describe('runExtraction', () => {
  it('accepts valid output on the first attempt', async () => {
    const extract = replies(JSON.stringify(valid));
    const outcome = await runExtraction(extract, 'brief', 2);
    expect(outcome).toMatchObject({ extracted: valid, attempts: 1, validationErrors: [], error: null });
  });

  it('retries once with the issues and adds up token usage', async () => {
    const invalid = JSON.stringify({ ...valid, targetMarkets: ['Poland'] });
    const extract = replies(invalid, JSON.stringify(valid));
    const outcome = await runExtraction(extract, 'brief', 2);

    expect(extract.mock.calls[1]?.[1]).toEqual({
      previousOutput: invalid,
      issues: [{ path: 'targetMarkets.0', message: 'Use an ISO 3166 code such as PL' }],
    });
    expect(outcome).toMatchObject({ extracted: valid, attempts: 2, inputTokens: 20, validationErrors: [] });
  });

  it('keeps the raw output and issues when every attempt is invalid', async () => {
    const outcome = await runExtraction(replies('not json', '{}'), 'brief', 2);
    expect(outcome).toMatchObject({ extracted: null, rawOutput: {}, attempts: 2, error: null });
    expect(outcome.validationErrors.length).toBeGreaterThan(0);
  });

  it('rejects localization for a locale that is not required', async () => {
    const outcome = await runExtraction(replies(JSON.stringify({ ...valid, requiredLocales: [] })), 'brief', 1);
    expect(outcome.validationErrors).toEqual([
      { path: 'localization.0.locale', message: 'pl-PL is not listed in requiredLocales' },
    ]);
  });

  it('records a failed call without retrying it or leaking details', async () => {
    const declined = vi.fn<Extractor>().mockRejectedValue(new AiError('Claude declined to process this brief'));
    expect(await runExtraction(declined, 'brief', 2)).toMatchObject({
      attempts: 1,
      error: 'Claude declined to process this brief',
    });
    const crashed = vi.fn<Extractor>().mockRejectedValue(new Error('secret details'));
    expect((await runExtraction(crashed, 'brief', 2)).error).toBe('Unexpected AI error');
  });
});

describe('demo parser', () => {
  const now = new Date('2026-12-25T12:00:00Z');

  it('reads a typical brief', () => {
    const text =
      'Glass Harbour, 6-part thriller, 16+. Launching 12 March 2027 in Poland and Germany. Polish subs ready. German subs in progress, no dub planned. Legal still waiting on the location release. Trailer is delayed.';
    expect(parseBrief(text, now)).toEqual({
      title: 'Glass Harbour',
      contentType: 'SERIES',
      targetLaunchDate: '2027-03-12',
      targetMarkets: ['PL', 'DE'],
      requiredLocales: ['pl-PL', 'de-DE'],
      ageRating: '16+',
      risks: [{ description: 'Trailer is delayed.', category: 'MARKETING', severity: 'MEDIUM', locale: null }],
      dependencies: ['location release'],
      legalCleared: false,
      localization: [
        { locale: 'pl-PL', subtitles: 'READY', dub: 'NOT_STATED' },
        { locale: 'de-DE', subtitles: 'IN_PROGRESS', dub: 'NOT_REQUIRED' },
      ],
    });
  });

  it.each([
    ['launch in 3 weeks', '2027-01-15'],
    ['launch March 5, 2027', '2027-03-05'],
    ['launch 2027-04-01', '2027-04-01'],
    ['launch some time in spring', null],
  ])('reads the date in "%s"', (text, date) => {
    expect(parseBrief(text, now).targetLaunchDate).toBe(date);
  });

  it('never assumes legal clearance', () => {
    expect(parseBrief('A film.', now).legalCleared).toBe(false);
    expect(parseBrief('A film. Not cleared yet.', now).legalCleared).toBe(false);
    expect(parseBrief('A film. Legal cleared.', now).legalCleared).toBe(true);
  });

  it('leaves out an unknown content type so validation fails', () => {
    expect(parseBrief('A podcast about ferries.', now).contentType).toBeUndefined();
  });
});
