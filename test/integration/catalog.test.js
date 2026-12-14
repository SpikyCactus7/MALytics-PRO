const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const repo = require('../../src/repositories/catalogRepo');
const { createTitle, updateTitleFromTop, deleteUnusedTitle } = require('../../src/services/catalogService');
const { ValidationError, NotFoundError, ConflictError } = require('../../src/errors');

let anime, manga;
const genreNames = (title) => title.media_genres.map((g) => g.genre.genre_name).sort();

beforeEach(async () => {
  await resetDb();
  anime = await prisma.media_type.create({ data: { type_name: 'anime' } });
  manga = await prisma.media_type.create({ data: { type_name: 'manga' } });
});

after(() => prisma.$disconnect());

test('створює тайтл з жанрами в одній транзакції та повертає повні дані', async () => {
  const t = await createTitle('anime', 5114, '  Fullmetal Alchemist  ', {
    rank: 3, score: 9.1, synopsis: 'Опис', genres: ['Action', ' Adventure ', 'Action'],
  });
  assert.equal(t.title_name, 'Fullmetal Alchemist');
  assert.equal(t.type.type_name, 'anime');
  assert.equal(Number(t.score), 9.1);
  assert.deepEqual(genreNames(t), ['Action', 'Adventure']);
  assert.equal(await prisma.genre.count(), 2);
  assert.equal(await prisma.media_genre.count(), 2);
});

test('використовує наявні жанри повторно, не створюючи дублікатів', async () => {
  await createTitle('anime', 1, 'A', { genres: ['Action'] });
  await createTitle('anime', 2, 'B', { genres: ['Action', 'Drama'] });
  assert.equal(await prisma.genre.count(), 2);
  assert.equal(await prisma.media_genre.count(), 3);
});

test('дублікат mal_id дає ConflictError і відкочує все, зокрема нові жанри', async () => {
  await createTitle('anime', 1, 'Original', { genres: ['Action'] });
  await assert.rejects(createTitle('anime', 1, 'Copy', { genres: ['Action', 'Extra'] }), ConflictError);

  assert.equal(await prisma.media_item.count(), 1);
  assert.equal(await prisma.media_genre.count(), 1);
  assert.equal(await prisma.genre.findFirst({ where: { genre_name: 'Extra' } }), null);
});

test('той самий mal_id в іншому типі дозволений', async () => {
  await createTitle('anime', 1, 'Anime 1');
  const m = await createTitle('manga', 1, 'Manga 1');
  assert.equal(m.type_id, manga.type_id);
});

test('тайтл без жанрів створюється', async () => {
  const t = await createTitle('anime', 1, 'No genres');
  assert.deepEqual(t.media_genres, []);
});

test('невідомий тип дає NotFoundError і нічого не створює', async () => {
  await assert.rejects(createTitle('movie', 1, 'X', { genres: ['Action'] }), NotFoundError);
  assert.equal(await prisma.genre.count(), 0);
});

test('невалідні дані відхиляються ValidationError', async () => {
  const bad = [
    ['порожній тип', ['  ', 1, 'X']],
    ['malId 0', ['anime', 0, 'X']],
    ['malId не число', ['anime', '1', 'X']],
    ['порожня назва', ['anime', 1, '   ']],
    ['надто довга назва', ['anime', 1, 'a'.repeat(201)]],
    ['score > 10', ['anime', 1, 'X', { score: 10.5 }]],
    ['score не число', ['anime', 1, 'X', { score: '9' }]],
    ['rank 0', ['anime', 1, 'X', { rank: 0 }]],
    ['genres не масив', ['anime', 1, 'X', { genres: 'Action' }]],
    ['порожній жанр', ['anime', 1, 'X', { genres: ['Action', ' '] }]],
    ['надто довгий жанр', ['anime', 1, 'X', { genres: ['g'.repeat(51)] }]],
    ['synopsis не рядок', ['anime', 1, 'X', { synopsis: 5 }]],
  ];
  for (const [label, args] of bad) {
    await assert.rejects(createTitle(...args), ValidationError, label);
  }
  assert.equal(await prisma.media_item.count(), 0);
});

test('оновлює rank, score і метадані та повертає тайтл', async () => {
  await createTitle('anime', 1, 'A', { rank: 10, score: 7, genres: ['Action'] });
  const t = await updateTitleFromTop('anime', 1, { rank: 2, score: 8.75, synopsis: 'Новий', pictureUrl: 'http://x/y.jpg' });
  assert.equal(t.rank, 2);
  assert.equal(Number(t.score), 8.75);
  assert.equal(t.synopsis, 'Новий');
  assert.equal(t.picture_url, 'http://x/y.jpg');
  assert.deepEqual(genreNames(t), ['Action']);
});

test('undefined не змінює поле, null очищає його', async () => {
  await createTitle('anime', 1, 'A', { rank: 10, score: 7 });
  const t1 = await updateTitleFromTop('anime', 1, { rank: 4 });
  assert.equal(Number(t1.score), 7);
  const t2 = await updateTitleFromTop('anime', 1, { score: null });
  assert.equal(t2.score, null);
  assert.equal(t2.rank, 4);
});

