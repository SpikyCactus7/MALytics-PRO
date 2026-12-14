const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const { getTasteProfile } = require('../../src/services/tasteProfileService');
const { ValidationError, NotFoundError } = require('../../src/errors');

let user, type, status, genres;

async function addTitle(n, score, genreNames, userScore) {
  const t = await prisma.media_item.create({
    data: { mal_id: n, title_name: `Title ${n}`, type_id: type.type_id, score },
  });
  await prisma.media_genre.createMany({
    data: genreNames.map((name) => ({ title_id: t.title_id, genre_id: genres[name].genre_id })),
  });
  if (userScore !== undefined) {
    await prisma.user_media_stats.create({
      data: { user_id: user.user_id, title_id: t.title_id, user_score: userScore, status_id: status.status_id },
    });
  }
}

beforeEach(async () => {
  await resetDb();
  type = await prisma.media_type.create({ data: { type_name: 'anime' } });
  status = await prisma.watch_status.create({ data: { status_name: 'completed' } });
  user = await prisma.user_data.create({ data: { user_name: 'tester' } });
  genres = {};
  for (const name of ['Action', 'Drama', 'Comedy']) {
    genres[name] = await prisma.genre.create({ data: { genre_name: name } });
  }
  await addTitle(1, 8, ['Action'], 10);
  await addTitle(2, 6, ['Action', 'Drama'], 9);
  await addTitle(3, 7, ['Drama'], 5);
  await addTitle(4, 5, ['Comedy'], 3);
  await addTitle(5, 7, ['Action'], null);
});

after(() => prisma.$disconnect());

test('taste profile: жанри за модулем різниці з каталогом, лише жанри з >= 2 оцінками', async () => {
  const rows = await getTasteProfile(user.user_id);
  assert.deepEqual(rows.map((r) => r.genre_name), ['Action', 'Drama']);
  assert.deepEqual(rows[0], {
    genre_name: 'Action', rated_titles: 2, avg_user_score: 9.5,
    avg_catalog_score: 7, diff: 2.5, taste: 'above_catalog',
  });
  assert.equal(rows[1].taste, 'near_catalog');
});

test('taste profile: minTitles = 1 додає жанр з однією оцінкою і мітку below_catalog', async () => {
  const rows = await getTasteProfile(user.user_id, { minTitles: 1 });
  assert.deepEqual(rows.map((r) => r.genre_name), ['Action', 'Comedy', 'Drama']);
  assert.equal(rows[1].diff, -2);
  assert.equal(rows[1].taste, 'below_catalog');
});

test('taste profile: limit обмежує кількість жанрів', async () => {
  const rows = await getTasteProfile(user.user_id, { minTitles: 1, limit: 1 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].genre_name, 'Action');
});

test('taste profile: юзер без оцінок отримує порожній результат', async () => {
  const other = await prisma.user_data.create({ data: { user_name: 'empty' } });
  assert.deepEqual(await getTasteProfile(other.user_id), []);
});

test('taste profile: невалідні параметри та неіснуючий юзер', async () => {
  await assert.rejects(getTasteProfile('x'), ValidationError);
  await assert.rejects(getTasteProfile(user.user_id, { minTitles: 0 }), ValidationError);
  await assert.rejects(getTasteProfile(user.user_id, { limit: 0 }), ValidationError);
  await assert.rejects(getTasteProfile(99999), NotFoundError);
});