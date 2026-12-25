import { z } from 'zod';
import { BlockerCategory, ContentType, Locale, Market, ReadinessFlag, ReadinessStatus, Severity, uniqueList } from './common';
import { LocaleAssets } from './title';

export const ExtractedRisk = z.strictObject({
  description: z.string().min(1).max(500),
  category: BlockerCategory,
  severity: Severity,
  locale: Locale.nullable(),
});
export type ExtractedRisk = z.infer<typeof ExtractedRisk>;

export const ExtractionStatus = z.enum(['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'FAILED']);
export type ExtractionStatus = z.infer<typeof ExtractionStatus>;

// Every key is required so the model must return null instead of dropping a field.
const briefFields = {
  title: z.string().trim().min(1).max(200),
  contentType: ContentType,
  targetLaunchDate: z.iso.date().nullable(),
  targetMarkets: uniqueList(Market),
  requiredLocales: uniqueList(Locale),
  ageRating: z.string().trim().min(1).max(20).nullable(),
  risks: z.array(ExtractedRisk),
  dependencies: z.array(z.string().trim().min(1).max(300)),
  legalCleared: z.boolean(),
  localization: z.array(LocaleAssets),
};

export const ExtractedBrief = z.strictObject(briefFields).superRefine((brief, ctx) => {
  brief.localization.forEach(({ locale }, i) => {
    if (!brief.requiredLocales.includes(locale)) {
      ctx.addIssue({
        code: 'custom',
        path: ['localization', i, 'locale'],
        message: `${locale} is not listed in requiredLocales`,
      });
    }
  });
});
export type ExtractedBrief = z.infer<typeof ExtractedBrief>;

export const CreateExtractionInput = z.strictObject({ brief: z.string().trim().min(40).max(20_000) });
export const EditExtractionInput = z
  .strictObject(briefFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');
export type EditExtractionInput = z.infer<typeof EditExtractionInput>;
export const ListExtractionsQuery = z.strictObject({ status: ExtractionStatus.optional() });
export const RejectExtractionInput = z.strictObject({ reason: z.string().trim().min(1).max(500) });

export const ExtractionRun = z.object({
  id: z.string(),
  status: ExtractionStatus,
  mode: z.enum(['LIVE', 'DEMO']),
  model: z.string().nullable(),
  sourceText: z.string(),
  extracted: ExtractedBrief.nullable(),
  schemaValid: z.boolean(),
  validationErrors: z.array(z.object({ path: z.string(), message: z.string() })),
  error: z.string().nullable(),
  attempts: z.number().int(),
  readiness: ReadinessStatus.nullable(),
  flags: z.array(ReadinessFlag),
  titleId: z.string().nullable(),
  reviewedBy: z.string().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  latencyMs: z.number().int().nullable(),
  createdAt: z.iso.datetime(),
});
export type ExtractionRun = z.infer<typeof ExtractionRun>;

export const ListExtractionsResponse = z.object({ items: z.array(ExtractionRun) });
