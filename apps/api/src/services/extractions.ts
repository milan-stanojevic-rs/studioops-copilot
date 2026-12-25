import {
  type EditExtractionInput,
  ExtractedBrief,
  type ExtractionRun as ExtractionRunDto,
  type ExtractionStatus,
  type ReadinessFlag,
} from '@studioops/shared';
import { anthropic } from '../ai/client';
import { demoExtractor } from '../ai/demo-extraction';
import { claudeExtractor, runExtraction, type ValidationIssue } from '../ai/extraction';
import { evaluateBrief } from '../domain/readiness';
import { type ExtractionRun, Prisma, type PrismaClient } from '../generated/prisma/client';
import { env } from '../lib/env';
import { HttpError, notFound } from '../lib/errors';
import { diffOf, writeAudit } from './audit';
import { getTitle, insertTitle, openBlockers } from './titles';

const toExtractionRun = (row: ExtractionRun): ExtractionRunDto => ({
  id: row.id,
  status: row.status,
  mode: row.mode,
  model: row.model,
  sourceText: row.sourceText,
  extracted: row.extracted as ExtractedBrief | null,
  schemaValid: row.schemaValid,
  validationErrors: row.validationErrors as unknown as ValidationIssue[],
  error: row.error,
  attempts: row.attempts,
  readiness: row.readiness,
  flags: row.flags as unknown as ReadinessFlag[],
  titleId: row.titleId,
  reviewedBy: row.reviewedBy,
  reviewedAt: row.reviewedAt?.toISOString() ?? null,
  latencyMs: row.latencyMs,
  createdAt: row.createdAt.toISOString(),
});

export async function createExtraction(
  db: PrismaClient,
  brief: string,
  actor: string,
  onError: (err: unknown) => void,
) {
  const startedAt = performance.now();
  const outcome = anthropic
    ? await runExtraction(claudeExtractor(anthropic, env.ANTHROPIC_MODEL), brief, 2)
    : await runExtraction(demoExtractor, brief, 1);
  const latencyMs = Math.round(performance.now() - startedAt);
  if (outcome.cause) onError(outcome.cause);

  const { extracted, validationErrors, error } = outcome;
  const verdict = extracted ? evaluateBrief(extracted) : null;
  const status = extracted ? 'PENDING_REVIEW' : 'FAILED';

  const row = await db.$transaction(async (tx) => {
    const run = await tx.extractionRun.create({
      data: {
        status,
        mode: anthropic ? 'LIVE' : 'DEMO',
        model: anthropic ? env.ANTHROPIC_MODEL : null,
        sourceText: brief,
        rawOutput: outcome.rawOutput === null ? Prisma.DbNull : (outcome.rawOutput as Prisma.InputJsonValue),
        extracted: extracted ?? Prisma.DbNull,
        schemaValid: extracted !== null,
        validationErrors: validationErrors as unknown as Prisma.InputJsonValue,
        error,
        attempts: outcome.attempts,
        readiness: verdict?.status,
        flags: verdict?.flags ?? [],
        inputTokens: outcome.inputTokens,
        outputTokens: outcome.outputTokens,
        latencyMs,
      },
    });
    await writeAudit(tx, {
      actor: 'ai.intake',
      action: extracted ? 'EXTRACTION_COMPLETED' : 'EXTRACTION_FAILED',
      extractionRunId: run.id,
      diff: diffOf(
        {},
        extracted
          ? { status, readiness: run.readiness, submittedBy: actor }
          : { status, error, validationErrors: validationErrors.map((i) => ({ ...i })), submittedBy: actor },
      ),
    });
    return run;
  });
  return toExtractionRun(row);
}

export async function listExtractions(db: PrismaClient, status?: ExtractionStatus) {
  const rows = await db.extractionRun.findMany({ where: { status }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map(toExtractionRun);
}

export async function getExtraction(db: PrismaClient, id: string) {
  const row = await db.extractionRun.findUnique({ where: { id } });
  if (!row) throw notFound(`Extraction ${id}`);
  return toExtractionRun(row);
}

async function lockPendingRun(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "ExtractionRun" WHERE id = ${id} FOR UPDATE`;
  const run = await tx.extractionRun.findUnique({ where: { id } });
  if (!run) throw notFound(`Extraction ${id}`);
  if (run.status !== 'PENDING_REVIEW') {
    throw new HttpError(409, 'CONFLICT', 'This extraction is no longer waiting for review');
  }
  return { run, extracted: ExtractedBrief.parse(run.extracted) };
}

export async function editExtraction(db: PrismaClient, id: string, input: EditExtractionInput, actor: string) {
  const row = await db.$transaction(async (tx) => {
    const { run, extracted } = await lockPendingRun(tx, id);
    const next = ExtractedBrief.parse({ ...extracted, ...input });
    const diff = diffOf(extracted, next);
    if (Object.keys(diff).length === 0) return run;

    const { status: readiness, flags } = evaluateBrief(next);
    await writeAudit(tx, { actor, action: 'EXTRACTION_EDITED', extractionRunId: id, diff });
    return tx.extractionRun.update({ where: { id }, data: { extracted: next, readiness, flags } });
  });
  return toExtractionRun(row);
}

export async function approveExtraction(db: PrismaClient, id: string, actor: string) {
  const titleId = await db.$transaction(async (tx) => {
    const { extracted } = await lockPendingRun(tx, id);
    const { risks, ...titleInput } = extracted;
    const newTitleId = await insertTitle(tx, titleInput, actor);
    await openBlockers(tx, newTitleId, risks, 'AI', actor);
    await tx.extractionRun.update({
      where: { id },
      data: { status: 'APPROVED', titleId: newTitleId, reviewedBy: actor, reviewedAt: new Date() },
    });
    await writeAudit(tx, {
      actor,
      action: 'EXTRACTION_APPROVED',
      titleId: newTitleId,
      extractionRunId: id,
      diff: diffOf({ status: 'PENDING_REVIEW' }, { status: 'APPROVED' }),
    });
    return newTitleId;
  });
  return getTitle(db, titleId);
}

export async function rejectExtraction(db: PrismaClient, id: string, reason: string, actor: string) {
  const row = await db.$transaction(async (tx) => {
    await lockPendingRun(tx, id);
    await writeAudit(tx, {
      actor,
      action: 'EXTRACTION_REJECTED',
      extractionRunId: id,
      diff: diffOf({ status: 'PENDING_REVIEW' }, { status: 'REJECTED', reason }),
    });
    return tx.extractionRun.update({
      where: { id },
      data: { status: 'REJECTED', reviewedBy: actor, reviewedAt: new Date() },
    });
  });
  return toExtractionRun(row);
}
