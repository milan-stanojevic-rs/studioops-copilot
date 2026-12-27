import { CreateExtractionInput, EditExtractionInput, ListExtractionsQuery, RejectExtractionInput } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getActor } from '../lib/actor';
import type { AiLimit } from '../lib/rate-limit';
import { prisma } from '../lib/prisma';
import {
  approveExtraction,
  createExtraction,
  editExtraction,
  getExtraction,
  listExtractions,
  rejectExtraction,
} from '../services/extractions';

const Params = z.object({ id: z.string() });

export async function extractionRoutes(app: FastifyInstance, { aiLimit }: { aiLimit: AiLimit }) {
  app.post('/extractions', { preHandler: aiLimit }, async (req, reply) => {
    const { brief } = CreateExtractionInput.parse(req.body);
    const run = await createExtraction(prisma, brief, getActor(req), (err) => req.log.error(err));
    return reply.code(201).header('location', `/api/extractions/${run.id}`).send(run);
  });

  app.get('/extractions', async (req) => ({
    items: await listExtractions(prisma, ListExtractionsQuery.parse(req.query).status),
  }));

  app.get('/extractions/:id', async (req) => getExtraction(prisma, Params.parse(req.params).id));

  app.patch('/extractions/:id', async (req) =>
    editExtraction(prisma, Params.parse(req.params).id, EditExtractionInput.parse(req.body), getActor(req)),
  );

  app.post('/extractions/:id/approve', async (req, reply) => {
    const title = await approveExtraction(prisma, Params.parse(req.params).id, getActor(req));
    return reply.code(201).header('location', `/api/titles/${title.id}`).send(title);
  });

  app.post('/extractions/:id/reject', async (req) => {
    const { reason } = RejectExtractionInput.parse(req.body);
    return rejectExtraction(prisma, Params.parse(req.params).id, reason, getActor(req));
  });
}
