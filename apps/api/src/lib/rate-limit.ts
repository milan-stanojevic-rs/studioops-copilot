import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { HttpError } from './errors';

type Guard = (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
export type AiLimit = Guard;

export function createLimit(
  app: FastifyInstance,
  options: { max: number; timeWindow: string; key: (req: FastifyRequest) => string; message: string },
): Guard {
  const check = app.createRateLimit({
    max: options.max,
    timeWindow: options.timeWindow,
    keyGenerator: options.key,
  });
  return async (req, reply) => {
    const result = await check(req);
    if (result.isAllowed || !result.isExceeded) return;
    reply.header('retry-after', result.ttlInSeconds);
    throw new HttpError(429, 'RATE_LIMITED', options.message);
  };
}

export function clientKey(req: FastifyRequest, header?: string) {
  const forwarded = header ? req.headers[header] : undefined;
  return (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.trim() || req.ip;
}

/** Limits each visitor and, when calls cost money, everyone together. */
export function createAiLimit(
  app: FastifyInstance,
  options: { perMinute: number; perDay: number | null; clientIpHeader?: string },
): AiLimit {
  const perClient = createLimit(app, {
    max: options.perMinute,
    timeWindow: '1 minute',
    key: (req) => `ai:${clientKey(req, options.clientIpHeader)}`,
    message: 'Too many AI requests. Wait a minute, then try again',
  });
  const everyone =
    options.perDay === null
      ? null
      : createLimit(app, {
          max: options.perDay,
          timeWindow: '1 day',
          key: () => 'ai:everyone',
          message: 'The demo has used its AI budget for today. Try again tomorrow',
        });
  return async (req, reply) => {
    await perClient(req, reply);
    await everyone?.(req, reply);
  };
}
