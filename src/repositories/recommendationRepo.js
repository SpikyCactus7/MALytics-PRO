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

module.exports = { findActiveUser, findById, updateStatusIfVersion, createWithItems };