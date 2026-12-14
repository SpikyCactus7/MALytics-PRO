function listTitles(client, { genre, type, minScore }, limit, offset) {
  return client.media_item.findMany({
    where: {
      ...(type != null && { type: { type_name: type } }),
      ...(minScore != null && { score: { gte: minScore } }),
      ...(genre != null && { media_genres: { some: { genre: { genre_name: genre } } } }),
    },
    include: { type: true, media_genres: { include: { genre: true } } },
    orderBy: [{ rank: { sort: 'asc', nulls: 'last' } }, { title_id: 'asc' }],
    take: limit,
    skip: offset,
  });
}

function searchByTitle(client, pattern, limit, offset) {
  return client.$queryRaw`
    SELECT m.title_id, m.mal_id, m.title_name, m.rank, m.score::float8 AS score, t.type_name
    FROM media_item m
    JOIN media_type t ON t.type_id = m.type_id
    WHERE m.title_name ILIKE ${pattern}
    ORDER BY m.rank ASC NULLS LAST, m.title_name ASC, m.title_id ASC
    LIMIT ${limit} OFFSET ${offset}`;
}

module.exports = { listTitles, searchByTitle };