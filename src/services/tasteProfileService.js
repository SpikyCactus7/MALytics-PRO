const prisma = require('../client');
const tasteProfileRepo = require('../repositories/tasteProfileRepo');
const { findActiveUser } = require('../repositories/recommendationRepo');
const { ValidationError, NotFoundError } = require('../errors');

async function getTasteProfile(userId, { minTitles = 2, limit = 10 } = {}) {
  if (!Number.isInteger(userId)) throw new ValidationError('userId must be an integer');
  if (!Number.isInteger(minTitles) || minTitles < 1) throw new ValidationError('minTitles must be an integer >= 1');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ValidationError('limit must be an integer in [1, 100]');

  if (!(await findActiveUser(prisma, userId))) throw new NotFoundError(`User ${userId} not found`);
  return tasteProfileRepo.tasteProfile(prisma, userId, minTitles, limit);
}

module.exports = { getTasteProfile };