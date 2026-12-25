import { z } from 'zod';

export const AuditAction = z.enum([
  'TITLE_CREATED',
  'TITLE_UPDATED',
  'TITLE_ARCHIVED',
  'BLOCKER_OPENED',
  'BLOCKER_RESOLVED',
  'EXTRACTION_COMPLETED',
  'EXTRACTION_FAILED',
  'EXTRACTION_EDITED',
  'EXTRACTION_APPROVED',
  'EXTRACTION_REJECTED',
]);
export type AuditAction = z.infer<typeof AuditAction>;

export const AuditDiff = z.record(z.string(), z.object({ before: z.json(), after: z.json() }));
export type AuditDiff = z.infer<typeof AuditDiff>;

export const AuditEntry = z.object({
  id: z.number().int(),
  actor: z.string(),
  action: AuditAction,
  titleId: z.string().nullable(),
  blockerId: z.string().nullable(),
  extractionRunId: z.string().nullable(),
  diff: AuditDiff,
  createdAt: z.iso.datetime(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

export const ListAuditQuery = z.strictObject({
  titleId: z.string().optional(),
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListAuditQuery = z.infer<typeof ListAuditQuery>;
export const ListAuditResponse = z.object({
  items: z.array(AuditEntry),
  nextCursor: z.number().int().nullable(),
});
