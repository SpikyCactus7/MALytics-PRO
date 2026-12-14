const { ValidationError } = require('./errors');

const MAX_TITLE_LENGTH = 200;
const MAX_GENRE_LENGTH = 50;
const MAX_GENRES = 30;

function assertPositiveInt(value, label) {
  if (!Number.isInteger(value) || value < 1) throw new ValidationError(`${label} must be a positive integer`);
}

function cleanText(value, label, maxLength) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean.length === 0 || clean.length > maxLength) {
    throw new ValidationError(`${label} must be 1-${maxLength} characters`);
  }
  return clean;
}

function assertRank(rank) {
  if (rank == null) return;
  if (!Number.isInteger(rank) || rank < 1) throw new ValidationError('rank must be an integer >= 1');
}

function assertScore(score, label = 'score') {
  if (score == null) return;
  if (typeof score !== 'number' || !(score >= 0 && score <= 10)) {
    throw new ValidationError(`${label} must be a number in [0, 10]`);
  }
}

function assertOptionalText(value, label) {
  if (value != null && typeof value !== 'string') throw new ValidationError(`${label} must be a string`);
}

function cleanGenres(genres) {
  if (!Array.isArray(genres)) throw new ValidationError('genres must be an array');
  const names = [...new Set(genres.map((g) => cleanText(g, 'genre name', MAX_GENRE_LENGTH)))];
  if (names.length > MAX_GENRES) throw new ValidationError(`at most ${MAX_GENRES} genres allowed`);
  return names;
}

module.exports = {
  MAX_TITLE_LENGTH, MAX_GENRE_LENGTH,
  assertPositiveInt, cleanText, assertRank, assertScore, assertOptionalText, cleanGenres,
};