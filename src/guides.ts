/**
 * 游戏目录里「疑似攻略文件」的发现与路径解析。
 *
 * 纯 Node 逻辑，不依赖 Electron，方便在冒烟测试里直接用临时目录验证。
 */
import fs from 'fs'
import path from 'path'

/** 明确当作「文档/攻略」的扩展名（不含图片） */
export const DOC_EXTENSIONS = [
  '.txt',
  '.md',
  '.markdown',
  '.pdf',
  '.html',
  '.htm',
  '.docx',
  '.doc',
  '.rtf',
  '.chm',
  '.epub',
  '.xlsx',
  '.xls',
  '.csv'
] as const

/** 图片只在文件名带关键词时才当作候选（比如「攻略地图.png」） */
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'] as const

/** 系统文件对话框里默认过滤的扩展名（不带点） */
export const DIALOG_EXTENSIONS: string[] = [...DOC_EXTENSIONS, ...IMAGE_EXTENSIONS].map((ext) => ext.slice(1))

/** 文件名或子目录名里出现这些词，就认为它很可能是攻略 */
const KEYWORD_RE =
  /(攻略|指南|流程|路线|路線|手顺|手順|说明|說明|必读|必讀|读我|讀我|提示|答案|ルート|説明|必読|walkthrough|walk[-_ ]?through|guide|solution|answer|faq|readme|manual|cheat|hint)/i

/** 不进入的目录（小写比较） */
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  'save',
  'saves',
  'savedata',
  'savegames',
  'log',
  'logs',
  'cache',
  'caches',
  'temp',
  'tmp',
  '__pycache__',
  'system volume information',
  '$recycle.bin',
  'recycler',
  '存档',
  '存檔'
])

const EXT_SCORE: Record<string, number> = {
  '.txt': 14,
  '.md': 14,
  '.markdown': 12,
  '.pdf': 13,
  '.html': 10,
  '.htm': 10,
  '.docx': 9,
  '.doc': 9,
  '.rtf': 8,
  '.chm': 8,
  '.epub': 8,
  '.xlsx': 7,
  '.xls': 7,
  '.csv': 7
}

export interface ScanOptions {
  /** 最大目录深度：0 只看游戏目录根层，1 再看一级子目录，默认 2 */
  maxDepth?: number
  /** 最多返回多少个候选 */
  limit?: number
  /** 最多访问多少个目录项（防御超大的游戏目录） */
  maxEntries?: number
}

export interface GuideCandidate {
  /** 文件名（含扩展名） */
  name: string
  /** 绝对路径 */
  path: string
  /** 相对游戏目录的路径，统一用 / 分隔 */
  rel: string
  /** 相对深度：0 = 游戏目录根层 */
  depth: number
  /** 小写扩展名（带点） */
  ext: string
  /** 文件大小（字节） */
  size: number
  /** 最后修改时间（毫秒） */
  mtimeMs: number
  /** 文件名或所在子目录命中了攻略关键词 */
  keyword: boolean
  /** 排序分，越大越靠前 */
  score: number
}

export interface BindingRecord {
  /** 绝对路径（绑定时记录） */
  absPath: string
  /** 相对游戏目录的路径（/ 分隔）；文件不在游戏目录内时为空串 */
  relPath: string
  /** 文件名 */
  name: string
  /** 绑定时间（毫秒时间戳） */
  boundAt: number
}

export interface ResolvedBinding {
  /** 实际要打开/显示的路径 */
  path: string
  /** 相对游戏目录的路径；不在游戏目录内时为空串 */
  relPath: string
  /** 文件当前是否存在 */
  exists: boolean
}

function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory()
  } catch {
    return false
  }
}

