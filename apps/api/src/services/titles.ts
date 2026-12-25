import type {
  Blocker as BlockerDto,
  BlockerSource,
  CreateTitleInput,
  ListTitlesQuery,
  TitleDetail,
  TitleSummary,
  UpdateTitleInput,
} from '@studioops/shared';
import { type BlockerDraft, deriveIntakeBlockers, evaluateReadiness } from '../domain/readiness';
import type { Blocker, Prisma, PrismaClient, Title } from '../generated/prisma/client';
import { HttpError, notFound } from '../lib/errors';
import { diffOf, toAuditEntry, writeAudit } from './audit';

type TitleWithBlockers = Title & { blockers: Blocker[] };

const toDate = (value: string | null) => (value ? new Date(value) : null);
const toDateString = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

const editableFields = (row: Title) => ({
  title: row.title,
  contentType: row.contentType,
  targetLaunchDate: toDateString(row.targetLaunchDate),
  targetMarkets: row.targetMarkets,
  requiredLocales: row.requiredLocales,
  ageRating: row.ageRating,
  dependencies: row.dependencies,
});

export const toBlocker = (row: Blocker): BlockerDto => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  resolvedAt: row.resolvedAt?.toISOString() ?? null,
});

export function toSummary(row: TitleWithBlockers): TitleSummary {
  const openBlockers = row.blockers.filter((b) => b.status === 'OPEN');
  const { status, flags } = evaluateReadiness({ ...row, openBlockers });
  return {
    id: row.id,
    ...editableFields(row),
    readiness: status,
    flags,
    openBlockerCount: openBlockers.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listTitles(db: PrismaClient, query: ListTitlesQuery): Promise<TitleSummary[]> {
  const rows = await db.title.findMany({
    where: {
      archivedAt: null,
      contentType: query.contentType,
      targetMarkets: query.market ? { has: query.market } : undefined,
      title: query.q ? { contains: query.q, mode: 'insensitive' } : undefined,
    },
    include: { blockers: { where: { status: 'OPEN' } } },
    orderBy: [{ targetLaunchDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  });
  const items = rows.map(toSummary);
  return query.readiness ? items.filter((t) => t.readiness === query.readiness) : items;
}

export async function getTitle(db: PrismaClient, id: string): Promise<TitleDetail> {
  const row = await db.title.findFirst({
    where: { id, archivedAt: null },
    include: {
      blockers: { orderBy: [{ status: 'asc' }, { createdAt: 'desc' }] },
      auditLogs: { orderBy: { id: 'desc' }, take: 50 },
    },
  });
  if (!row) throw notFound(`Title ${id}`);
  return {
    ...toSummary(row),
    blockers: row.blockers.map(toBlocker),
    auditLog: row.auditLogs.map(toAuditEntry),
  };
}

export async function openBlockers(
  tx: Prisma.TransactionClient,
  titleId: string,
  drafts: BlockerDraft[],
  source: BlockerSource,
  actor: string,
) {
  for (const draft of drafts) {
    const blocker = await tx.blocker.create({ data: { ...draft, titleId, source } });
    await writeAudit(tx, {
      actor,
      action: 'BLOCKER_OPENED',
      titleId,
      blockerId: blocker.id,
      diff: diffOf({}, { ...draft, status: 'OPEN' }),
    });
  }
}

export async function insertTitle(tx: Prisma.TransactionClient, input: CreateTitleInput, actor: string) {
  const { legalCleared, localization, ...fields } = input;
  const row = await tx.title.create({
    data: { ...fields, targetLaunchDate: toDate(fields.targetLaunchDate) },
  });
  await writeAudit(tx, {
    actor,
    action: 'TITLE_CREATED',
    titleId: row.id,
    diff: diffOf({}, { ...editableFields(row), legalCleared }),
  });
  const drafts = deriveIntakeBlockers({ legalCleared, localization, requiredLocales: row.requiredLocales });
  await openBlockers(tx, row.id, drafts, 'RULE', actor);
  return row.id;
}

export async function createTitle(db: PrismaClient, input: CreateTitleInput, actor: string) {
  const id = await db.$transaction((tx) => insertTitle(tx, input, actor));
  return getTitle(db, id);
}

// Locks the row so concurrent edits cannot record a stale "before" value.
async function lockTitle(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Title" WHERE id = ${id} FOR UPDATE`;
  const row = await tx.title.findFirst({ where: { id, archivedAt: null } });
  if (!row) throw notFound(`Title ${id}`);
  return row;
}

async function closeBlocker(tx: Prisma.TransactionClient, blocker: Blocker, note: string | null, actor: string) {
  await tx.blocker.update({
    where: { id: blocker.id },
    data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: actor, resolutionNote: note },
  });
  await writeAudit(tx, {
    actor,
    action: 'BLOCKER_RESOLVED',
    titleId: blocker.titleId,
    blockerId: blocker.id,
    diff: diffOf({ status: 'OPEN' }, { status: 'RESOLVED', resolutionNote: note }),
  });
}

export async function resolveBlocker(db: PrismaClient, id: string, note: string | null, actor: string) {
  const titleId = await db.$transaction(async (tx) => {
    const found = await tx.blocker.findUnique({ where: { id } });
    if (!found) throw notFound(`Blocker ${id}`);
    await lockTitle(tx, found.titleId);
    const blocker = await tx.blocker.findUniqueOrThrow({ where: { id } });
    if (blocker.status === 'RESOLVED') throw new HttpError(409, 'CONFLICT', 'This blocker is already resolved');
    await closeBlocker(tx, blocker, note, actor);
    return blocker.titleId;
  });
  return getTitle(db, titleId);
}

export async function updateTitle(db: PrismaClient, id: string, input: UpdateTitleInput, actor: string) {
  await db.$transaction(async (tx) => {
    const before = await lockTitle(tx, id);
    const diff = diffOf(editableFields(before), { ...editableFields(before), ...input });
    if (Object.keys(diff).length === 0) return;

    const { targetLaunchDate, ...rest } = input;
    const after = await tx.title.update({
      where: { id },
      data: {
        ...rest,
        targetLaunchDate: targetLaunchDate === undefined ? undefined : toDate(targetLaunchDate),
      },
    });
    await writeAudit(tx, { actor, action: 'TITLE_UPDATED', titleId: id, diff });

    const added = after.requiredLocales.filter((l) => !before.requiredLocales.includes(l));
    const removed = before.requiredLocales.filter((l) => !after.requiredLocales.includes(l));
    await openBlockers(
      tx,
      id,
      deriveIntakeBlockers({ legalCleared: true, localization: [], requiredLocales: added }),
      'RULE',
      actor,
    );

    const obsolete = await tx.blocker.findMany({
      where: { titleId: id, status: 'OPEN', category: 'LOCALIZATION', locale: { in: removed } },
    });
    for (const blocker of obsolete) {
      await closeBlocker(tx, blocker, `${blocker.locale} is no longer required`, actor);
    }
  });
  return getTitle(db, id);
}

export async function archiveTitle(db: PrismaClient, id: string, actor: string) {
  await db.$transaction(async (tx) => {
    await lockTitle(tx, id);
    const archivedAt = new Date();
    await tx.title.update({ where: { id }, data: { archivedAt } });
    await writeAudit(tx, {
      actor,
      action: 'TITLE_ARCHIVED',
      titleId: id,
      diff: diffOf({ archivedAt: null }, { archivedAt: archivedAt.toISOString() }),
    });
  });
}
