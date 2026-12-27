import { ExtractedBrief, type LocaleAssets } from '@studioops/shared';
import { deriveIntakeBlockers, evaluateBrief } from '../domain/readiness';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { type AuditInput, diffOf } from '../services/audit';
import { failedBriefs, pendingBrief, rejectedBrief, type SeedTitle, seedTitles } from './data';

const DAY = 86_400_000;
const MINUTE = 60_000;

const ago = (days: number, offsetMinutes = 0) => new Date(Date.now() - days * DAY + offsetMinutes * MINUTE);
const launchDate = (inDays: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + inDays));
};
const dateString = (d: Date) => d.toISOString().slice(0, 10);

type SeedAudit = AuditInput & { createdAt: Date };

function toExtracted(t: SeedTitle): ExtractedBrief {
  return ExtractedBrief.parse({
    title: t.title,
    contentType: t.contentType,
    targetLaunchDate: dateString(launchDate(t.launchInDays)),
    targetMarkets: t.markets,
    requiredLocales: Object.keys(t.locales),
    ageRating: t.ageRating,
    risks: t.risks.map(({ category, severity, description, locale }) => ({
      category,
      severity,
      description,
      locale: locale ?? null,
    })),
    dependencies: t.dependencies,
    legalCleared: t.legalCleared,
    localization: toLocalization(t),
  });
}

const toLocalization = (t: SeedTitle): LocaleAssets[] =>
  Object.entries(t.locales).map(([locale, [subtitles, dub]]) => ({ locale, subtitles, dub }));

function snapshot(brief: ExtractedBrief, at: Date) {
  const { status, flags } = evaluateBrief(brief, at);
  return { readiness: status, flags };
}

async function clear(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`ALTER TABLE "AuditLog" DISABLE TRIGGER USER`;
  await tx.$executeRaw`TRUNCATE "AuditLog", "ExtractionRun", "Blocker", "Title" RESTART IDENTITY`;
  await tx.$executeRaw`ALTER TABLE "AuditLog" ENABLE TRIGGER USER`;
}

async function seedTitle(tx: Prisma.TransactionClient, t: SeedTitle, audit: SeedAudit[]) {
  const createdAt = ago(t.createdDaysAgo);
  const requiredLocales = Object.keys(t.locales);
  const fields = {
    title: t.title,
    contentType: t.contentType,
    targetMarkets: t.markets,
    requiredLocales,
    ageRating: t.ageRating,
    dependencies: t.dependencies,
  };

  const { id: titleId } = await tx.title.create({
    data: { ...fields, targetLaunchDate: launchDate(t.launchInDays), createdAt },
  });

  if (t.brief) {
    const extracted = toExtracted(t);
    const run = await tx.extractionRun.create({
      data: {
        titleId,
        status: 'APPROVED',
        mode: 'DEMO',
        sourceText: t.brief,
        rawOutput: extracted,
        extracted,
        schemaValid: true,
        ...snapshot(extracted, createdAt),
        reviewedBy: t.createdBy,
        reviewedAt: createdAt,
        createdAt: ago(t.createdDaysAgo, -12),
      },
    });
    const link = { titleId, extractionRunId: run.id };
    audit.push(
      {
        ...link,
        actor: 'ai.intake',
        action: 'EXTRACTION_COMPLETED',
        diff: diffOf({}, { status: 'PENDING_REVIEW', readiness: run.readiness }),
        createdAt: ago(t.createdDaysAgo, -12),
      },
      {
        ...link,
        actor: t.createdBy,
        action: 'EXTRACTION_APPROVED',
        diff: diffOf({ status: 'PENDING_REVIEW' }, { status: 'APPROVED' }),
        createdAt,
      },
    );
  }

  audit.push({
    actor: t.createdBy,
    action: 'TITLE_CREATED',
    titleId,
    diff: diffOf(
      {},
      {
        ...fields,
        targetLaunchDate: dateString(launchDate(t.reschedule?.previousLaunchInDays ?? t.launchInDays)),
        legalCleared: t.legalCleared,
      },
    ),
    createdAt: ago(t.createdDaysAgo, 1),
  });

  const ruleBlockers = deriveIntakeBlockers({
    legalCleared: t.legalCleared,
    requiredLocales,
    localization: toLocalization(t),
  }).map((b) => ({ ...b, source: 'RULE' as const, resolved: t.resolutions?.[b.locale ?? b.category] }));
  const riskBlockers = t.risks.map((r) => ({
    ...r,
    locale: r.locale ?? null,
    source: t.brief ? ('AI' as const) : ('OPERATOR' as const),
  }));

  for (const { resolved, ...draft } of [...ruleBlockers, ...riskBlockers]) {
    const openedAt = ago(t.createdDaysAgo, 2);
    const blocker = await tx.blocker.create({
      data: {
        ...draft,
        titleId,
        createdAt: openedAt,
        ...(resolved && {
          status: 'RESOLVED',
          resolvedAt: ago(resolved.daysAgo),
          resolvedBy: resolved.by,
          resolutionNote: resolved.note,
        }),
      },
    });
    audit.push({
      actor: t.createdBy,
      action: 'BLOCKER_OPENED',
      titleId,
      blockerId: blocker.id,
      diff: diffOf({}, { ...draft, status: 'OPEN' }),
      createdAt: openedAt,
    });
    if (resolved) {
      audit.push({
        actor: resolved.by,
        action: 'BLOCKER_RESOLVED',
        titleId,
        blockerId: blocker.id,
        diff: diffOf({ status: 'OPEN' }, { status: 'RESOLVED', resolutionNote: resolved.note }),
        createdAt: ago(resolved.daysAgo),
      });
    }
  }

  if (t.reschedule) {
    audit.push({
      actor: t.reschedule.by,
      action: 'TITLE_UPDATED',
      titleId,
      diff: diffOf(
        { targetLaunchDate: dateString(launchDate(t.reschedule.previousLaunchInDays)) },
        { targetLaunchDate: dateString(launchDate(t.launchInDays)) },
      ),
      createdAt: ago(t.reschedule.daysAgo),
    });
  }
}

