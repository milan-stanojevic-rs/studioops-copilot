import { z } from 'zod';
import { AuditEntry } from './audit';
import {
  BlockerCategory,
  BlockerSource,
  ContentType,
  Locale,
  Market,
  ReadinessFlag,
  ReadinessStatus,
  Severity,
  TitleId,
  uniqueList,
} from './common';

export const AssetStatus = z.enum(['READY', 'IN_PROGRESS', 'MISSING', 'NOT_REQUIRED', 'NOT_STATED']);
export type AssetStatus = z.infer<typeof AssetStatus>;

export const LocaleAssets = z.object({
  locale: Locale,
  subtitles: AssetStatus,
  dub: AssetStatus,
});
export type LocaleAssets = z.infer<typeof LocaleAssets>;

export const Blocker = z.object({
  id: z.string(),
  titleId: TitleId,
  category: BlockerCategory,
  severity: Severity,
  source: BlockerSource,
  description: z.string(),
  locale: Locale.nullable(),
  status: z.enum(['OPEN', 'RESOLVED']),
  createdAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
  resolvedBy: z.string().nullable(),
  resolutionNote: z.string().nullable(),
});
export type Blocker = z.infer<typeof Blocker>;

const titleFields = {
  title: z.string().trim().min(1).max(200),
  contentType: ContentType,
  targetLaunchDate: z.iso.date().nullable(),
  targetMarkets: uniqueList(Market),
  requiredLocales: uniqueList(Locale),
  ageRating: z.string().trim().min(1).max(20).nullable(),
  dependencies: z.array(z.string().trim().min(1).max(300)),
};

export const CreateTitleInput = z.strictObject({
  ...titleFields,
  targetLaunchDate: titleFields.targetLaunchDate.default(null),
  targetMarkets: titleFields.targetMarkets.default([]),
  requiredLocales: titleFields.requiredLocales.default([]),
  ageRating: titleFields.ageRating.default(null),
  dependencies: titleFields.dependencies.default([]),
  legalCleared: z.boolean().default(false),
  localization: z.array(LocaleAssets).default([]),
});
export type CreateTitleInput = z.infer<typeof CreateTitleInput>;

export const UpdateTitleInput = z
  .strictObject(titleFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
export type UpdateTitleInput = z.infer<typeof UpdateTitleInput>;

export const ResolveBlockerInput = z.strictObject({ note: z.string().trim().min(1).max(500).optional() });

export const ListTitlesQuery = z.strictObject({
  readiness: ReadinessStatus.optional(),
  contentType: ContentType.optional(),
  market: Market.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
export type ListTitlesQuery = z.infer<typeof ListTitlesQuery>;

export const TitleSummary = z.object({
  id: TitleId,
  ...titleFields,
  readiness: ReadinessStatus,
  flags: z.array(ReadinessFlag),
  openBlockerCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type TitleSummary = z.infer<typeof TitleSummary>;

export const TitleDetail = TitleSummary.extend({
  blockers: z.array(Blocker),
  auditLog: z.array(AuditEntry),
});
export type TitleDetail = z.infer<typeof TitleDetail>;

export const ListTitlesResponse = z.object({ items: z.array(TitleSummary), total: z.number().int() });
export type ListTitlesResponse = z.infer<typeof ListTitlesResponse>;
