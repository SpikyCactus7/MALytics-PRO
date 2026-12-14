function findType(client, typeName) {
  return client.media_type.findUnique({ where: { type_name: typeName } });
}

async function ensureGenres(tx, names) {
  if (names.length === 0) return [];
  await tx.genre.createMany({ data: names.map((genre_name) => ({ genre_name })), skipDuplicates: true });
  return tx.genre.findMany({ where: { genre_name: { in: names } } });
}

function createTitle(tx, data) {
  return tx.media_item.create({ data });
}

function linkGenres(tx, titleId, genreIds) {
  if (genreIds.length === 0) return Promise.resolve();
  return tx.media_genre.createMany({ data: genreIds.map((genre_id) => ({ title_id: titleId, genre_id })) });
}

function findWithGenres(client, titleId) {
  return client.media_item.findUnique({
    where: { title_id: titleId },
    include: { type: true, media_genres: { include: { genre: true } } },
  });
}

async function lockTitle(tx, typeId, malId) {
  const rows = await tx.$queryRaw`
    SELECT title_id, rank, score, synopsis, picture_url
    FROM media_item
    WHERE type_id = ${typeId} AND mal_id = ${malId}
    FOR UPDATE`;
  return rows[0] ?? null;
}

async function lockTitleById(tx, titleId) {
  const rows = await tx.$queryRaw`
    SELECT title_id FROM media_item WHERE title_id = ${titleId} FOR UPDATE`;
  return rows[0] ?? null;
}

function updateTitle(tx, titleId, data) {
  return tx.media_item.update({ where: { title_id: titleId }, data });
}

async function countReferences(tx, titleId) {
  const [row] = await tx.$queryRaw`
    SELECT ((SELECT COUNT(*) FROM user_media_stats    WHERE title_id = ${titleId})
          + (SELECT COUNT(*) FROM collection_item     WHERE title_id = ${titleId})
          + (SELECT COUNT(*) FROM recommendation_item WHERE title_id = ${titleId}))::int AS refs`;
  return row.refs;
}

function deleteTitle(tx, titleId) {
  return tx.media_item.delete({ where: { title_id: titleId } });
}

module.exports = {
  findType, ensureGenres, createTitle, linkGenres, findWithGenres,
  lockTitle, lockTitleById, updateTitle, countReferences, deleteTitle,
};
