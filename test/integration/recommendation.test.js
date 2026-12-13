const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const {
  createRecommendationBatch, ValidationError, NotFoundError,
} = require('../../src/services/recommendationService');

let user, titles;

beforeEach(async () => {
  await resetDb();
  const type = await prisma.media_type.create({ data: { type_name: 'anime' } });
  user = await prisma.user_data.create({ data: { user_name: 'tester' } });
  titles = await Promise.all([1, 2, 3].map((n) =>
    prisma.media_item.create({ data: { mal_id: n, title_name: `Title ${n}`, type_id: type.type_id, rank: n } })
  ));
});

after(() => prisma.$disconnect());

test('створює пакет рекомендацій з позиціями та повертає пов`язані дані', async () => {
  const rec = await createRecommendationBatch(user.user_id, [
    { title_id: titles[0].title_id, match_score: 90.5 },
    { title_id: titles[1].title_id, match_score: 70 },
  ]);
  assert.equal(rec.status, 'new');
  assert.equal(rec.item.length, 2);
  assert.deepEqual(rec.item.map((i) => i.position), [1, 2]);
  assert.equal(rec.item[0].title.title_name, 'Title 1');
});

test('невалідний match_score не записується до БД', async () => {
  await assert.rejects(
    createRecommendationBatch(user.user_id, [{ title_id: titles[0].title_id, match_score: 150 }]),
    ValidationError
  );
  assert.equal(await prisma.recommendations.count(), 0);
});

test('неіснуючий користувач дає NotFoundError', async () => {
  await assert.rejects(
    createRecommendationBatch(9999, [{ title_id: titles[0].title_id, match_score: 50 }]),
    NotFoundError
  );
});

test('неіснуючий тайтл відкатує всю транзакцію', async () => {
  await assert.rejects(
    createRecommendationBatch(user.user_id, [
      { title_id: titles[0].title_id, match_score: 50 },
      { title_id: 99999, match_score: 40 },
    ]),
    NotFoundError
  );
  assert.equal(await prisma.recommendations.count(), 0);
  assert.equal(await prisma.recommendation_item.count(), 0);
});