const prisma = require('../client');
const repo = require('../repositories/catalogSearchRepo');
const { normalizePaging } = require('../pagination');
const { MAX_TITLE_LENGTH, MAX_GENRE_LENGTH, cleanText, assertScore } = require('../catalogValidation');

async function listTitles(filters = {}, paging) {
  const { genre, type, minScore } = filters;
  if (genre != null) cleanText(genre, 'genre', MAX_GENRE_LENGTH);
  if (type != null) cleanText(type, 'type', 30);
  assertScore(minScore, 'minScore');
  const { limit, offset } = normalizePaging(paging);
  return repo.listTitles(prisma, { genre, type, minScore }, limit, offset);
}

async function searchTitles(query, paging) {
  const clean = cleanText(query, 'query', MAX_TITLE_LENGTH);
  const { limit, offset } = normalizePaging(paging);
  const pattern = `%${clean.replace(/[\\%_]/g, '\\$&')}%`;
  return repo.searchByTitle(prisma, pattern, limit, offset);
}

module.exports = { listTitles, searchTitles }