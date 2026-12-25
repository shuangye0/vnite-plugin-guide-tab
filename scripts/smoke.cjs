/**
 * 冒烟测试：不依赖 Electron / Vnite，直接跑编译后的 dist。
 *   npm run smoke
 *
 * 覆盖：
 *   1. guides.ts 的目录扫描与路径解析
 *   2. service.ts 的绑定 / 打开 / 更换 / 移除（假 Electron、假 GameDB）
 *   3. ipc.ts 的参数解包
 *   4. index.ts 的 activate / deactivate 与 IPC 注册
 *   5. bootstrap.ts 注入脚本在 jsdom 模拟的 Vnite 详情页里的完整交互
 */
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const DIST = path.join(__dirname, '..', 'dist')
const guides = require(path.join(DIST, 'guides.js'))
const { GuideService } = require(path.join(DIST, 'service.js'))
const ipc = require(path.join(DIST, 'ipc.js'))
const plugin = require(path.join(DIST, 'index.js'))
const { BOOTSTRAP_SOURCE, TEARDOWN_SOURCE } = require(path.join(DIST, 'bootstrap.js'))

let passed = 0
function ok(condition, message) {
  assert.ok(condition, message)
  passed += 1
}
function eq(actual, expected, message) {
  assert.deepStrictEqual(actual, expected, message)
  passed += 1
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vnite-guide-tab-smoke-'))
function writeFile(rel, content) {
  const full = path.join(tmpRoot, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, 'utf8')
  return full
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function makeGameDir(name) {
  const dir = path.join(tmpRoot, name)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function mockApi(gameDirs) {
  const pluginDb = new Map()
  return {
    pluginId: 'vnite-plugin-guide-tab',
    GameDB: {
      async getGameLocal(gameId) {
        const dir = gameDirs[gameId]
        if (!dir) return undefined
        return { _id: gameId, path: { gamePath: path.join(dir, 'game.exe'), savePaths: [] } }
      }
    },
    PluginDB: {
      async getValue(key, fallback) {
        return pluginDb.has(key) ? pluginDb.get(key) : fallback
      },
      async setValue(key, value) {
        pluginDb.set(key, value)
      }
    },
    eventBus: { on: () => () => {} },
    ipc: { handle() {}, removeHandler() {} },
    scraper: {},
    ConfigDB: {}
  }
}

async function testGuides() {
  const root = path.join(tmpRoot, 'scan')
  fs.mkdirSync(path.join(root, 'sub', 'deep'), { recursive: true })
  fs.mkdirSync(path.join(root, 'save'), { recursive: true })
  fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true })
  fs.mkdirSync(path.join(root, '.hidden'), { recursive: true })
  fs.writeFileSync(path.join(root, '攻略.md'), '# guide', 'utf8')
  fs.writeFileSync(path.join(root, 'README.md'), 'readme', 'utf8')
  fs.writeFileSync(path.join(root, 'normal.txt'), 'normal', 'utf8')
  fs.writeFileSync(path.join(root, 'game.dat'), 'binary', 'utf8')
  fs.writeFileSync(path.join(root, 'sub', '流程.pdf'), 'pdf', 'utf8')
  fs.writeFileSync(path.join(root, 'sub', 'map.png'), 'png', 'utf8')
  fs.writeFileSync(path.join(root, 'sub', '攻略地图.png'), 'png', 'utf8')
  fs.writeFileSync(path.join(root, 'sub', 'deep', '攻略2.html'), 'html', 'utf8')
  fs.writeFileSync(path.join(root, 'sub', 'deep', 'other.txt'), 'other', 'utf8')
  fs.writeFileSync(path.join(root, 'save', '攻略.txt'), 'save', 'utf8')
  fs.writeFileSync(path.join(root, 'node_modules', 'guide.md'), 'nm', 'utf8')
  fs.writeFileSync(path.join(root, '.hidden', '攻略.txt'), 'hidden', 'utf8')

  const list = guides.scanGuideCandidates(root)
  const rels = list.map((item) => item.rel)
  ok(rels.includes('攻略.md'), '应包含根目录关键词文档')
  ok(rels.includes('README.md'), '应包含根目录 readme')
  ok(rels.includes('normal.txt'), '应包含根层普通文档')
  ok(rels.includes('sub/流程.pdf'), '应包含子目录关键词 pdf')
  ok(rels.includes('sub/攻略地图.png'), '应包含关键词图片')
  ok(rels.includes('sub/deep/攻略2.html'), '应包含深层关键词文档')
  ok(!rels.includes('game.dat'), '不应包含非文档扩展名')
  ok(!rels.includes('sub/map.png'), '不应包含无关键词图片')
  ok(!rels.includes('sub/deep/other.txt'), '不应包含深层无关键词文档')
  ok(!rels.some((r) => r.startsWith('save/')), '不应进入存档目录')
  ok(!rels.some((r) => r.startsWith('node_modules/')), '不应进入 node_modules')
  ok(!rels.some((r) => r.startsWith('.hidden/')), '不应进入隐藏目录')
  eq(rels[0], '攻略.md', '关键词+根层+文档分最高，排第一')
  ok(list[0].keyword === true && list[0].ext === '.md', '候选带 keyword/ext 字段')

  const limited = guides.scanGuideCandidates(root, { maxDepth: 0 })
  ok(limited.every((item) => item.depth === 0), 'maxDepth=0 只看根层')

  // 路径解析
  const exe = path.join(root, 'game.exe')
  fs.writeFileSync(exe, 'exe', 'utf8')
  eq(guides.resolveGameDir(exe), root, 'gamePath 是文件时取所在目录')
  eq(guides.resolveGameDir(root), root, 'gamePath 是目录时直接用')
  eq(guides.resolveGameDir(''), '', '空路径返回空串')
  eq(guides.toRelativePath(root, path.join(root, 'sub', '流程.pdf')), 'sub/流程.pdf', '相对路径用 / 分隔')
  eq(guides.toRelativePath(root, path.join(tmpRoot, 'outside.txt')), '', '目录外文件相对路径为空')

  // 绑定路径解析：相对路径优先、绝对路径兜底、缺失判定
  const rec = { absPath: path.join(root, '攻略.md'), relPath: '攻略.md', name: '攻略.md', boundAt: 1 }
  const resolved = guides.resolveBinding(rec, root)
  ok(resolved.exists && resolved.path === path.join(root, '攻略.md'), '相对路径命中')
  const movedRoot = path.join(tmpRoot, 'scan-moved')
  fs.renameSync(root, movedRoot)
  const resolvedAfterMove = guides.resolveBinding(rec, movedRoot)
  ok(resolvedAfterMove.exists && resolvedAfterMove.path === path.join(movedRoot, '攻略.md'), '目录移动后相对路径仍然命中')
  fs.unlinkSync(path.join(movedRoot, '攻略.md'))
  const missing = guides.resolveBinding(rec, movedRoot)
  ok(missing.exists === false && missing.path === path.join(movedRoot, '攻略.md'), '文件缺失时 exists=false 并给出期望路径')
}

async function testService() {
  const base = path.join(tmpRoot, 'game-root')
  const gameDir = path.join(base, 'MyGame')
  fs.mkdirSync(path.join(gameDir, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(gameDir, 'game.exe'), 'exe', 'utf8')
  fs.writeFileSync(path.join(gameDir, 'docs', '攻略.txt'), 'guide', 'utf8')
  fs.writeFileSync(path.join(gameDir, 'readme.md'), 'readme', 'utf8')
  const outside = path.join(tmpRoot, 'outside-guide.pdf')
  fs.writeFileSync(outside, 'pdf', 'utf8')

  const gameDirs = { 'game-1': gameDir }
  const api = mockApi(gameDirs)
  const opened = []
  const revealed = []
  let dialogResult = { canceled: true, filePaths: [] }
  const fakeElectron = {
    BrowserWindow: { getAllWindows: () => [], getFocusedWindow: () => null },
    shell: {
      async openPath(target) {
        opened.push(target)
        return ''
      },
      showItemInFolder(target) {
        revealed.push(target)
      }
    },
    dialog: {
      async showOpenDialog(_win, options) {
        if (options && options.defaultPath) assert.ok(options.defaultPath === gameDir, '对话框默认定位到游戏目录')
        return dialogResult
      }
    }
  }

  const service = new GuideService(api, fakeElectron)
  const s0 = await service.state('game-1')
  ok(s0.ok && s0.gameDir === gameDir && s0.gameDirExists, 'state 能拿到游戏目录')
  eq(s0.bound, null, '初始未绑定')
  ok(s0.candidates.some((c) => c.rel === 'docs/攻略.txt'), '候选中含子目录攻略')
  ok(s0.candidates.some((c) => c.rel === 'readme.md'), '候选中含根层 readme')

  // 未绑定直接打开
  const openUnbound = await service.open('game-1')
  ok(openUnbound.ok === false && openUnbound.code === 'unbound', '未绑定打开给出 unbound')

  // 绑定候选
  const bound = await service.bind('game-1', path.join(gameDir, 'docs', '攻略.txt'))
  ok(bound.ok && bound.bound && bound.bound.rel === 'docs/攻略.txt' && bound.bound.exists, '绑定后 state 带相对路径')
  ok(bound.bound.mtimeMs > 0 && bound.bound.size > 0, '绑定信息含大小与修改时间')

  const openedRes = await service.open('game-1')
  ok(openedRes.ok === true && opened[0] === path.join(gameDir, 'docs', '攻略.txt'), 'open 调用 shell.openPath')

  const revealRes = await service.reveal('game-1')
  ok(revealRes.ok === true && revealed[0] === path.join(gameDir, 'docs', '攻略.txt'), 'reveal 调用 showItemInFolder')

  // 更换：取消对话框 → 保留原绑定
  dialogResult = { canceled: true, filePaths: [] }
  const canceled = await service.pick('game-1')
  ok(canceled.ok && canceled.canceled === true && canceled.bound.rel === 'docs/攻略.txt', '取消选择不改绑定')

  // 更换：选中 readme.md
  dialogResult = { canceled: false, filePaths: [path.join(gameDir, 'readme.md')] }
  const picked = await service.pick('game-1')
  ok(picked.bound && picked.bound.rel === 'readme.md', 'pick 选中后绑定新文件')

  // 绑定目录外文件：相对路径为空，靠绝对路径打开
  const boundOutside = await service.bind('game-1', outside)
  ok(boundOutside.bound && boundOutside.bound.rel === '' && boundOutside.bound.path === outside, '目录外文件用绝对路径')
  const openOutside = await service.open('game-1')
  ok(openOutside.ok && opened[opened.length - 1] === outside, '目录外文件能打开')

  // 绑不存在的文件
  const bad = await service.bind('game-1', path.join(gameDir, 'nope.txt'))
  ok(bad.ok === false && bad.code === 'missing-source', '绑定不存在文件报错')

  // 未设置游戏路径
  const noPath = await service.state('unknown-game')
  ok(noPath.ok && noPath.gameDir === '' && noPath.candidates.length === 0, '没有游戏路径时返回空状态')

  // 移除绑定
  const unbound = await service.unbind('game-1')
  eq(unbound.bound, null, '移除后 bound 为空')

  // 打开失败的错误信息透传
  const failing = new GuideService(api, {
    shell: { async openPath() { return 'No application is associated' } }
  })
  await failing.bind('game-1', path.join(gameDir, 'readme.md'))
  const failed = await failing.open('game-1')
  ok(failed.ok === false && /No application/.test(failed.error), 'shell.openPath 返回错误时透传')

  // 没有 dialog 能力时的降级
  const noDialog = new GuideService(api, null)
  const pickFail = await noDialog.pick('game-1')
  ok(pickFail.ok === false && pickFail.code === 'no-dialog', '没有 Electron 能力时给出明确错误')

  // IPC 参数解包
  const evt = { sender: {}, frameId: 1 }
  eq(ipc.readPayload([evt, { gameId: 'g1' }]).gameId, 'g1', 'readPayload 跳过事件对象')
  eq(ipc.readPayload([{ gameId: 'g2' }]).gameId, 'g2', 'readPayload 兼容直接传 payload')
  eq(ipc.readPayload([]).gameId, undefined, '空参数返回空对象')
  eq(ipc.readString({ gameId: '  abc  ' }, 'gameId'), 'abc', 'readString 去空白')

  // index.ts：activate / deactivate 注册与清理 IPC
  const handlers = new Map()
  const removed = []
  const ipcApi = mockApi(gameDirs)
  ipcApi.ipc = {
    handle(channel, listener) {
      handlers.set(channel, listener)
    },
    removeHandler(channel) {
      removed.push(channel)
      handlers.delete(channel)
    }
  }
  await plugin.activate(ipcApi)
  eq(handlers.size, Object.keys(ipc.CHANNELS).length, 'activate 注册全部频道')
  const stateRes = await handlers.get(ipc.CHANNELS.state)(evt, { gameId: 'game-1' })
  ok(stateRes.ok && stateRes.gameId === 'game-1', 'IPC state handler 可用')
  const badRes = await handlers.get(ipc.CHANNELS.open)(evt, {})
  ok(badRes.ok === false && badRes.code === 'bad-request', '缺 gameId 返回 bad-request')
  const removedBefore = removed.length
  await plugin.deactivate(ipcApi)
  eq(handlers.size, 0, 'deactivate 移除全部 handler')
  eq(removed.length - removedBefore, Object.keys(ipc.CHANNELS).length, 'deactivate 调用了 removeHandler')

  return { gameDir, opened }
}

async function testBootstrap() {
  const { JSDOM } = require('jsdom')
  const html = `<!DOCTYPE html><html><head></head><body>
    <div id="root" style="font-size:15px;font-family:Arial,sans-serif;color:rgb(231,233,240);background:#111">
      <div class="tabs-root">
        <div role="tablist" class="grid" style="display:grid">
          <button role="tab" id="radix-1" data-state="active" aria-selected="true">概览</button>
          <button role="tab" id="radix-2" data-state="inactive" aria-selected="false">记录</button>
          <button role="tab" id="radix-3" data-state="inactive" aria-selected="false">存档</button>
          <button role="tab" id="radix-4" data-state="inactive" aria-selected="false">回忆</button>
        </div>
        <div role="tabpanel" id="native-panel-1" data-state="active" style="display:block">overview</div>
        <div role="tabpanel" id="native-panel-2" data-state="inactive" style="display:none">records</div>
      </div>
    </div>
  </body></html>`
  const dom = new JSDOM(html, {
    url: 'http://localhost/index.html#/library/games/game-1/group-1',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  })
  const { window } = dom
  const doc = window.document

  const calls = []
  let game1Bound = null
  function buildState(id) {
    if (id === 'game-1') {
      return {
        ok: true,
        gameId: 'game-1',
        gameDir: 'C:\\Games\\Test1',
        gameDirExists: true,
        bound: game1Bound,
        candidates: [
          { name: '攻略.txt', path: 'C:\\Games\\Test1\\攻略.txt', rel: '攻略.txt', depth: 0, ext: '.txt', size: 10, mtimeMs: 1700000000000, keyword: true, score: 134 },
          { name: '流程.pdf', path: 'C:\\Games\\Test1\\docs\\流程.pdf', rel: 'docs/流程.pdf', depth: 1, ext: '.pdf', size: 20, mtimeMs: 1700000000000, keyword: true, score: 100 }
        ],
        scannedAt: Date.now()
      }
    }
    return {
      ok: true,
      gameId: 'game-2',
      gameDir: 'C:\\Games\\Test2',
      gameDirExists: true,
      bound: {
        name: 'missing.pdf',
        path: 'C:\\Games\\Test2\\missing.pdf',
        rel: 'missing.pdf',
        exists: false
      },
      candidates: [],
      scannedAt: Date.now()
    }
  }
  let boundPath = ''
  window.electron = {
    ipcRenderer: {
      invoke: async (channel, payload) => {
        calls.push({ channel, payload })
        if (channel === 'guide-tab:state') return buildState(payload.gameId)
        if (channel === 'guide-tab:bind') {
          boundPath = payload.path
          const name = String(payload.path).split(/[\\/]/).pop()
          game1Bound = { name, path: payload.path, rel: name, exists: true, size: 10, mtimeMs: 1700000000000 }
          return buildState(payload.gameId)
        }
        if (channel === 'guide-tab:open') return { ok: true }
        if (channel === 'guide-tab:pick') {
          const s = buildState(payload.gameId)
          s.canceled = true
          return s
        }
        if (channel === 'guide-tab:unbind') {
          game1Bound = null
          return buildState(payload.gameId)
        }
        if (channel === 'guide-tab:reveal') return { ok: true }
        return { ok: false, error: 'unknown channel' }
      }
    }
  }

  window.eval(BOOTSTRAP_SOURCE)
  await sleep(40)

  const tablist = doc.querySelector('[role="tablist"]')
  const tabs = doc.querySelectorAll('[role="tab"]')
  const ourTab = doc.getElementById('vng-tab')
  ok(!!ourTab, '注入后出现攻略标签')
  eq(tabs.length, 5, '标签数为 5')
  eq(tablist.lastElementChild.id, 'vng-tab', '攻略标签排在最后')
  eq(ourTab.textContent.trim(), '攻略', '标签文字为攻略')
  eq(ourTab.getAttribute('data-state'), 'inactive', '初始未激活')
  ok(tablist.style.getPropertyValue('grid-template-columns').includes('repeat(5'), '重算 grid 列数为 5')

  const panel = doc.getElementById('vng-panel')
  ok(!!panel, '注入后出现面板容器')
  eq(panel.style.display, 'none', '初始面板隐藏')

  // 点击攻略标签 → 激活并查询状态
  ourTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  await sleep(30)
  eq(ourTab.getAttribute('data-state'), 'active', '点击后标签激活')
  eq(panel.style.display, 'block', '点击后面板显示')
  eq(doc.getElementById('native-panel-1').style.display, 'none', '激活时原生面板隐藏')
  eq(doc.getElementById('radix-1').getAttribute('data-state'), 'inactive', '激活时原生标签退选')
  ok(
    calls.some((c) => c.channel === 'guide-tab:state' && c.payload.gameId === 'game-1'),
    '激活时按路由 gameId 查询状态'
  )
  ok(panel.textContent.includes('还没有为这个游戏设置攻略'), '未绑定显示空状态')
  ok(panel.textContent.includes('攻略.txt'), '列出候选文件')
  ok(panel.textContent.includes('C:\\Games\\Test1'), '显示游戏目录')

  // 点击候选文件 → 绑定
  const candidateBtn = panel.querySelector('[data-act="bind"]')
  ok(!!candidateBtn && candidateBtn.getAttribute('data-path') === 'C:\\Games\\Test1\\攻略.txt', '候选按钮带 data-path')
  candidateBtn.click()
  await sleep(30)
  ok(boundPath === 'C:\\Games\\Test1\\攻略.txt', '点击候选调用 bind')
  ok(panel.textContent.includes('点击打开攻略'), '绑定后显示打开卡片')
  ok(panel.querySelector('.vng-bound').getAttribute('data-act') === 'open', '绑定卡片可点击打开')
  ok(panel.querySelector('.vng-item-btn.is-current'), '候选列表标出当前攻略')

  // 点击绑定卡片 → 打开
  state_open_calls_before = calls.filter((c) => c.channel === 'guide-tab:open').length
  panel.querySelector('.vng-bound').click()
  await sleep(30)
  ok(calls.filter((c) => c.channel === 'guide-tab:open').length === state_open_calls_before + 1, '点击卡片调用 open')
  ok(panel.textContent.includes('已打开攻略'), '打开成功显示状态提示')

  // 更换（这里模拟取消）
  const pickBtn = Array.from(panel.querySelectorAll('[data-act="pick"]')).find((n) => n.textContent.includes('更换'))
  ok(!!pickBtn, '存在更换按钮')
  pickBtn.click()
  await sleep(30)
  ok(calls.some((c) => c.channel === 'guide-tab:pick'), '点击更换调用 pick')
  ok(panel.textContent.includes('已取消选择'), '取消选择给出提示')

  // 移除
  const removeBtn = Array.from(panel.querySelectorAll('[data-act="unbind"]'))[0]
  ok(!!removeBtn, '存在移除按钮')
  removeBtn.click()
  await sleep(30)
  ok(calls.some((c) => c.channel === 'guide-tab:unbind'), '点击移除调用 unbind')
  ok(panel.textContent.includes('还没有为这个游戏设置攻略'), '移除后回到空状态')

  // 切到原生「记录」标签 → 退出攻略面板并恢复原生面板
  const nativeTab = doc.getElementById('radix-2')
  nativeTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  await sleep(30)
  eq(panel.style.display, 'none', '切回原生标签后攻略面板隐藏')
  eq(doc.getElementById('native-panel-1').style.display, 'block', '原生面板恢复显示')

  // 路由切到 game-2（未绑定且文件缺失的绑定）
  window.location.hash = '#/library/games/game-2/group-1'
  ourTab.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
  await sleep(40)
  ok(calls.some((c) => c.channel === 'guide-tab:state' && c.payload.gameId === 'game-2'), '切换游戏后查询新游戏')
  ok(panel.textContent.includes('missing.pdf'), '显示缺失的攻略文件名')
  ok(panel.textContent.includes('攻略文件不存在') || panel.textContent.includes('可能被移动或删除了'), '显示缺失提示')

  // 双击标签直接打开：先回到 game-1 并绑定
  window.location.hash = '#/library/games/game-1/group-1'
  doc.body.appendChild(doc.createElement('div'))
  await sleep(80)
  ourTab.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true }))
  await sleep(50)
  ok(true, '双击标签不报错')

  // 卸载
  window.__VNG_TEARDOWN__()
  ok(!doc.getElementById('vng-tab') && !doc.getElementById('vng-panel') && !doc.getElementById('vng-style'), 'teardown 清理全部节点')
  eq(doc.getElementById('native-panel-1').style.display, 'block', 'teardown 恢复原生面板')

  // 卸载脚本也能独立执行
  window.eval(TEARDOWN_SOURCE)
  ok(true, 'TEARDOWN_SOURCE 可独立执行')

  dom.window.close()
}

let state_open_calls_before = 0

async function main() {
  try {
    await testGuides()
    await testService()
    await testBootstrap()
    console.log(`\n全部通过：${passed} 项断言`)
  } catch (error) {
    console.error('\n冒烟测试失败：', error)
    process.exitCode = 1
  } finally {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
  // jsdom / 插件定时器可能还挂着，显式结束进程避免测试进程不退
  process.exit(process.exitCode || 0)
}

main()
