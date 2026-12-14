const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const { importProfile, getSyncDynamics } = require('../../src/services/syncService');
const { softDeleteUser } = require('../../src/services/userService');
const { ValidationError, NotFoundError } = require('../../src/errors');

const item = (id, over = {}) => ({ id, title: `Title ${id}`, score: 8, status: 'completed', genres: ['Action'], ...over });

async function entriesOf(userId) {
  const rows = await prisma.user_media_stats.findMany({ where: { user_id: userId }, include: { title: true, status: true } });
  return new Map(rows.map((r) => [r.title.mal_id, r]));
}

beforeEach(resetDb);
after(() => prisma.$disconnect());

test('імпорт створює користувача, тайтли, жанри, записи та снапшот', async () => {
  const res = await importProfile('tester', 'anime', [
    item(1, { genres: ['Action', 'Drama'] }),
    item(2, { score: 0, status: 'dropped', genres: [] }),
    item(3, { score: 6 }),
  ]);
  assert.equal(res.imported, 3);
  assert.equal(res.changed, 3);
  assert.equal(res.removed, 0);
  assert.equal(await prisma.media_item.count(), 3);
  assert.equal(await prisma.genre.count(), 2);
  assert.equal(await prisma.media_genre.count(), 3);

  const rows = await entriesOf(res.user.user_id);
  assert.equal(rows.size, 3);
  assert.equal(rows.get(1).user_score, 8);
  assert.equal(rows.get(2).user_score, null);
  assert.equal(rows.get(2).status.status_name, 'dropped');

  assert.equal(res.snapshot.total_watched, 2);
  assert.equal(Number(res.snapshot.mean_score), 7);
});

test('повторний імпорт: version росте лише у змінених записів', async () => {
  const first = await importProfile('tester', 'anime', [item(1), item(2)]);
  const second = await importProfile('tester', 'anime', [item(1), item(2, { score: 3 })]);
  assert.equal(second.changed, 1);

  const rows = await entriesOf(first.user.user_id);
  assert.equal(rows.get(1).version, 1);
  assert.equal(rows.get(2).version, 2);
  assert.equal(rows.get(2).user_score, 3);
  assert.equal(await prisma.user_data.count(), 1);
  assert.equal(await prisma.sync_snapshots.count(), 2);
});

test('повторний імпорт прибирає записи, яких вже немає у списку MAL', async () => {
  const first = await importProfile('tester', 'anime', [item(1), item(2), item(3)]);
  const second = await importProfile('tester', 'anime', [item(1)]);
  assert.equal(second.removed, 2);
  assert.equal((await entriesOf(first.user.user_id)).size, 1);
  assert.equal(await prisma.media_item.count(), 3);
});

test('імпорт манги не зачіпає записи аніме (той самий mal_id, інший тип)', async () => {
  const anime = await importProfile('tester', 'anime', [item(1), item(2)]);
  await importProfile('tester', 'manga', [item(1, { status: 'reading' })]);
  const countOf = (typeName) =>
    prisma.user_media_stats.count({ where: { user_id: anime.user.user_id, title: { type: { type_name: typeName } } } });
  assert.equal(await countOf('anime'), 2);
  assert.equal(await countOf('manga'), 1);
  assert.equal(await prisma.media_item.count(), 3);
});

test('дублікати mal_id у списку не ламають імпорт: лишається останній', async () => {
  const res = await importProfile('tester', 'anime', [item(1, { score: 5 }), item(1, { score: 9 })]);
  assert.equal(res.imported, 1);
  assert.equal((await entriesOf(res.user.user_id)).get(1).user_score, 9);
});

test('ім`я користувача нечутливе до регістру: це той самий користувач', async () => {
  const first = await importProfile('Tester', 'anime', [item(1)]);
  const second = await importProfile(' tester ', 'anime', [item(1)]);
  assert.equal(first.user.user_name, 'tester');
  assert.equal(second.user.user_id, first.user.user_id);
  assert.equal(await prisma.user_data.count(), 1);
});

test('невалідні дані не потрапляють до БД', async () => {
  const cases = [
    ['', 'anime', [item(1)]],
    ['tester', 'novel', [item(1)]],
    ['tester', 'anime', 'не масив'],
    ['tester', 'anime', [item(1, { score: 11 })]],
    ['tester', 'anime', [item(1, { status: 'finished' })]],
    ['tester', 'anime', [item(0)]],
    ['tester', 'anime', [item(1, { title: '  ' })]],
  ];
  for (const args of cases) {
    await assert.rejects(importProfile(...args), ValidationError);
  }
  assert.equal(await prisma.user_data.count(), 0);
  assert.equal(await prisma.media_item.count(), 0);
});

