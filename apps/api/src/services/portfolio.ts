import { BlockerCategory, ContentType, Market, ReadinessStatus, TitleId } from '@studioops/shared';
import { z } from 'zod';
import { daysUntil } from '../domain/readiness';
import type { Blocker, PrismaClient, Title } from '../generated/prisma/client';
import { toAuditEntry } from './audit';
import { toSummary } from './titles';

export const SearchTitlesInput = z.strictObject({
  readiness: z.array(ReadinessStatus).optional(),
  contentType: ContentType.optional(),
  markets: z.array(Market).optional().describe('Matches titles targeting any of these markets'),
  launchFrom: z.iso.date().optional().describe('Earliest launch date, inclusive'),
  launchTo: z.iso.date().optional().describe('Latest launch date, inclusive'),
  blockerCategory: BlockerCategory.optional().describe('Matches titles with an open blocker in this category'),
});
export type SearchTitlesInput = z.infer<typeof SearchTitlesInput>;

export const GetTitleInput = z.strictObject({ id: TitleId });

function toFacts(row: Title & { blockers: Blocker[] }, now: Date) {
  const { flags, openBlockerCount: _count, createdAt: _created, updatedAt: _updated, ...title } = toSummary(row);
  const blocking = new Set(flags.filter((f) => f.level === 'BLOCKING').map((f) => f.blockerId));
  return {
    ...title,
    daysToLaunch: row.targetLaunchDate ? daysUntil(row.targetLaunchDate, now) : null,
    openBlockers: row.blockers
      .filter((b) => b.status === 'OPEN')
      .map(({ id, category, severity, description, locale }) => ({
        id,
        category,
        severity,
        description,
        locale,
        blocking: blocking.has(id),
      })),
    missingMetadata: flags.filter((f) => !f.blockerId).map((f) => f.message),
  };
}
export type TitleFacts = ReturnType<typeof toFacts>;

export async function searchTitles(
  db: PrismaClient,
  input: SearchTitlesInput,
  now = new Date(),
): Promise<TitleFacts[]> {
  const rows = await db.title.findMany({
    where: {
      archivedAt: null,
      contentType: input.contentType,
      targetMarkets: input.markets?.length ? { hasSome: input.markets } : undefined,
      targetLaunchDate:
        input.launchFrom || input.launchTo
          ? {
              gte: input.launchFrom ? new Date(input.launchFrom) : undefined,
              lte: input.launchTo ? new Date(input.launchTo) : undefined,
            }
          : undefined,
      blockers: input.blockerCategory
        ? { some: { status: 'OPEN', category: input.blockerCategory } }
        : undefined,
    },
    include: { blockers: { where: { status: 'OPEN' } } },
    orderBy: [{ targetLaunchDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  });
  const facts = rows.map((row) => toFacts(row, now));
  return input.readiness?.length ? facts.filter((t) => input.readiness!.includes(t.readiness)) : facts;
}

export async function getTitleFacts(db: PrismaClient, id: string, now = new Date()) {
  const row = await db.title.findFirst({
    where: { id, archivedAt: null },
    include: { blockers: true, auditLogs: { orderBy: { id: 'desc' }, take: 10 } },
  });
  if (!row) return null;
  return {
    ...toFacts(row, now),
    resolvedBlockers: row.blockers
      .filter((b) => b.status === 'RESOLVED')
      .map((b) => ({
        category: b.category,
        description: b.description,
        resolvedBy: b.resolvedBy,
        resolvedAt: b.resolvedAt?.toISOString() ?? null,
        note: b.resolutionNote,
      })),
    recentChanges: row.auditLogs.map(toAuditEntry).map(({ actor, action, diff, createdAt }) => ({
      actor,
      action,
      diff,
      createdAt,
    })),
  };
}
