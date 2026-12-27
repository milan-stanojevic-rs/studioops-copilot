import type { DashboardMetrics, TitleDetail } from '@studioops/shared';
import { describe, expect, it } from 'vitest';
import { seedDemo } from '../../src/demo/seed';
import { prisma } from '../../src/lib/prisma';
import { app, call, getTitle, useFreshDatabase } from './helpers';

useFreshDatabase();

describe('audit log', () => {
  const attempts = {
    update: () => prisma.$executeRaw`UPDATE "AuditLog" SET actor = 'someone.else' WHERE id = 1`,
    delete: () => prisma.$executeRaw`DELETE FROM "AuditLog" WHERE id = 1`,
    truncate: () => prisma.$executeRaw`TRUNCATE "AuditLog"`,
  };

  it.each(Object.entries(attempts))('rejects %s in the database itself', async (_name, attempt) => {
    const before = await prisma.auditLog.findMany();
    await expect(attempt()).rejects.toThrow('AuditLog is append-only');
    expect(await prisma.auditLog.findMany()).toEqual(before);
  });

  it('saves nothing when a change fails halfway', async () => {
    const before = await prisma.auditLog.count();
    const res = await call('PATCH', '/titles/TTL-9999', { body: { ageRating: '18+' } });
    expect(res.status).toBe(404);
    expect(await prisma.auditLog.count()).toBe(before);
  });

  it('keeps history when a title is archived', async () => {
    expect((await call('DELETE', '/titles/TTL-1008')).status).toBe(204);
    expect((await call('GET', '/titles/TTL-1008')).status).toBe(404);
    const last = await prisma.auditLog.findFirst({ where: { titleId: 'TTL-1008' }, orderBy: { id: 'desc' } });
    expect(last?.action).toBe('TITLE_ARCHIVED');
  });
});

describe('titles', () => {
  it('opens blockers for anything not confirmed on a new title', async () => {
    const { body } = await call<TitleDetail>('POST', '/titles', {
      body: { title: 'New Film', contentType: 'FILM', requiredLocales: ['pl-PL'] },
    });
    expect(body.readiness).toBe('BLOCKED');
    expect(body.blockers.map((b) => b.category).sort()).toEqual(['LEGAL', 'LOCALIZATION']);
  });

  it('opens and closes localization blockers when required locales change', async () => {
    await call('PATCH', '/titles/TTL-1002', { body: { requiredLocales: ['pl-PL', 'cs-CZ'] } });
    const added = await getTitle('TTL-1002');
    expect(added.blockers.find((b) => b.locale === 'cs-CZ')?.status).toBe('OPEN');

    await call('PATCH', '/titles/TTL-1002', { body: { requiredLocales: ['pl-PL'] } });
    const removed = await getTitle('TTL-1002');
    expect(removed.blockers.find((b) => b.locale === 'cs-CZ')).toMatchObject({
      status: 'RESOLVED',
      resolutionNote: 'cs-CZ is no longer required',
    });
  });
});

describe('demo reset', () => {
  it('restores the samples and locks the audit log again', async () => {
    await call('PATCH', '/titles/TTL-1001', { body: { title: 'Changed' } });
    await Promise.all([seedDemo(prisma, { reset: true }), seedDemo(prisma, { reset: true })]);

    expect((await getTitle('TTL-1001')).title).toBe('The Salt Cartographer');
    expect(await prisma.title.count()).toBe(10);
    await expect(attemptDelete()).rejects.toThrow('AuditLog is append-only');
  });

  it('leaves existing data alone when seeding without reset', async () => {
    await call('PATCH', '/titles/TTL-1001', { body: { title: 'Changed' } });
    expect(await seedDemo(prisma, { reset: false })).toBeNull();
    expect((await getTitle('TTL-1001')).title).toBe('Changed');
  });

  const attemptDelete = () => prisma.$executeRaw`DELETE FROM "AuditLog"`;
});

describe('reports', () => {
  it('counts readiness, blockers and AI validation from stored data', async () => {
    const { body } = await call<DashboardMetrics>('GET', '/metrics');
    expect(body).toMatchObject({
      totalTitles: 10,
      readiness: { READY: 3, NEEDS_REVIEW: 3, BLOCKED: 4 },
      openBlockersByCategory: { LEGAL: 1, LOCALIZATION: 5 },
      aiValidation: { totalRuns: 10, passedRuns: 8, passRate: 0.8 },
    });
  });

  it('streams a copilot answer whose citations match the database', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/copilot/stream',
      payload: { messages: [{ role: 'user', content: 'Which titles are blocked on localization and why?' }] },
    });
    const frames = res.body.trim().split('\n\n');
    const data = (name: string) =>
      frames.filter((f) => f.startsWith(`event: ${name}\n`)).map((f) => JSON.parse(f.split('\ndata: ')[1]!));
    const answer = data('delta').map((d) => d.text).join('');

    expect(answer).toContain('**The Salt Cartographer** (TTL-1001): blocked, launches ');
    expect(answer).toContain('Localization: pl-PL: subtitles in progress, dub missing (high severity, stops launch)');
    expect(data('citations')[0].items.map((c: { titleId: string }) => c.titleId)).toEqual(['TTL-1001', 'TTL-1009']);
    expect(data('citations')[0].unverifiedIds).toEqual([]);
    expect(data('done')).toHaveLength(1);
  });
});
