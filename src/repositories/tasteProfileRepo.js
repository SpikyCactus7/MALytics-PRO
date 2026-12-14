function tasteProfile(client, userId, minTitles, limit) {
  return client.$queryRaw`
    WITH catalog_genre AS (
      SELECT mg.genre_id,
             AVG(m.score) AS avg_catalog_score
      FROM media_genre mg
      JOIN media_item m ON m.title_id = mg.title_id
      WHERE m.score IS NOT NULL
      GROUP BY mg.genre_id
    ),
    user_genre AS (
      SELECT mg.genre_id,
             COUNT(*) AS rated_titles,
             AVG(ums.user_score) AS avg_user_score
      FROM user_media_stats ums
      JOIN media_item m ON m.title_id = ums.title_id
      JOIN media_genre mg ON mg.title_id = m.title_id
      WHERE ums.user_id = ${userId}
        AND ums.user_score IS NOT NULL
        AND m.score IS NOT NULL
      GROUP BY mg.genre_id
      HAVING COUNT(*) >= ${minTitles}
    )
    SELECT g.genre_name,
           ug.rated_titles::int AS rated_titles,
           ROUND(ug.avg_user_score::numeric, 2)::float8 AS avg_user_score,
           ROUND(cg.avg_catalog_score::numeric, 2)::float8 AS avg_catalog_score,
           ROUND((ug.avg_user_score - cg.avg_catalog_score)::numeric, 2)::float8 AS diff,
           CASE
             WHEN ug.avg_user_score - cg.avg_catalog_score >= 1 THEN 'above_catalog'
             WHEN ug.avg_user_score - cg.avg_catalog_score <= -1 THEN 'below_catalog'
             ELSE 'near_catalog'
           END AS taste
    FROM user_genre ug
    JOIN catalog_genre cg ON cg.genre_id = ug.genre_id
    JOIN genre g ON g.genre_id = ug.genre_id
    ORDER BY ABS(ug.avg_user_score - cg.avg_catalog_score) DESC, g.genre_name
    LIMIT ${limit}`;
}

module.exports = { tasteProfile };