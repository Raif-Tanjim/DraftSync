import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../lib/seed-data';

const prisma = new PrismaClient();

async function main() {
  await seedDatabase(prisma);
  console.log('Seeded Ajaia Docs database successfully.');
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
