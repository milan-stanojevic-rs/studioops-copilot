import Anthropic from '@anthropic-ai/sdk';
import { env } from '../lib/env';

export const anthropic = env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 60_000 })
  : null;

export class AiError extends Error {}

/** A message that is safe to store and show. The original error only goes to the server log. */
export function describeAiError(err: unknown): string {
  if (err instanceof AiError) return err.message;
  if (err instanceof Anthropic.APIConnectionTimeoutError) return 'The Claude API timed out';
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach the Claude API';
  if (err instanceof Anthropic.AuthenticationError) return 'The Claude API rejected the API key';
  if (err instanceof Anthropic.RateLimitError) return 'The Claude API rate limit was reached';
  if (err instanceof Anthropic.APIError) return `The Claude API returned an error (${err.status ?? 'stream'})`;
  return 'Unexpected AI error';
}
