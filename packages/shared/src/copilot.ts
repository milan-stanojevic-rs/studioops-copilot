import { z } from 'zod';
import { BlockerCategory, ReadinessStatus, Severity, TitleId } from './common';

export const CopilotRequest = z.strictObject({
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(8_000) }))
    .min(1)
    .max(20)
    .refine((m) => m[0]?.role === 'user', 'The first message must come from the user')
    .refine((m) => m.at(-1)?.role === 'user', 'The last message must come from the user'),
  titleId: TitleId.optional(),
});
export type CopilotRequest = z.infer<typeof CopilotRequest>;

export const Citation = z.object({
  titleId: TitleId,
  title: z.string(),
  readiness: ReadinessStatus,
  blockers: z.array(
    z.object({ id: z.string(), category: BlockerCategory, severity: Severity, description: z.string() }),
  ),
});
export type Citation = z.infer<typeof Citation>;

export const CopilotEvent = z.discriminatedUnion('event', [
  z.object({ event: z.literal('meta'), data: z.object({ mode: z.enum(['LIVE', 'DEMO']) }) }),
  z.object({
    event: z.literal('tool'),
    data: z.object({ name: z.string(), input: z.record(z.string(), z.json()) }),
  }),
  z.object({ event: z.literal('delta'), data: z.object({ text: z.string() }) }),
  z.object({ event: z.literal('citations'), data: z.object({ items: z.array(Citation), unverifiedIds: z.array(z.string()) }) }),
  z.object({ event: z.literal('done'), data: z.object({ stopReason: z.string() }) }),
  z.object({ event: z.literal('error'), data: z.object({ message: z.string() }) }),
]);
export type CopilotEvent = z.infer<typeof CopilotEvent>;
