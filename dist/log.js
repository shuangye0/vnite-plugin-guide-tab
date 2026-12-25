"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.log = void 0;
exports.describeError = describeError;
/**
 * 统一日志。
 *
 * Vnite 不一定会把插件的 console 输出转发出来，所以同时写一份到
 * `%TEMP%/vnite-guide-tab/debug.log`（出问题时可以直接看这个文件）。
 */
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const PREFIX = '[GuideTab]';
function writeFile(level, message) {
    try {
        const dir = path_1.default.join(os_1.default.tmpdir(), 'vnite-guide-tab');
        fs_1.default.mkdirSync(dir, { recursive: true });
        fs_1.default.appendFileSync(path_1.default.join(dir, 'debug.log'), `${new Date().toISOString()} ${level} ${message}\n`, 'utf8');
    }
    catch {
        /* 写不进日志不影响主流程 */
    }
}
exports.log = {
    info(message, ...rest) {
        console.info(`${PREFIX} ${message}`, ...rest);
        writeFile('INFO', message);
    },
    warn(message, ...rest) {
        console.warn(`${PREFIX} ${message}`, ...rest);
        writeFile('WARN', message);
    },
    error(message, ...rest) {
        console.error(`${PREFIX} ${message}`, ...rest);
        writeFile('ERROR', `${message} ${rest.map(describeError).join(' ')}`);
    }
};
/** 把任意异常转成可读文案，避免把 undefined 打进日志 */
function describeError(error) {
    if (error instanceof Error)
        return error.message;
    if (typeof error === 'string')
        return error;
    try {
        return JSON.stringify(error);
    }
    catch {
        return String(error);
    }
}
