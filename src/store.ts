/**
 * 攻略绑定关系的持久化（PluginDB）。
 *
 * 一个游戏只绑定一个攻略文件：
 *   { [gameId]: BindingRecord }
 * 同时缓存一份在内存里，写入按顺序串行，避免快速连点时互相覆盖。
 */
import type { IPluginAPI } from 'vnite-plugin-sdk'
import type { BindingRecord } from './guides'
import { log, describeError } from './log'

const DB_KEY = 'guideBindings.v1'

export class BindingStore {
  private cache: Record<string, BindingRecord> | null = null
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly api: IPluginAPI) {}

  private async load(): Promise<Record<string, BindingRecord>> {
    if (this.cache) return this.cache
    let raw: unknown = null
    try {
      raw = await this.api.PluginDB.getValue(DB_KEY, {})
    } catch (error) {
      log.warn(`读取绑定记录失败，按空记录处理：${describeError(error)}`)
      raw = null
    }
    const map: Record<string, BindingRecord> = {}
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [gameId, value] of Object.entries(raw as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue
        const item = value as Record<string, unknown>
        const absPath = typeof item.absPath === 'string' ? item.absPath : ''
        if (!absPath) continue
        map[gameId] = {
          absPath,
          relPath: typeof item.relPath === 'string' ? item.relPath : '',
          name: typeof item.name === 'string' && item.name ? item.name : absPath.split(/[\\/]/).pop() || absPath,
          boundAt: Number(item.boundAt) || 0
        }
      }
    }
    this.cache = map
    return map
  }

  async get(gameId: string): Promise<BindingRecord | null> {
    if (!gameId) return null
    const map = await this.load()
    return map[gameId] ?? null
  }

  async set(gameId: string, record: BindingRecord): Promise<void> {
    if (!gameId) return
    const map = await this.load()
    map[gameId] = record
    await this.persist(map)
  }

  async remove(gameId: string): Promise<void> {
    if (!gameId) return
    const map = await this.load()
    if (!(gameId in map)) return
    delete map[gameId]
    await this.persist(map)
  }

  /** 串行写回整张表；写的是快照副本，后续改动不会被旧写入覆盖 */
  private persist(map: Record<string, BindingRecord>): Promise<void> {
    const snapshot = { ...map }
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        try {
          await this.api.PluginDB.setValue(DB_KEY, snapshot)
        } catch (error) {
          log.error(`保存绑定记录失败：${describeError(error)}`)
          throw error
        }
      })
    return this.writing
  }
}
