"use strict";
/**
 * 自定义 IPC 频道与参数解包。
 *
 * 渲染进程通过 preload 暴露的 `window.electron.ipcRenderer.invoke(channel, payload)`
 * 调用；主进程用 `api.ipc.handle(channel, listener)` 注册（底层就是 ipcMain.handle），
 * 因此 listener 收到的是 `(event, payload)`。这里统一跳过事件对象取业务参数。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHANNELS = void 0;
exports.readPayload = readPayload;
exports.readString = readString;
exports.CHANNELS = {
    /** 查询某个游戏的攻略状态（游戏目录、当前绑定、候选文件） */
    state: 'guide-tab:state',
    /** 绑定一个指定路径的文件为攻略 */
    bind: 'guide-tab:bind',
    /** 弹出系统文件选择框（默认定位到游戏目录），选中后绑定 */
    pick: 'guide-tab:pick',
    /** 用系统默认程序打开已绑定的攻略 */
    open: 'guide-tab:open',
    /** 在资源管理器中定位已绑定的攻略 */
    reveal: 'guide-tab:reveal',
    /** 移除绑定 */
    unbind: 'guide-tab:unbind'
};
function isEventObject(value) {
    if (!value || typeof value !== 'object')
        return false;
    const obj = value;
    return (('sender' in obj && 'frameId' in obj) ||
        typeof obj.reply === 'function' ||
        typeof obj.preventDefault === 'function' ||
        'returnValue' in obj);
}
/** 从 ipc.handle 的实参里取出 payload；直接按 `(payload)` 调用的测试也兼容 */
function readPayload(args) {
    for (const arg of args) {
        if (isEventObject(arg))
            continue;
        if (arg === undefined || arg === null)
            return {};
        if (typeof arg === 'object')
            return arg;
    }
    return {};
}
function readString(payload, key) {
    const value = payload[key];
    if (typeof value === 'string')
        return value.trim();
    if (typeof value === 'number')
        return String(value);
    return '';
}
