require('dotenv').config();

if (!process.env.TEST_DATABASE_URL || !process.env.TEST_DATABASE_URL.includes('_test')) {
  throw new Error('TEST_DATABASE_URL має вказувати на тестову базу (…_test)');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const prisma = require('../src/client');

async function resetDb() {
  const tables = await prisma.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

module.exports = { prisma, resetDb };