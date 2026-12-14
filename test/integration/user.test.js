const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const { importProfile } = require('../../src/services/syncService');
const { updateEntry, softDeleteUser, listActiveUsers, listUserEntries } = require('../../src/services/userService');
const { ValidationError, NotFoundError, ConflictError } = require('../../src/errors');

const item = (id, over = {}) => ({ id, title: `Title ${id}`, score: 8, status: 'completed', genres: [], ...over });

let user, titles;

const entry = (titleId) =>
  prisma.user_media_stats.findUnique({
    where: { user_id_title_id: { user_id: user.user_id, title_id: titleId } },
    include: { status: true },
  });

beforeEach(async () => {
  await resetDb();
  const res = await importProfile('tester', 'anime', [
    item(1, { score: 5 }),
    item(2, { score: 3, status: 'dropped' }),
    item(3, { score: 9 }),
  ]);
  user = res.user;
  titles = await prisma.media_item.findMany({ orderBy: { mal_id: 'asc' } });
});

after(() => prisma.$disconnect());

test('оновлення змінює статус і оцінку та збільшує version', async () => {
  const before = await entry(titles[0].title_id);
  const updated = await updateEntry(user.user_id, titles[0].title_id, before.version, { status: 'on_hold', score: 7 });
  assert.equal(updated.status.status_name, 'on_hold');
  assert.equal(updated.user_score, 7);
  assert.equal(updated.version, before.version + 1);
});

test('score: null та 0 скидають оцінку', async () => {
  const e1 = await updateEntry(user.user_id, titles[0].title_id, 1, { score: null });
  assert.equal(e1.user_score, null);
  const e2 = await updateEntry(user.user_id, titles[2].title_id, 1, { score: 0 });
  assert.equal(e2.user_score, null);
});

test('застаріла version дає ConflictError і не змінює дані', async () => {
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 5, { score: 1 }), ConflictError);
  const fresh = await entry(titles[0].title_id);
  assert.equal(fresh.user_score, 5);
  assert.equal(fresh.version, 1);
});

test('друге оновлення зі старою version не проходить', async () => {
  await updateEntry(user.user_id, titles[0].title_id, 1, { score: 6 });
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 1, { score: 7 }), ConflictError);
  assert.equal((await entry(titles[0].title_id)).user_score, 6);
});

test('конкурентні оновлення: успішне лише одне', async () => {
  const results = await Promise.allSettled([
    updateEntry(user.user_id, titles[0].title_id, 1, { score: 1 }),
    updateEntry(user.user_id, titles[0].title_id, 1, { score: 2 }),
  ]);
  const failed = results.filter((r) => r.status === 'rejected');
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(failed.length, 1);
  assert.ok(failed[0].reason instanceof ConflictError);
  assert.equal((await entry(titles[0].title_id)).version, 2);
});

test('невалідні зміни та неіснуючі записи', async () => {
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 1, {}), ValidationError);
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 1, { score: 11 }), ValidationError);
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 1, { status: 'finished' }), ValidationError);
  await assert.rejects(updateEntry(user.user_id, 99999, 1, { score: 5 }), NotFoundError);
  await assert.rejects(updateEntry(9999, titles[0].title_id, 1, { score: 5 }), NotFoundError);
});

test('soft delete: рядок лишається в БД, але зникає зі звичайних запитів', async () => {
  await softDeleteUser(user.user_id);

  const row = await prisma.user_data.findUnique({ where: { user_id: user.user_id } });
  assert.ok(row.deleted_at instanceof Date);
  assert.equal(row.version, 2);
  assert.equal(await prisma.user_media_stats.count({ where: { user_id: user.user_id } }), 3);

  assert.deepEqual(await listActiveUsers(), []);
  await assert.rejects(listUserEntries(user.user_id), NotFoundError);
  await assert.rejects(updateEntry(user.user_id, titles[0].title_id, 1, { score: 1 }), NotFoundError);
});

test('повторне видалення і неіснуючий користувач дають NotFoundError', async () => {
  await softDeleteUser(user.user_id);
  await assert.rejects(softDeleteUser(user.user_id), NotFoundError);
  await assert.rejects(softDeleteUser(9999), NotFoundError);
  await assert.rejects(softDeleteUser('abc'), ValidationError);
});

test('SELECT: список користувача відсортований за оцінкою, з фільтром за статусом', async () => {
  const all = await listUserEntries(user.user_id);
  assert.equal(all.total, 3);
  assert.deepEqual(all.items.map((i) => i.title.mal_id), [3, 1, 2]);

  const completed = await listUserEntries(user.user_id, { status: 'completed' });
  assert.equal(completed.total, 2);
  assert.deepEqual(completed.items.map((i) => i.title.mal_id), [3, 1]);
  assert.ok(completed.items.every((i) => i.status.status_name === 'completed'));
});

test('SELECT: пагінація списку', async () => {
  const page = await listUserEntries(user.user_id, { limit: 1, offset: 1 });
  assert.equal(page.total, 3);
  assert.deepEqual(page.items.map((i) => i.title.mal_id), [1]);
  const empty = await listUserEntries(user.user_id, { limit: 5, offset: 10 });
  assert.deepEqual(empty.items, []);
});

test('SELECT: невалідні параметри списку', async () => {
  await assert.rejects(listUserEntries(user.user_id, { status: 'finished' }), ValidationError);
  await assert.rejects(listUserEntries(user.user_id, { limit: 0 }), ValidationError);
  await assert.rejects(listUserEntries(user.user_id, { offset: -1 }), ValidationError);
  await assert.rejects(listUserEntries(9999), NotFoundError);
});

test('SELECT: активні користувачі: свіжа синхронізація першою, без снапшотів в кінці, видалені приховані', async () => {
  await importProfile('late', 'anime', [item(10)]);
  await prisma.user_data.create({ data: { user_name: 'nosync' } });
  const gone = await importProfile('gone', 'anime', [item(11)]);
  await softDeleteUser(gone.user.user_id);

  const rows = await listActiveUsers();
  assert.deepEqual(rows.map((r) => r.user_name), ['late', 'tester', 'nosync']);
  assert.deepEqual(rows.map((r) => r.entries_count), [1, 3, 0]);
  assert.equal(rows[2].last_synced_at, null);

  const page = await listActiveUsers({ limit: 1, offset: 1 });
  assert.deepEqual(page.map((r) => r.user_name), ['tester']);
});
