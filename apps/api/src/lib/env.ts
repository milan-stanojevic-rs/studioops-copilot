import './load-env';
import { z } from 'zod';

const Env = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  ANTHROPIC_API_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  AI_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(10),
  AI_DAILY_LIMIT: z.coerce.number().int().positive().default(200),
  ALLOW_DEMO_RESET: z.stringbool().default(false),
  /** Header the hosting proxy uses for the visitor's IP. Leave unset when no proxy is in front. */
  CLIENT_IP_HEADER: z.string().toLowerCase().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-6'),
});

export const env = Env.parse(process.env);
export const aiMode = env.ANTHROPIC_API_KEY ? 'LIVE' : 'DEMO';
