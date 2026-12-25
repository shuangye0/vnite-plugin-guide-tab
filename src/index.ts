/**
 * 插件入口：vnite-plugin-guide-tab（「攻略」标签页）。
 *
 * 生命周期（由 Vnite 主进程调用）：
 *   activate(api)   → 注册 `guide-tab:*` IPC 频道，向渲染进程注入标签页
 *   deactivate(api) → 摘掉 IPC 频道，让渲染进程卸载标签页/面板
 *
 * 绑定关系保存在插件自己的 PluginDB 里（按 gameId 索引），不往游戏元数据写任何东西。
 */
import type { IPluginAPI } from 'vnite-plugin-sdk'
import type { ElectronLike } from './electron'
import { loadElectron } from './electron'
import { NativeTabInjector } from './injector'
import { CHANNELS, readPayload, readString } from './ipc'
import { describeError, log } from './log'
import { GuideService } from './service'

interface LooseIpc {
  handle?: (channel: string, listener: (event: unknown, ...args: unknown[]) => unknown) => void
  removeHandler?: (channel: string) => void
}

interface Runtime {
  api: IPluginAPI
  service: GuideService
  injector: NativeTabInjector | null
  electron: ElectronLike | null
  disposed: boolean
}

let runtime: Runtime | null = null

async function dispatch(service: GuideService, channel: string, payload: Record<string, unknown>): Promise<unknown> {
  const gameId = readString(payload, 'gameId')
  if (!gameId) return { ok: false, code: 'bad-request', error: '缺少游戏 ID' }

  switch (channel) {
    case CHANNELS.state:
      return service.state(gameId, { rescan: payload.rescan === true })
    case CHANNELS.bind:
      return service.bind(gameId, readString(payload, 'path'))
    case CHANNELS.pick:
      return service.pick(gameId)
    case CHANNELS.open:
      return service.open(gameId)
    case CHANNELS.reveal:
      return service.reveal(gameId)
    case CHANNELS.unbind:
      return service.unbind(gameId)
    default:
      return { ok: false, code: 'unknown-channel', error: `未知操作：${channel}` }
  }
}

async function activate(api: IPluginAPI): Promise<void> {
  if (runtime) {
    log.warn('检测到上一次启用尚未清理，先执行停用')
    await deactivate(api)
  }

  const electron = loadElectron()
  const service = new GuideService(api, electron)
  const ipc = (api as { ipc?: LooseIpc }).ipc

  const registered: string[] = []
  if (ipc && typeof ipc.handle === 'function') {
    const channels = Object.values(CHANNELS)
    for (const channel of channels) {
      try {
        ipc.removeHandler?.(channel)
      } catch (error) {
        log.warn(`预清理 IPC 失败 (${channel})：${describeError(error)}`)
      }
      try {
        ipc.handle(channel, async (...args: unknown[]) => {
          const payload = readPayload(args)
          try {
            return await dispatch(service, channel, payload)
          } catch (error) {
            log.error(`处理 ${channel} 失败：${describeError(error)}`)
            return { ok: false, code: 'internal', error: describeError(error) }
          }
        })
        registered.push(channel)
      } catch (error) {
        log.error(`注册 IPC 失败 (${channel})：${describeError(error)}`)
      }
    }
  } else {
    log.warn('当前宿主没有提供 ipc.handle，渲染端操作将不可用')
  }

  const injector = new NativeTabInjector(electron)
  injector.start()

  runtime = { api, service, injector, electron, disposed: false }
  log.info(`已启用（IPC ${registered.length} 个${injector.available ? '' : '，无注入能力'}）`)
}

async function deactivate(api: IPluginAPI): Promise<void> {
  const current = runtime
  if (!current) return
  runtime = null
  current.disposed = true

  try {
    current.injector?.stop()
  } catch (error) {
    log.warn(`卸载注入失败：${describeError(error)}`)
  }

  const ipc = (api as { ipc?: LooseIpc }).ipc
  if (ipc && typeof ipc.removeHandler === 'function') {
    for (const channel of Object.values(CHANNELS)) {
      try {
        ipc.removeHandler(channel)
      } catch (error) {
        log.warn(`移除 IPC 失败 (${channel})：${describeError(error)}`)
      }
    }
  }

  log.info('已停用')
}

/**
 * 用 export = 而不是 export default：
 * 宿主先尝试动态 import()，失败再 require()。export = 直接产生
 * `module.exports = { activate, deactivate }`，两条加载路径都能拿到。
 */
export = {
  activate,
  deactivate
}
