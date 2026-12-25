import { z } from 'zod';
import { BlockerCategory, ReadinessStatus } from './common';

export const DashboardMetrics = z.object({
  totalTitles: z.number().int(),
  readiness: z.record(ReadinessStatus, z.number().int()),
  openBlockersByCategory: z.record(BlockerCategory, z.number().int()),
  aiValidation: z.object({
    totalRuns: z.number().int(),
    passedRuns: z.number().int(),
    passRate: z.number().min(0).max(1).nullable(),
  }),
});
export type DashboardMetrics = z.infer<typeof DashboardMetrics>;
