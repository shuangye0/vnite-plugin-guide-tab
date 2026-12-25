# 攻略（Vnite 插件）

给 Vnite 游戏详情页加一个原生的「攻略」标签页：从游戏目录里挑一个攻略文件，以后点开就能直接打开它。

## 功能

- 详情页顶部标签栏（概览 / 记录 / 存档 / 回忆 之后）多出一个「攻略」标签，点开即面板。
- **自动扫描**游戏目录（含两层子目录），按文件名关键词与扩展名挑出疑似攻略文件，点一下即可绑定。
- 也可以用「浏览文件…」打开系统文件框，默认定位到游戏目录，游戏目录外的文件同样能绑定。
- 绑定后显示文件卡片：**点击卡片 / 「打开攻略」按钮**用系统默认程序打开（txt→记事本、pdf→阅读器、html→浏览器…）；还支持「更换」「在文件夹中显示」「移除」。
- **双击「攻略」标签**可直接打开当前攻略，不用先进面板。
- 绑定关系只保存在插件自己的数据库里，不往游戏元数据写任何东西。

## 安装

**从插件市场**

在 Vnite「插件」页搜索「攻略」或直接搜索 `guide-tab`，下载安装后启用。

**手动安装**

把 `.vnpkg` 解压到 `<Vnite 安装目录>\app\plugins\vnite-plugin-guide-tab\`，重启后在插件页启用。目录里应有 `manifest.json`、`package.json`、`dist/index.js`。

**从源码构建**

```bash
npm install
npm run build     # 编译到 dist/
npm run smoke     # 可选：冒烟测试（扫描 / 服务 / 注入脚本）
npm run pack      # 生成 dist/vnite-plugin-guide-tab-<版本>.vnpkg
```

## 使用

1. 打开任意游戏的详情页，点顶部标签栏最右边的「攻略」。
2. 没绑定时，面板会列出从游戏目录扫描到的疑似攻略文件；点一个即可绑定，或点「浏览文件…」自己选。
3. 绑定后再点「攻略」标签，面板顶部就是攻略卡片，点它（或「打开攻略」）即可打开。
4. 换文件点「更换」，不想用了点「移除」。

## 文件识别规则

- 文档类扩展名：`txt / md / pdf / html / htm / docx / doc / rtf / chm / epub / xlsx / xls / csv`
- 图片类（`png / jpg / jpeg / webp / bmp / gif`）只在文件名或所在子目录命中关键词时才出现。
- 关键词：`攻略 / 指南 / 流程 / 路线 / 说明 / 必读 / 手顺 / 提示 / 答案 / ルート / 説明 / 必読 / walkthrough / guide / solution / answer / faq / readme / manual / cheat / hint`
- 不进入 `save / saves / savedata / log / logs / cache / temp / node_modules / .git / 存档` 等目录；最多两层子目录、最多 80 个候选。

## 数据保存在哪

绑定关系存在插件数据库（`PluginDB`）的 `guideBindings.v1` 键里，按 `gameId` 索引。记录的是「相对游戏目录的路径」+「绝对路径」：整个游戏文件夹挪位置后相对路径仍然有效；游戏目录外的文件则按绝对路径打开。

## 常见问题

**面板提示「还没有为这个游戏设置游戏目录」**

Vnite 里这个游戏没有设置启动文件（`游戏路径`）。在游戏设置里补上启动文件或路径后，回到详情页点「刷新」。

**攻略文件被移动/删除后**

面板会显示「攻略文件不存在」，点「更换」重新选择，或点「在文件夹中显示」定位到原位置。

**标签没出现**

确认插件已启用并重启过 Vnite；本插件与「人物」标签页（character-atlas）可以同排共存。仍不行就查看 `%TEMP%\vnite-guide-tab\debug.log`。

## 开发

| 文件 | 作用 |
| --- | --- |
| `src/index.ts` | 插件入口：注册 6 个 `guide-tab:*` IPC 频道，启停注入器 |
| `src/bootstrap.ts` | 注入到渲染进程的脚本：插入标签、渲染面板、处理点击 |
| `src/injector.ts` | 枚举 Electron 窗口、`executeJavaScript` 注入与卸载 |
| `src/service.ts` | 查游戏目录、扫描候选、绑定/打开/更换/移除 |
| `src/guides.ts` | 目录扫描与路径解析（纯 Node） |
| `src/store.ts` | `PluginDB` 持久化绑定关系 |
| `scripts/smoke.cjs` | 冒烟测试（含 jsdom 模拟详情页） |

Vnite 4.x 的插件 SDK 没有 UI 插槽，本插件与社区插件一样由主进程向渲染进程注入 DOM 实现；`dist/` 提交进仓库，方便插件市场在拿不到 Release 附件时回退源码包也能直接加载。

发版：推 `v*` 标签触发 GitHub Actions 自动打包并创建 Release。

```bash
npm run build && git add -A && git commit -m "..." && git push
npm version patch && git push --follow-tags
```

## 许可

MIT
