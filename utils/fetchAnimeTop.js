const { Prisma } = require('../generated/prisma/client');
const prisma = require('../src/client');
const entryRepo = require('../src/repositories/entryRepo');
const { logger } = require('./logger');
const { withRetry } = require('./retry');

const DB_CHUNK_SIZE = 500;

async function syncTopToDb(type, topMedia) {
    if (!Array.isArray(topMedia) || topMedia.length === 0) return;

    const byMalId = new Map();
    for (const item of topMedia) {
        if (!Number.isInteger(item.id) || item.id < 1) continue;
        if (byMalId.has(item.id)) continue;

        const titleName = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : '';
        if (!titleName) continue;

        const genres = Array.isArray(item.genres)
            ? [...new Set(item.genres.filter((g) => typeof g === 'string').map((g) => g.trim().slice(0, 50)).filter(Boolean))]
            : [];

        byMalId.set(item.id, {
            id: item.id,
            title: titleName,
            rank: Number.isInteger(item.rank) ? item.rank : null,
            score: typeof item.score === 'number' && Number.isFinite(item.score) ? item.score : null,
            synopsis: item.synopsis || null,
            picture: item.picture || null,
            genres
        });
    }

    const items = [...byMalId.values()];
    if (items.length === 0) return;

    await prisma.$transaction(async (tx) => {
        const mediaType = await entryRepo.ensureType(tx, type);

        for (let i = 0; i < items.length; i += DB_CHUNK_SIZE) {
            const chunk = items.slice(i, i + DB_CHUNK_SIZE);
            const values = Prisma.join(
                chunk.map((item) => Prisma.sql`(
                    ${item.id}::int,
                    ${item.title}::varchar(200),
                    ${mediaType.type_id}::int,
                    ${item.rank}::int,
                    ${item.score}::numeric(4,2),
                    ${item.synopsis}::text,
                    ${item.picture}::text
                )`)
            );

            await tx.$executeRaw`
                INSERT INTO media_item (mal_id, title_name, type_id, rank, score, synopsis, picture_url)
                VALUES ${values}
                ON CONFLICT (type_id, mal_id) DO UPDATE
                SET title_name  = EXCLUDED.title_name,
                    rank        = EXCLUDED.rank,
                    score       = EXCLUDED.score,
                    synopsis    = EXCLUDED.synopsis,
                    picture_url = EXCLUDED.picture_url,
                    updated_at  = now()`;
        }

        const rows = await tx.media_item.findMany({
            where: { type_id: mediaType.type_id, mal_id: { in: items.map((i) => i.id) } },
            select: { title_id: true, mal_id: true }
        });
        const titleIdByMalId = new Map(rows.map((r) => [r.mal_id, r.title_id]));

        await entryRepo.linkGenres(tx, items, titleIdByMalId);
    }, { timeout: 30000 });

    logger.info(`[fetchAnimeTop] Синхронізовано ${items.length} тайтлів (${type}) у БД.`);
}

async function fetchTopAnime(proxyClient, type = 'anime') {
    logger.info(`[fetchAnimeTop] Завантаження Топ-1000 ${type} з MAL...`);
    const topMedia = [];
    const limit = 100;
    
    try {
        for (let offset = 0; offset < 1000; offset += limit) {
            const url = `https://api.myanimelist.net/v2/${type}/ranking`;
            const params = {
                ranking_type: 'all',
                limit: limit,
                offset: offset,
                fields: 'genres,alternative_titles,main_picture,synopsis,mean'
            };
            const query = new URLSearchParams(params).toString();

            logger.debug(`[fetchAnimeTop] Завантаження топ-1000 ${type} (позиції ${offset + 1}-${offset + limit})...`);
            const response = await withRetry(() => proxyClient.request({
                url: `${url}?${query}`,
                method: 'GET'
            }), 3, 2000);
            
            const nodes = response.data || [];
            if (nodes.length === 0) break;

            for (const item of nodes) {
                const enTitle = item.node.alternative_titles?.en;
                const finalTitle = (enTitle && enTitle.trim()) ? enTitle : item.node.title;
                const rawScore = item.node.mean;
                const score = (typeof rawScore === 'number' && Number.isFinite(rawScore))
                    ? Math.round(rawScore * 100) / 100
                    : null;
                
                topMedia.push({
                    rank: item.ranking?.rank,
                    id: item.node.id,
                    title: finalTitle,
                    score,
                    genres: item.node.genres ? item.node.genres.map(g => g.name) : [],
                    picture: item.node.main_picture?.large || item.node.main_picture?.medium || '',
                    synopsis: item.node.synopsis || 'Опис відсутній.'
                });
            }
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        logger.info(`[fetchAnimeTop] Успіх! Завантажено топ-${topMedia.length} ${type}.`);

        try {
            await syncTopToDb(type, topMedia);
        } catch (dbError) {
            logger.error(`[fetchAnimeTop] Не вдалося зберегти топ-1000 ${type} у БД: ${dbError.message}`);
        }

        return topMedia;

    } catch (error) {
        logger.error(`[fetchAnimeTop] Помилка при завантаженні топ-1000 ${type}: ${error.message}`);
        return null;
    }
}

module.exports = fetchTopAnime;