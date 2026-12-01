const getList = require('./getList');
const calcPrefLogged = require('./calcPref');
const { logger } = require('./logger');

async function collectUserData(username, malClient, type = 'anime') {
    logger.info(`[collectUserData] Початок завантаження профілю: ${username} (${type})...`);
    const allMedia = [];
    let userPicture = null;

    const avatarPromise = (async () => {
        try {
            const res = await fetch(`https://myanimelist.net/profile/${encodeURIComponent(username)}`);
            if (res.ok) {
                const html = await res.text();
                const ogTag = html.match(/<meta[^>]+property=["']og:image["'][^>]*>/i)?.[0];
                const ogUrl = ogTag?.match(/content=["']([^"']+)["']/i)?.[1];
                if (ogUrl?.includes('/userimages/')) {
                    userPicture = ogUrl;
                } else {
                    const userImg = html.match(/<div[^>]+class=["'][^"']*user-image[^"']*["'][^>]*>[\s\S]*?<img[^>]+>/i)?.[0];
                    const imgUrl = userImg?.match(/(?:data-src|src)=["']([^"']+)["']/i)?.[1];
                    if (imgUrl?.includes('/userimages/')) {
                        userPicture = imgUrl;
                    }
                }
            } else {
                logger.error(`[collectUserData] MAL повернув статус ${res.status} для ${username}`);
            }
        } catch (picError) {
            logger.error(`[collectUserData] Не вдалося завантажити аватарку для ${username}: ${picError.cause?.code || picError.message}`);
        }
    })();

    try {
        for await (const media of getList(username, malClient, type)) {  
            allMedia.push(media);
        }

        await avatarPromise;
        logger.info(`[collectUserData] Успіх! Всього зібрано для ${username} (${type}): ${allMedia.length}.`);
        
        if (allMedia.length === 0) {
            return { username, total: 0, top_genres: [], picture: userPicture, list: [], stats: {} };
        }

        const topGenres = await calcPrefLogged(allMedia);
        
        let highest = allMedia[0];
        let lowest = allMedia[0];

        for (let i = 1; i < allMedia.length; i++) {
            if (allMedia[i].score > highest.score) {
                highest = allMedia[i];
            }
            if (allMedia[i].score > 0 && (lowest.score === 0 || allMedia[i].score < lowest.score)) {
                lowest = allMedia[i];
            }
        }

        return {
            username: username,
            total: allMedia.length,
            top_genres: topGenres,
            picture: userPicture,
            list: allMedia,
            stats: {
                highest_rated: highest && highest.score > 0 ? highest : null,
                lowest_rated: lowest && lowest.score > 0 ? lowest : null,
                first_added: allMedia[0] || null, 
                last_added: allMedia[allMedia.length - 1] || null
            }
        };

    } catch (error) {
        logger.error(`[collectUserData] Критична помилка при зборі даних для ${username}: ${error.message}`);
        throw error;
    }
}

module.exports = collectUserData;