/**
 * 把「攻略」标签页注入到 Vnite 的渲染进程里。
 *
 * Vnite 的插件 SDK 没有 UI 插槽，但插件主进程能拿到 Electron 的 BrowserWindow，
 * 可以用 `webContents.executeJavaScript()` 往页面里塞一段引导脚本（见 bootstrap.ts）。
 * 这里负责：枚举窗口、窗口加载完成时注入、新窗口出现时注入、停用时卸载。
 */
import type { BrowserWindowLike, ElectronLike, WebContentsLike } from './electron'
import { BOOTSTRAP_SOURCE, TEARDOWN_SOURCE } from './bootstrap'
import { describeError, log } from './log'

export class NativeTabInjector {
  private stopped = false
  private readonly attached = new WeakSet<WebContentsLike>()
  private readonly windows = new Set<BrowserWindowLike>()

  constructor(private readonly electron: ElectronLike | null) {}

  /** 当前环境是否具备注入能力（拿得到 Electron 的 BrowserWindow） */
  get available(): boolean {
    return !!this.electron?.BrowserWindow?.getAllWindows
  }

  start(): void {
    if (this.stopped || !this.available) {
      if (!this.available) log.warn('拿不到 Electron 的 BrowserWindow，跳过标签页注入')
      return
    }
    for (const win of this.listWindows()) this.attach(win)
    const app = this.electron?.app
    if (app && typeof app.on === 'function') {
      app.on('browser-window-created', this.onWindowCreated)
    }
  }

  stop(): void {
    if (this.stopped) return
    this.stopped = true
    const app = this.electron?.app
    if (app && typeof app.removeListener === 'function') {
      app.removeListener('browser-window-created', this.onWindowCreated)
    }
    for (const win of Array.from(this.windows)) {
      void this.run(win, TEARDOWN_SOURCE)
    }
    this.windows.clear()
  }

  private readonly onWindowCreated = (...args: unknown[]): void => {
    if (this.stopped) return
    const win = args.find(
      (arg): arg is BrowserWindowLike => !!arg && typeof arg === 'object' && 'webContents' in (arg as object)
    )
    if (win) this.attach(win)
  }

  private listWindows(): BrowserWindowLike[] {
    try {
      const list = this.electron?.BrowserWindow?.getAllWindows?.() ?? []
      return list.filter((win) => {
        const wc = win?.webContents
        return !!wc && !(typeof wc.isDestroyed === 'function' && wc.isDestroyed())
      })
    } catch (error) {
      log.warn(`枚举窗口失败：${describeError(error)}`)
      return []
    }
  }

  private attach(win: BrowserWindowLike): void {
    const wc = win?.webContents
    if (!wc || typeof wc.executeJavaScript !== 'function') return
    if (typeof wc.isDestroyed === 'function' && wc.isDestroyed()) return
    this.windows.add(win)
    if (!this.attached.has(wc)) {
      this.attached.add(wc)
      if (typeof wc.on === 'function') {
        wc.on('did-finish-load', () => {
          if (!this.stopped) void this.inject(win)
        })
        wc.on('destroyed', () => {
          this.windows.delete(win)
        })
      }
    }
    void this.inject(win)
  }

  private async inject(win: BrowserWindowLike): Promise<void> {
    if (this.stopped) return
    try {
      await this.run(win, BOOTSTRAP_SOURCE)
    } catch (error) {
      log.warn(`注入渲染进程失败：${describeError(error)}`)
    }
  }

  private async run(win: BrowserWindowLike, script: string): Promise<unknown> {
    const wc = win?.webContents
    if (!wc || typeof wc.executeJavaScript !== 'function') return null
    if (typeof wc.isDestroyed === 'function' && wc.isDestroyed()) return null
    try {
      return await wc.executeJavaScript(script, true)
    } catch (error) {
      if (!this.stopped) log.warn(`executeJavaScript 失败：${describeError(error)}`)
      return null
    }
  }
}
