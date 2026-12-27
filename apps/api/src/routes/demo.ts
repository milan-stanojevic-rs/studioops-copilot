import type { ResetDemoResponse } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { seedDemo } from '../demo/seed';
import { getActor } from '../lib/actor';
import { prisma } from '../lib/prisma';
import { createLimit } from '../lib/rate-limit';

/** Only registered when ALLOW_DEMO_RESET is on, because a reset deletes everything. */
export async function demoRoutes(app: FastifyInstance) {
  const cooldown = createLimit(app, {
    max: 1,
    timeWindow: '15 seconds',
    key: () => 'reset',
    message: 'The demo was reset a moment ago. Wait 15 seconds, then try again',
  });

  app.post('/demo/reset', { preHandler: cooldown }, async (req): Promise<ResetDemoResponse> => {
    const result = await seedDemo(prisma, { reset: true });
    req.log.warn({ actor: getActor(req) }, 'Demo data was reset');
    return result!;
  });
}
