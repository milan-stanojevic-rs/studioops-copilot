import type { ExtractionRun, TitleDetail } from '@studioops/shared';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { buildApp } from '../../src/app';
import { seedDemo } from '../../src/demo/seed';
import { prisma } from '../../src/lib/prisma';

export const app = buildApp({ logger: false });

export function useFreshDatabase() {
  beforeAll(async () => {
    await app.ready();
  });
  beforeEach(async () => {
    await seedDemo(prisma, { reset: true });
  });
  afterAll(() => app.close());
}

export async function call<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  { body, as = 'marta.nowak' }: { body?: object; as?: string } = {},
) {
  const res = await app.inject({ method, url: `/api${path}`, payload: body, headers: { 'x-operator': as } });
  return { status: res.statusCode, body: (res.body ? res.json() : null) as T };
}

export const BRIEF =
  'Orchard of Glass, 8-part series, 16+. Launching 2 March 2027 in Poland and Germany. Polish subs ready, Polish dub not required. German subs ready. German dub missing. Legal cleared. Trailer is delayed.';

export async function extract(brief = BRIEF) {
  return (await call<ExtractionRun>('POST', '/extractions', { body: { brief } })).body;
}

export const getTitle = async (id: string) => (await call<TitleDetail>('GET', `/titles/${id}`)).body;
