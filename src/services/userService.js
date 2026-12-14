const prisma = require('../client');
const userRepo = require('../repositories/userRepo');
const entryRepo = require('../repositories/entryRepo');
const { ValidationError, NotFoundError, ConflictError } = require('../errors');
const { normalizePaging } = require('../pagination');
const { WATCH_STATUS } = require('../constants');

function assertInt(value, label) {
  if (!Number.isInteger(value)) throw new ValidationError(`${label} must be an integer`);
}

function validateChanges(changes) {
  if (!changes || typeof changes !== 'object') throw new ValidationError('changes must be an object');
  const hasStatus = changes.status !== undefined;
  const hasScore = changes.score !== undefined;
  if (!hasStatus && !hasScore) throw new ValidationError('nothing to update: pass status and/or score');
  if (hasStatus && !WATCH_STATUS.includes(changes.status)) throw new ValidationError('unknown status');
  if (hasScore && changes.score !== null && !(Number.isInteger(changes.score) && changes.score >= 0 && changes.score <= 10)) {
    throw new ValidationError('score must be null or an integer in [0, 10]');
  }
  return { hasStatus, hasScore };
}

async function updateEntry(userId, titleId, expectedVersion, changes) {
  assertInt(userId, 'userId');
  assertInt(titleId, 'titleId');
  assertInt(expectedVersion, 'expectedVersion');
  const { hasStatus, hasScore } = validateChanges(changes);

  return prisma.$transaction(async (tx) => {
    if (!(await userRepo.findActiveById(tx, userId))) throw new NotFoundError(`User ${userId} not found`);
    const current = await entryRepo.findEntry(tx, userId, titleId);
    if (!current) throw new NotFoundError('Entry not found');
    if (current.version !== expectedVersion) throw new ConflictError('Entry was changed by someone else');

    const data = {};
    if (hasStatus) data.status_id = (await entryRepo.ensureStatus(tx, changes.status)).status_id;
    if (hasScore) data.user_score = changes.score === 0 ? null : changes.score;

    const { count } = await entryRepo.updateIfVersion(tx, userId, titleId, expectedVersion, data);
    if (count === 0) throw new ConflictError('Entry was changed by someone else');
    return entryRepo.findEntry(tx, userId, titleId);
  });
}

async function softDeleteUser(userId) {
  assertInt(userId, 'userId');
  const { count } = await userRepo.softDelete(prisma, userId);
  if (count === 0) throw new NotFoundError(`User ${userId} not found`);
}

async function listActiveUsers(paging) {
  const { limit, offset } = normalizePaging(paging);
  return userRepo.listActive(prisma, limit, offset);
}

async function listUserEntries(userId, { status, limit, offset } = {}) {
  assertInt(userId, 'userId');
  if (status !== undefined && !WATCH_STATUS.includes(status)) throw new ValidationError('unknown status');
  const paging = normalizePaging({ limit, offset });

  if (!(await userRepo.findActiveById(prisma, userId))) throw new NotFoundError(`User ${userId} not found`);
  const [items, total] = await prisma.$transaction([
    entryRepo.findEntries(prisma, userId, status, paging.limit, paging.offset),
    entryRepo.countEntries(prisma, userId, status),
  ]);
  return { items, total, ...paging };
}

module.exports = { updateEntry, softDeleteUser, listActiveUsers, listUserEntries };
