const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const fixtures = require('../catalogFixtures');
const { getTopTitlesPerGenre } = require('../../src/services/genreRankingService');
const { ValidationError } = require('../../src/errors');

let anime;
const makeTitle = (...args) => fixtures.makeTitle(prisma, ...args);

beforeEach(async () => {
  await resetDb();
  anime = await prisma.media_type.create({ data: { type_name: 'anime' } });
});

after(() => prisma.$disconnect());

async function seedRatings() {
  const [u1, u2, u3] = await Promise.all(['u1', 'u2', 'u3'].map((n) => prisma.user_data.create({ data: { user_name: n } })));
  const ghost = await prisma.user_data.create({ data: { user_name: 'ghost', deleted_at: new Date() } });
  const status = await prisma.watch_status.create({ data: { status_name: 'completed' } });

  const t = {};
  t.T1 = await makeTitle(anime.type_id, 1, 'T1', { genres: ['Action', 'Drama'] });
  t.T2 = await makeTitle(anime.type_id, 2, 'T2', { genres: ['Action'] });
  t.T3 = await makeTitle(anime.type_id, 3, 'T3', { genres: ['Action'] });
  t.T4 = await makeTitle(anime.type_id, 4, 'T4', { genres: ['Action'] });
  t.T5 = await makeTitle(anime.type_id, 5, 'T5', { genres: ['Action'] });
  t.T6 = await makeTitle(anime.type_id, 6, 'T6', { genres: ['Drama'] });
  t.T7 = await makeTitle(anime.type_id, 7, 'T7', { genres: ['Drama'] });
  await makeTitle(anime.type_id, 8, 'T8 no ratings', { genres: ['Comedy'] });

  const rate = (user, title, score) => prisma.user_media_stats.create({
    data: { user_id: user.user_id, title_id: t[title].title_id, user_score: score, status_id: status.status_id },
  });
  await Promise.all([
    rate(u1, 'T1', 10), rate(u2, 'T1', 8),
    rate(u1, 'T2', 7), rate(u2, 'T2', 7),
    rate(u1, 'T3', 9), rate(u2, 'T3', 9), rate(u3, 'T3', 9),
    rate(u1, 'T4', 5), rate(u2, 'T4', 6), rate(ghost, 'T4', 10),
    rate(u1, 'T5', 10),
    rate(u1, 'T6', 8), rate(u2, 'T6', 8),
    rate(u1, 'T7', 6), rate(u2, 'T7', 0),
  ]);
}

test('аналітика: топ-3 у кожному жанрі, тай-брейк за кількістю голосів, без видалених юзерів та нульових оцінок', async () => {
  await seedRatings();
  const rows = await getTopTitlesPerGenre(2);
  assert.deepEqual(
    rows.map((r) => [r.genre_name, r.place, r.title_name, r.avg_user_score, r.votes]),
    [
      ['Action', 1, 'T3', 9, 3],
      ['Action', 2, 'T1', 9, 2],
      ['Action', 3, 'T2', 7, 2],
      ['Drama', 1, 'T1', 9, 2],
      ['Drama', 2, 'T6', 8, 2],
    ]
  );
});

test('аналітика: менший поріг голосів додає тайтли, жанр без оцінок не зʼявляється', async () => {
  await seedRatings();
  const rows = await getTopTitlesPerGenre(1);
  const action = rows.filter((r) => r.genre_name === 'Action');
  assert.deepEqual(action.map((r) => r.title_name), ['T5', 'T3', 'T1']);
  assert.ok(rows.every((r) => r.place <= 3));
  assert.ok(!rows.some((r) => r.genre_name === 'Comedy'));
});

test('аналітика: порожня БД дає порожній результат, невалідний minVotes — ValidationError', async () => {
  assert.deepEqual(await getTopTitlesPerGenre(), []);
  await assert.rejects(getTopTitlesPerGenre(0), ValidationError);
  await assert.rejects(getTopTitlesPerGenre('2'), ValidationError);
});
