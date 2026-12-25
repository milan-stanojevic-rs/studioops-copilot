import {
  CreateTitleInput,
  ListTitlesQuery,
  type ListTitlesResponse,
  ResolveBlockerInput,
  TitleId,
  UpdateTitleInput,
} from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getActor } from '../lib/actor';
import { prisma } from '../lib/prisma';
import { archiveTitle, createTitle, getTitle, listTitles, resolveBlocker, updateTitle } from '../services/titles';

const Params = z.object({ id: TitleId });

export async function titleRoutes(app: FastifyInstance) {
  app.get('/titles', async (req): Promise<ListTitlesResponse> => {
    const items = await listTitles(prisma, ListTitlesQuery.parse(req.query));
    return { items, total: items.length };
  });

  app.get('/titles/:id', async (req) => getTitle(prisma, Params.parse(req.params).id));

  app.post('/titles', async (req, reply) => {
    const created = await createTitle(prisma, CreateTitleInput.parse(req.body), getActor(req));
    return reply.code(201).header('location', `/api/titles/${created.id}`).send(created);
  });

  app.patch('/titles/:id', async (req) =>
    updateTitle(prisma, Params.parse(req.params).id, UpdateTitleInput.parse(req.body), getActor(req)),
  );

  app.delete('/titles/:id', async (req, reply) => {
    await archiveTitle(prisma, Params.parse(req.params).id, getActor(req));
    return reply.code(204).send();
  });

  app.post('/blockers/:id/resolve', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const { note } = ResolveBlockerInput.parse(req.body ?? {});
    return resolveBlocker(prisma, id, note ?? null, getActor(req));
  });
}
