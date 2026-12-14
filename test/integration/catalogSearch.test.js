const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { prisma, resetDb } = require('../db');
const fixtures = require('../catalogFixtures');
const { listTitles, searchTitles } = require('../../src/services/catalogSearchService');
const { ValidationError } = require('../../src/errors');

let anime, manga;
const makeTitle = (...args) => fixtures.makeTitle(prisma, ...args);
const genreNames = (title) => title.media_genres.map((g) => g.genre.genre_name).sort();

beforeEach(async () => {
  await resetDb();
  anime = await prisma.media_type.create({ data: { type_name: 'anime' } });
  manga = await prisma.media_type.create({ data: { type_name: 'manga' } });
});

after(() => prisma.$disconnect());

async function seedCatalog() {
  await makeTitle(anime.type_id, 1, 'Alpha', { rank: 1, score: 9, genres: ['Action', 'Drama'] });
  await makeTitle(anime.type_id, 2, 'Beta', { rank: 2, score: 8, genres: ['Action'] });
  await makeTitle(anime.type_id, 3, 'Gamma', { rank: 3, score: 6, genres: ['Action'] });
  await makeTitle(anime.type_id, 4, 'Delta', { genres: ['Action'] });
  await makeTitle(anime.type_id, 5, 'Epsilon', { rank: 5, score: 9.5, genres: ['Comedy'] });
  await makeTitle(manga.type_id, 1, 'Zeta Manga', { rank: 1, score: 8.5, genres: ['Action'] });
}

test('SELECT: фільтр за жанром, порядок за rank (NULL в кінці)', async () => {
  await seedCatalog();
  const rows = await listTitles({ genre: 'Action', type: 'anime' });
  assert.deepEqual(rows.map((r) => r.title_name), ['Alpha', 'Beta', 'Gamma', 'Delta']);
  assert.deepEqual(genreNames(rows[0]), ['Action', 'Drama']);
});

test('SELECT: фільтри за типом і мінімальним балом, без фільтрів — усі', async () => {
  await seedCatalog();
  assert.deepEqual((await listTitles({ type: 'manga' })).map((r) => r.title_name), ['Zeta Manga']);
  assert.deepEqual((await listTitles({ genre: 'Action', minScore: 8 })).map((r) => r.title_name), ['Alpha', 'Zeta Manga', 'Beta']);
  assert.equal((await listTitles()).length, 6);
  assert.deepEqual(await listTitles({ genre: 'Nope' }), []);
});

test('SELECT: пагінація не дублює записи між сторінками', async () => {
  await seedCatalog();
  const p1 = await listTitles({ genre: 'Action', type: 'anime' }, { limit: 3 });
  const p2 = await listTitles({ genre: 'Action', type: 'anime' }, { limit: 3, offset: 3 });
  assert.deepEqual(p1.map((r) => r.title_name), ['Alpha', 'Beta', 'Gamma']);
  assert.deepEqual(p2.map((r) => r.title_name), ['Delta']);
});

test('SELECT: невалідні фільтри та пагінація дають ValidationError', async () => {
  await assert.rejects(listTitles({ minScore: 11 }), ValidationError);
  await assert.rejects(listTitles({ genre: '  ' }), ValidationError);
  await assert.rejects(listTitles({}, { limit: 1000 }), ValidationError);
  await assert.rejects(listTitles({}, { offset: -1 }), ValidationError);
});

test('ILIKE: пошук без урахування регістру, за частиною назви', async () => {
  await seedCatalog();
  const rows = await searchTitles('ETA');
  assert.deepEqual(rows.map((r) => r.title_name), ['Zeta Manga', 'Beta']);
  assert.equal(rows[0].type_name, 'manga');
  assert.equal(rows[1].score, 8);
});

test('ILIKE: символи % та _ шукаються як звичайні, а не як шаблон', async () => {
  await makeTitle(anime.type_id, 1, '100% Pure');
  await makeTitle(anime.type_id, 2, 'Some_Title');
  await makeTitle(anime.type_id, 3, 'Plain title');
  assert.deepEqual((await searchTitles('%')).map((r) => r.title_name), ['100% Pure']);
  assert.deepEqual((await searchTitles('_')).map((r) => r.title_name), ['Some_Title']);
});

test('ILIKE: пагінація та невалідні параметри', async () => {
  await seedCatalog();
  const rows = await searchTitles('a', { limit: 2, offset: 1 });
  assert.equal(rows.length, 2);
  await assert.rejects(searchTitles('   '), ValidationError);
  await assert.rejects(searchTitles('a', { limit: 0 }), ValidationError);
  assert.deepEqual(await searchTitles('немає такого'), []);
});
