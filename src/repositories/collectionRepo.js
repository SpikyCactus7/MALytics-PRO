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
module.exports = { create, findOwned, addItem, listItems, deleteOwned };