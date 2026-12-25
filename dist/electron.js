"use strict";
/**
 * 主进程里的 Electron 句柄。
 *
 * Vnite 用 `require()` 直接加载插件模块（没有 vm 沙箱），所以插件主进程里能拿到
 * Electron 的 BrowserWindow / shell / dialog。这里只声明用到的几个方法，
 * 不依赖 `electron` 的类型包（插件运行在宿主里，自己打包时并不需要 electron 依赖）。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadElectron = loadElectron;
/** 非 Electron 环境（Node 冒烟测试）返回 null，调用方自行降级 */
function loadElectron() {
    if (!process.versions || !process.versions.electron)
        return null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const electron = require('electron');
        return electron ?? null;
    }
    catch {
        return null;
    }
}
