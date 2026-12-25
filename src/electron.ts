/**
 * 主进程里的 Electron 句柄。
 *
 * Vnite 用 `require()` 直接加载插件模块（没有 vm 沙箱），所以插件主进程里能拿到
 * Electron 的 BrowserWindow / shell / dialog。这里只声明用到的几个方法，
 * 不依赖 `electron` 的类型包（插件运行在宿主里，自己打包时并不需要 electron 依赖）。
 */

export interface WebContentsLike {
  isDestroyed?: () => boolean
  executeJavaScript?: (code: string, userGesture?: boolean) => Promise<unknown>
  on?: (event: string, listener: (...args: any[]) => void) => void
  removeListener?: (event: string, listener: (...args: any[]) => void) => void
}

export interface BrowserWindowLike {
  webContents?: WebContentsLike
  isDestroyed?: () => boolean
  on?: (event: string, listener: (...args: any[]) => void) => void
  removeListener?: (event: string, listener: (...args: any[]) => void) => void
}

export interface OpenDialogResult {
  canceled: boolean
  filePaths: string[]
}

export interface ElectronDialogLike {
  showOpenDialog?: (win: BrowserWindowLike, options: Record<string, unknown>) => Promise<OpenDialogResult> | OpenDialogResult
}

export interface ElectronShellLike {
  openPath?: (target: string) => Promise<string> | string | void
  showItemInFolder?: (target: string) => void
}

export interface ElectronAppLike {
  on?: (event: string, listener: (...args: any[]) => void) => void
  removeListener?: (event: string, listener: (...args: any[]) => void) => void
}

export interface ElectronLike {
  BrowserWindow?: {
    getAllWindows?: () => BrowserWindowLike[]
    getFocusedWindow?: () => BrowserWindowLike | null
  }
  app?: ElectronAppLike
  shell?: ElectronShellLike
  dialog?: ElectronDialogLike
}

/** 非 Electron 环境（Node 冒烟测试）返回 null，调用方自行降级 */
export function loadElectron(): ElectronLike | null {
  if (!process.versions || !process.versions.electron) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as ElectronLike | null
    return electron ?? null
  } catch {
    return null
  }
}
