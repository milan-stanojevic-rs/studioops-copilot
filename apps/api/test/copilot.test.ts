import type { CopilotEvent } from '@studioops/shared';
import { describe, expect, it, vi } from 'vitest';
import { type CopilotContext, type CopilotEngine, streamCopilot } from '../src/ai/copilot';
import { parseQuestion, quarterRange } from '../src/ai/demo-copilot';
import type { PrismaClient } from '../src/generated/prisma/client';

const now = new Date('2026-12-25T12:00:00Z');

const row = {
  id: 'TTL-1001',
  title: 'The Salt Cartographer',
  contentType: 'SERIES',
  targetLaunchDate: null,
  targetMarkets: [],
  requiredLocales: [],
  ageRating: null,
  dependencies: [],
  createdAt: now,
  updatedAt: now,
  blockers: [
    { id: 'b1', category: 'LEGAL', severity: 'HIGH', description: 'Not cleared', status: 'OPEN' },
  ],
};

const context = (signal = new AbortController().signal): CopilotContext => ({
  db: { title: { findMany: async () => [row] } } as unknown as PrismaClient,
  request: { messages: [{ role: 'user', content: 'Hi' }] },
  signal,
});

async function collect(engine: CopilotEngine, ctx = context(), onError = vi.fn()) {
  const events: CopilotEvent[] = [];
  for await (const event of streamCopilot(engine, 'DEMO', ctx, onError)) events.push(event);
  return events;
}

describe('streamCopilot', () => {
  it('cites IDs that exist and reports the ones that do not', async () => {
    const events = await collect(async function* () {
      yield { event: 'delta', data: { text: 'See TTL-10' } };
      yield { event: 'delta', data: { text: '01, TTL-9999 and TTL-1001.' } };
      return 'end_turn';
    });
    expect(events.map((e) => e.event)).toEqual(['meta', 'delta', 'delta', 'citations', 'done']);
    expect(events[3]?.data).toEqual({
      items: [
        {
          titleId: 'TTL-1001',
          title: 'The Salt Cartographer',
          readiness: 'BLOCKED',
          blockers: [{ id: 'b1', category: 'LEGAL', severity: 'HIGH', description: 'Not cleared' }],
        },
      ],
      unverifiedIds: ['TTL-9999'],
    });
  });

  it('ends with a safe error event when the engine fails', async () => {
    const onError = vi.fn();
    const events = await collect(
      async function* () {
        yield { event: 'delta', data: { text: 'Partial' } };
        throw new Error('secret details');
      },
      context(),
      onError,
    );
    expect(events.at(-1)).toEqual({ event: 'error', data: { message: 'Unexpected AI error' } });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('stays silent when the client has disconnected', async () => {
    const abort = new AbortController();
    const onError = vi.fn();
    const events = await collect(
      async function* () {
        abort.abort();
        throw new Error('aborted');
      },
      context(abort.signal),
      onError,
    );
    expect(events.map((e) => e.event)).toEqual(['meta']);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('demo question parser', () => {
  it('reads readiness, category and quarter', () => {
    expect(parseQuestion('Which Q1 titles are blocked on localization and why?', now)).toEqual({
      readiness: ['BLOCKED'],
      blockerCategory: 'LOCALIZATION',
      launchFrom: '2027-01-01',
      launchTo: '2027-03-31',
    });
  });

  it('reads markets and does not treat "readiness" as a status', () => {
    const question = 'Generate a launch readiness checklist for our upcoming Poland and Germany releases.';
    expect(parseQuestion(question, now)).toEqual({ markets: ['PL', 'DE'], launchFrom: '2026-12-25' });
  });

  it('keeps the current quarter in the current year', () => {
    expect(quarterRange(4, null, now)).toEqual({ launchFrom: '2026-10-01', launchTo: '2026-12-31' });
    expect(quarterRange(1, 2028, now)).toEqual({ launchFrom: '2028-01-01', launchTo: '2028-03-31' });
  });
});
