import Fastify from 'fastify';
import { registerErrorHandling } from './lib/errors';
import { prisma } from './lib/prisma';
import { copilotRoutes } from './routes/copilot';
import { extractionRoutes } from './routes/extractions';
import { healthRoutes } from './routes/health';
import { reportRoutes } from './routes/reports';
import { titleRoutes } from './routes/titles';

export function buildApp() {
  const app = Fastify({ logger: true });
  registerErrorHandling(app);
  app.register(healthRoutes, { prefix: '/api' });
  app.register(titleRoutes, { prefix: '/api' });
  app.register(extractionRoutes, { prefix: '/api' });
  app.register(copilotRoutes, { prefix: '/api' });
  app.register(reportRoutes, { prefix: '/api' });
  app.addHook('onClose', () => prisma.$disconnect());
  return app;
}
