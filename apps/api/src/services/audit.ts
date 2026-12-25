import type { AuditAction, AuditDiff, AuditEntry, ListAuditQuery } from '@studioops/shared';
import type { AuditLog, Prisma, PrismaClient } from '../generated/prisma/client';

export interface AuditInput {
  actor: string;
  action: AuditAction;
  titleId?: string;
  blockerId?: string;
  extractionRunId?: string;
  diff: AuditDiff;
}

export const writeAudit = (tx: Prisma.TransactionClient, entry: AuditInput) =>
  tx.auditLog.create({ data: entry });

export function diffOf(before: AuditDiffSide, after: AuditDiffSide): AuditDiff {
  const diff: AuditDiff = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const b = before[key] ?? null;
    const a = after[key] ?? null;
    if (JSON.stringify(b) !== JSON.stringify(a)) diff[key] = { before: b, after: a };
  }
  return diff;
}

type AuditDiffSide = Record<string, AuditDiff[string]['before']>;

export const toAuditEntry = (row: AuditLog): AuditEntry => ({
  ...row,
  diff: row.diff as AuditDiff,
  createdAt: row.createdAt.toISOString(),
});

export async function listAudit(db: PrismaClient, { titleId, cursor, limit }: ListAuditQuery) {
  const rows = await db.auditLog.findMany({
    where: { titleId, id: cursor ? { lt: cursor } : undefined },
    orderBy: { id: 'desc' },
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  return {
    items: page.map(toAuditEntry),
    nextCursor: rows.length > limit ? page.at(-1)!.id : null,
  };
}
