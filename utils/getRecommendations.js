const prisma = require('../src/client');
const entryRepo = require('../src/repositories/entryRepo');
const { createRecommendationBatch } = require('../src/services/recommendationService');
const eventBus = require('./eventManager');
const { logger } = require('./logger');
const { withRetry } = require('./retry');

/**
 * Persists generated recommendations to PostgreSQL without failing the HTTP response on DB errors.
 */
async function saveRecommendationsToDb(username, type, finalRecommendations) {
    if (!Array.isArray(finalRecommendations) || finalRecommendations.length === 0) return;

    const normalizedName = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!normalizedName) return;

    await eventBus.waitForSync(normalizedName);

    const user = await prisma.user_data.findFirst({
        where: { user_name: normalizedName, deleted_at: null },
        select: { user_id: true }
    });
    if (!user) {
        logger.debug(`[getRecommendations] Користувача ${normalizedName} не знайдено в БД, пропускаємо збереження.`);
        return;
    }

    const mediaType = await entryRepo.ensureType(prisma, type);
    const titleIdByMalId = await entryRepo.ensureTitles(prisma, mediaType.type_id, finalRecommendations);
    const dbItems = finalRecommendations.map((rec) => ({
        title_id: titleIdByMalId.get(rec.id),
        match_score: rec.matchScore
    }));

    await createRecommendationBatch(user.user_id, dbItems);
    logger.info(`[getRecommendations] Збережено ${dbItems.length} рекомендацій для ${normalizedName} (${type}) у БД.`);
}

async function getRecommendations(username, userList, userTopGenres, top1000Data, proxyClient, type = 'anime') {
    if (!top1000Data || top1000Data.length === 0) {
        logger.error(`[getRecommendations] База Топ-1000 ${type} порожня!`);
        return [];
    }

    const WEIGHT_GENRES = 0.6; 
    const WEIGHT_RANK = 0.4;   
    const watchedIds = new Set(userList.map(a => Number(a.id)));
    const top5Genres = userTopGenres.slice(0, 5).map(g => g.name);

    const candidates = [];
    const MAX_MATCH_SCORE = 15; 

    for (const item of top1000Data) {
        if (watchedIds.has(item.id)) continue;

        let rawMatchScore = 0;
        item.genres.forEach(genre => {
            const index = top5Genres.indexOf(genre);
            if (index !== -1) rawMatchScore += (5 - index);
        });

        if (rawMatchScore > 0) {
            const genreScore = (rawMatchScore / MAX_MATCH_SCORE) * 100;
            const safeRank = item.rank || 1000; 
            const rankScore = ((1000 - safeRank) / 1000) * 100;
            const finalScore = (genreScore * WEIGHT_GENRES) + (rankScore * WEIGHT_RANK);
            const matchScore = Math.min(100, Math.max(0, Math.round(finalScore * 100) / 100));
            candidates.push({ ...item, matchScore, finalScore });
        }
    }

    candidates.sort((a, b) => b.finalScore - a.finalScore);

    const finalRecommendations = [];
    logger.debug(`[getRecommendations] Починаємо перевірку сиквелів для ${username} (${type})...`);
    const relatedField = type === 'manga' ? 'related_manga' : 'related_anime';

const BATCH_SIZE = 5;

for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    if (finalRecommendations.length >= 5) break;

    const batch = candidates.slice(i, i + BATCH_SIZE);
    
    const batchResults = await Promise.all(batch.map(async (item) => {
        try {
            const response = await withRetry(() => proxyClient.request({
                url: `https://api.myanimelist.net/v2/${type}/${item.id}?fields=${relatedField}`,
                method: 'GET'
            }), 2, 1000);

            const details = response.data && response.data[relatedField] ? response.data : response;
            let hasUnseenPrequel = false;

            if (details && details[relatedField]) {
                hasUnseenPrequel = details[relatedField].some(rel => 
                    ['prequel', 'parent_story', 'full_story'].includes(rel.relation_type) && 
                    !watchedIds.has(Number(rel.node.id))
                );
            }
            
            return { item, hasUnseenPrequel, success: true };
        } catch (error) {
            logger.error(`[getRecommendations] Помилка перевірки ${item.title}: ${error.message}`);
            return { item, success: false };
        }
    }));

    for (const res of batchResults) {
        if (res.success && !res.hasUnseenPrequel) {
            logger.debug(`[getRecommendations] Схвалено: ${res.item.title}`);
            finalRecommendations.push(res.item);
            if (finalRecommendations.length >= 5) break; 
        } else if (res.success) {
            logger.debug(`[getRecommendations] Відкинуто (є приквел): ${res.item.title}`);
        }
    }
}
    logger.info(`[getRecommendations] Рекомендації для ${username} сформовано.`);

    try {
        await saveRecommendationsToDb(username, type, finalRecommendations);
    } catch (dbError) {
        logger.error(`[getRecommendations] Не вдалося зберегти рекомендації у БД: ${dbError.message}`);
    }

    return finalRecommendations;
}

module.exports = getRecommendations;