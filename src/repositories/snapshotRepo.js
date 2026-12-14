function create(tx, data) {
  return tx.sync_snapshots.create({ data });
}

function dynamics(client, userId, typeName, limit) {
  return client.$queryRaw`
    WITH recent AS (
      SELECT ss.snapshot_id, ss.synced_at, ss.total_watched, ss.mean_score
      FROM sync_snapshots ss
      JOIN media_type mt ON mt.type_id = ss.type_id
      JOIN user_data u ON u.user_id = ss.user_id
      WHERE ss.user_id = ${userId}
        AND mt.type_name = ${typeName}
        AND u.deleted_at IS NULL
      ORDER BY ss.synced_at DESC, ss.snapshot_id DESC
      LIMIT ${limit}
    )
    SELECT synced_at,
           total_watched,
           mean_score::float8 AS mean_score,
           total_watched - LAG(total_watched) OVER w AS watched_delta,
           ROUND((mean_score - LAG(mean_score) OVER w)::numeric, 2)::float8 AS score_delta,
           ROUND(AVG(mean_score) OVER (
             ORDER BY synced_at, snapshot_id
             ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
           )::numeric, 2)::float8 AS score_moving_avg
    FROM recent
    WINDOW w AS (ORDER BY synced_at, snapshot_id)
    ORDER BY synced_at, snapshot_id`;
}

module.exports = { create, dynamics };
