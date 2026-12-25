import { ApiError } from '@studioops/shared';
import type { z } from 'zod';
import { getOperator } from './operator';

export type Issue = { path: string; message: string };

export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: Issue[] = [],
  ) {
    super(message);
  }
}

export async function toRequestError(res: Response) {
  const parsed = ApiError.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return new RequestError(res.status, 'UNREACHABLE', 'The API is not responding');
  const { code, message, issues } = parsed.data.error;
  return new RequestError(res.status, code, message, issues);
}

export const requestHeaders = (hasBody: boolean) => ({
  'x-operator': getOperator(),
  ...(hasBody && { 'content-type': 'application/json' }),
});

export async function request<T extends z.ZodType>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  schema: T,
  body?: unknown,
  signal?: AbortSignal,
): Promise<z.infer<T>> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: requestHeaders(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new RequestError(0, 'UNREACHABLE', 'The API is not responding');
  }
  if (!res.ok) throw await toRequestError(res);
  return schema.parse(await res.json());
}
