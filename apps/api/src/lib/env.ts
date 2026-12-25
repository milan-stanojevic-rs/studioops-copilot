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
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-6'),
});

export const env = Env.parse(process.env);
export const aiMode = env.ANTHROPIC_API_KEY ? 'LIVE' : 'DEMO';
