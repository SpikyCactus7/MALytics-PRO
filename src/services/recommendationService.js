const prisma = require('../client');
const repo = require('../repositories/recommendationRepo');

class ValidationError extends Error {}
class NotFoundError extends Error {}

function validate(userId, items) {
  if (!Number.isInteger(userId)) throw new ValidationError('userId must be an integer');
  if (!Array.isArray(items) || items.length === 0) throw new ValidationError('items must be a non-empty array');
  for (const it of items) {
    if (!Number.isInteger(it.title_id)) throw new ValidationError('title_id must be an integer');
    if (!(it.match_score >= 0 && it.match_score <= 100)) throw new ValidationError('match_score must be in [0, 100]');
  }
  if (new Set(items.map((i) => i.title_id)).size !== items.length) {
    throw new ValidationError('duplicate title_id in items');
  }
}

async function createRecommendationBatch(userId, items) {
  validate(userId, items);
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await repo.findActiveUser(tx, userId);
      if (!user) throw new NotFoundError(`User ${userId} not found`);
      return repo.createWithItems(tx, userId, items);
    });
  } catch (e) {
    if (e.code === 'P2003') throw new NotFoundError('One of the titles does not exist');
    throw e;
  }
}

module.exports = { createRecommendationBatch, ValidationError, NotFoundError };