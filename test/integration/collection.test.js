const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const { createCollection, addTitleToCollection, deleteCollection, listUserCollections } = require('../../src/services/collectionService');
const { ValidationError, NotFoundError, ConflictError } = require('../../src/errors');

let user, other, titles;

beforeEach(async () => {
  await resetDb();
  const type = await prisma.media_type.create({ data: { type_name: 'anime' } });
  user = await prisma.user_data.create({ data: { user_name: 'tester' } });
  other = await prisma.user_data.create({ data: { user_name: 'other' } });
  titles = await Promise.all([1, 2].map((n) =>
    prisma.media_item.create({ data: { mal_id: n, title_name: `Title ${n}`, type_id: type.type_id } })
  ));
});

after(() => prisma.$disconnect());

test('створює підбірку та обрізає пробіли в назві', async () => {
  const c = await createCollection(user.user_id, '  Мої улюблені  ');
  assert.equal(c.name, 'Мої улюблені');
});

test('порожня назва відхиляється', async () => {
  await assert.rejects(createCollection(user.user_id, '   '), ValidationError);
});

test('дублікат назви в одного юзера дає ConflictError, в іншого дозволений', async () => {
  await createCollection(user.user_id, 'Топ');
  await assert.rejects(createCollection(user.user_id, 'Топ'), ConflictError);
  await createCollection(other.user_id, 'Топ');
});

test('додає тайтл у підбірку та повертає список', async () => {
  const c = await createCollection(user.user_id, 'Топ');
  const items = await addTitleToCollection(c.collection_id, user.user_id, titles[0].title_id);
  assert.equal(items.length, 1);
  assert.equal(items[0].title.title_name, 'Title 1');
});

test('повторне додавання, неіснуючий тайтл і чужа підбірка', async () => {
  const c = await createCollection(user.user_id, 'Топ');
  await addTitleToCollection(c.collection_id, user.user_id, titles[0].title_id);
  await assert.rejects(addTitleToCollection(c.collection_id, user.user_id, titles[0].title_id), ConflictError);
  await assert.rejects(addTitleToCollection(c.collection_id, user.user_id, 99999), NotFoundError);
  await assert.rejects(addTitleToCollection(c.collection_id, other.user_id, titles[1].title_id), NotFoundError);
});

test('hard delete підбірки каскадно видаляє елементи, але не тайтли', async () => {
  const c = await createCollection(user.user_id, 'Топ');
  await addTitleToCollection(c.collection_id, user.user_id, titles[0].title_id);
  await addTitleToCollection(c.collection_id, user.user_id, titles[1].title_id);

  await deleteCollection(c.collection_id, user.user_id);

  assert.equal(await prisma.custom_collections.count(), 0);
  assert.equal(await prisma.collection_item.count(), 0);
  assert.equal(await prisma.media_item.count(), 2);
});

test('видалення чужої або неіснуючої підбірки дає NotFoundError', async () => {
  const c = await createCollection(user.user_id, 'Топ');
  await assert.rejects(deleteCollection(c.collection_id, other.user_id), NotFoundError);
  await assert.rejects(deleteCollection(99999, user.user_id), NotFoundError);
  assert.equal(await prisma.custom_collections.count(), 1);
});

test('SELECT: список підбірок з кількістю елементів, порядком і пагінацією', async () => {
  const a = await createCollection(user.user_id, 'A');
  await createCollection(user.user_id, 'B');
  const c = await createCollection(user.user_id, 'C');
  await addTitleToCollection(a.collection_id, user.user_id, titles[0].title_id);
  await addTitleToCollection(a.collection_id, user.user_id, titles[1].title_id);
  await addTitleToCollection(c.collection_id, user.user_id, titles[0].title_id);
  await createCollection(other.user_id, 'Чужа');

  const page1 = await listUserCollections(user.user_id, { limit: 2 });
  assert.deepEqual(page1.map((x) => [x.name, x.items_count]), [['C', 1], ['B', 0]]);
  const page2 = await listUserCollections(user.user_id, { limit: 2, offset: 2 });
  assert.deepEqual(page2.map((x) => [x.name, x.items_count]), [['A', 2]]);
});

test('SELECT: невалідна пагінація підбірок', async () => {
  await assert.rejects(listUserCollections(user.user_id, { limit: 1000 }), ValidationError);
});