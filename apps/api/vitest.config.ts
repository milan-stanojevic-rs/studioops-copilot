import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['test/integration/**', 'node_modules/**'],
    // Never the real database: these tests must not need or change it.
    env: { DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test', ANTHROPIC_API_KEY: '', ALLOW_DEMO_RESET: 'false' },
  },
});
