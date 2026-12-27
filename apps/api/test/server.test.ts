import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { registerErrorHandling } from '../src/lib/errors';
import { createAiLimit } from '../src/lib/rate-limit';

describe('single server', () => {
  const webRoot = mkdtempSync(join(tmpdir(), 'web-'));
  mkdirSync(join(webRoot, 'assets'));
  writeFileSync(join(webRoot, 'index.html'), '<div id="root"></div>');
  writeFileSync(join(webRoot, 'assets/index-abc.js'), 'console.log(1)');
  const app = buildApp({ logger: false, webRoot });
  const html = { accept: 'text/html' };

  beforeAll(() => app.ready());
  afterAll(async () => {
    await app.close();
    rmSync(webRoot, { recursive: true });
  });

  it.each(['/', '/titles/TTL-1001', '/intake'])('serves the app at %s without caching it', async (url) => {
    const res = await app.inject({ url, headers: html });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('id="root"');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('caches hashed assets for a year', async () => {
    const res = await app.inject('/assets/index-abc.js');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it.each(['/api/nope', '/assets/old-hash.js'])('returns a JSON 404 for %s, not the app', async (url) => {
    const res = await app.inject({ url, headers: html });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('sends security headers on pages and API responses', async () => {
    for (const url of ['/', '/api/nope']) {
      const { headers } = await app.inject({ url, headers: html });
      expect(headers['content-security-policy']).toContain("default-src 'self'");
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(headers['strict-transport-security']).toBeDefined();
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('no-referrer');
    }
  });

  it('has no reset endpoint unless it is switched on', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/demo/reset' })).statusCode).toBe(404);
  });

  it('limits AI endpoints together and leaves other endpoints alone', async () => {
    const urls = ['/api/extractions', '/api/copilot/stream'];
    for (let i = 0; i < 10; i += 1) {
      const res = await app.inject({ method: 'POST', url: urls[i % 2]!, payload: {} });
      expect(res.statusCode).toBe(400);
    }
    for (const url of urls) {
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode).toBe(429);
      expect(res.json().error.code).toBe('RATE_LIMITED');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    }
    expect((await app.inject({ method: 'POST', url: '/api/titles', payload: {} })).statusCode).toBe(400);
  });
});

describe('AI limit', () => {
  async function serverWith(options: { perMinute: number; perDay: number | null; clientIpHeader?: string }) {
    const app = Fastify();
    registerErrorHandling(app, { hasWeb: false });
    await app.register(rateLimit, { global: false });
    app.post('/ai', { preHandler: createAiLimit(app, options) }, async () => 'ok');
    return async (ip: string) =>
      (await app.inject({ method: 'POST', url: '/ai', headers: { 'x-real-ip': ip } })).statusCode;
  }

  it('counts each visitor separately behind a proxy', async () => {
    const call = await serverWith({ perMinute: 1, perDay: null, clientIpHeader: 'x-real-ip' });
    expect([await call('1.1.1.1'), await call('1.1.1.1'), await call('2.2.2.2')]).toEqual([200, 429, 200]);
  });

  it('ignores the header when no proxy is configured, so it cannot be faked', async () => {
    const call = await serverWith({ perMinute: 1, perDay: null });
    expect([await call('1.1.1.1'), await call('2.2.2.2')]).toEqual([200, 429]);
  });

  it('stops everyone at the daily limit', async () => {
    const call = await serverWith({ perMinute: 10, perDay: 2, clientIpHeader: 'x-real-ip' });
    expect([await call('1.1.1.1'), await call('2.2.2.2'), await call('3.3.3.3')]).toEqual([200, 200, 429]);
  });
});
