import type { ApiError } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

type ErrorCode = ApiError['error']['code'];

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} not found`);

const body = (code: ErrorCode, message: string, issues?: ApiError['error']['issues']): ApiError => ({
  error: { code, message, issues },
});

export function registerErrorHandling(app: FastifyInstance, { hasWeb }: { hasWeb: boolean }) {
  app.setNotFoundHandler((req, reply) => {
    // Page addresses such as /titles/TTL-1001 are routed in the browser.
    const isPage = req.method === 'GET' && !/^\/(api|assets)(\/|$)/.test(req.url) && req.headers.accept?.includes('text/html');
    if (hasWeb && isPage) return reply.sendFile('index.html');
    return reply.code(404).send(body('NOT_FOUND', 'Route not found'));
  });

  app.setErrorHandler((err: Error & { statusCode?: number; code?: unknown }, req, reply) => {
    if (err instanceof ZodError) {
      const issues = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return reply.code(400).send(body('VALIDATION_ERROR', 'Request validation failed', issues));
    }
    if (err instanceof HttpError) return reply.code(err.statusCode).send(body(err.code, err.message));
    if (err.statusCode && err.statusCode < 500) {
      return reply.code(err.statusCode).send(body('BAD_REQUEST', err.message));
    }
    req.log.error(err);
    // Prisma uses P1xxx codes for connection problems.
    if (typeof err.code === 'string' && /^P1\d{3}$/.test(err.code)) {
      return reply.code(503).send(body('DATABASE_UNAVAILABLE', 'The database is not responding'));
    }
    return reply.code(500).send(body('INTERNAL_ERROR', 'Something went wrong'));
  });
}
