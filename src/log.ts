/**
 * 统一日志。
 *
 * Vnite 不一定会把插件的 console 输出转发出来，所以同时写一份到
 * `%TEMP%/vnite-guide-tab/debug.log`（出问题时可以直接看这个文件）。
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

const PREFIX = '[GuideTab]'

function writeFile(level: string, message: string): void {
  try {
    const dir = path.join(os.tmpdir(), 'vnite-guide-tab')
    fs.mkdirSync(dir, { recursive: true })
    fs.appendFileSync(path.join(dir, 'debug.log'), `${new Date().toISOString()} ${level} ${message}\n`, 'utf8')
  } catch {
    /* 写不进日志不影响主流程 */
  }
}

export const log = {
  info(message: string, ...rest: unknown[]): void {
    console.info(`${PREFIX} ${message}`, ...rest)
    writeFile('INFO', message)
  },
  warn(message: string, ...rest: unknown[]): void {
    console.warn(`${PREFIX} ${message}`, ...rest)
    writeFile('WARN', message)
  },
  error(message: string, ...rest: unknown[]): void {
    console.error(`${PREFIX} ${message}`, ...rest)
    writeFile('ERROR', `${message} ${rest.map(describeError).join(' ')}`)
  }
}

/** 把任意异常转成可读文案，避免把 undefined 打进日志 */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}
