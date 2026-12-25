import { BlockerCategory, type DashboardMetrics, ReadinessStatus } from '@studioops/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { listTitles } from './titles';

const zeros = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

export async function getMetrics(db: PrismaClient): Promise<DashboardMetrics> {
  const [titles, blockers, totalRuns, passedRuns] = await Promise.all([
    listTitles(db, {}),
    db.blocker.groupBy({
      by: ['category'],
      where: { status: 'OPEN', title: { archivedAt: null } },
      _count: true,
    }),
    // Runs that failed because the AI call itself failed say nothing about output quality.
    db.extractionRun.count({ where: { error: null } }),
    db.extractionRun.count({ where: { error: null, schemaValid: true } }),
  ]);

  const readiness = zeros(ReadinessStatus.options);
  for (const title of titles) readiness[title.readiness] += 1;

  const openBlockersByCategory = zeros(BlockerCategory.options);
  for (const { category, _count } of blockers) openBlockersByCategory[category] = _count;

  return {
    totalTitles: titles.length,
    readiness,
    openBlockersByCategory,
    aiValidation: { totalRuns, passedRuns, passRate: totalRuns > 0 ? passedRuns / totalRuns : null },
  };
}
