import { resolve } from 'node:path';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { anthropic } from './ai/client';
import { env } from './lib/env';
import { registerErrorHandling } from './lib/errors';
import { prisma } from './lib/prisma';
import { createAiLimit } from './lib/rate-limit';
import { registerWeb } from './lib/web';
import { copilotRoutes } from './routes/copilot';
import { demoRoutes } from './routes/demo';
import { extractionRoutes } from './routes/extractions';
import { healthRoutes } from './routes/health';
import { reportRoutes } from './routes/reports';
import { titleRoutes } from './routes/titles';

export function buildApp({ logger = true, webRoot = resolve('../web/dist') } = {}) {
  const app = Fastify({ logger });
  app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
  });
  const hasWeb = registerWeb(app, webRoot);
  registerErrorHandling(app, { hasWeb });

  app.register(rateLimit, { global: false });
  app.register(
    async (api) => {
      const aiLimit = createAiLimit(api, {
        perMinute: env.AI_REQUESTS_PER_MINUTE,
        perDay: anthropic ? env.AI_DAILY_LIMIT : null,
        clientIpHeader: env.CLIENT_IP_HEADER,
      });
      api.register(healthRoutes);
      api.register(titleRoutes);
      api.register(reportRoutes);
      api.register(extractionRoutes, { aiLimit });
      api.register(copilotRoutes, { aiLimit });
      if (env.ALLOW_DEMO_RESET) api.register(demoRoutes);
    },
    { prefix: '/api' },
  );

  app.addHook('onClose', () => prisma.$disconnect());
  return app;
}
