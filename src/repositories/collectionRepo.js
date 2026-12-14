function create(tx, userId, name, description) {
  return tx.custom_collections.create({ data: { user_id: userId, name, description } });
}
function findOwned(tx, collectionId, userId) {
  return tx.custom_collections.findFirst({ where: { collection_id: collectionId, user_id: userId } });
}
function addItem(tx, collectionId, titleId) {
  return tx.collection_item.create({ data: { collection_id: collectionId, title_id: titleId } });
}
function listItems(tx, collectionId) {
  return tx.collection_item.findMany({
    where: { collection_id: collectionId },
    include: { title: true },
    orderBy: { added_at: 'asc' },
  });
}
function deleteOwned(client, collectionId, userId) {
  return client.custom_collections.deleteMany({ where: { collection_id: collectionId, user_id: userId } });
}

function listCollectionsForUser(client, userId, limit, offset) {
  return client.$queryRaw`
    SELECT c.collection_id, c.name, c.description, c.created_at,
           COUNT(ci.title_id)::int AS items_count
    FROM custom_collections c
    LEFT JOIN collection_item ci ON ci.collection_id = c.collection_id
    WHERE c.user_id = ${userId}
    GROUP BY c.collection_id
    ORDER BY c.created_at DESC, c.collection_id DESC
    LIMIT ${limit} OFFSET ${offset}`;
}

module.exports = { create, findOwned, addItem, listItems, deleteOwned, listCollectionsForUser };