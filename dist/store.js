"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BindingStore = void 0;
const log_1 = require("./log");
const DB_KEY = 'guideBindings.v1';
class BindingStore {
    constructor(api) {
        this.api = api;
        this.cache = null;
        this.writing = Promise.resolve();
    }
    async load() {
        if (this.cache)
            return this.cache;
        let raw = null;
        try {
            raw = await this.api.PluginDB.getValue(DB_KEY, {});
        }
        catch (error) {
            log_1.log.warn(`读取绑定记录失败，按空记录处理：${(0, log_1.describeError)(error)}`);
            raw = null;
        }
        const map = {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            for (const [gameId, value] of Object.entries(raw)) {
                if (!value || typeof value !== 'object')
                    continue;
                const item = value;
                const absPath = typeof item.absPath === 'string' ? item.absPath : '';
                if (!absPath)
                    continue;
                map[gameId] = {
                    absPath,
                    relPath: typeof item.relPath === 'string' ? item.relPath : '',
                    name: typeof item.name === 'string' && item.name ? item.name : absPath.split(/[\\/]/).pop() || absPath,
                    boundAt: Number(item.boundAt) || 0
                };
            }
        }
        this.cache = map;
        return map;
    }
    async get(gameId) {
        if (!gameId)
            return null;
        const map = await this.load();
        return map[gameId] ?? null;
    }
    async set(gameId, record) {
        if (!gameId)
            return;
        const map = await this.load();
        map[gameId] = record;
        await this.persist(map);
    }
    async remove(gameId) {
        if (!gameId)
            return;
        const map = await this.load();
        if (!(gameId in map))
            return;
        delete map[gameId];
        await this.persist(map);
    }
    /** 串行写回整张表；写的是快照副本，后续改动不会被旧写入覆盖 */
    persist(map) {
        const snapshot = { ...map };
        this.writing = this.writing
            .catch(() => undefined)
            .then(async () => {
            try {
                await this.api.PluginDB.setValue(DB_KEY, snapshot);
            }
            catch (error) {
                log_1.log.error(`保存绑定记录失败：${(0, log_1.describeError)(error)}`);
                throw error;
            }
        });
        return this.writing;
    }
}
exports.BindingStore = BindingStore;