test('якщо значення не змінились, UPDATE не виконується (updated_at той самий)', async () => {
  const created = await createTitle('anime', 1, 'A', { rank: 5, score: 8 });
  const t = await updateTitleFromTop('anime', 1, { rank: 5, score: 8 });
  assert.equal(t.updated_at.getTime(), created.updated_at.getTime());
});

test('неіснуючий тайтл або тип дають NotFoundError', async () => {
  await assert.rejects(updateTitleFromTop('anime', 999, { rank: 1 }), NotFoundError);
  await assert.rejects(updateTitleFromTop('movie', 1, { rank: 1 }), NotFoundError);
});

test('порожнє або невалідне оновлення дає ValidationError, дані не змінюються', async () => {
  await createTitle('anime', 1, 'A', { rank: 5, score: 8 });
  await assert.rejects(updateTitleFromTop('anime', 1, {}), ValidationError);
  await assert.rejects(updateTitleFromTop('anime', 1, { score: 11 }), ValidationError);
  await assert.rejects(updateTitleFromTop('anime', 1, { rank: -1 }), ValidationError);
  await assert.rejects(updateTitleFromTop('anime', 0, { rank: 1 }), ValidationError);
  const row = await prisma.media_item.findFirst({ where: { mal_id: 1 } });
  assert.equal(row.rank, 5);
  assert.equal(Number(row.score), 8);
});

test('FOR UPDATE: оновлення чекає, поки інша транзакція тримає рядок', async () => {
  await createTitle('anime', 1, 'Race', { rank: 100 });

  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let locked;
  const lockedSignal = new Promise((resolve) => { locked = resolve; });

  const holder = prisma.$transaction(async (tx) => {
    await repo.lockTitle(tx, anime.type_id, 1);
    locked();
    await gate;
  });
  await lockedSignal;

  let finished = false;
  const updater = updateTitleFromTop('anime', 1, { rank: 5 }).then((r) => { finished = true; return r; });

  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(finished, false, 'оновлення мало б чекати на блокування');

  release();
  await holder;
  const result = await updater;
  assert.equal(result.rank, 5);
});

test('паралельні оновлення одного тайтла завершуються без помилок, результат — одне з значень', async () => {
  await createTitle('anime', 1, 'A', { rank: 100 });
  const ranks = [1, 2, 3, 4, 5, 6, 7, 8];
  await Promise.all(ranks.map((rank) => updateTitleFromTop('anime', 1, { rank })));
  const row = await prisma.media_item.findFirst({ where: { mal_id: 1 } });
  assert.ok(ranks.includes(row.rank));
});

test('hard delete тайтла без посилань каскадно видаляє media_genre, але не жанри', async () => {
  const t = await createTitle('anime', 1, 'Draft', { genres: ['Action', 'Drama'] });
  await createTitle('anime', 2, 'Other', { genres: ['Action'] });

  await deleteUnusedTitle(t.title_id);

  assert.equal(await prisma.media_item.count(), 1);
  assert.equal(await prisma.media_genre.count(), 1);
  assert.equal(await prisma.genre.count(), 2);
});

test('тайтл, на який є посилання, видалити не можна (ConflictError), дані лишаються', async () => {
  const user = await prisma.user_data.create({ data: { user_name: 'u' } });
  const status = await prisma.watch_status.create({ data: { status_name: 'completed' } });

  const makers = {
    'список користувача': (titleId) =>
      prisma.user_media_stats.create({ data: { user_id: user.user_id, title_id: titleId, user_score: 8, status_id: status.status_id } }),
    'підбірка': async (titleId) => {
      const c = await prisma.custom_collections.create({ data: { user_id: user.user_id, name: `c${titleId}` } });
      return prisma.collection_item.create({ data: { collection_id: c.collection_id, title_id: titleId } });
    },
    'рекомендація': async (titleId) => {
      const r = await prisma.recommendations.create({ data: { user_id: user.user_id } });
      return prisma.recommendation_item.create({ data: { recommendation_id: r.recommendation_id, title_id: titleId, match_score: 50, position: 1 } });
    },
  };

  let n = 0;
  for (const [label, make] of Object.entries(makers)) {
    const t = await createTitle('anime', ++n, `Used ${label}`, { genres: ['Action'] });
    await make(t.title_id);
    await assert.rejects(deleteUnusedTitle(t.title_id), ConflictError, label);
    assert.ok(await prisma.media_item.findUnique({ where: { title_id: t.title_id } }), label);
  }
  assert.equal(await prisma.media_genre.count(), 3);
  assert.equal(await prisma.user_media_stats.count(), 1);
});

test('видалення неіснуючого тайтла дає NotFoundError, невалідний id — ValidationError', async () => {
  await assert.rejects(deleteUnusedTitle(99999), NotFoundError);
  await assert.rejects(deleteUnusedTitle('1'), ValidationError);
  await assert.rejects(deleteUnusedTitle(0), ValidationError);
});
