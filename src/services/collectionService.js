const prisma = require('../client');
const repo = require('../repositories/collectionRepo');
const { findActiveUser } = require('../repositories/recommendationRepo');
const { ValidationError, NotFoundError, ConflictError } = require('../errors');
const { normalizePaging } = require('../pagination');

function assertInt(value, label) {
  if (!Number.isInteger(value)) throw new ValidationError(`${label} must be an integer`);
}

async function createCollection(userId, name, description = null) {
  assertInt(userId, 'userId');
  const clean = typeof name === 'string' ? name.trim() : '';
  if (clean.length === 0 || clean.length > 100) throw new ValidationError('name must be 1-100 characters');
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await findActiveUser(tx, userId))) throw new NotFoundError(`User ${userId} not found`);
      return repo.create(tx, userId, clean, description);
    });
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Collection with this name already exists');
    throw e;
  }
}

async function addTitleToCollection(collectionId, userId, titleId) {
  assertInt(collectionId, 'collectionId');
  assertInt(userId, 'userId');
  assertInt(titleId, 'titleId');
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await repo.findOwned(tx, collectionId, userId))) throw new NotFoundError('Collection not found');
      await repo.addItem(tx, collectionId, titleId);
      return repo.listItems(tx, collectionId);
    });
  } catch (e) {
    if (e.code === 'P2003') throw new NotFoundError('Title not found');
    if (e.code === 'P2002') throw new ConflictError('Title is already in the collection');
    throw e;
  }
}

async function deleteCollection(collectionId, userId) {
  assertInt(collectionId, 'collectionId');
  assertInt(userId, 'userId');
  const { count } = await repo.deleteOwned(prisma, collectionId, userId);
  if (count === 0) throw new NotFoundError('Collection not found');
}

async function listUserCollections(userId, paging) {
  assertInt(userId, 'userId');
  const { limit, offset } = normalizePaging(paging);
  return repo.listCollectionsForUser(prisma, userId, limit, offset);
}

module.exports = { createCollection, addTitleToCollection, deleteCollection, listUserCollections };