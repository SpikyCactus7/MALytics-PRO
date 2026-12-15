const EventEmitter = require('events');
const { logger } = require('./logger');

class SafeEventBus extends EventEmitter {
    emit(eventName, ...args) {
        const listeners = this.listeners(eventName);
        
        if (listeners.length === 0 && eventName === 'error') {
            logger.error(`[EventBus] Увага: Неперехоплена помилка - ${args[0]}`);
            return false;
        }

        let handled = false;
        for (const listener of listeners) {
            try {
                const res = listener.apply(this, args);
                if (res && typeof res.then === 'function') {
                    res.catch((err) => this.emit('error', err));
                }
                handled = true;
            } catch (err) {
                this.emit('error', err);
            }
        }
        return handled;
    }
}

const eventBus = new SafeEventBus();

eventBus.on('error', (err) => {
    logger.error(`[EventBus] Помилка в одному зі слухачів: ${err.message}`);
});

function updateCache({ username, responseData, cache }) {
    cache.set(username, { data: responseData, timestamp: Date.now() });
    logger.debug(`[GetCache] Дані для ${username} успішно збережено в кеш.`);
}

function logAnalytics({ responseData }) {
    const topGenres = responseData.top_genres;
    if (Array.isArray(topGenres) && topGenres.length) {
        logger.debug(`[CalcPref] Жанри за пріоритетом (всього знайдено ${topGenres.length}):`);
        topGenres.slice(0, 10).forEach(g => {
            logger.debug(`- ${g.name}: ${g.weightedRank} (Середній: ${g.rawAverage}, кількість: ${g.count})`);
        });
    } else {
        logger.debug(`[CalcPref] Статистика жанрів недоступна.`);
    }
}

const pendingSyncs = new Map();

function saveToDb({ username: cacheKey, responseData }) {
    if (!responseData || !responseData.username || !Array.isArray(responseData.list)) return;

    const type = cacheKey.split(':::').pop();
    const normalizedName = responseData.username.trim().toLowerCase();

    const syncPromise = (async () => {
        try {
            const { importProfile } = require('../src/services/syncService');
            const res = await importProfile(responseData.username, type, responseData.list);
            logger.info(`[SyncDB] ${responseData.username} (${type}): записів ${res.imported}, змінено ${res.changed}, видалено ${res.removed}`);
        } catch (err) {
            logger.error(`[SyncDB] Не вдалося зберегти ${cacheKey}: ${err.message}`);
        } finally {
            if (pendingSyncs.get(normalizedName) === syncPromise) {
                pendingSyncs.delete(normalizedName);
            }
        }
    })();

    pendingSyncs.set(normalizedName, syncPromise);
}

eventBus.waitForSync = async function (username) {
    if (typeof username !== 'string') return;
    const pending = pendingSyncs.get(username.trim().toLowerCase());
    if (pending) await pending;
};

eventBus.on('profile_ready', updateCache);
eventBus.on('profile_ready', logAnalytics);
eventBus.on('profile_ready', saveToDb);

module.exports = eventBus;