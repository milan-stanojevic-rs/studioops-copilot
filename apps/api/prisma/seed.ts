import { seedDemo } from '../src/demo/seed';
import { prisma } from '../src/lib/prisma';

try {
  const result = await seedDemo(prisma, { reset: process.argv.includes('--reset') });
  console.log(
    result
      ? `Seeded ${result.titles} titles and ${result.auditEntries} audit entries.`
      : 'Database already has titles, nothing seeded. Use db:reset to wipe and reseed.',
  );
} finally {
  await prisma.$disconnect();
}
