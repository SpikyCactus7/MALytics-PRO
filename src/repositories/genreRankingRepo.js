function topThreePerGenre(client, minVotes) {
  return client.$queryRaw`
    WITH title_genre_stats AS (
      SELECT g.genre_id, g.genre_name, m.title_id, m.title_name,
             ROUND(AVG(ums.user_score), 2)::float8 AS avg_user_score,
             COUNT(*)::int                          AS votes
      FROM genre g
      JOIN media_genre mg       ON mg.genre_id  = g.genre_id
      JOIN media_item m         ON m.title_id   = mg.title_id
      JOIN user_media_stats ums ON ums.title_id = m.title_id
      JOIN user_data u          ON u.user_id    = ums.user_id AND u.deleted_at IS NULL
      WHERE ums.user_score > 0
      GROUP BY g.genre_id, g.genre_name, m.title_id, m.title_name
      HAVING COUNT(*) >= ${minVotes}
    ),
    ranked AS (
      SELECT *,
             ROW_NUMBER() OVER (
               PARTITION BY genre_id
               ORDER BY avg_user_score DESC, votes DESC, title_name ASC, title_id ASC
             ) AS place
      FROM title_genre_stats
    )
    SELECT genre_name, place::int AS place, title_id, title_name, avg_user_score, votes
    FROM ranked
    WHERE place <= 3
    ORDER BY genre_name ASC, place ASC`;
}

module.exports = { topThreePerGenre };