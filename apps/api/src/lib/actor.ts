import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

const Actor = z
  .string()
  .trim()
  .regex(/^[\w.@-]{1,80}$/, 'Invalid x-operator header')
  .default('demo.operator');

// Attribution for the demo, not authentication.
export const getActor = (req: FastifyRequest) => Actor.parse(req.headers['x-operator']);