async function seedUnlinkedRuns(tx: Prisma.TransactionClient, audit: SeedAudit[]) {
  const pending = ExtractedBrief.parse({
    title: 'Glass Harbour',
    contentType: 'SERIES',
    targetLaunchDate: dateString(launchDate(pendingBrief.launchInDays)),
    targetMarkets: ['PL', 'DE'],
    requiredLocales: ['pl-PL', 'de-DE'],
    ageRating: '16+',
    risks: [],
    dependencies: ['Location release for the harbour scenes'],
    legalCleared: false,
    localization: [
      { locale: 'pl-PL', subtitles: 'READY', dub: 'NOT_REQUIRED' },
      { locale: 'de-DE', subtitles: 'IN_PROGRESS', dub: 'NOT_REQUIRED' },
    ],
  });
  const duplicate = toExtracted(seedTitles.find((t) => t.title === 'Kitchen of Small Wars')!);

  const reviewed = [
    { ...pendingBrief, extracted: pending, status: 'PENDING_REVIEW' as const, reason: null },
    { ...rejectedBrief, extracted: duplicate, status: 'REJECTED' as const },
  ];
  for (const { daysAgo, text, extracted, status, reason } of reviewed) {
    const createdAt = ago(daysAgo);
    const reviewedAt = reason ? ago(daysAgo, 25) : null;
    const run = await tx.extractionRun.create({
      data: {
        status,
        mode: 'DEMO',
        sourceText: text,
        rawOutput: extracted,
        extracted,
        schemaValid: true,
        ...snapshot(extracted, createdAt),
        reviewedBy: reason ? 'sofia.mendes' : null,
        reviewedAt,
        createdAt,
      },
    });
    audit.push({
      actor: 'ai.intake',
      action: 'EXTRACTION_COMPLETED',
      extractionRunId: run.id,
      diff: diffOf({}, { status: 'PENDING_REVIEW', readiness: run.readiness }),
      createdAt,
    });
    if (reviewedAt) {
      audit.push({
        actor: 'sofia.mendes',
        action: 'EXTRACTION_REJECTED',
        extractionRunId: run.id,
        diff: diffOf({ status: 'PENDING_REVIEW' }, { status: 'REJECTED', reason }),
        createdAt: reviewedAt,
      });
    }
  }

  for (const { daysAgo, text, errors } of failedBriefs) {
    const createdAt = ago(daysAgo);
    const run = await tx.extractionRun.create({
      data: { status: 'FAILED', mode: 'DEMO', sourceText: text, schemaValid: false, validationErrors: errors, createdAt },
    });
    audit.push({
      actor: 'ai.intake',
      action: 'EXTRACTION_FAILED',
      extractionRunId: run.id,
      diff: diffOf({}, { status: 'FAILED', validationErrors: errors }),
      createdAt,
    });
  }
}

/** Loads the sample data. Without `reset`, a database that already has titles is left alone. */
export async function seedDemo(db: PrismaClient, { reset }: { reset: boolean }) {
  return db.$transaction(
    async (tx) => {
      // Makes simultaneous resets, or two starting servers, run one after the other.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(727401)`;
      if (!reset && (await tx.title.count()) > 0) return null;

      await clear(tx);
      const audit: SeedAudit[] = [];
      for (const t of seedTitles) await seedTitle(tx, t, audit);
      await seedUnlinkedRuns(tx, audit);
      audit.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      await tx.auditLog.createMany({ data: audit });
      return { titles: seedTitles.length, auditEntries: audit.length };
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}
