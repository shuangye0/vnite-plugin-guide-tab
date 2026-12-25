"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DIALOG_EXTENSIONS = exports.IMAGE_EXTENSIONS = exports.DOC_EXTENSIONS = void 0;
exports.resolveGameDir = resolveGameDir;
exports.isInsideDir = isInsideDir;
exports.toRelativePath = toRelativePath;
exports.scanGuideCandidates = scanGuideCandidates;
exports.resolveBinding = resolveBinding;
exports.statFile = statFile;
exports.isDirectory = isDirectory;
exports.isFile = isFile;
/**
 * 游戏目录里「疑似攻略文件」的发现与路径解析。
 *
 * 纯 Node 逻辑，不依赖 Electron，方便在冒烟测试里直接用临时目录验证。
 */
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
/** 明确当作「文档/攻略」的扩展名（不含图片） */
exports.DOC_EXTENSIONS = [
    '.txt',
    '.md',
    '.markdown',
    '.pdf',
    '.html',
    '.htm',
    '.docx',
    '.doc',
    '.rtf',
    '.chm',
    '.epub',
    '.xlsx',
    '.xls',
    '.csv'
];
/** 图片只在文件名带关键词时才当作候选（比如「攻略地图.png」） */
exports.IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'];
/** 系统文件对话框里默认过滤的扩展名（不带点） */
exports.DIALOG_EXTENSIONS = [...exports.DOC_EXTENSIONS, ...exports.IMAGE_EXTENSIONS].map((ext) => ext.slice(1));
/** 文件名或子目录名里出现这些词，就认为它很可能是攻略 */
const KEYWORD_RE = /(攻略|指南|流程|路线|路線|手顺|手順|说明|說明|必读|必讀|读我|讀我|提示|答案|ルート|説明|必読|walkthrough|walk[-_ ]?through|guide|solution|answer|faq|readme|manual|cheat|hint)/i;
/** 不进入的目录（小写比较） */
const SKIP_DIRS = new Set([
    'node_modules',
    '.git',
    '.svn',
    '.hg',
    'save',
    'saves',
    'savedata',
    'savegames',
    'log',
    'logs',
    'cache',
    'caches',
    'temp',
    'tmp',
    '__pycache__',
    'system volume information',
    '$recycle.bin',
    'recycler',
    '存档',
    '存檔'
]);
const EXT_SCORE = {
    '.txt': 14,
    '.md': 14,
    '.markdown': 12,
    '.pdf': 13,
    '.html': 10,
    '.htm': 10,
    '.docx': 9,
    '.doc': 9,
    '.rtf': 8,
    '.chm': 8,
    '.epub': 8,
    '.xlsx': 7,
    '.xls': 7,
    '.csv': 7
};
function isDirectory(target) {
    try {
        return fs_1.default.statSync(target).isDirectory();
    }
    catch {
        return false;
    }
}
function isFile(target) {
    try {
        return fs_1.default.statSync(target).isFile();
    }
    catch {
        return false;
    }
}
/**
 * 从 Vnite 的 `gameLocal.path.gamePath` 推出游戏目录。
 *
 * Vnite 里 gamePath 通常指向游戏启动文件（exe），游戏目录取它的 dirname；
 * 如果它本身就是一个目录，就直接用它。拿不到（空串）时返回空串。
 */
function resolveGameDir(gamePath) {
    const raw = String(gamePath ?? '').trim();
    if (!raw)
        return '';
    let stat = null;
    try {
        stat = fs_1.default.statSync(raw);
    }
    catch {
        stat = null;
    }
    if (stat?.isDirectory())
        return raw;
    const dir = path_1.default.dirname(raw);
    // path.dirname('game.exe') === '.'，无意义
    if (!dir || dir === '.')
        return '';
    return dir;
}
/** 路径是否位于目录内部（含子目录） */
function isInsideDir(dir, target) {
    const rel = path_1.default.relative(path_1.default.resolve(dir), path_1.default.resolve(target));
    return !!rel && !rel.startsWith('..') && !path_1.default.isAbsolute(rel);
}
/** 把文件路径转成相对游戏目录的路径（/ 分隔）；不在目录内则返回空串 */
function toRelativePath(gameDir, target) {
    if (!gameDir)
        return '';
    const absDir = path_1.default.resolve(gameDir);
    const absTarget = path_1.default.resolve(target);
    if (absDir === absTarget)
        return '';
    if (!isInsideDir(absDir, absTarget))
        return '';
    return path_1.default.relative(absDir, absTarget).split(path_1.default.sep).join('/');
}
function fileExt(name) {
    return path_1.default.extname(name).toLowerCase();
}
/**
 * 扫描游戏目录，返回按可信度排序的疑似攻略文件。
 * 不读文件内容，只按扩展名、关键词和目录深度打分。
 */
