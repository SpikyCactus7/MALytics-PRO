require('dotenv').config();

if (!process.env.TEST_DATABASE_URL || !process.env.TEST_DATABASE_URL.includes('_test')) {
  throw new Error('TEST_DATABASE_URL має вказувати на тестову базу (…_test)');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const prisma = require('../src/client');

async function resetDb() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE recommendation_item, recommendations, collection_item,
     custom_collections, user_media_stats, media_genre, media_item, genre,
     user_data, media_type, watch_status RESTART IDENTITY CASCADE`
  );
}

module.exports = { prisma, resetDb };