test('помилка посеред імпорту відкочує всю транзакцію', async () => {
  await prisma.$executeRawUnsafe(
    `CREATE OR REPLACE FUNCTION fail_snapshot() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'boom'; END; $$ LANGUAGE plpgsql`
  );
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER fail_snapshot_trg BEFORE INSERT ON sync_snapshots FOR EACH ROW EXECUTE FUNCTION fail_snapshot()`
  );
  try {
    await assert.rejects(importProfile('tester', 'anime', [item(1), item(2)]));
    assert.equal(await prisma.user_data.count(), 0);
    assert.equal(await prisma.media_item.count(), 0);
    assert.equal(await prisma.user_media_stats.count(), 0);
    assert.equal(await prisma.genre.count(), 0);
  } finally {
    await prisma.$executeRawUnsafe(`DROP TRIGGER fail_snapshot_trg ON sync_snapshots`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION fail_snapshot()`);
  }
});

test('імпорт оживляє видаленого (soft delete) користувача', async () => {
  const first = await importProfile('tester', 'anime', [item(1)]);
  await softDeleteUser(first.user.user_id);
  const again = await importProfile('tester', 'anime', [item(1)]);
  assert.equal(again.user.user_id, first.user.user_id);
  assert.equal(again.user.deleted_at, null);
  assert.equal(await prisma.user_data.count(), 1);
});

async function seedSnapshots() {
  const anime = await prisma.media_type.create({ data: { type_name: 'anime' } });
  const manga = await prisma.media_type.create({ data: { type_name: 'manga' } });
  const user = await prisma.user_data.create({ data: { user_name: 'tester' } });
  const other = await prisma.user_data.create({ data: { user_name: 'other' } });
  const snap = (u, t, watched, mean, day) => ({
    user_id: u.user_id, type_id: t.type_id, total_watched: watched, mean_score: mean,
    synced_at: new Date(`2026-01-0${day}T10:00:00Z`),
  });
  await prisma.sync_snapshots.createMany({
    data: [
      snap(user, anime, 10, 7.0, 1),
      snap(user, anime, 12, 7.5, 2),
      snap(user, anime, 15, 7.2, 3),
      snap(user, manga, 99, 1.0, 2),
      snap(other, anime, 5, 5.0, 2),
    ],
  });
  return user;
}

test('ANALYTICS: динаміка рахує зміни (LAG) та ковзне середнє (AVG OVER) по снапшотах', async () => {
  const user = await seedSnapshots();
  const rows = await getSyncDynamics(user.user_id, 'anime');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.total_watched), [10, 12, 15]);
  assert.deepEqual(rows.map((r) => r.watched_delta), [null, 2, 3]);
  assert.deepEqual(rows.map((r) => r.score_delta), [null, 0.5, -0.3]);
  assert.deepEqual(rows.map((r) => r.score_moving_avg), [7, 7.25, 7.23]);
});

test('ANALYTICS: limit бере останні снапшоти у хронологічному порядку', async () => {
  const user = await seedSnapshots();
  const rows = await getSyncDynamics(user.user_id, 'anime', { limit: 2 });
  assert.deepEqual(rows.map((r) => r.total_watched), [12, 15]);
});

test('ANALYTICS: видалений користувач і невалідні параметри', async () => {
  const user = await seedSnapshots();
  await softDeleteUser(user.user_id);
  await assert.rejects(getSyncDynamics(user.user_id, 'anime'), NotFoundError);
  await assert.rejects(getSyncDynamics(user.user_id, 'novel'), ValidationError);
  await assert.rejects(getSyncDynamics(user.user_id, 'anime', { limit: 0 }), ValidationError);
  await assert.rejects(getSyncDynamics('abc', 'anime'), ValidationError);
});

test('ANALYTICS: реальна синхронізація дає снапшоти, які видно в динаміці', async () => {
  const first = await importProfile('tester', 'anime', [item(1, { score: 6 })]);
  await importProfile('tester', 'anime', [item(1, { score: 6 }), item(2, { score: 10 })]);
  const rows = await getSyncDynamics(first.user.user_id, 'anime');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.mean_score), [6, 8]);
  assert.deepEqual(rows.map((r) => r.watched_delta), [null, 1]);
});
