import { defineConfig } from 'vitest/config';

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://studioops:studioops@localhost:5455/studioops_test';

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    globalSetup: 'test/integration/global-setup.ts',
    fileParallelism: false,
    env: {
      DATABASE_URL,
      ANTHROPIC_API_KEY: '',
      ALLOW_DEMO_RESET: 'true',
      AI_REQUESTS_PER_MINUTE: '1000',
    },
  },
});