function isFile(target: string): boolean {
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

/**
 * 从 Vnite 的 `gameLocal.path.gamePath` 推出游戏目录。
 *
 * Vnite 里 gamePath 通常指向游戏启动文件（exe），游戏目录取它的 dirname；
 * 如果它本身就是一个目录，就直接用它。拿不到（空串）时返回空串。
 */
export function resolveGameDir(gamePath: string): string {
  const raw = String(gamePath ?? '').trim()
  if (!raw) return ''
  let stat: fs.Stats | null = null
  try {
    stat = fs.statSync(raw)
  } catch {
    stat = null
  }
  if (stat?.isDirectory()) return raw
  const dir = path.dirname(raw)
  // path.dirname('game.exe') === '.'，无意义
  if (!dir || dir === '.') return ''
  return dir
}

/** 路径是否位于目录内部（含子目录） */
export function isInsideDir(dir: string, target: string): boolean {
  const rel = path.relative(path.resolve(dir), path.resolve(target))
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

/** 把文件路径转成相对游戏目录的路径（/ 分隔）；不在目录内则返回空串 */
export function toRelativePath(gameDir: string, target: string): string {
  if (!gameDir) return ''
  const absDir = path.resolve(gameDir)
  const absTarget = path.resolve(target)
  if (absDir === absTarget) return ''
  if (!isInsideDir(absDir, absTarget)) return ''
  return path.relative(absDir, absTarget).split(path.sep).join('/')
}

function fileExt(name: string): string {
  return path.extname(name).toLowerCase()
}

/**
 * 扫描游戏目录，返回按可信度排序的疑似攻略文件。
 * 不读文件内容，只按扩展名、关键词和目录深度打分。
 */
export function scanGuideCandidates(gameDir: string, options: ScanOptions = {}): GuideCandidate[] {
  const root = String(gameDir ?? '').trim()
  if (!root || !isDirectory(root)) return []

  const maxDepth = Math.max(0, options.maxDepth ?? 2)
  const limit = Math.max(1, options.limit ?? 80)
  const maxEntries = Math.max(100, options.maxEntries ?? 6000)

  const out: GuideCandidate[] = []
  let visited = 0
  let stopped = false

  const walk = (dir: string, depth: number, dirChain: string): void => {
    if (stopped) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (stopped) return
      visited += 1
      if (visited > maxEntries) {
        stopped = true
        return
      }
      const name = entry.name
      if (!name || name.startsWith('.')) continue
      const full = path.join(dir, name)

      let isDir = entry.isDirectory()
      let isRegular = entry.isFile()
      // 符号链接：解析一次目标再决定，避免把链接当目录无限递归
      if (entry.isSymbolicLink()) {
        try {
          const st = fs.statSync(full)
          isDir = st.isDirectory()
          isRegular = st.isFile()
        } catch {
          continue
        }
      }

      if (isDir) {
        if (depth >= maxDepth) continue
        if (SKIP_DIRS.has(name.toLowerCase())) continue
        walk(full, depth + 1, dirChain ? `${dirChain}/${name}` : name)
        continue
      }
      if (!isRegular) continue

      const ext = fileExt(name)
      const isDoc = (DOC_EXTENSIONS as readonly string[]).includes(ext)
      const isImage = (IMAGE_EXTENSIONS as readonly string[]).includes(ext)
      if (!isDoc && !isImage) continue

      const nameHit = KEYWORD_RE.test(name)
      const dirHit = !!dirChain && KEYWORD_RE.test(dirChain)
      const keyword = nameHit || dirHit
      // 非关键词的图片、以及深层级的普通文档一律不收录，避免候选列表被海量素材淹没
      if (isImage && !keyword) continue
      if (!keyword && depth > 1) continue

      let size = 0
      let mtimeMs = 0
      try {
        const st = fs.statSync(full)
        size = st.size
        mtimeMs = st.mtimeMs
      } catch {
        continue
      }
      if (size === 0) continue

      let score = 0
      if (nameHit) score += 100
      if (dirHit) score += 50
      score += Math.max(0, 20 - depth * 8)
      score += EXT_SCORE[ext] ?? (isImage ? 2 : 5)

      const rel = `${dirChain ? `${dirChain}/` : ''}${name}`
      out.push({ name, path: full, rel, depth, ext, size, mtimeMs, keyword, score })
    }
  }

  walk(root, 0, '')
  out.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.depth !== b.depth) return a.depth - b.depth
    return a.rel.localeCompare(b.rel)
  })
  return out.slice(0, limit)
}

/**
 * 求绑定的实际路径：
 * 优先用「相对游戏目录的路径」拼到当前游戏目录上（游戏文件夹整体挪动后仍然有效），
 * 相对路径不存在或文件已不在，则退回绑定时记下的绝对路径。
 */
export function resolveBinding(record: BindingRecord | null | undefined, gameDir: string): ResolvedBinding | null {
  if (!record) return null
  const relPath = String(record.relPath ?? '')
  const absPath = String(record.absPath ?? '')
  if (relPath && gameDir) {
    const joined = path.join(gameDir, ...relPath.split('/'))
    if (isFile(joined)) return { path: joined, relPath, exists: true }
  }
  if (absPath && isFile(absPath)) {
    const relNow = toRelativePath(gameDir, absPath)
    return { path: absPath, relPath: relNow, exists: true }
  }
  const expected = relPath && gameDir ? path.join(gameDir, ...relPath.split('/')) : absPath
  if (!expected) return null
  return { path: expected, relPath, exists: false }
}

export function statFile(target: string): { size: number; mtimeMs: number } | null {
  try {
    const st = fs.statSync(target)
    if (!st.isFile()) return null
    return { size: st.size, mtimeMs: st.mtimeMs }
  } catch {
    return null
  }
}

export { isDirectory, isFile }
