"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GuideService = void 0;
/**
 * 攻略功能的主进程服务：查游戏目录、扫描候选文件、读写绑定、调用系统打开。
 *
 * Electron 能力通过构造参数注入（真实环境是 require('electron')，冒烟测试里用假对象），
 * 所以这个类不需要真的跑在 Electron 里也能测。
 */
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const log_1 = require("./log");
const guides_1 = require("./guides");
const store_1 = require("./store");
const SCAN_TTL_MS = 8000;
class GuideService {
    constructor(api, electron) {
        this.api = api;
        this.electron = electron;
        this.scanCache = new Map();
        this.store = new store_1.BindingStore(api);
    }
    /** 读游戏目录（gamePath 的所在目录；若 gamePath 本身是目录则用它自己） */
    async gameDirFor(gameId) {
        if (!gameId)
            return '';
        try {
            const local = await this.api.GameDB.getGameLocal(gameId);
            const gamePath = local?.path?.gamePath ?? '';
            return (0, guides_1.resolveGameDir)(gamePath);
        }
        catch (error) {
            log_1.log.warn(`读取游戏路径失败 (${gameId})：${(0, log_1.describeError)(error)}`);
            return '';
        }
    }
    scan(gameDir, gameId, force) {
        const now = Date.now();
        const cached = this.scanCache.get(gameId);
        if (!force && cached && cached.dir === gameDir && now - cached.at < SCAN_TTL_MS)
            return cached.list;
        let list = [];
        try {
            list = (0, guides_1.scanGuideCandidates)(gameDir);
        }
        catch (error) {
            log_1.log.warn(`扫描游戏目录失败：${(0, log_1.describeError)(error)}`);
            list = [];
        }
        this.scanCache.set(gameId, { dir: gameDir, at: now, list });
        return list;
    }
    /** 组装当前状态（渲染进程每次打开标签 / 操作后都会来取一次） */
    async state(gameId, options = {}) {
        const gameDir = await this.gameDirFor(gameId);
        const gameDirExists = !!gameDir && (0, guides_1.isDirectory)(gameDir);
        const candidates = gameDirExists ? this.scan(gameDir, gameId, options.rescan === true) : [];
        const record = await this.store.get(gameId);
        let bound = null;
        if (record) {
            const resolved = (0, guides_1.resolveBinding)(record, gameDir);
            if (resolved) {
                const stat = resolved.exists ? (0, guides_1.statFile)(resolved.path) : null;
                bound = {
                    name: record.name || path_1.default.basename(resolved.path),
                    path: resolved.path,
                    rel: resolved.relPath,
                    exists: resolved.exists,
                    ...(stat ? { size: stat.size, mtimeMs: stat.mtimeMs } : {})
                };
            }
        }
        return {
            ok: true,
            gameId,
            gameDir,
            gameDirExists,
            bound,
            candidates,
            scannedAt: Date.now()
        };
    }
    /** 把一个已存在的文件绑定为指定游戏的攻略 */
    async bind(gameId, rawPath) {
        if (!gameId)
            return { ok: false, code: 'bad-request', error: '缺少游戏 ID' };
        const input = String(rawPath ?? '').trim();
        if (!input)
            return { ok: false, code: 'bad-request', error: '文件路径为空' };
        const target = path_1.default.resolve(input);
        if (!(0, guides_1.isFile)(target)) {
            return { ok: false, code: 'missing-source', error: `找不到这个文件：${target}` };
        }
        const gameDir = await this.gameDirFor(gameId);
        const relPath = (0, guides_1.toRelativePath)(gameDir, target);
        const record = {
            absPath: target,
            relPath,
            name: path_1.default.basename(target),
            boundAt: Date.now()
        };
        try {
            await this.store.set(gameId, record);
        }
        catch (error) {
            return { ok: false, code: 'save-failed', error: `保存失败：${(0, log_1.describeError)(error)}` };
        }
        log_1.log.info(`已绑定攻略：${gameId} → ${relPath || target}`);
        return this.state(gameId);
    }
    /** 弹系统文件选择框（默认定位到游戏目录），选中即绑定 */
    async pick(gameId) {
        if (!gameId)
            return { ok: false, code: 'bad-request', error: '缺少游戏 ID' };
        const dialog = this.electron?.dialog;
        if (!dialog || typeof dialog.showOpenDialog !== 'function') {
            return { ok: false, code: 'no-dialog', error: '当前环境无法打开文件选择框（插件未运行在 Vnite 主进程中）' };
        }
        const gameDir = await this.gameDirFor(gameId);
        const options = {
            title: '选择攻略文件',
            properties: ['openFile'],
            filters: [
                { name: '攻略文件', extensions: guides_1.DIALOG_EXTENSIONS },
                { name: '所有文件', extensions: ['*'] }
            ]
        };
        if (gameDir && (0, guides_1.isDirectory)(gameDir))
            options.defaultPath = gameDir;
        let result;
        try {
            const win = this.electron?.BrowserWindow?.getFocusedWindow?.() ?? this.electron?.BrowserWindow?.getAllWindows?.()[0];
            result = win
                ? dialog.showOpenDialog(win, options)
                : dialog.showOpenDialog(options);
            if (result && typeof result.then === 'function') {
                result = await result;
            }
        }
        catch (error) {
            log_1.log.warn(`打开文件选择框失败：${(0, log_1.describeError)(error)}`);
            return { ok: false, code: 'dialog-failed', error: `打开文件选择框失败：${(0, log_1.describeError)(error)}` };
        }
        if (Array.isArray(result))
            result = { canceled: result.length === 0, filePaths: result };
        const picked = (result ?? {});
        const chosen = picked.filePaths && picked.filePaths.length ? picked.filePaths[0] : '';
        if (picked.canceled || !chosen) {
            const current = await this.state(gameId);
            return { ...current, canceled: true };
        }
        return this.bind(gameId, chosen);
    }
    /** 用系统默认程序打开已绑定的攻略 */
    async open(gameId) {
        const record = await this.store.get(gameId);
        if (!record)
            return { ok: false, code: 'unbound', error: '还没有为这个游戏设置攻略文件' };
        const gameDir = await this.gameDirFor(gameId);
        const resolved = (0, guides_1.resolveBinding)(record, gameDir);
        if (!resolved)
            return { ok: false, code: 'unbound', error: '还没有为这个游戏设置攻略文件' };
        if (!resolved.exists) {
            return { ok: false, code: 'missing', error: '攻略文件不存在，可能已被移动或删除' };
        }
        const shell = this.electron?.shell;
        if (!shell || typeof shell.openPath !== 'function') {
            return { ok: false, code: 'no-shell', error: '当前环境无法调用系统默认程序' };
        }
        try {
            let result = shell.openPath(resolved.path);
            if (result && typeof result.then === 'function') {
                result = await result;
            }
            if (typeof result === 'string' && result) {
                return { ok: false, code: 'open-failed', error: `系统没能打开这个文件：${result}` };
            }
            return { ok: true };
        }
        catch (error) {
            return { ok: false, code: 'open-failed', error: `打开失败：${(0, log_1.describeError)(error)}` };
        }
    }
    /** 在资源管理器中定位已绑定的攻略 */
    async reveal(gameId) {
        const record = await this.store.get(gameId);
        if (!record)
            return { ok: false, code: 'unbound', error: '还没有为这个游戏设置攻略文件' };
        const gameDir = await this.gameDirFor(gameId);
        const resolved = (0, guides_1.resolveBinding)(record, gameDir);
        if (!resolved || !resolved.exists) {
            return { ok: false, code: 'missing', error: '攻略文件不存在，可能已被移动或删除' };
        }
        const shell = this.electron?.shell;
        if (!shell || typeof shell.showItemInFolder !== 'function') {
            return { ok: false, code: 'no-shell', error: '当前环境无法打开资源管理器' };
        }
        try {
            shell.showItemInFolder(resolved.path);
            return { ok: true };
        }
        catch (error) {
            return { ok: false, code: 'reveal-failed', error: `无法在文件夹中显示：${(0, log_1.describeError)(error)}` };
        }
    }
    /** 解除绑定 */
    async unbind(gameId) {
        if (!gameId)
            return { ok: false, code: 'bad-request', error: '缺少游戏 ID' };
        try {
            await this.store.remove(gameId);
        }
        catch (error) {
            return { ok: false, code: 'save-failed', error: `保存失败：${(0, log_1.describeError)(error)}` };
        }
        log_1.log.info(`已移除攻略绑定：${gameId}`);
        return this.state(gameId);
    }
    /** 清理某游戏的扫描缓存（文件变化后强制刷新时使用） */
    invalidateScan(gameId) {
        this.scanCache.delete(gameId);
    }
    /** 判断路径是否仍是文件（供测试/诊断） */
    static existsFile(target) {
        return (0, guides_1.isFile)(target) || fs_1.default.existsSync(target);
    }
}
exports.GuideService = GuideService;
