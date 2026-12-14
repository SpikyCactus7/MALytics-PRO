const prisma = require('../client');
const userRepo = require('../repositories/userRepo');
const entryRepo = require('../repositories/entryRepo');
const snapshotRepo = require('../repositories/snapshotRepo');
const { ValidationError, NotFoundError } = require('../errors');
const { MEDIA_TYPE, WATCH_STATUS, MAX_INT4 } = require('../constants');

function normalizeList(list) {
  const byMalId = new Map();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') throw new ValidationError('list item must be an object');
    if (!Number.isInteger(raw.id) || raw.id < 1 || raw.id > MAX_INT4) throw new ValidationError('item id must be a positive integer');
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
    if (!title) throw new ValidationError(`item ${raw.id}: title is required`);
    const score = raw.score == null ? 0 : raw.score;
    if (!Number.isInteger(score) || score < 0 || score > 10) throw new ValidationError(`item ${raw.id}: score must be an integer in [0, 10]`);
    if (!WATCH_STATUS.includes(raw.status)) throw new ValidationError(`item ${raw.id}: unknown status "${raw.status}"`);
    const genres = Array.isArray(raw.genres)
      ? [...new Set(raw.genres.filter((g) => typeof g === 'string').map((g) => g.trim().slice(0, 50)).filter(Boolean))]
      : [];
    byMalId.set(raw.id, { id: raw.id, title, score: score === 0 ? null : score, status: raw.status, genres });
  }
  return [...byMalId.values()];
}

function buildSnapshot(items) {
  const rated = items.filter((i) => i.score !== null);
  const mean = rated.length ? rated.reduce((sum, i) => sum + i.score, 0) / rated.length : null;
  return {
    total_watched: items.filter((i) => i.status === 'completed').length,
    mean_score: mean === null ? null : Math.round(mean * 100) / 100,
  };
}

async function importProfile(username, type, list) {
  const name = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (name.length === 0 || name.length > 50) throw new ValidationError('username must be 1-50 characters');
  if (!MEDIA_TYPE.includes(type)) throw new ValidationError(`type must be one of: ${MEDIA_TYPE.join(', ')}`);
  if (!Array.isArray(list)) throw new ValidationError('list must be an array');
  const items = normalizeList(list);

  return prisma.$transaction(
    async (tx) => {
      const user = await userRepo.upsertByName(tx, name);
      const mediaType = await entryRepo.ensureType(tx, type);
      const statusIds = await entryRepo.ensureStatuses(tx, [...new Set(items.map((i) => i.status))]);
      const titleIds = await entryRepo.ensureTitles(tx, mediaType.type_id, items);
      await entryRepo.linkGenres(tx, items, titleIds);

      const rows = items.map((i) => ({
        title_id: titleIds.get(i.id),
        user_score: i.score,
        status_id: statusIds.get(i.status),
      }));
      const changed = await entryRepo.upsertEntries(tx, user.user_id, rows);
      const removed = await entryRepo.deleteStale(tx, user.user_id, mediaType.type_id, rows.map((r) => r.title_id));

      const snapshot = await snapshotRepo.create(tx, {
        user_id: user.user_id,
        type_id: mediaType.type_id,
        ...buildSnapshot(items),
      });
      return { user, imported: items.length, changed, removed, snapshot };
    },
    { timeout: 30000 }
  );
}

async function getSyncDynamics(userId, type, { limit = 30 } = {}) {
  if (!Number.isInteger(userId)) throw new ValidationError('userId must be an integer');
  if (!MEDIA_TYPE.includes(type)) throw new ValidationError(`type must be one of: ${MEDIA_TYPE.join(', ')}`);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new ValidationError('limit must be an integer in [1, 200]');

  if (!(await userRepo.findActiveById(prisma, userId))) throw new NotFoundError(`User ${userId} not found`);
  return snapshotRepo.dynamics(prisma, userId, type, limit);
}

module.exports = { importProfile, getSyncDynamics };
