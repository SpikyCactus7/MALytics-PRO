async function makeTitle(prisma, typeId, malId, name, { rank = null, score = null, genres = [] } = {}) {
  const item = await prisma.media_item.create({
    data: { mal_id: malId, title_name: name, type_id: typeId, rank, score },
  });
  for (const genreName of genres) {
    const genre = await prisma.genre.upsert({
      where: { genre_name: genreName }, update: {}, create: { genre_name: genreName },
    });
    await prisma.media_genre.create({ data: { title_id: item.title_id, genre_id: genre.genre_id } });
  }
  return item;
}

module.exports = { makeTitle };