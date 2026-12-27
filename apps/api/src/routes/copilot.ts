import { Readable } from 'node:stream';
import { type CopilotEvent, CopilotRequest } from '@studioops/shared';
import type { FastifyInstance } from 'fastify';
import { anthropic } from '../ai/client';
import { claudeCopilot, streamCopilot } from '../ai/copilot';
import { demoCopilot } from '../ai/demo-copilot';
import { env } from '../lib/env';
import type { AiLimit } from '../lib/rate-limit';
import { prisma } from '../lib/prisma';
import { getTitle } from '../services/titles';

async function* toSse(events: AsyncIterable<CopilotEvent>) {
  for await (const { event, data } of events) {
    yield `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  }
}

export async function copilotRoutes(app: FastifyInstance, { aiLimit }: { aiLimit: AiLimit }) {
  app.post('/copilot/stream', { preHandler: aiLimit }, async (req, reply) => {
    const request = CopilotRequest.parse(req.body);
    if (request.titleId) await getTitle(prisma, request.titleId);

    const abort = new AbortController();
    reply.raw.on('close', () => abort.abort());

    const events = streamCopilot(
      anthropic ? claudeCopilot(anthropic, env.ANTHROPIC_MODEL) : demoCopilot,
      anthropic ? 'LIVE' : 'DEMO',
      { db: prisma, request, signal: abort.signal },
      (err) => req.log.error(err),
    );
    return reply
      .header('content-type', 'text/event-stream; charset=utf-8')
      .header('cache-control', 'no-cache, no-transform')
      .header('x-accel-buffering', 'no')
      .send(Readable.from(toSse(events)));
  });
}
