import type { HealthResponse } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { aiMode } from '../lib/env';
import { prisma } from '../lib/prisma';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', async (req, reply): Promise<HealthResponse> => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up', aiMode };
    } catch (err) {
      req.log.error(err);
      reply.code(503);
      return { status: 'degraded', database: 'down', aiMode };
    }
  });
}
