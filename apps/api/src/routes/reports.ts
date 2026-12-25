import { ListAuditQuery } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma';
import { listAudit } from '../services/audit';
import { getMetrics } from '../services/metrics';

export async function reportRoutes(app: FastifyInstance) {
  app.get('/audit', async (req) => listAudit(prisma, ListAuditQuery.parse(req.query)));
  app.get('/metrics', async () => getMetrics(prisma));
}
