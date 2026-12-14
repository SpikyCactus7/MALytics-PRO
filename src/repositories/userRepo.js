function findActiveById(client, userId) {
  return client.user_data.findFirst({ where: { user_id: userId, deleted_at: null } });
}

function upsertByName(tx, userName) {
  return tx.user_data.upsert({
    where: { user_name: userName },
    create: { user_name: userName },
    update: { deleted_at: null },
  });
}

function softDelete(client, userId) {
  return client.user_data.updateMany({
    where: { user_id: userId, deleted_at: null },
    data: { deleted_at: new Date(), version: { increment: 1 } },
  });
}

function listActive(client, limit, offset) {
  return client.$queryRaw`
    SELECT u.user_id, u.user_name,
           (SELECT COUNT(*) FROM user_media_stats s WHERE s.user_id = u.user_id)::int AS entries_count,
           (SELECT MAX(ss.synced_at) FROM sync_snapshots ss WHERE ss.user_id = u.user_id) AS last_synced_at
    FROM user_data u
    WHERE u.deleted_at IS NULL
    ORDER BY last_synced_at DESC NULLS LAST, entries_count DESC, u.user_name ASC
    LIMIT ${limit} OFFSET ${offset}`;
}

module.exports = { findActiveById, upsertByName, softDelete, listActive };
