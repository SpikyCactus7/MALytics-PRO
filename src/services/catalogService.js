const prisma = require('../client');
const repo = require('../repositories/catalogRepo');
const { NotFoundError, ConflictError, ValidationError } = require('../errors');
const {
  MAX_TITLE_LENGTH, assertPositiveInt, cleanText, assertRank, assertScore, assertOptionalText, cleanGenres,
} = require('../catalogValidation');

function sameValue(current, next) {
  if (current == null || next == null) return current == null && next == null;
  return typeof next === 'number' ? Number(current) === next : current === next;
}

async function createTitle(typeName, malId, titleName, options = {}) {
  const { rank = null, score = null, synopsis = null, pictureUrl = null, genres = [] } = options;
  const type = cleanText(typeName, 'typeName', 30);
  assertPositiveInt(malId, 'malId');
  const title = cleanText(titleName, 'titleName', MAX_TITLE_LENGTH);
  assertRank(rank);
  assertScore(score);
  assertOptionalText(synopsis, 'synopsis');
  assertOptionalText(pictureUrl, 'pictureUrl');
  const genreNames = cleanGenres(genres);

  try {
    return await prisma.$transaction(async (tx) => {
      const typeRow = await repo.findType(tx, type);
      if (!typeRow) throw new NotFoundError(`Type "${type}" not found`);
      const genreRows = await repo.ensureGenres(tx, genreNames);
      const created = await repo.createTitle(tx, {
        mal_id: malId, type_id: typeRow.type_id, title_name: title,
        rank, score, synopsis, picture_url: pictureUrl,
      });
      await repo.linkGenres(tx, created.title_id, genreRows.map((g) => g.genre_id));
      return repo.findWithGenres(tx, created.title_id);
    });
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError(`Title ${malId} of type "${type}" already exists`);
    throw e;
  }
}

async function updateTitleFromTop(typeName, malId, changes = {}) {
  const type = cleanText(typeName, 'typeName', 30);
  assertPositiveInt(malId, 'malId');
  const { rank, score, synopsis, pictureUrl } = changes;
  assertRank(rank);
  assertScore(score);
  assertOptionalText(synopsis, 'synopsis');
  assertOptionalText(pictureUrl, 'pictureUrl');

  const wanted = {};
  if (rank !== undefined) wanted.rank = rank;
  if (score !== undefined) wanted.score = score;
  if (synopsis !== undefined) wanted.synopsis = synopsis;
  if (pictureUrl !== undefined) wanted.picture_url = pictureUrl;
  if (Object.keys(wanted).length === 0) throw new ValidationError('No fields to update');

  return prisma.$transaction(async (tx) => {
    const typeRow = await repo.findType(tx, type);
    if (!typeRow) throw new NotFoundError(`Type "${type}" not found`);

    const current = await repo.lockTitle(tx, typeRow.type_id, malId);
    if (!current) throw new NotFoundError(`Title ${malId} of type "${type}" not found`);

    const diff = Object.fromEntries(Object.entries(wanted).filter(([k, v]) => !sameValue(current[k], v)));
    if (Object.keys(diff).length > 0) await repo.updateTitle(tx, current.title_id, diff);

    return repo.findWithGenres(tx, current.title_id);
  });
}

async function deleteUnusedTitle(titleId) {
  assertPositiveInt(titleId, 'titleId');
  await prisma.$transaction(async (tx) => {
    if (!(await repo.lockTitleById(tx, titleId))) throw new NotFoundError(`Title ${titleId} not found`);
    const refs = await repo.countReferences(tx, titleId);
    if (refs > 0) throw new ConflictError(`Title ${titleId} is used by ${refs} record(s) and cannot be deleted`);
    await repo.deleteTitle(tx, titleId);
  });
}

module.exports = { createTitle, updateTitleFromTop, deleteUnusedTitle };