function scanGuideCandidates(gameDir, options = {}) {
    const root = String(gameDir ?? '').trim();
    if (!root || !isDirectory(root))
        return [];
    const maxDepth = Math.max(0, options.maxDepth ?? 2);
    const limit = Math.max(1, options.limit ?? 80);
    const maxEntries = Math.max(100, options.maxEntries ?? 6000);
    const out = [];
    let visited = 0;
    let stopped = false;
    const walk = (dir, depth, dirChain) => {
        if (stopped)
            return;
        let entries;
        try {
            entries = fs_1.default.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (stopped)
                return;
            visited += 1;
            if (visited > maxEntries) {
                stopped = true;
                return;
            }
            const name = entry.name;
            if (!name || name.startsWith('.'))
                continue;
            const full = path_1.default.join(dir, name);
            let isDir = entry.isDirectory();
            let isRegular = entry.isFile();
            // 符号链接：解析一次目标再决定，避免把链接当目录无限递归
            if (entry.isSymbolicLink()) {
                try {
                    const st = fs_1.default.statSync(full);
                    isDir = st.isDirectory();
                    isRegular = st.isFile();
                }
                catch {
                    continue;
                }
            }
            if (isDir) {
                if (depth >= maxDepth)
                    continue;
                if (SKIP_DIRS.has(name.toLowerCase()))
                    continue;
                walk(full, depth + 1, dirChain ? `${dirChain}/${name}` : name);
                continue;
            }
            if (!isRegular)
                continue;
            const ext = fileExt(name);
            const isDoc = exports.DOC_EXTENSIONS.includes(ext);
            const isImage = exports.IMAGE_EXTENSIONS.includes(ext);
            if (!isDoc && !isImage)
                continue;
            const nameHit = KEYWORD_RE.test(name);
            const dirHit = !!dirChain && KEYWORD_RE.test(dirChain);
            const keyword = nameHit || dirHit;
            // 非关键词的图片、以及深层级的普通文档一律不收录，避免候选列表被海量素材淹没
            if (isImage && !keyword)
                continue;
            if (!keyword && depth > 1)
                continue;
            let size = 0;
            let mtimeMs = 0;
            try {
                const st = fs_1.default.statSync(full);
                size = st.size;
                mtimeMs = st.mtimeMs;
            }
            catch {
                continue;
            }
            if (size === 0)
                continue;
            let score = 0;
            if (nameHit)
                score += 100;
            if (dirHit)
                score += 50;
            score += Math.max(0, 20 - depth * 8);
            score += EXT_SCORE[ext] ?? (isImage ? 2 : 5);
            const rel = `${dirChain ? `${dirChain}/` : ''}${name}`;
            out.push({ name, path: full, rel, depth, ext, size, mtimeMs, keyword, score });
        }
    };
    walk(root, 0, '');
    out.sort((a, b) => {
        if (b.score !== a.score)
            return b.score - a.score;
        if (a.depth !== b.depth)
            return a.depth - b.depth;
        return a.rel.localeCompare(b.rel);
    });
    return out.slice(0, limit);
}
/**
 * 求绑定的实际路径：
 * 优先用「相对游戏目录的路径」拼到当前游戏目录上（游戏文件夹整体挪动后仍然有效），
 * 相对路径不存在或文件已不在，则退回绑定时记下的绝对路径。
 */
function resolveBinding(record, gameDir) {
    if (!record)
        return null;
    const relPath = String(record.relPath ?? '');
    const absPath = String(record.absPath ?? '');
    if (relPath && gameDir) {
        const joined = path_1.default.join(gameDir, ...relPath.split('/'));
        if (isFile(joined))
            return { path: joined, relPath, exists: true };
    }
    if (absPath && isFile(absPath)) {
        const relNow = toRelativePath(gameDir, absPath);
        return { path: absPath, relPath: relNow, exists: true };
    }
    const expected = relPath && gameDir ? path_1.default.join(gameDir, ...relPath.split('/')) : absPath;
    if (!expected)
        return null;
    return { path: expected, relPath, exists: false };
}
function statFile(target) {
    try {
        const st = fs_1.default.statSync(target);
        if (!st.isFile())
            return null;
        return { size: st.size, mtimeMs: st.mtimeMs };
    }
    catch {
        return null;
    }
}
