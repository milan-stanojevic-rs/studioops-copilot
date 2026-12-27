import { z } from 'zod';

export const ContentType = z.enum(['SERIES', 'FILM', 'GAME']);
export type ContentType = z.infer<typeof ContentType>;

export const ReadinessStatus = z.enum(['READY', 'NEEDS_REVIEW', 'BLOCKED']);
export type ReadinessStatus = z.infer<typeof ReadinessStatus>;

export const Severity = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type Severity = z.infer<typeof Severity>;

export const BlockerCategory = z.enum([
  'LEGAL',
  'LOCALIZATION',
  'RATING',
  'TECHNICAL',
  'MARKETING',
  'DEPENDENCY',
]);
export type BlockerCategory = z.infer<typeof BlockerCategory>;

export const BlockerSource = z.enum(['RULE', 'AI', 'OPERATOR']);
export type BlockerSource = z.infer<typeof BlockerSource>;

export const Market = z.string().regex(/^[A-Z]{2}$/, 'Use an ISO 3166 code such as PL');
export const Locale = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|\d{3}))?$/, 'Use a BCP 47 tag such as pl-PL');
export const TitleId = z.string().regex(/^TTL-\d+$/, 'Use an ID such as TTL-1001');

export const uniqueList = <T extends z.ZodType<string>>(item: T) =>
  z.array(item).refine((v) => new Set(v).size === v.length, 'Values must be unique');

/** Any high-severity blocker blocks a title this close to launch. */
export const NEAR_LAUNCH_DAYS = 14;
/** A high-severity localization gap blocks a title this close to launch. */
export const LOCALIZATION_LOCK_DAYS = 30;

export const ReadinessFlag = z.object({
  code: z.enum([
    'LEGAL_CLEARANCE_MISSING',
    'LOCALIZATION_INCOMPLETE',
    'HIGH_RISK_NEAR_LAUNCH',
    'OPEN_BLOCKER',
    'LAUNCH_DATE_MISSING',
    'LAUNCH_DATE_PASSED',
    'AGE_RATING_MISSING',
    'MARKETS_MISSING',
    'LOCALES_MISSING',
  ]),
  level: z.enum(['BLOCKING', 'WARNING']),
  message: z.string(),
  blockerId: z.string().nullable(),
});
export type ReadinessFlag = z.infer<typeof ReadinessFlag>;

export const ApiError = z.object({
  error: z.object({
    code: z.enum(['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT', 'BAD_REQUEST', 'RATE_LIMITED', 'DATABASE_UNAVAILABLE', 'INTERNAL_ERROR']),
    message: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

export const ResetDemoResponse = z.object({ titles: z.number().int(), auditEntries: z.number().int() });
export type ResetDemoResponse = z.infer<typeof ResetDemoResponse>;

export const HealthResponse = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  aiMode: z.enum(['LIVE', 'DEMO']),
  canReset: z.boolean(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
