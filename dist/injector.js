"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NativeTabInjector = void 0;
const bootstrap_1 = require("./bootstrap");
const log_1 = require("./log");
class NativeTabInjector {
    constructor(electron) {
        this.electron = electron;
        this.stopped = false;
        this.attached = new WeakSet();
        this.windows = new Set();
        this.onWindowCreated = (...args) => {
            if (this.stopped)
                return;
            const win = args.find((arg) => !!arg && typeof arg === 'object' && 'webContents' in arg);
            if (win)
                this.attach(win);
        };
    }
    /** 当前环境是否具备注入能力（拿得到 Electron 的 BrowserWindow） */
    get available() {
        return !!this.electron?.BrowserWindow?.getAllWindows;
    }
    start() {
        if (this.stopped || !this.available) {
            if (!this.available)
                log_1.log.warn('拿不到 Electron 的 BrowserWindow，跳过标签页注入');
            return;
        }
        for (const win of this.listWindows())
            this.attach(win);
        const app = this.electron?.app;
        if (app && typeof app.on === 'function') {
            app.on('browser-window-created', this.onWindowCreated);
        }
    }
    stop() {
        if (this.stopped)
            return;
        this.stopped = true;
        const app = this.electron?.app;
        if (app && typeof app.removeListener === 'function') {
            app.removeListener('browser-window-created', this.onWindowCreated);
        }
        for (const win of Array.from(this.windows)) {
            void this.run(win, bootstrap_1.TEARDOWN_SOURCE);
        }
        this.windows.clear();
    }
    listWindows() {
        try {
            const list = this.electron?.BrowserWindow?.getAllWindows?.() ?? [];
            return list.filter((win) => {
                const wc = win?.webContents;
                return !!wc && !(typeof wc.isDestroyed === 'function' && wc.isDestroyed());
            });
        }
        catch (error) {
            log_1.log.warn(`枚举窗口失败：${(0, log_1.describeError)(error)}`);
            return [];
        }
    }
    attach(win) {
        const wc = win?.webContents;
        if (!wc || typeof wc.executeJavaScript !== 'function')
            return;
        if (typeof wc.isDestroyed === 'function' && wc.isDestroyed())
            return;
        this.windows.add(win);
        if (!this.attached.has(wc)) {
            this.attached.add(wc);
            if (typeof wc.on === 'function') {
                wc.on('did-finish-load', () => {
                    if (!this.stopped)
                        void this.inject(win);
                });
                wc.on('destroyed', () => {
                    this.windows.delete(win);
                });
            }
        }
        void this.inject(win);
    }
    async inject(win) {
        if (this.stopped)
            return;
        try {
            await this.run(win, bootstrap_1.BOOTSTRAP_SOURCE);
        }
        catch (error) {
            log_1.log.warn(`注入渲染进程失败：${(0, log_1.describeError)(error)}`);
        }
    }
    async run(win, script) {
        const wc = win?.webContents;
        if (!wc || typeof wc.executeJavaScript !== 'function')
            return null;
        if (typeof wc.isDestroyed === 'function' && wc.isDestroyed())
            return null;
        try {
            return await wc.executeJavaScript(script, true);
        }
        catch (error) {
            if (!this.stopped)
                log_1.log.warn(`executeJavaScript 失败：${(0, log_1.describeError)(error)}`);
            return null;
        }
    }
}
exports.NativeTabInjector = NativeTabInjector;
