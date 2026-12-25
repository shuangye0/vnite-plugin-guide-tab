"use strict";
const electron_1 = require("./electron");
const injector_1 = require("./injector");
const ipc_1 = require("./ipc");
const log_1 = require("./log");
const service_1 = require("./service");
let runtime = null;
async function dispatch(service, channel, payload) {
    const gameId = (0, ipc_1.readString)(payload, 'gameId');
    if (!gameId)
        return { ok: false, code: 'bad-request', error: '缺少游戏 ID' };
    switch (channel) {
        case ipc_1.CHANNELS.state:
            return service.state(gameId, { rescan: payload.rescan === true });
        case ipc_1.CHANNELS.bind:
            return service.bind(gameId, (0, ipc_1.readString)(payload, 'path'));
        case ipc_1.CHANNELS.pick:
            return service.pick(gameId);
        case ipc_1.CHANNELS.open:
            return service.open(gameId);
        case ipc_1.CHANNELS.reveal:
            return service.reveal(gameId);
        case ipc_1.CHANNELS.unbind:
            return service.unbind(gameId);
        default:
            return { ok: false, code: 'unknown-channel', error: `未知操作：${channel}` };
    }
}
async function activate(api) {
    if (runtime) {
        log_1.log.warn('检测到上一次启用尚未清理，先执行停用');
        await deactivate(api);
    }
    const electron = (0, electron_1.loadElectron)();
    const service = new service_1.GuideService(api, electron);
    const ipc = api.ipc;
    const registered = [];
    if (ipc && typeof ipc.handle === 'function') {
        const channels = Object.values(ipc_1.CHANNELS);
        for (const channel of channels) {
            try {
                ipc.removeHandler?.(channel);
            }
            catch (error) {
                log_1.log.warn(`预清理 IPC 失败 (${channel})：${(0, log_1.describeError)(error)}`);
            }
            try {
                ipc.handle(channel, async (...args) => {
                    const payload = (0, ipc_1.readPayload)(args);
                    try {
                        return await dispatch(service, channel, payload);
                    }
                    catch (error) {
                        log_1.log.error(`处理 ${channel} 失败：${(0, log_1.describeError)(error)}`);
                        return { ok: false, code: 'internal', error: (0, log_1.describeError)(error) };
                    }
                });
                registered.push(channel);
            }
            catch (error) {
                log_1.log.error(`注册 IPC 失败 (${channel})：${(0, log_1.describeError)(error)}`);
            }
        }
    }
    else {
        log_1.log.warn('当前宿主没有提供 ipc.handle，渲染端操作将不可用');
    }
    const injector = new injector_1.NativeTabInjector(electron);
    injector.start();
    runtime = { api, service, injector, electron, disposed: false };
    log_1.log.info(`已启用（IPC ${registered.length} 个${injector.available ? '' : '，无注入能力'}）`);
}
async function deactivate(api) {
    const current = runtime;
    if (!current)
        return;
    runtime = null;
    current.disposed = true;
    try {
        current.injector?.stop();
    }
    catch (error) {
        log_1.log.warn(`卸载注入失败：${(0, log_1.describeError)(error)}`);
    }
    const ipc = api.ipc;
    if (ipc && typeof ipc.removeHandler === 'function') {
        for (const channel of Object.values(ipc_1.CHANNELS)) {
            try {
                ipc.removeHandler(channel);
            }
            catch (error) {
                log_1.log.warn(`移除 IPC 失败 (${channel})：${(0, log_1.describeError)(error)}`);
            }
        }
    }
    log_1.log.info('已停用');
}
module.exports = {
    activate,
    deactivate
};
