const { Prisma } = require('../../generated/prisma/client');

const CHUNK = 500;

function ensureType(tx, typeName) {
  return tx.media_type.upsert({ where: { type_name: typeName }, create: { type_name: typeName }, update: {} });
}

function ensureStatus(tx, statusName) {
  return tx.watch_status.upsert({ where: { status_name: statusName }, create: { status_name: statusName }, update: {} });
}

async function ensureStatuses(tx, names) {
  await tx.watch_status.createMany({ data: names.map((status_name) => ({ status_name })), skipDuplicates: true });
  const rows = await tx.watch_status.findMany({ where: { status_name: { in: names } } });
  return new Map(rows.map((r) => [r.status_name, r.status_id]));
}

async function ensureTitles(tx, typeId, items) {
  await tx.media_item.createMany({
    data: items.map((i) => ({ mal_id: i.id, title_name: i.title, type_id: typeId })),
    skipDuplicates: true,
  });
  const rows = await tx.media_item.findMany({
    where: { type_id: typeId, mal_id: { in: items.map((i) => i.id) } },
    select: { title_id: true, mal_id: true },
  });
  return new Map(rows.map((r) => [r.mal_id, r.title_id]));
}

async function linkGenres(tx, items, titleIdByMalId) {
  const names = [...new Set(items.flatMap((i) => i.genres))];
  if (names.length === 0) return;
  await tx.genre.createMany({ data: names.map((genre_name) => ({ genre_name })), skipDuplicates: true });
  const genres = await tx.genre.findMany({ where: { genre_name: { in: names } } });
  const genreIdByName = new Map(genres.map((g) => [g.genre_name, g.genre_id]));
  const data = items.flatMap((i) =>
    i.genres.map((g) => ({ title_id: titleIdByMalId.get(i.id), genre_id: genreIdByName.get(g) }))
  );
  await tx.media_genre.createMany({ data, skipDuplicates: true });
}

async function upsertEntries(tx, userId, rows) {
  let affected = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const values = Prisma.join(
      rows
        .slice(i, i + CHUNK)
        .map((r) => Prisma.sql`(${r.title_id}::int, ${r.user_score}::int, ${r.status_id}::int)`)
    );
    affected += await tx.$executeRaw`
      INSERT INTO user_media_stats (user_id, title_id, user_score, status_id, updated_at)
      SELECT ${userId}::int, v.title_id, v.user_score, v.status_id, now()
      FROM (VALUES ${values}) AS v(title_id, user_score, status_id)
      ON CONFLICT (user_id, title_id) DO UPDATE
        SET user_score = EXCLUDED.user_score,
            status_id  = EXCLUDED.status_id,
            version    = user_media_stats.version + 1,
            updated_at = now()
        WHERE user_media_stats.user_score IS DISTINCT FROM EXCLUDED.user_score
           OR user_media_stats.status_id  IS DISTINCT FROM EXCLUDED.status_id`;
  }
  return affected;
}

async function deleteStale(tx, userId, typeId, keepTitleIds) {
  const existing = await tx.user_media_stats.findMany({
    where: { user_id: userId, title: { type_id: typeId } },
    select: { title_id: true },
  });
  const keep = new Set(keepTitleIds);
  const stale = existing.map((e) => e.title_id).filter((id) => !keep.has(id));
  if (stale.length === 0) return 0;
  const { count } = await tx.user_media_stats.deleteMany({ where: { user_id: userId, title_id: { in: stale } } });
  return count;
}

function findEntry(client, userId, titleId) {
  return client.user_media_stats.findUnique({
    where: { user_id_title_id: { user_id: userId, title_id: titleId } },
    include: { status: true },
  });
}

function updateIfVersion(tx, userId, titleId, expectedVersion, data) {
  return tx.user_media_stats.updateMany({
    where: { user_id: userId, title_id: titleId, version: expectedVersion },
    data: { ...data, version: { increment: 1 } },
  });
}

function entriesWhere(userId, statusName) {
  return { user_id: userId, ...(statusName ? { status: { status_name: statusName } } : {}) };
}

function findEntries(client, userId, statusName, limit, offset) {
  return client.user_media_stats.findMany({
    where: entriesWhere(userId, statusName),
    include: {
      title: { select: { title_id: true, mal_id: true, title_name: true, picture_url: true } },
      status: { select: { status_name: true } },
    },
    orderBy: [{ user_score: { sort: 'desc', nulls: 'last' } }, { title_id: 'asc' }],
    skip: offset,
    take: limit,
  });
}

function countEntries(client, userId, statusName) {
  return client.user_media_stats.count({ where: entriesWhere(userId, statusName) });
}

module.exports = {
  ensureType, ensureStatus, ensureStatuses, ensureTitles, linkGenres,
  upsertEntries, deleteStale, findEntry, updateIfVersion, findEntries, countEntries,
};
