"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TEARDOWN_SOURCE = exports.BOOTSTRAP_SOURCE = void 0;
exports.nativeBootstrap = nativeBootstrap;
/**
 * 注入到 Vnite 渲染进程里的引导脚本。
 *
 * Vnite 4.x 的详情页顶部标签栏是 `[role="tablist"]`（概览 / 记录 / 存档 / 回忆），
 * 插件 SDK 没有 UI 插槽，所以这里学社区插件（character-atlas）的做法：由主进程通过
 * `webContents.executeJavaScript()` 把本函数序列化后注入渲染进程，直接操作 DOM：
 *   1. 在标签栏末尾插入一个「攻略」标签（克隆原生标签，外观与之一致）；
 *   2. 在原生面板旁边挂一块自己的面板容器，激活时隐藏原生面板、显示攻略面板；
 *   3. 面板里的按钮通过 preload 暴露的 `window.electron.ipcRenderer.invoke()`
 *      调用主进程的 `guide-tab:*` 频道（查状态、选文件、打开、移除）。
 *
 * 约束：本函数会被 `.toString()` 后单独执行，**不能引用函数外的任何变量/导入**。
 */
function nativeBootstrap() {
    const win = window;
    const doc = document;
    if (typeof win.__VNG_TEARDOWN__ === 'function') {
        try {
            win.__VNG_TEARDOWN__();
        }
        catch (error) {
            void error;
        }
    }
    if (win.__VNG_HOST__)
        return;
    win.__VNG_HOST__ = true;
    // ───────────────────────── 常量与文案 ─────────────────────────
    const TAB_ID = 'vng-tab';
    const PANEL_ID = 'vng-panel';
    const STYLE_ID = 'vng-style';
    const CHANNEL_PREFIX = 'guide-tab:';
    const OVERVIEW_TEXT = /^(概览|概覽|总览|總覽|概要|overview)\s*$/i;
    const DETAIL_SIBLING_TEXT = /^(记录|紀錄|存档|存檔|回忆|回憶|record|records|save|saves|savedata|memory|memories|gallery|記録|セーブ|思い出|回想)\s*$/i;
    const LABELS = {
        zh: {
            tab: '攻略',
            title: '游戏攻略',
            dirPrefix: '游戏目录：',
            noGameDir: '还没有为这个游戏设置游戏目录。请先在 Vnite 里为它设置启动文件（游戏路径），插件才能从游戏目录里查找攻略文件。',
            dirMissing: '游戏目录不存在：{dir}',
            loading: '正在读取…',
            noRoute: '没有识别到当前游戏，请回到游戏详情页再试。',
            retry: '重试',
            ipcFailed: '无法连接插件主进程：{msg}',
            statusOpened: '已打开攻略',
            statusUnbound: '已移除攻略',
            statusBound: '已设为攻略：{name}',
            statusPickCanceled: '已取消选择',
            emptyTitle: '还没有为这个游戏设置攻略',
            emptyHint: '从游戏目录里选一个攻略文件（txt / md / pdf / html / docx…），以后点开「攻略」就能直接打开它。',
            pick: '浏览文件…',
            refresh: '刷新',
            open: '打开攻略',
            replace: '更换',
            reveal: '在文件夹中显示',
            remove: '移除',
            clickToOpen: '点击打开攻略',
            dblHint: '小提示：直接双击「攻略」标签也可以打开当前攻略',
            missingTitle: '攻略文件不存在',
            missingHint: '可能被移动或删除了。可以重新选一个，或者把它放回原来的位置：',
            candidatesTitle: '游戏目录里的疑似攻略文件',
            candidateCount: '共 {n} 个',
            candidatesEmpty: '游戏目录里没有发现明显的攻略文件，可以点「浏览文件…」自己挑一个。',
            current: '当前',
            keyword: '关键词',
            modified: '修改于 {date}',
            candidatesLoading: '正在扫描游戏目录…'
        },
        en: {
            tab: 'Guide',
            title: 'Game Guide',
            dirPrefix: 'Game folder: ',
            noGameDir: 'No game folder is set for this game yet. Set its launch file (game path) in Vnite first so the plugin can look for guide files in the game folder.',
            dirMissing: 'Game folder not found: {dir}',
            loading: 'Loading…',
            noRoute: 'No game detected. Please go back to the game detail page and try again.',
            retry: 'Retry',
            ipcFailed: 'Cannot reach the plugin process: {msg}',
            statusOpened: 'Guide opened',
            statusUnbound: 'Guide removed',
            statusBound: 'Guide set: {name}',
            statusPickCanceled: 'Selection canceled',
            emptyTitle: 'No guide set for this game yet',
            emptyHint: 'Pick a guide file (txt / md / pdf / html / docx…) from the game folder, and clicking “Guide” will open it directly next time.',
            pick: 'Browse files…',
            refresh: 'Refresh',
            open: 'Open guide',
            replace: 'Change',
            reveal: 'Show in folder',
            remove: 'Remove',
            clickToOpen: 'Click to open the guide',
            dblHint: 'Tip: double-clicking the “Guide” tab also opens the current guide',
            missingTitle: 'Guide file not found',
            missingHint: 'It may have been moved or deleted. Pick another file, or put it back at:',
            candidatesTitle: 'Possible guide files in the game folder',
            candidateCount: '{n} found',
            candidatesEmpty: 'No obvious guide files found in the game folder. Use “Browse files…” to pick one manually.',
            current: 'Current',
            keyword: 'Keyword',
            modified: 'Modified {date}',
            candidatesLoading: 'Scanning the game folder…'
        },
        ja: {
            tab: '攻略',
            title: 'ゲーム攻略',
            dirPrefix: 'ゲームフォルダ：',
            noGameDir: 'このゲームにはゲームフォルダが設定されていません。Vnite で起動ファイル（ゲームパス）を設定すると、ゲームフォルダから攻略ファイルを探せます。',
            dirMissing: 'ゲームフォルダが見つかりません：{dir}',
            loading: '読み込み中…',
            noRoute: '現在のゲームを特定できませんでした。ゲーム詳細ページに戻ってもう一度お試しください。',
            retry: '再試行',
            ipcFailed: 'プラグインプロセスに接続できません：{msg}',
            statusOpened: '攻略を開きました',
            statusUnbound: '攻略を削除しました',
            statusBound: '攻略に設定しました：{name}',
            statusPickCanceled: '選択をキャンセルしました',
            emptyTitle: 'このゲームにはまだ攻略が設定されていません',
            emptyHint: 'ゲームフォルダから攻略ファイル（txt / md / pdf / html / docx…）を選ぶと、次回から「攻略」タブを開くだけで直接開けます。',
            pick: 'ファイルを選ぶ…',
            refresh: '更新',
            open: '攻略を開く',
            replace: '変更',
            reveal: 'フォルダで表示',
            remove: '削除',
            clickToOpen: 'クリックで攻略を開く',
            dblHint: 'ヒント：「攻略」タブをダブルクリックしても開けます',
            missingTitle: '攻略ファイルが見つかりません',
            missingHint: '移動または削除された可能性があります。選び直すか、元の場所に戻してください：',
            candidatesTitle: 'ゲームフォルダ内の攻略ファイル候補',
            candidateCount: '{n} 件',
            candidatesEmpty: 'ゲームフォルダに明らかな攻略ファイルは見つかりませんでした。「ファイルを選ぶ…」から手動で選択してください。',
            current: '現在',
            keyword: 'キーワード',
            modified: '更新 {date}',
            candidatesLoading: 'ゲームフォルダをスキャン中…'
        }
    };
    let lang = 'zh';
    function t(key, vars) {
        const table = LABELS[lang] || LABELS.zh;
        let out = table[key] || LABELS.zh[key] || key;
        if (vars) {
            const names = Object.keys(vars);
            for (let i = 0; i < names.length; i++) {
                out = out.split('{' + names[i] + '}').join(String(vars[names[i]]));
            }
        }
        return out;
    }
    function el(tag, cls, text) {
        const node = doc.createElement(tag);
        if (cls)
            node.className = cls;
        if (text !== undefined && text !== null)
            node.textContent = text;
        return node;
    }
    function button(label, cls, action, path) {
        const node = el('button', cls, label);
        node.setAttribute('type', 'button');
        node.setAttribute('data-act', action);
        if (path !== undefined)
            node.setAttribute('data-path', path);
        return node;
    }
    // 文件 / 警告用的简单线性图标（静态 SVG，不含任何外部数据）
    const ICON_BOOK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7.5h8M8 11h5"/></svg>';
    const ICON_WARN = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2.5 20h19z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>';
    function icon(markup, cls) {
        const node = el('span', cls);
        node.innerHTML = markup;
        return node;
    }
    // ───────────────────────── 样式 ─────────────────────────
    const CSS = [
        '#vng-tab{white-space:nowrap;}',
        '#vng-panel{--vng-fg:#e7e9f0;--vng-dim:#98a0b0;--vng-card:rgba(255,255,255,.055);',
        '--vng-line:rgba(255,255,255,.10);--vng-accent:#93a4ff;--vng-chip:rgba(255,255,255,.09);',
        '--vng-ok:#79d99a;--vng-err:#ff8f8f;',
        'padding:16px 2px 8px;box-sizing:border-box;color:var(--vng-fg);',
        'font-size:14px;line-height:1.55;letter-spacing:normal;}',
        '#vng-panel[data-theme="light"]{--vng-fg:#1e232c;--vng-dim:#5c6472;--vng-card:rgba(15,23,42,.045);',
        '--vng-line:rgba(15,23,42,.10);--vng-accent:#4c62d9;--vng-chip:rgba(15,23,42,.06);',
        '--vng-ok:#1f8a4c;--vng-err:#c0392b;}',
        '#vng-panel *{box-sizing:border-box;}',
        '#vng-panel .vng-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 14px;}',
        '#vng-panel .vng-title{font-size:1.08em;font-weight:600;letter-spacing:.2px;white-space:nowrap;}',
        '#vng-panel .vng-dir{font-size:.84em;color:var(--vng-dim);word-break:break-all;min-width:0;flex:1 1 auto;}',
        '#vng-panel .vng-spacer{flex:1 1 auto;}',
        '#vng-panel .vng-status{display:flex;align-items:center;gap:8px;margin:0 0 12px;padding:8px 12px;',
        'border-radius:10px;border:1px solid var(--vng-line);background:var(--vng-chip);font-size:.92em;}',
        '#vng-panel .vng-status[data-kind="ok"]{color:var(--vng-ok);}',
        '#vng-panel .vng-status[data-kind="error"]{color:var(--vng-err);}',
        '#vng-panel .vng-notice{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin-bottom:12px;',
        'border-radius:10px;border:1px solid var(--vng-line);background:var(--vng-card);font-size:.9em;',
        'color:var(--vng-dim);line-height:1.65;}',
        '#vng-panel .vng-notice svg{flex:0 0 auto;margin-top:2px;opacity:.8;}',
        '#vng-panel .vng-btn{cursor:pointer;font:inherit;font-size:.9em;line-height:1.5;padding:6px 14px;',
        'border-radius:9px;border:1px solid var(--vng-line);background:var(--vng-chip);color:var(--vng-fg);',
        'transition:border-color .15s ease,background-color .15s ease,opacity .15s ease,transform .1s ease;}',
        '#vng-panel .vng-btn:hover{border-color:var(--vng-accent);}',
        '#vng-panel .vng-btn:active{transform:translateY(1px);}',
        '#vng-panel .vng-btn:focus-visible{outline:2px solid var(--vng-accent);outline-offset:2px;}',
        '#vng-panel .vng-btn[disabled]{opacity:.5;cursor:default;transform:none;}',
        '#vng-panel .vng-btn-primary{background:var(--vng-accent);border-color:var(--vng-accent);color:#fff;font-weight:500;}',
        '#vng-panel .vng-btn-primary:hover{opacity:.88;}',
        '#vng-panel .vng-btn-ghost{background:transparent;padding:5px 11px;opacity:.8;}',
        '#vng-panel .vng-btn-danger:hover{color:var(--vng-err);border-color:var(--vng-err);}',
        '#vng-panel .vng-loading{padding:34px 0;text-align:center;color:var(--vng-dim);font-size:.94em;}',
        '#vng-panel .vng-bound{display:flex;align-items:center;gap:16px;padding:18px 20px;border-radius:14px;',
        'border:1px solid var(--vng-line);background:var(--vng-card);cursor:pointer;transition:border-color .15s ease,background-color .15s ease,transform .12s ease;}',
        '#vng-panel .vng-bound:hover{border-color:var(--vng-accent);background:var(--vng-chip);transform:translateY(-1px);}',
        '#vng-panel .vng-bound:focus-visible{outline:2px solid var(--vng-accent);outline-offset:2px;}',
        '#vng-panel .vng-bound.is-missing{cursor:default;border-style:dashed;}',
        '#vng-panel .vng-bound.is-missing:hover{border-color:var(--vng-line);background:var(--vng-card);transform:none;}',
        '#vng-panel .vng-icon{width:48px;height:56px;flex:0 0 auto;border-radius:11px;display:flex;',
        'align-items:center;justify-content:center;background:var(--vng-chip);color:var(--vng-accent);}',
        '#vng-panel .vng-bound.is-missing .vng-icon{color:var(--vng-err);}',
        '#vng-panel .vng-info{min-width:0;flex:1 1 auto;}',
        '#vng-panel .vng-fname{font-size:1.12em;font-weight:600;line-height:1.4;word-break:break-all;}',
        '#vng-panel .vng-meta{font-size:.85em;color:var(--vng-dim);margin-top:4px;word-break:break-all;line-height:1.55;}',
        '#vng-panel .vng-cta{font-size:.87em;color:var(--vng-accent);font-weight:500;margin-top:7px;}',
        '#vng-panel .vng-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;}',
        '#vng-panel .vng-tip{font-size:.82em;color:var(--vng-dim);margin-top:10px;opacity:.85;}',
        '#vng-panel .vng-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;',
        'padding:34px 18px 30px;border-radius:14px;border:1px dashed var(--vng-line);}',
        '#vng-panel .vng-empty-icon{color:var(--vng-dim);opacity:.75;margin-bottom:2px;}',
        '#vng-panel .vng-empty-title{font-size:1.06em;font-weight:600;}',
        '#vng-panel .vng-empty-hint{font-size:.9em;color:var(--vng-dim);line-height:1.75;max-width:36em;}',
        '#vng-panel .vng-empty-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:12px;}',
        '#vng-panel .vng-section{margin-top:20px;}',
        '#vng-panel .vng-section-head{display:flex;align-items:baseline;gap:10px;margin-bottom:8px;}',
        '#vng-panel .vng-section-title{font-size:.92em;font-weight:600;}',
        '#vng-panel .vng-count{font-size:.82em;color:var(--vng-dim);}',
        '#vng-panel .vng-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;}',
        '#vng-panel .vng-item-btn{width:100%;display:flex;align-items:center;gap:10px;padding:9px 12px;',
        'border:1px solid transparent;border-radius:10px;background:transparent;color:var(--vng-fg);',
        'font:inherit;font-size:.94em;text-align:left;cursor:pointer;transition:background-color .12s ease,border-color .12s ease;}',
        '#vng-panel .vng-item-btn:hover{background:var(--vng-chip);border-color:var(--vng-line);}',
        '#vng-panel .vng-item-btn:focus-visible{outline:2px solid var(--vng-accent);outline-offset:1px;}',
        '#vng-panel .vng-item-btn.is-current{border-color:var(--vng-line);background:var(--vng-card);}',
        '#vng-panel .vng-ext{flex:0 0 auto;font-size:.7em;letter-spacing:.04em;padding:2px 6px;border-radius:6px;',
        'border:1px solid var(--vng-line);color:var(--vng-dim);text-transform:uppercase;min-width:3em;text-align:center;}',
        '#vng-panel .vng-item-main{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:1px;}',
        '#vng-panel .vng-item-name{font-weight:500;word-break:break-all;line-height:1.5;}',
        '#vng-panel .vng-item-rel{font-size:.82em;color:var(--vng-dim);word-break:break-all;}',
        '#vng-panel .vng-badge{flex:0 0 auto;font-size:.76em;padding:1px 8px;border-radius:999px;',
        'border:1px solid var(--vng-line);color:var(--vng-accent);white-space:nowrap;}',
        '#vng-panel .vng-badge-cur{color:var(--vng-fg);background:var(--vng-chip);}',
        '#vng-panel .vng-dim{font-size:.88em;color:var(--vng-dim);line-height:1.7;margin:4px 0 0;}',
        '#vng-panel::-webkit-scrollbar,#vng-panel *::-webkit-scrollbar{width:0;height:0;display:none;}',
        '#vng-panel,#vng-panel *{scrollbar-width:none;-ms-overflow-style:none;}'
    ].join('');
    function ensureCss() {
        if (doc.getElementById(STYLE_ID))
            return;
        const style = doc.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        (doc.head || doc.body).appendChild(style);
    }
    function isDark() {
        let color = '';
        try {
            color = win.getComputedStyle(doc.body).color || '';
        }
        catch (error) {
            void error;
        }
        const match = color.match(/(\d+)\D+(\d+)\D+(\d+)/);
        if (!match)
            return true;
        const lum = (Number(match[1]) + Number(match[2]) + Number(match[3])) / 3;
        return lum > 140;
    }
    // ───────────────────────── 状态 ─────────────────────────
    let active = false;
    let scheduled = false;
    let livePanel = null;
    let rendered = -1;
    let version = 0;
    let route = '';
    let loading = false;
    let busy = false;
    let errorText = '';
    let statusText = '';
    let statusKind = '';
    let statusTimer = 0;
    let gameState = null;
    let requestSeq = 0;
    let currentLoadPromise = null;
    const suppressed = new WeakMap();
    const suppressedList = [];
    const boundTabs = new WeakSet();
    // ───────────────────────── 标签栏定位 ─────────────────────────
    function tabsOf(list) {
        return Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    }
    function findTablist() {
        const lists = Array.prototype.slice.call(doc.querySelectorAll('[role="tablist"]'));
        for (let i = 0; i < lists.length; i++) {
            const list = lists[i];
            const tabs = tabsOf(list);
            if (tabs.length < 3 || tabs.length > 9)
                continue;
            let hasOverview = false;
            let hasSibling = false;
            for (let j = 0; j < tabs.length; j++) {
                const value = String(tabs[j].textContent || '').trim();
                if (OVERVIEW_TEXT.test(value))
                    hasOverview = true;
                if (DETAIL_SIBLING_TEXT.test(value))
                    hasSibling = true;
            }
            if (hasOverview && hasSibling)
                return list;
        }
        return null;
    }
    function panelsOf(list) {
        if (!list || !list.parentElement)
            return [];
        return Array.prototype.slice.call(list.parentElement.querySelectorAll('[role="tabpanel"]'));
    }
    function detectLang(list) {
        const tabs = tabsOf(list);
        const joined = tabs
            .map(function (tab) {
            return String(tab.textContent || '').trim();
        })
            .join('|');
        if (/概览|概覽|总览|總覽|记录|記錄|存档|存檔|回忆|回憶/.test(joined))
            lang = 'zh';
        else if (/overview|log|save|memory/i.test(joined))
            lang = 'en';
        else if (/概要|記録|セーブ|思い出/.test(joined))
            lang = 'ja';
    }
    function routeGameId() {
        try {
            const hash = String(win.location.hash || '');
            const matched = hash.match(/\/library\/games\/([^/?#]+)/);
            if (matched && matched[1]) {
                const raw = matched[1];
                try {
                    return decodeURIComponent(raw);
                }
                catch (error) {
                    void error;
                    return raw;
                }
            }
        }
        catch (error) {
            void error;
        }
        return '';
    }
    function applyFont(panel) {
        try {
            const root = doc.querySelector('#root') || doc.querySelector('#app') || doc.body;
            const rootStyle = win.getComputedStyle(root);
            let tabFont = '';
            let tabSize = 0;
            const tabs = Array.prototype.slice.call(doc.querySelectorAll('[role="tab"]'));
            for (let i = 0; i < tabs.length; i++) {
                if (tabs[i].id === TAB_ID)
                    continue;
                try {
                    const style = win.getComputedStyle(tabs[i]);
                    tabFont = style.fontFamily || '';
                    tabSize = parseFloat(style.fontSize) || 0;
                }
                catch (error) {
                    void error;
                }
                break;
            }
            const family = tabFont || rootStyle.fontFamily;
            if (family)
                panel.style.fontFamily = family;
            const size = parseFloat(rootStyle.fontSize) || 0;
            const base = Math.max(size, tabSize, 15);
            panel.style.fontSize = base + 'px';
            panel.style.fontWeight = '400';
            panel.style.letterSpacing = 'normal';
        }
        catch (error) {
            void error;
        }
    }
    // ───────────────────────── 标签与面板的增删 ─────────────────────────
    function removeStalePanels() {
        const all = Array.prototype.slice.call(doc.querySelectorAll('[role="tabpanel"]'));
        for (let i = 0; i < all.length; i++) {
            const node = all[i];
            if (node === livePanel)
                continue;
            if (node.id === PANEL_ID) {
                if (node.parentElement)
                    node.parentElement.removeChild(node);
            }
        }
    }
    function createTab() {
        const list = findTablist();
        if (!list)
            return null;
        const tabs = tabsOf(list);
        // 优先克隆「最后一个非激活的原生标签」，这样外观最接近；
        // 跳过其他插件的标签（它们的 id 带插件前缀），避免把别人的 DOM 结构抄过来
        const isForeignPluginTab = function (node) {
            const id = String(node.id || '');
            return id.indexOf('vncp-') === 0 || id.indexOf('vng-') === 0;
        };
        let template = null;
        for (let i = tabs.length - 1; i >= 0; i--) {
            const node = tabs[i];
            if (isForeignPluginTab(node))
                continue;
            if (node.getAttribute('data-state') !== 'active') {
                template = node;
                break;
            }
        }
        if (!template) {
            for (let i = 0; i < tabs.length; i++) {
                if (!isForeignPluginTab(tabs[i])) {
                    template = tabs[i];
                    break;
                }
            }
        }
        const tab = template ? template.cloneNode(true) : el('button');
        tab.id = TAB_ID;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('type', 'button');
        tab.setAttribute('aria-selected', 'false');
        tab.setAttribute('data-state', 'inactive');
        tab.setAttribute('tabindex', '-1');
        if (tab.removeAttribute) {
            tab.removeAttribute('aria-controls');
            tab.removeAttribute('aria-labelledby');
            tab.removeAttribute('disabled');
            tab.removeAttribute('data-radix-collection-item');
            tab.removeAttribute('data-disabled');
        }
        const kids = Array.prototype.slice.call(tab.children || []);
        let holder = tab;
        let longest = -1;
        for (let i = 0; i < kids.length; i++) {
            const len = String(kids[i].textContent || '').length;
            if (len > longest) {
                longest = len;
                holder = kids[i];
            }
        }
        holder.textContent = t('tab');
        tab.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            if (active)
                return;
            deactivateForeignPluginTabs();
            setActive(true);
        }, true);
        tab.addEventListener('dblclick', function (event) {
            event.preventDefault();
            event.stopPropagation();
            onTabDoubleClick();
        }, true);
        return tab;
    }
    /** 让同一排里的别的插件标签退场（目前只协作 character-atlas 的 vncp-tab） */
    function deactivateForeignPluginTabs() {
        const list = findTablist();
        if (!list)
            return;
        const tabs = tabsOf(list);
        for (let i = 0; i < tabs.length; i++) {
            const node = tabs[i];
            // 只点「其他插件」的标签（目前协作的是 character-atlas 的 vncp-tab）；
            // 原生标签（Radix 生成的 id）不能乱点，否则会把页面切走
            if (String(node.id || '').indexOf('vncp-') !== 0)
                continue;
            const isActive = node.getAttribute('data-state') === 'active' || node.getAttribute('aria-selected') === 'true';
            if (!isActive)
                continue;
            try {
                node.click();
            }
            catch (error) {
                void error;
            }
        }
    }
    function bindOtherTabs(list) {
        const tabs = tabsOf(list);
        for (let i = 0; i < tabs.length; i++) {
            const tab = tabs[i];
            if (tab.id === TAB_ID)
                continue;
            if (boundTabs.has(tab))
                continue;
            boundTabs.add(tab);
            tab.addEventListener('click', function () {
                if (active)
                    setActive(false);
            }, true);
        }
    }
    function fitRow(list) {
        const tabs = tabsOf(list);
        if (!tabs.length)
            return;
        let display = '';
        try {
            display = win.getComputedStyle(list).display || '';
        }
        catch (error) {
            void error;
        }
        const force = function (node, prop, value) {
            try {
                node.style.setProperty(prop, value, 'important');
            }
            catch (error) {
                void error;
            }
        };
        if (display.indexOf('grid') >= 0) {
            force(list, 'grid-template-columns', 'repeat(' + tabs.length + ', minmax(0, 1fr))');
            force(list, 'grid-auto-flow', 'row');
            force(list, 'flex-wrap', 'nowrap');
        }
        else {
            if (display.indexOf('flex') < 0)
                force(list, 'display', 'flex');
            force(list, 'flex-wrap', 'nowrap');
            for (let i = 0; i < tabs.length; i++) {
                force(tabs[i], 'flex', '1 1 0');
                force(tabs[i], 'min-width', '0');
                force(tabs[i], 'white-space', 'nowrap');
            }
        }
    }
    function ensurePanel() {
        if (livePanel && livePanel.isConnected && doc.body.contains(livePanel) && livePanel.id === PANEL_ID) {
            return livePanel;
        }
        const existing = doc.getElementById(PANEL_ID);
        if (existing && existing.isConnected && doc.body.contains(existing)) {
            livePanel = existing;
            return existing;
        }
        const natives = Array.prototype.slice.call(doc.querySelectorAll('[role="tabpanel"]'));
        const template = natives.length ? natives[natives.length - 1] : null;
        const list = findTablist();
        const hostNode = (template && template.parentElement) || (list && list.parentElement) || null;
        if (!hostNode)
            return null;
        const container = doc.createElement('div');
        container.id = PANEL_ID;
        container.setAttribute('role', 'tabpanel');
        container.setAttribute('data-state', active ? 'active' : 'inactive');
        const parentStyle = win.getComputedStyle(hostNode);
        let layout = 'display:block;width:100%;min-height:140px;box-sizing:border-box;padding:8px 0 24px;overflow:visible;';
        if (parentStyle.display === 'grid')
            layout += 'grid-column:1 / -1;';
        else if (parentStyle.display === 'flex')
            layout += 'flex:1 1 100%;';
        try {
            const bodyFont = win.getComputedStyle(doc.body).fontFamily;
            if (bodyFont)
                layout += 'font-family:' + bodyFont.replace(/;/g, '') + ';';
        }
        catch (error) {
            void error;
        }
        container.style.cssText = layout + (active ? 'display:block;' : 'display:none;');
        hostNode.appendChild(container);
        container.addEventListener('click', onPanelClick);
        container.addEventListener('keydown', onPanelKey);
        livePanel = container;
        rendered = -1;
        applyFont(container);
        return container;
    }
    function restoreNatives() {
        const all = Array.prototype.slice.call(doc.querySelectorAll('[role="tabpanel"]'));
        for (let i = 0; i < all.length; i++) {
            const node = all[i];
            if (node.id === PANEL_ID)
                continue;
            if (node.getAttribute('data-vng-prev') != null) {
                node.style.display = node.getAttribute('data-vng-prev') || '';
                node.removeAttribute('data-vng-prev');
            }
        }
    }
    function restoreSuppressedNow() {
        while (suppressedList.length) {
            const node = suppressedList.pop();
            const prev = suppressed.get(node);
            suppressed.delete(node);
            if (!prev)
                continue;
            if (prev.state == null)
                node.removeAttribute('data-state');
            else
                node.setAttribute('data-state', prev.state);
            if (prev.selected == null)
                node.removeAttribute('aria-selected');
            else
                node.setAttribute('aria-selected', prev.selected);
        }
    }
    function setActive(on) {
        const was = active;
        active = on;
        const list = findTablist();
        const tab = doc.getElementById(TAB_ID);
        const panel = ensurePanel();
        if (tab) {
            tab.setAttribute('aria-selected', on ? 'true' : 'false');
            tab.setAttribute('data-state', on ? 'active' : 'inactive');
            tab.setAttribute('tabindex', '0');
        }
        if (on) {
            const tabs = list ? tabsOf(list) : [];
            for (let i = 0; i < tabs.length; i++) {
                const node = tabs[i];
                if (node.id === TAB_ID)
                    continue;
                if (!suppressed.has(node)) {
                    suppressed.set(node, {
                        state: node.getAttribute('data-state'),
                        selected: node.getAttribute('aria-selected')
                    });
                    suppressedList.push(node);
                }
                node.setAttribute('aria-selected', 'false');
                node.setAttribute('data-state', 'inactive');
            }
            removeStalePanels();
            const panels = panelsOf(list);
            for (let i = 0; i < panels.length; i++) {
                const node = panels[i];
                if (node.id === PANEL_ID)
                    continue;
                if (node.getAttribute('data-vng-prev') == null) {
                    node.setAttribute('data-vng-prev', node.style.display || '');
                }
                if (node.style.display !== 'none')
                    node.style.display = 'none';
            }
        }
        else {
            const tabs = list ? tabsOf(list) : [];
            const pending = [];
            for (let i = 0; i < tabs.length; i++) {
                const node = tabs[i];
                const prev = suppressed.get(node);
                if (!prev)
                    continue;
                suppressed.delete(node);
                pending.push({ node: node, state: prev.state, selected: prev.selected });
            }
            if (pending.length) {
                // 清理 suppressedList：已经从 WeakMap 删掉的节点不必再留引用
                for (let i = suppressedList.length - 1; i >= 0; i--) {
                    if (!suppressed.has(suppressedList[i]))
                        suppressedList.splice(i, 1);
                }
            }
            if (pending.length) {
                win.setTimeout(function () {
                    const stillList = findTablist();
                    const nowTabs = stillList ? tabsOf(stillList) : [];
                    for (let i = 0; i < nowTabs.length; i++) {
                        if (nowTabs[i].id === TAB_ID)
                            continue;
                        if (nowTabs[i].getAttribute('data-state') === 'active')
                            return;
                    }
                    for (let i = 0; i < pending.length; i++) {
                        const item = pending[i];
                        if (item.state == null)
                            item.node.removeAttribute('data-state');
                        else
                            item.node.setAttribute('data-state', item.state);
                        if (item.selected == null)
                            item.node.removeAttribute('aria-selected');
                        else
                            item.node.setAttribute('aria-selected', item.selected);
                    }
                }, 120);
            }
            restoreNatives();
        }
        if (panel) {
            panel.setAttribute('data-state', on ? 'active' : 'inactive');
            panel.style.display = on ? 'block' : 'none';
        }
        if (on) {
            const nowRoute = routeGameId();
            if (!was || nowRoute !== route || !gameState) {
                route = nowRoute;
                gameState = null;
                loading = true;
                errorText = '';
                statusText = '';
                statusKind = '';
                version++;
                if (active)
                    render();
                void load(route);
            }
            else {
                version++;
                render();
            }
        }
    }
    // ───────────────────────── 与主进程通信 ─────────────────────────
    function errorMessage(err) {
        if (!err)
            return 'unknown error';
        return err.message ? String(err.message) : String(err);
    }
    function invoke(channel, payload) {
        try {
            const bridge = win.electron;
            const ipc = bridge && bridge.ipcRenderer;
            if (ipc && typeof ipc.invoke === 'function') {
                return ipc.invoke(CHANNEL_PREFIX + channel, payload);
            }
        }
        catch (error) {
            void error;
        }
        return Promise.reject(new Error('ipcRenderer.invoke is not available'));
    }
    function applyState(res) {
        if (!res) {
            errorText = '读取失败';
            return false;
        }
        if (res.ok === false) {
            errorText = String(res.error || '操作失败');
            return false;
        }
        gameState = res;
        version++;
        return true;
    }
    function load(target) {
        const seq = ++requestSeq;
        loading = true;
        errorText = '';
        if (!target) {
            loading = false;
            gameState = null;
            errorText = t('noRoute');
            version++;
            if (active)
                render();
            currentLoadPromise = Promise.resolve();
            return currentLoadPromise;
        }
        currentLoadPromise = (async function () {
            let res = null;
            let failure = '';
            try {
                res = await invoke('state', { gameId: target });
            }
            catch (err) {
                failure = t('ipcFailed', { msg: errorMessage(err) });
            }
            if (seq !== requestSeq)
                return;
            loading = false;
            if (failure) {
                errorText = failure;
                version++;
                if (active)
                    render();
                return;
            }
            if (!res || res.ok === false) {
                errorText = res && res.error ? String(res.error) : '读取失败';
                version++;
                if (active)
                    render();
                return;
            }
            gameState = res;
            version++;
            if (active)
                render();
        })();
        return currentLoadPromise;
    }
    function setStatus(kind, text) {
        statusKind = kind;
        statusText = text;
        version++;
        if (active)
            render();
        if (statusTimer)
            win.clearTimeout(statusTimer);
        statusTimer = win.setTimeout(function () {
            statusTimer = 0;
            statusText = '';
            statusKind = '';
            version++;
            if (active)
                render();
        }, 4000);
    }
    async function act(action, data) {
        if (busy)
            return;
        const id = gameState && gameState.gameId ? String(gameState.gameId) : routeGameId();
        if (!id) {
            errorText = t('noRoute');
            version++;
            if (active)
                render();
            return;
        }
        if (action === 'refresh') {
            statusText = '';
            statusKind = '';
            await load(id);
            return;
        }
        busy = true;
        errorText = '';
        try {
            if (action === 'open') {
                const res = await invoke('open', { gameId: id });
                if (res && res.ok) {
                    setStatus('ok', t('statusOpened'));
                }
                else if (res && res.code === 'missing') {
                    setStatus('error', String(res.error || t('missingTitle')));
                    await load(id);
                }
                else {
                    errorText = String((res && res.error) || '打开失败');
                }
            }
            else if (action === 'pick') {
                const res = await invoke('pick', { gameId: id });
                if (res && res.ok !== false) {
                    applyState(res);
                    if (res.canceled) {
                        setStatus('info', t('statusPickCanceled'));
                    }
                    else {
                        setStatus('ok', t('statusBound', { name: res.bound && res.bound.name ? String(res.bound.name) : '' }));
                    }
                }
                else {
                    errorText = String((res && res.error) || '选择失败');
                }
            }
            else if (action === 'bind') {
                const filePath = data && data.path ? String(data.path) : '';
                const res = await invoke('bind', { gameId: id, path: filePath });
                if (res && res.ok !== false) {
                    applyState(res);
                    setStatus('ok', t('statusBound', { name: res.bound && res.bound.name ? String(res.bound.name) : '' }));
                }
                else {
                    errorText = String((res && res.error) || '绑定失败');
                }
            }
            else if (action === 'unbind') {
                const res = await invoke('unbind', { gameId: id });
                if (res && res.ok !== false) {
                    applyState(res);
                    setStatus('ok', t('statusUnbound'));
                }
                else {
                    errorText = String((res && res.error) || '移除失败');
                }
            }
            else if (action === 'reveal') {
                const res = await invoke('reveal', { gameId: id });
                if (res && !res.ok) {
                    setStatus('error', String(res.error || '无法在文件夹中显示'));
                }
            }
        }
        catch (err) {
            errorText = t('ipcFailed', { msg: errorMessage(err) });
        }
        busy = false;
        version++;
        if (active)
            render();
    }
    function onPanelClick(event) {
        const target = event.target && event.target.closest ? event.target.closest('[data-act]') : null;
        if (!target)
            return;
        event.preventDefault();
        event.stopPropagation();
        const action = target.getAttribute('data-act');
        if (!action)
            return;
        let data = null;
        if (action === 'bind')
            data = { path: target.getAttribute('data-path') || '' };
        void act(action, data);
    }
    function onPanelKey(event) {
        if (event.key !== 'Enter' && event.key !== ' ')
            return;
        const target = event.target;
        if (!target || !target.getAttribute)
            return;
        if (target.tagName === 'BUTTON')
            return;
        const action = target.getAttribute('data-act');
        if (!action)
            return;
        event.preventDefault();
        if (typeof target.click === 'function')
            target.click();
    }
    function onTabDoubleClick() {
        const id = routeGameId();
        if (!id)
            return;
        if (!active) {
            deactivateForeignPluginTabs();
            setActive(true);
        }
        const pending = currentLoadPromise || Promise.resolve();
        void pending.then(function () {
            if (gameState && gameState.gameId === id && gameState.bound && gameState.bound.exists) {
                void act('open');
            }
        });
    }
    // ───────────────────────── 面板渲染 ─────────────────────────
    function formatDate(ms) {
        if (!ms)
            return '';
        try {
            return new Date(ms).toLocaleString();
        }
        catch (error) {
            void error;
            return '';
        }
    }
    function extLabel(ext) {
        const clean = String(ext || '').replace(/^\./, '').toUpperCase();
        return clean || 'FILE';
    }
    function relDir(rel) {
        const value = String(rel || '');
        const idx = value.lastIndexOf('/');
        return idx > 0 ? value.slice(0, idx) : '';
    }
    function buildStatus(wrap) {
        if (statusText) {
            const bar = el('div', 'vng-status', statusText);
            bar.setAttribute('data-kind', statusKind || 'info');
            wrap.appendChild(bar);
        }
        if (errorText) {
            const bar = el('div', 'vng-status');
            bar.setAttribute('data-kind', 'error');
            const msg = el('span', '', errorText);
            msg.style.flex = '1 1 auto';
            msg.style.minWidth = '0';
            bar.appendChild(msg);
            if (gameState || route) {
                bar.appendChild(button(t('retry'), 'vng-btn vng-btn-ghost', 'refresh'));
            }
            wrap.appendChild(bar);
        }
    }
    function buildBound(wrap, bound) {
        const exists = !!bound.exists;
        const card = el('div', 'vng-bound' + (exists ? '' : ' is-missing'));
        if (exists) {
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.setAttribute('data-act', 'open');
            card.setAttribute('title', t('clickToOpen'));
        }
        const iconBox = el('div', 'vng-icon');
        iconBox.appendChild(icon(exists ? ICON_BOOK : ICON_WARN, 'vng-icon-svg'));
        card.appendChild(iconBox);
        const info = el('div', 'vng-info');
        info.appendChild(el('div', 'vng-fname', String(bound.name || '')));
        if (exists) {
            const parts = [];
            const shownPath = bound.rel ? String(bound.rel) : String(bound.path || '');
            if (shownPath)
                parts.push(shownPath);
            if (bound.mtimeMs)
                parts.push(t('modified', { date: formatDate(bound.mtimeMs) }));
            info.appendChild(el('div', 'vng-meta', parts.join(' · ')));
            info.appendChild(el('div', 'vng-cta', t('clickToOpen')));
        }
        else {
            info.appendChild(el('div', 'vng-meta', t('missingHint')));
            const pathEl = el('div', 'vng-meta', String(bound.rel || bound.path || ''));
            pathEl.style.wordBreak = 'break-all';
            pathEl.style.opacity = '.9';
            info.appendChild(pathEl);
        }
        card.appendChild(info);
        wrap.appendChild(card);
        const actions = el('div', 'vng-actions');
        if (exists) {
            actions.appendChild(button(t('open'), 'vng-btn vng-btn-primary', 'open'));
            actions.appendChild(button(t('replace'), 'vng-btn', 'pick'));
            actions.appendChild(button(t('reveal'), 'vng-btn', 'reveal'));
            actions.appendChild(button(t('remove'), 'vng-btn vng-btn-danger', 'unbind'));
        }
        else {
            actions.appendChild(button(t('replace'), 'vng-btn vng-btn-primary', 'pick'));
            if (bound.path)
                actions.appendChild(button(t('reveal'), 'vng-btn', 'reveal'));
            actions.appendChild(button(t('remove'), 'vng-btn vng-btn-danger', 'unbind'));
        }
        wrap.appendChild(actions);
        if (exists)
            wrap.appendChild(el('div', 'vng-tip', t('dblHint')));
    }
    function buildEmpty(wrap) {
        const box = el('div', 'vng-empty');
        box.appendChild(icon(ICON_BOOK, 'vng-empty-icon'));
        box.appendChild(el('div', 'vng-empty-title', t('emptyTitle')));
        box.appendChild(el('div', 'vng-empty-hint', t('emptyHint')));
        const actions = el('div', 'vng-empty-actions');
        actions.appendChild(button(t('pick'), 'vng-btn vng-btn-primary', 'pick'));
        actions.appendChild(button(t('refresh'), 'vng-btn', 'refresh'));
        box.appendChild(actions);
        wrap.appendChild(box);
    }
    function buildCandidates(wrap, state) {
        const list = Array.isArray(state.candidates) ? state.candidates : [];
        const section = el('div', 'vng-section');
        const head = el('div', 'vng-section-head');
        head.appendChild(el('div', 'vng-section-title', t('candidatesTitle')));
        if (list.length)
            head.appendChild(el('div', 'vng-count', t('candidateCount', { n: String(list.length) })));
        section.appendChild(head);
        if (!list.length) {
            section.appendChild(el('p', 'vng-dim', t('candidatesEmpty')));
            wrap.appendChild(section);
            return;
        }
        const ul = el('ul', 'vng-list');
        const currentPath = state.bound && state.bound.exists ? String(state.bound.path) : '';
        for (let i = 0; i < list.length; i++) {
            const c = list[i];
            const li = el('li');
            const isCurrent = currentPath && String(c.path) === currentPath;
            const btn = el('button', 'vng-item-btn' + (isCurrent ? ' is-current' : ''));
            btn.setAttribute('type', 'button');
            btn.setAttribute('data-act', 'bind');
            btn.setAttribute('data-path', String(c.path || ''));
            btn.setAttribute('title', String(c.rel || c.path || ''));
            btn.appendChild(el('span', 'vng-ext', extLabel(c.ext)));
            const main = el('span', 'vng-item-main');
            main.appendChild(el('span', 'vng-item-name', String(c.name || '')));
            const dir = relDir(c.rel);
            if (dir)
                main.appendChild(el('span', 'vng-item-rel', dir));
            btn.appendChild(main);
            if (c.keyword)
                btn.appendChild(el('span', 'vng-badge', t('keyword')));
            if (isCurrent)
                btn.appendChild(el('span', 'vng-badge vng-badge-cur', '✓ ' + t('current')));
            li.appendChild(btn);
            ul.appendChild(li);
        }
        section.appendChild(ul);
        wrap.appendChild(section);
    }
    function render() {
        if (!active)
            return;
        const panel = ensurePanel();
        if (!panel)
            return;
        panel.style.display = 'block';
        panel.setAttribute('data-state', 'active');
        panel.setAttribute('data-theme', isDark() ? 'dark' : 'light');
        applyFont(panel);
        rendered = version;
        while (panel.firstChild)
            panel.removeChild(panel.firstChild);
        const wrap = el('div', 'vng-wrap');
        panel.appendChild(wrap);
        const state = gameState;
        const top = el('div', 'vng-top');
        top.appendChild(el('div', 'vng-title', t('title')));
        if (state && state.gameDir) {
            const dirEl = el('div', 'vng-dir', t('dirPrefix') + String(state.gameDir));
            dirEl.setAttribute('title', String(state.gameDir));
            top.appendChild(dirEl);
        }
        else {
            top.appendChild(el('div', 'vng-spacer'));
        }
        top.appendChild(button(t('refresh'), 'vng-btn vng-btn-ghost', 'refresh'));
        wrap.appendChild(top);
        buildStatus(wrap);
        if (loading && !state) {
            wrap.appendChild(el('div', 'vng-loading', t('loading')));
            return;
        }
        if (!state) {
            if (!errorText)
                wrap.appendChild(el('div', 'vng-loading', t('loading')));
            return;
        }
        if (!state.gameDir) {
            const notice = el('div', 'vng-notice');
            notice.appendChild(icon(ICON_WARN, ''));
            notice.appendChild(el('span', '', t('noGameDir')));
            wrap.appendChild(notice);
        }
        else if (!state.gameDirExists) {
            const notice = el('div', 'vng-notice');
            notice.appendChild(icon(ICON_WARN, ''));
            notice.appendChild(el('span', '', t('dirMissing', { dir: String(state.gameDir) })));
            wrap.appendChild(notice);
        }
        if (state.bound)
            buildBound(wrap, state.bound);
        else
            buildEmpty(wrap);
        if (state.gameDirExists)
            buildCandidates(wrap, state);
    }
    // ───────────────────────── 主循环与挂载 ─────────────────────────
    function removeNodes() {
        const tab = doc.getElementById(TAB_ID);
        if (tab && tab.parentElement)
            tab.parentElement.removeChild(tab);
        const panel = doc.getElementById(PANEL_ID);
        if (panel && panel.parentElement)
            panel.parentElement.removeChild(panel);
        livePanel = null;
        rendered = -1;
        restoreNatives();
    }
    function mount() {
        const list = findTablist();
        if (!list)
            return;
        removeStalePanels();
        detectLang(list);
        ensureCss();
        let tab = doc.getElementById(TAB_ID);
        if (!tab || !list.contains(tab)) {
            if (tab && tab.parentElement)
                tab.parentElement.removeChild(tab);
            const created = createTab();
            if (created)
                list.appendChild(created);
        }
        else if (tab.nextElementSibling) {
            // 已存在但不在最后：挪回末尾
            list.appendChild(tab);
        }
        bindOtherTabs(list);
        ensurePanel();
        fitRow(list);
    }
    function tick() {
        const list = findTablist();
        if (!list) {
            if (active || livePanel || doc.getElementById(TAB_ID) || doc.getElementById(PANEL_ID)) {
                active = false;
                route = '';
                gameState = null;
                requestSeq++;
                removeNodes();
            }
            return;
        }
        if (!doc.getElementById(TAB_ID) || !doc.getElementById(PANEL_ID))
            mount();
        fitRow(list);
        if (!active)
            return;
        const panel = ensurePanel();
        if (panel && panel.style.display !== 'block')
            panel.style.display = 'block';
        const nowRoute = routeGameId();
        if (nowRoute !== route) {
            route = nowRoute;
            gameState = null;
            loading = true;
            statusText = '';
            statusKind = '';
            errorText = '';
            version++;
            render();
            void load(route);
            return;
        }
        if (rendered !== version)
            render();
    }
    function schedule() {
        if (scheduled)
            return;
        scheduled = true;
        win.setTimeout(function () {
            scheduled = false;
            try {
                tick();
            }
            catch (error) {
                win.__VNG_ERR__ = String(error);
            }
        }, 16);
    }
    function ours(node) {
        let cur = node;
        while (cur && cur !== doc.body) {
            const element = cur;
            if (element.id === TAB_ID || element.id === PANEL_ID || element.id === STYLE_ID)
                return true;
            cur = element.parentNode;
        }
        return false;
    }
    const observer = new win.MutationObserver(function (records) {
        let foreign = false;
        for (let i = 0; i < records.length; i++) {
            if (!ours(records[i].target)) {
                foreign = true;
                break;
            }
        }
        if (foreign)
            schedule();
    });
    observer.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-state', 'aria-selected', 'class']
    });
    const timer = win.setInterval(schedule, 1500);
    win.__VNG_TEARDOWN__ = function () {
        try {
            observer.disconnect();
        }
        catch (error) {
            void error;
        }
        win.clearInterval(timer);
        if (statusTimer)
            win.clearTimeout(statusTimer);
        statusTimer = 0;
        active = false;
        route = '';
        gameState = null;
        requestSeq++;
        restoreSuppressedNow();
        removeNodes();
        const style = doc.getElementById(STYLE_ID);
        if (style && style.parentElement)
            style.parentElement.removeChild(style);
        delete win.__VNG_HOST__;
        delete win.__VNG_TEARDOWN__;
    };
    mount();
    schedule();
}
/** 可直接交给 webContents.executeJavaScript 的启动表达式 */
exports.BOOTSTRAP_SOURCE = '(' + nativeBootstrap.toString() + ')();';
/** 停用插件时让渲染进程自己拆干净（移除标签页/面板/样式/监听） */
exports.TEARDOWN_SOURCE = '(function(){try{if(typeof window.__VNG_TEARDOWN__==="function")window.__VNG_TEARDOWN__()}catch(e){}})();';
