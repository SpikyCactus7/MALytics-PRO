const prisma = require('../client');
const repo = require('../repositories/recommendationRepo');
const { ValidationError, NotFoundError, ConflictError } = require('../errors');
const { normalizePaging } = require('../pagination');

const ALLOWED_TRANSITIONS = {
  new: ['viewed', 'dismissed'],
  viewed: ['dismissed'],
  dismissed: [],
}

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

async function updateRecommendationStatus(recommendationId, expectedVersion, newStatus) {
  if (!Number.isInteger(recommendationId) || !Number.isInteger(expectedVersion)) {
    throw new ValidationError('recommendationId and expectedVersion must be integers');
  }
  if (!(newStatus in ALLOWED_TRANSITIONS)) throw new ValidationError('unknown status');

  return prisma.$transaction(async (tx) => {
    const current = await repo.findById(tx, recommendationId);
    if (!current) throw new NotFoundError(`Recommendation ${recommendationId} not found`);
    if (current.version !== expectedVersion) throw new ConflictError('Recommendation was changed by someone else');
    if (!ALLOWED_TRANSITIONS[current.status].includes(newStatus)) {
      throw new ValidationError(`Transition ${current.status} -> ${newStatus} is not allowed`);
    }
    const { count } = await repo.updateStatusIfVersion(tx, recommendationId, expectedVersion, newStatus);
    if (count === 0) throw new ConflictError('Recommendation was changed by someone else');
    return repo.findById(tx, recommendationId);
  });
}

async function getLatestRecommendations(userId, paging) {
  if (!Number.isInteger(userId)) throw new ValidationError('userId must be an integer');
  const { limit, offset } = normalizePaging(paging);
  return repo.listRecommendationsForUser(prisma, userId, limit, offset);
}

module.exports = { createRecommendationBatch, updateRecommendationStatus, getLatestRecommendations };