import { execSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL!;
  // Every test wipes the database, so refuse anything that is not clearly a test database.
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('Integration tests need a database whose name ends in "_test"');
  }
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'inherit' });
}
