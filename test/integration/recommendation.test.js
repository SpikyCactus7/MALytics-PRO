const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const { createRecommendationBatch, updateRecommendationStatus, getLatestRecommendations } = require('../../src/services/recommendationService');
const { ValidationError, NotFoundError, ConflictError } = require('../../src/errors');

let user, titles;

async function makeRecommendation() {
  return createRecommendationBatch(user.user_id, [
    { title_id: titles[0].title_id, match_score: 80 },
  ]);
}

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

test('оновлення статусу змінює статус і збільшує version', async () => {
  const rec = await makeRecommendation();
  const updated = await updateRecommendationStatus(rec.recommendation_id, rec.version, 'viewed');
  assert.equal(updated.status, 'viewed');
  assert.equal(updated.version, rec.version + 1);
});

test('застаріла version дає ConflictError і не змінює дані', async () => {
  const rec = await makeRecommendation();
  await assert.rejects(
    updateRecommendationStatus(rec.recommendation_id, rec.version + 5, 'viewed'),
    ConflictError
  );
  const fresh = await prisma.recommendations.findUnique({ where: { recommendation_id: rec.recommendation_id } });
  assert.equal(fresh.status, 'new');
});

test('заборонений перехід dismissed -> viewed', async () => {
  const rec = await makeRecommendation();
  const dismissed = await updateRecommendationStatus(rec.recommendation_id, rec.version, 'dismissed');
  await assert.rejects(
    updateRecommendationStatus(rec.recommendation_id, dismissed.version, 'viewed'),
    ValidationError
  );
});

test('неіснуюча рекомендація дає NotFoundError', async () => {
  await assert.rejects(updateRecommendationStatus(99999, 1, 'viewed'), NotFoundError);
});

test('конкурентні оновлення: успішне лише одне', async () => {
  const rec = await makeRecommendation();
  const results = await Promise.allSettled([
    updateRecommendationStatus(rec.recommendation_id, rec.version, 'viewed'),
    updateRecommendationStatus(rec.recommendation_id, rec.version, 'dismissed'),
  ]);
  const failed = results.filter((r) => r.status === 'rejected');
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(failed.length, 1);
  assert.ok(failed[0].reason instanceof ConflictError);
});

test('SELECT: рекомендації відсортовані за match_score з пагінацією', async () => {
  await createRecommendationBatch(user.user_id, [
    { title_id: titles[0].title_id, match_score: 50 },
    { title_id: titles[1].title_id, match_score: 90 },
    { title_id: titles[2].title_id, match_score: 70 },
  ]);
  const page1 = await getLatestRecommendations(user.user_id, { limit: 2 });
  assert.deepEqual(page1.map((r) => Number(r.match_score)), [90, 70]);
  assert.equal(page1[0].title_name, 'Title 2');
  const page2 = await getLatestRecommendations(user.user_id, { limit: 2, offset: 2 });
  assert.deepEqual(page2.map((r) => Number(r.match_score)), [50]);
});

test('SELECT: повертається лише останній пакет рекомендацій', async () => {
  await createRecommendationBatch(user.user_id, [{ title_id: titles[0].title_id, match_score: 10 }]);
  await createRecommendationBatch(user.user_id, [{ title_id: titles[1].title_id, match_score: 99 }]);
  const rows = await getLatestRecommendations(user.user_id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title_name, 'Title 2');
});

test('SELECT: невалідна пагінація дає ValidationError', async () => {
  await assert.rejects(getLatestRecommendations(user.user_id, { limit: 0 }), ValidationError);
  await assert.rejects(getLatestRecommendations(user.user_id, { offset: -1 }), ValidationError);
});