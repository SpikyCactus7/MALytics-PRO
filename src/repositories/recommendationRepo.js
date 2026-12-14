function findActiveUser(tx, userId) {
  return tx.user_data.findFirst({ where: { user_id: userId, deleted_at: null } });
}

function findById(tx, id) {
  return tx.recommendations.findUnique({ where: { recommendation_id: id } });
}

function updateStatusIfVersion(tx, id, expectedVersion, status) {
  return tx.recommendations.updateMany({
    where: { recommendation_id: id, version: expectedVersion },
    data: { status, version: { increment: 1 } },
  });
}

async function createWithItems(tx, userId, items) {
  const rec = await tx.recommendations.create({ data: { user_id: userId } });
  await tx.recommendation_item.createMany({
    data: items.map((it, i) => ({
      recommendation_id: rec.recommendation_id,
      title_id: it.title_id,
      match_score: it.match_score,
      position: i + 1,
    })),
  });
  return tx.recommendations.findUnique({
    where: { recommendation_id: rec.recommendation_id },
    include: { item: { orderBy: { position: 'asc' }, include: { title: true } } },
  });
}

function listRecommendationsForUser(client, userId, limit, offset) {
  return client.$queryRaw`
    SELECT ri.position, ri.match_score,
           m.title_id, m.mal_id, m.title_name, m.rank, m.picture_url
    FROM recommendation_item ri
    JOIN media_item m ON m.title_id = ri.title_id
    WHERE ri.recommendation_id = (
      SELECT r.recommendation_id
      FROM recommendations r
      WHERE r.user_id = ${userId}
      ORDER BY r.created_at DESC, r.recommendation_id DESC
      LIMIT 1
    )
    ORDER BY ri.match_score DESC, ri.position ASC
    LIMIT ${limit} OFFSET ${offset}`;
}

module.exports = { findActiveUser, findById, updateStatusIfVersion, createWithItems, listRecommendationsForUser };