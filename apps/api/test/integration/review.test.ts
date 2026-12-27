import type { ApiError, ExtractionRun, TitleDetail } from '@studioops/shared';
import { describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma';
import { call, extract, getTitle, useFreshDatabase } from './helpers';

useFreshDatabase();

describe('approving an extraction', () => {
  it('creates the title, its blockers and the audit trail in one step', async () => {
    const run = await extract();
    expect(run).toMatchObject({ status: 'PENDING_REVIEW', mode: 'DEMO', schemaValid: true });

    const { status, body: title } = await call<TitleDetail>('POST', `/extractions/${run.id}/approve`, {
      as: 'lena.hartmann',
    });
    expect(status).toBe(201);
    expect(title).toMatchObject({ id: 'TTL-1011', title: 'Orchard of Glass', targetMarkets: ['PL', 'DE'] });
    expect(title.blockers.map((b) => [b.source, b.category, b.locale]).sort()).toEqual([
      ['AI', 'MARKETING', null],
      ['RULE', 'LOCALIZATION', 'de-DE'],
    ]);
    expect(title.auditLog.map((a) => a.action).sort()).toEqual([
      'BLOCKER_OPENED',
      'BLOCKER_OPENED',
      'EXTRACTION_APPROVED',
      'TITLE_CREATED',
    ]);
    expect(title.auditLog.every((a) => a.actor === 'lena.hartmann')).toBe(true);

    const reviewed = await call<ExtractionRun>('GET', `/extractions/${run.id}`);
    expect(reviewed.body).toMatchObject({ status: 'APPROVED', titleId: title.id, reviewedBy: 'lena.hartmann' });
  });

  it('uses the edited fields and records what changed', async () => {
    const run = await extract();
    const edited = await call<ExtractionRun>('PATCH', `/extractions/${run.id}`, {
      body: { ageRating: '18+', legalCleared: false },
    });
    expect(edited.body.readiness).toBe('BLOCKED');

    const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'EXTRACTION_EDITED' } });
    expect(entry.diff).toEqual({
      ageRating: { before: '16+', after: '18+' },
      legalCleared: { before: true, after: false },
    });

    const { body: title } = await call<TitleDetail>('POST', `/extractions/${run.id}/approve`);
    expect(title).toMatchObject({ ageRating: '18+', readiness: 'BLOCKED' });
  });

  it('refuses an edit that breaks the schema and keeps the stored values', async () => {
    const run = await extract();
    const res = await call<ApiError>('PATCH', `/extractions/${run.id}`, { body: { requiredLocales: ['pl-PL'] } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect((await call<ExtractionRun>('GET', `/extractions/${run.id}`)).body.extracted).toEqual(run.extracted);
  });

  it('stores a failed extraction without creating a title', async () => {
    const run = await extract('A podcast companion about ferries, six short audio parts for the US market.');
    expect(run).toMatchObject({ status: 'FAILED', extracted: null });
    expect(run.validationErrors[0]?.path).toBe('contentType');
    expect((await call('POST', `/extractions/${run.id}/approve`)).status).toBe(409);
    expect(await prisma.title.count()).toBe(10);
  });
});

describe('concurrent reviews', () => {
  it('creates one title when two people approve at the same moment', async () => {
    const run = await extract();
    const results = await Promise.all([
      call('POST', `/extractions/${run.id}/approve`, { as: 'marta.nowak' }),
      call('POST', `/extractions/${run.id}/approve`, { as: 'james.okafor' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.title.count({ where: { title: 'Orchard of Glass' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { extractionRunId: run.id, action: 'EXTRACTION_APPROVED' } })).toBe(1);
  });

  it('lets only one of approve and reject win', async () => {
    const run = await extract();
    const [approve, reject] = await Promise.all([
      call('POST', `/extractions/${run.id}/approve`),
      call('POST', `/extractions/${run.id}/reject`, { body: { reason: 'Duplicate' } }),
    ]);
    const approved = approve.status === 201;
    expect([approve.status, reject.status]).toEqual(approved ? [201, 409] : [409, 200]);
    expect(await prisma.title.count({ where: { title: 'Orchard of Glass' } })).toBe(approved ? 1 : 0);
  });

  it('resolves a blocker once and logs it once', async () => {
    const before = await getTitle('TTL-1001');
    expect(before.readiness).toBe('BLOCKED');
    const blocker = before.blockers.find((b) => b.status === 'OPEN')!;

    const results = await Promise.all([
      call('POST', `/blockers/${blocker.id}/resolve`),
      call('POST', `/blockers/${blocker.id}/resolve`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await getTitle('TTL-1001')).readiness).toBe('READY');
    expect(await prisma.auditLog.count({ where: { blockerId: blocker.id, action: 'BLOCKER_RESOLVED' } })).toBe(1);
  });

  it('keeps an unbroken before and after chain when edits overlap', async () => {
    const ratings = ['1+', '2+', '3+', '4+', '5+'];
    await Promise.all(ratings.map((ageRating) => call('PATCH', '/titles/TTL-1002', { body: { ageRating } })));

    const rows = await prisma.auditLog.findMany({
      where: { titleId: 'TTL-1002', action: 'TITLE_UPDATED' },
      orderBy: { id: 'asc' },
    });
    const changes = rows.map((r) => (r.diff as { ageRating: { before: string; after: string } }).ageRating);
    expect(changes).toHaveLength(ratings.length);
    expect(changes.map((c) => c.before)).toEqual(['12+', ...changes.slice(0, -1).map((c) => c.after)]);
    expect((await getTitle('TTL-1002')).ageRating).toBe(changes.at(-1)!.after);
  });
});
