// ==UserScript==
// @name         OKX 跟单助手 - 独立通知开关 + 独立测试
// @namespace    http://tampermonkey.net/
// @version      1.9.1
// @description  监控新记录，自动切换仓位/记录标签，按账户ID保存最新记录，桌面(UserscriptNotifier)/邮件独立开关，复制仓位品种头像到记录页
// @author       YourName
// @match        https://www.okx.com/zh-hans/copy-trading/account/*
// @icon         https://www.okx.com/favicon.ico
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_log
// @grant        GM_xmlhttpRequest
// @connect      localhost
// @connect      127.0.0.1
// @connect      api.emailjs.com
// @require      https://github.com/maijz128/UserscriptNotifier/raw/refs/heads/main/UserscriptNotifier/userscript-notifier-lib.js
// @license      MIT
// ==/UserScript==

(function() {
    'use strict';

    // ============================================================
    // 配置区
    // ============================================================
    const CONFIG = {
        debug: (() => {
            try { return GM_getValue('okx_helper_debug', false) === true; } catch (e) { return false; }
        })(),

        panelPosition: { top: 80, right: 20 },
        defaultRefreshInterval: 10,
        primaryColor: '#4CAF50',
        showAccountId: true,
        showTime: true,
        showPositionCount: true,
        showLatestRecord: true,
        showInstrumentIcon: true,   // 新增：是否把仓位页品种头像复制到记录页
        saveLatestRecord: true,
        monitorRecords: true,

        defaultDesktopEnabled: true,
        defaultEmailEnabled: false,

        // ----- 桌面通知（UserscriptNotifier）-----
        notification: {
            level: 'info',   // 'info' | 'success' | 'warn' | 'error'
            port: null,      // null 表示使用库的默认端口
        },

        // ----- 刷新行为 -----
        refreshBehavior: {
            // 'legacy'  : 先切仓位 → 停 N 秒 → 切记录（推荐）
            // 'force'   : 直接切记录 → 读完再切回原 Tab
            // 'gentle'  : 不切 Tab，只在记录可见时读
            autoMode: 'legacy',
            manualMode: 'legacy',

            positionHoldSeconds: 2,
            recordWaitMs: 1500,
            switchBackDelayMs: 200,
        },

        // ----- 邮件（EmailJS）-----
        email: {
            userID: 'YOUR_USER_ID',
            serviceID: 'YOUR_SERVICE_ID',
            templateID: 'YOUR_TEMPLATE_ID',
            toEmail: 'your-email@example.com',
            templateParams: {},
            timeoutMs: 15000,
        },

        // ----- 记录样式 -----
        recordStyle: {
            fontSize: 18,
            highlight: {
                backgroundColor: '#fff3cd',
                borderLeft: '4px solid #ffc107',
                fontWeight: 'bold',
                extraFontSize: 2,
                borderRadius: '6px',
                padding: '4px 8px',
                boxShadow: '0 2px 8px rgba(255, 193, 7, 0.3)',
            },
            enableHighlight: true,
        },

        selectors: {
            container: '[class^="recordWrapper-"], [class*=" recordWrapper-"]',
            item:      '[class^="recordItem-"], [class*=" recordItem-"]',
            tabPosition: '[data-e2e-okd-tabs-pane="position"]',
            tabAsset:    '[data-e2e-okd-tabs-pane="asset"]',
            tabRecord:   '[data-e2e-okd-tabs-pane="record"]',
            time:      '[class^="time-"], [class*=" time-"]',
            instInfo:  '[class^="instInfo-"], [class*=" instInfo-"]',
            socialTag: '.social-tag, [class*="social-tag"]',
            // 新增：仓位页品种头像相关
            positionCard: '[class^="positionCard-"], [class*=" positionCard-"]',
            ccyImgBox:    '[class^="ccyImgBox-"], [class*=" ccyImgBox-"]',
            instName:     '[class^="instName-"], [class*=" instName-"]',
            // 新增：记录页「品种名+杠杆」容器
            pairLeverage: '[class^="pairLeverage-"], [class*=" pairLeverage-"]',
        }
    };

    const STORAGE_KEY_INTERVAL        = 'okx_helper_interval';
    const STORAGE_KEY_EMAIL_ENABLED   = 'okx_helper_email_enabled';
    const STORAGE_KEY_DESKTOP_ENABLED = 'okx_helper_desktop_enabled';
    // 按账户ID（URL 中的 user id）保存最新一条记录：okx_helper_latest_record_<accountId>
    const STORAGE_KEY_LATEST_RECORD   = 'okx_helper_latest_record_';

    // ============================================================
    // 通知库封装
    // ============================================================
    const Notifier = {
        _ready: false,

        init() {
            try {
                if (typeof UserscriptNotifier === 'undefined' || !UserscriptNotifier) {
                    console.warn('[OKX助手] UserscriptNotifier 未加载，请检查 @require 或网络');
                    this._ready = false;
                    return;
                }
                if (CONFIG.notification.port != null) {
                    try { UserscriptNotifier.setPort(CONFIG.notification.port); } catch (e) {}
                }
                try {
                    UserscriptNotifier.on('success', ({ payload }) => {
                        if (CONFIG.debug) console.log('[OKX助手] 通知库发送成功:', payload && payload.title);
                    });
                    UserscriptNotifier.on('error', (err) => {
                        console.error('[OKX助手] 通知库发送失败:', err);
                    });
                } catch (e) {}
                this._ready = true;
                if (CONFIG.debug) console.log('[OKX助手] UserscriptNotifier 已就绪');
            } catch (e) {
                console.error('[OKX助手] 初始化 UserscriptNotifier 失败:', e);
                this._ready = false;
            }
        },

        isReady() { return this._ready; },

        send(title, content, level = 'info') {
            if (!this._ready) return Promise.resolve(false);
            const payload = {
                title: title || 'OKX 跟单助手',
                content: content || '',
                level: level,
                url: window.location.href,
            };
            try {
                const res = UserscriptNotifier.send(payload);
                if (res && typeof res.then === 'function') {
                    return res.then(result => result !== false).catch(err => {
                        console.error('[OKX助手] 通知库 send 出错:', err);
                        return false;
                    });
                }
                return Promise.resolve(res !== false);
            } catch (e) {
                console.error('[OKX助手] 通知库 send 抛异常:', e);
                return Promise.resolve(false);
            }
        }
    };

    // ============================================================
    // 工具函数
    // ============================================================
    const Utils = {
        log(...args)   { if (CONFIG.debug) console.log('[OKX助手]', ...args); },
        warn(...args)  { if (CONFIG.debug) console.warn('[OKX助手]', ...args); },
        error(...args) { console.error('[OKX助手]', ...args); },

        getAccountIdFromUrl() {
            const m = window.location.pathname.match(/\/account\/([^/?]+)/);
            return m ? m[1] : null;
        },
        formatTime(date) {
            return date.toLocaleString('zh-CN', {
                hour12: false,
                year: 'numeric', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });
        },
        sleep(ms) { return new Promise(r => setTimeout(r, ms)); },
        truncate(str, len = 30) { return str.length > len ? str.slice(0, len) + '…' : str; },
        escapeHtml(value) {
            return String(value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        },
        debounce(fn, wait) {
            let t;
            return function(...a) {
                clearTimeout(t);
                t = setTimeout(() => fn.apply(this, a), wait);
            };
        },

        getStoredInterval() {
            try {
                const v = GM_getValue(STORAGE_KEY_INTERVAL, null);
                if (v !== null && !isNaN(v) && v >= 0) return parseInt(v, 10);
            } catch (e) {}
            return CONFIG.defaultRefreshInterval;
        },
        setStoredInterval(s) { try { GM_setValue(STORAGE_KEY_INTERVAL, s); } catch (e) {} },

        getStoredEmailEnabled() {
            try {
                const v = GM_getValue(STORAGE_KEY_EMAIL_ENABLED, null);
                if (v !== null) return v === true || v === 'true';
            } catch (e) {}
            return CONFIG.defaultEmailEnabled;
        },
        setStoredEmailEnabled(e) { try { GM_setValue(STORAGE_KEY_EMAIL_ENABLED, e); } catch (e) {} },

        getStoredDesktopEnabled() {
            try {
                const v = GM_getValue(STORAGE_KEY_DESKTOP_ENABLED, null);
                if (v !== null) return v === true || v === 'true';
            } catch (e) {}
            return CONFIG.defaultDesktopEnabled;
        },
        setStoredDesktopEnabled(e) { try { GM_setValue(STORAGE_KEY_DESKTOP_ENABLED, e); } catch (e) {} },

        // ----- 按账户ID保存的最新记录 -----
        getSavedLatestRecord(accountId) {
            if (!accountId) return null;
            try {
                const raw = GM_getValue(STORAGE_KEY_LATEST_RECORD + accountId, null);
                if (!raw) return null;
                const obj = (typeof raw === 'string') ? JSON.parse(raw) : raw;
                if (!obj || typeof obj !== 'object' || !obj.text) return null;
                return {
                    text: String(obj.text),
                    recordTime: obj.recordTime || '',
                    savedAt: typeof obj.savedAt === 'number' ? obj.savedAt : 0,
                };
            } catch (e) {
                Utils.warn('读取已保存记录失败:', e);
                return null;
            }
        },
        setSavedLatestRecord(accountId, rec) {
            if (!accountId || !rec || !rec.text) return false;
            try {
                GM_setValue(STORAGE_KEY_LATEST_RECORD + accountId, JSON.stringify({
                    text: rec.text,
                    recordTime: rec.recordTime || '',
                    savedAt: rec.savedAt || Date.now(),
                }));
                return true;
            } catch (e) {
                Utils.warn('保存最新记录失败:', e);
                return false;
            }
        },
        clearSavedLatestRecord(accountId) {
            if (!accountId) return false;
            try { GM_setValue(STORAGE_KEY_LATEST_RECORD + accountId, ''); return true; }
            catch (e) { return false; }
        },

        sendEmail(subject, body, config) {
            if (config.userID === 'YOUR_USER_ID' ||
                config.serviceID === 'YOUR_SERVICE_ID' ||
                config.templateID === 'YOUR_TEMPLATE_ID') {
                return Promise.reject(new Error('邮件配置不完整'));
            }
            const payload = {
                service_id: config.serviceID,
                template_id: config.templateID,
                user_id: config.userID,
                template_params: {
                    to_email: config.toEmail,
                    subject, message: body,
                    from_name: 'OKX跟单助手',
                    ...config.templateParams
                }
            };
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: 'https://api.emailjs.com/api/v1.0/email/send',
                    headers: { 'Content-Type': 'application/json' },
                    data: JSON.stringify(payload),
                    timeout: config.timeoutMs || 15000,
                    onload: (resp) => {
                        if (resp.status === 200) { Utils.log('邮件发送成功'); resolve('ok'); }
                        else { Utils.error('邮件发送失败:', resp.status, resp.responseText);
                               reject(new Error('邮件发送失败: ' + resp.status)); }
                    },
                    onerror: (err) => { Utils.error('邮件请求错误:', err); reject(err); },
                    ontimeout: () => { Utils.error('邮件请求超时'); reject(new Error('邮件请求超时')); },
                });
            });
        }
    };

    // ============================================================
    // 样式
    // ============================================================
    const styleRecord = `
        .okx-helper-record-item { font-size: ${CONFIG.recordStyle.fontSize}px !important; transition: all 0.2s ease; }
        .okx-helper-inst-icon {
            width: 20px !important;
            height: 20px !important;
            border-radius: 50% !important;
            margin-right: 6px !important;
            vertical-align: middle !important;
            flex-shrink: 0 !important;
            object-fit: cover !important;
            display: inline-block !important;
        }
        .okx-helper-recent-record {
            background-color: ${CONFIG.recordStyle.highlight.backgroundColor} !important;
            border-left: ${CONFIG.recordStyle.highlight.borderLeft} !important;
            font-weight: ${CONFIG.recordStyle.highlight.fontWeight} !important;
            font-size: ${CONFIG.recordStyle.fontSize + CONFIG.recordStyle.highlight.extraFontSize}px !important;
            border-radius: ${CONFIG.recordStyle.highlight.borderRadius} !important;
            padding: ${CONFIG.recordStyle.highlight.padding} !important;
            box-shadow: ${CONFIG.recordStyle.highlight.boxShadow} !important;
        }
        .okx-helper-recent-record * { font-size: inherit !important; }
    `;

    const STYLES = `
        .okx-helper-panel {
            position: fixed; z-index: 999999;
            background: rgba(20, 22, 30, 0.92);
            backdrop-filter: blur(12px);
            border: 1px solid rgba(255,255,255,0.08);
            border-radius: 16px;
            padding: 18px 20px 16px 20px;
            min-width: 250px; max-width: 310px;
            box-shadow: 0 12px 48px rgba(0,0,0,0.6);
            color: #e8e8e8;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
            font-size: 13px; line-height: 1.6;
            user-select: none;
            transition: opacity 0.25s ease, transform 0.25s ease;
            cursor: move;
        }
        .okx-helper-panel:hover { border-color: rgba(255,255,255,0.15); }
        .okx-helper-panel .panel-header {
            display: flex; align-items: center; justify-content: space-between;
            margin-bottom: 10px; padding-bottom: 8px;
            border-bottom: 1px solid rgba(255,255,255,0.06);
            cursor: move;
        }
        .okx-helper-panel .panel-title { font-weight: 600; font-size: 14px; color: #fff; display: flex; align-items: center; gap: 6px; }
        .okx-helper-panel .panel-title .badge { background: ${CONFIG.primaryColor}; color: #fff; font-size: 10px; font-weight: 700; padding: 0 8px; border-radius: 10px; line-height: 18px; }
        .okx-helper-panel .panel-close { cursor: pointer; opacity: 0.5; font-size: 16px; background: none; border: none; color: #aaa; }
        .okx-helper-panel .panel-close:hover { opacity: 1; color: #fff; }
        .okx-helper-panel .panel-body { cursor: default; }
        .okx-helper-panel .info-row {
            display: flex; justify-content: space-between;
            padding: 3px 0; font-size: 12px;
            border-bottom: 1px solid rgba(255,255,255,0.04);
            align-items: center;
        }
        .okx-helper-panel .info-row:last-child { border-bottom: none; }
        .okx-helper-panel .latest-record-row {
            display: block;
            padding: 6px 0 6px 0;
            border-bottom: 1px solid rgba(255,255,255,0.04);
        }
        .okx-helper-panel .latest-record-label {
            color: rgba(255,255,255,0.5);
            font-size: 12px;
            display: block;
            margin-bottom: 4px;
        }
        .okx-helper-panel .latest-record-value {
            color: #fff;
            font-weight: 500;
            font-size: 12px;
            line-height: 1.5;
            word-break: break-word;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            -webkit-box-orient: vertical;
            overflow: hidden;
            user-select: text;
        }
        .okx-helper-panel .latest-record-value.empty { color: rgba(255,255,255,0.35); font-weight: 400; }
        .okx-helper-panel .latest-record-value.cached { color: rgba(255,255,255,0.72); font-weight: 400; }
        .okx-helper-panel .latest-record-value.flash { animation: latest-record-flash 1.6s ease; }
        .okx-helper-panel .latest-record-meta {
            display: block;
            margin-top: 3px;
            font-size: 10px;
            line-height: 1.4;
            color: rgba(255,255,255,0.4);
            user-select: text;
        }
        @keyframes latest-record-flash {
            0%   { background-color: rgba(255, 193, 7, 0.45); }
            100% { background-color: transparent; }
        }
        .okx-helper-panel .info-label { color: rgba(255,255,255,0.5); }
        .okx-helper-panel .info-value { color: #fff; font-weight: 500; text-align: right; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .okx-helper-panel .info-value.highlight { color: ${CONFIG.primaryColor}; }
        .okx-helper-panel .panel-actions {
            display: flex; gap: 6px;
            margin-top: 10px; padding-top: 10px;
            border-top: 1px solid rgba(255,255,255,0.06);
            flex-wrap: wrap;
        }
        .okx-helper-panel .btn {
            flex: 1; min-width: 44px; padding: 4px 8px;
            border: none; border-radius: 8px;
            font-size: 11px; font-weight: 500;
            cursor: pointer; transition: all 0.2s;
            background: rgba(255,255,255,0.07); color: #ccc;
            text-align: center; white-space: nowrap;
        }
        .okx-helper-panel .btn:hover { background: rgba(255,255,255,0.15); color: #fff; transform: translateY(-1px); }
        .okx-helper-panel .btn.primary { background: ${CONFIG.primaryColor}; color: #fff; }
        .okx-helper-panel .btn.primary:hover { background: ${CONFIG.primaryColor}dd; box-shadow: 0 4px 16px rgba(76,175,80,0.3); }
        .okx-helper-panel .btn.tab-btn { background: rgba(33, 150, 243, 0.2); color: #90caf9; }
        .okx-helper-panel .btn.tab-btn:hover { background: rgba(33, 150, 243, 0.35); color: #fff; }
        .okx-helper-panel .btn.tab-btn.active { background: rgba(33, 150, 243, 0.5); color: #fff; }
        .okx-helper-panel .btn.test-btn { background: rgba(255, 152, 0, 0.2); color: #ffb74d; }
        .okx-helper-panel .btn.test-btn:hover { background: rgba(255, 152, 0, 0.35); color: #fff; }
        .okx-helper-panel .btn.email-btn { background: rgba(76, 175, 80, 0.2); color: #81c784; }
        .okx-helper-panel .btn.email-btn:hover { background: rgba(76, 175, 80, 0.35); color: #fff; }
        .okx-helper-panel .btn.email-btn.off,
        .okx-helper-panel .btn.desktop-btn.off { background: rgba(244, 67, 54, 0.2); color: #ef9a9a; }
        .okx-helper-panel .btn.email-btn.off:hover,
        .okx-helper-panel .btn.desktop-btn.off:hover { background: rgba(244, 67, 54, 0.35); color: #fff; }
        .okx-helper-panel .btn.desktop-btn { background: rgba(33, 150, 243, 0.2); color: #90caf9; }
        .okx-helper-panel .btn.desktop-btn:hover { background: rgba(33, 150, 243, 0.35); color: #fff; }
        .okx-helper-panel .status-dot {
            display: inline-block; width: 8px; height: 8px;
            border-radius: 50%; background: ${CONFIG.primaryColor};
            margin-right: 6px;
            animation: pulse-dot 1.8s ease-in-out infinite;
        }
        .okx-helper-panel .status-dot.inactive { background: #666; animation: none; }
        @keyframes pulse-dot { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(0.8); } }
        .okx-helper-panel.dragging { opacity: 0.85; transition: none !important; cursor: grabbing !important; }
        .okx-helper-panel .interval-input {
            width: 50px;
            background: rgba(255,255,255,0.08);
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 6px;
            color: #fff;
            padding: 2px 6px;
            font-size: 12px;
            text-align: center;
        }
        .okx-helper-panel .interval-input:focus { outline: none; border-color: ${CONFIG.primaryColor}; }
        .okx-helper-panel .interval-apply-btn {
            padding: 2px 10px; font-size: 11px;
            background: ${CONFIG.primaryColor}; color: #fff;
            border: none; border-radius: 6px;
            cursor: pointer; transition: 0.2s;
        }
        .okx-helper-panel .interval-apply-btn:hover { background: ${CONFIG.primaryColor}dd; }
        @media (max-width: 640px) {
            .okx-helper-panel { right: 10px !important; top: 70px !important; min-width: 190px; max-width: 250px; padding: 14px 16px 12px; font-size: 12px; }
            .okx-helper-panel .btn { font-size: 10px; padding: 3px 6px; }
            .okx-helper-panel .interval-input { width: 40px; }
        }
        .okx-helper-toast {
            position: fixed; bottom: 30px; left: 50%;
            transform: translateX(-50%);
            z-index: 9999999;
            background: rgba(0,0,0,0.85); backdrop-filter: blur(8px);
            color: #fff; padding: 10px 24px; border-radius: 12px;
            font-size: 14px; font-family: sans-serif;
            box-shadow: 0 8px 32px rgba(0,0,0,0.5);
            border: 1px solid rgba(255,255,255,0.1);
            opacity: 0; transform: translateX(-50%) translateY(20px);
            transition: opacity 0.3s, transform 0.3s;
            pointer-events: none;
            max-width: 90%;
            white-space: pre-line;
            text-align: center;
        }
        .okx-helper-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
        ${styleRecord}
    `;

    // ============================================================
    // 主类
    // ============================================================
    class OKXHelper {
        constructor() {
            this.panel = null;
            this.accountId = Utils.getAccountIdFromUrl();
            this.tabInfo = { position: 0, asset: 0, record: 0 };
            this.isActive = true;
            this.lastRecords = null;
            this.isRefreshing = false;
            this._prevAccountId = null;   // 账户切换时用于避免串号保存
            this._domSnapshotAtSwitch = '';

            this.autoRefreshTimer = null;
            this.recordObserver   = null;
            this.bodyObserver     = null;
            this.urlObserver      = null;
            this.timeTimer        = null;
            this.recordRetryTimer = null;
            this._dragCleanup     = null;
            this._historyRestore  = null;

            // 品种图标缓存：{ 品种代码: 头像URL }
            this._instIconCache = {};
            this._lastIconExtractAt = 0;

            this.interval = Utils.getStoredInterval();
            this.emailEnabled = Utils.getStoredEmailEnabled();
            this.desktopEnabled = Utils.getStoredDesktopEnabled();

            Utils.log('刷新间隔:', this.interval, '秒 | 邮件:', this.emailEnabled, '| 桌面:', this.desktopEnabled);
            Utils.log('账户ID:', this.accountId);

            GM_addStyle(STYLES);

            Notifier.init();

            this.init();
        }

        async init() {
            await this.waitForPageReady();
            this.createPanel();
            this.setupAutoRefresh();
            this.setupUrlChangeListener();
            this.extractTabInfo();

            if (CONFIG.monitorRecords) {
                this.lastRecords = this.extractRecordSummaries();
                Utils.log('初始记录数:', this.lastRecords.length);
                this.setupRecordObserver();
            }
            this.applyRecordStyles();

            this._hotkeyHandler = (e) => {
                if (e.altKey && (e.key === 'h' || e.key === 'H')) {
                    e.preventDefault();
                    this.togglePanel();
                }
            };
            window.addEventListener('keydown', this._hotkeyHandler);

            this._visHandler = () => {
                document.hidden ? this.pauseAutoRefresh() : this.resumeAutoRefresh();
            };
            document.addEventListener('visibilitychange', this._visHandler);

            Utils.log('面板已启动');
        }

        waitForPageReady() {
            return new Promise((resolve) => {
                if (document.readyState === 'complete') return resolve();
                const h = () => {
                    if (document.readyState === 'complete') {
                        document.removeEventListener('readystatechange', h);
                        resolve();
                    }
                };
                document.addEventListener('readystatechange', h);
                setTimeout(() => { document.removeEventListener('readystatechange', h); resolve(); }, 8000);
            });
        }

        // ---------- 面板 ----------
        createPanel() {
            if (this.panel) return;
            const panel = document.createElement('div');
            panel.className = 'okx-helper-panel';
            panel.style.top  = CONFIG.panelPosition.top + 'px';
            panel.style.right = CONFIG.panelPosition.right + 'px';

            const accountDisplay = this.accountId
                ? this.accountId.slice(0, 8) + '...' + this.accountId.slice(-4)
                : '未识别';
            const safeAccountDisplay = Utils.escapeHtml(accountDisplay);
            const safeInterval = Utils.escapeHtml(this.interval);

            const emailBtnText = this.emailEnabled ? '📧 邮件: 开' : '📧 邮件: 关';
            const emailBtnClass = this.emailEnabled ? 'email-btn' : 'email-btn off';
            const desktopBtnText = this.desktopEnabled ? '🔔 桌面: 开' : '🔔 桌面: 关';
            const desktopBtnClass = this.desktopEnabled ? 'desktop-btn' : 'desktop-btn off';

            panel.innerHTML = `
                <div class="panel-header">
                    <div class="panel-title">
                        <span class="status-dot" id="helper-status-dot"></span>
                        跟单助手 <span class="badge">v1.9.1</span>
                    </div>
                    <button class="panel-close" id="helper-panel-close" title="Alt+H 显隐">✕</button>
                </div>
                <div class="panel-body">
                    ${CONFIG.showAccountId ? `
                    <div class="info-row">
                        <span class="info-label">📋 账户</span>
                            <span class="info-value highlight" id="helper-account-display">${safeAccountDisplay}</span>
                    </div>` : ''}
                    ${CONFIG.showTime ? `
                    <div class="info-row">
                        <span class="info-label">🕐 时间</span>
                        <span class="info-value" id="helper-time-display">${Utils.formatTime(new Date())}</span>
                    </div>` : ''}
                    ${CONFIG.showPositionCount ? `
                    <div class="info-row">
                        <span class="info-label">📊 仓位数量</span>
                        <span class="info-value highlight" id="helper-position-count">--</span>
                    </div>` : ''}
                    <div class="info-row">
                        <span class="info-label">📌 状态</span>
                        <span class="info-value" id="helper-status-text">● 运行中</span>
                    </div>
                    ${CONFIG.monitorRecords ? `
                    <div class="info-row">
                        <span class="info-label">🔔 监控记录</span>
                        <span class="info-value" id="helper-record-status">已开启</span>
                    </div>` : ''}
                    ${CONFIG.showLatestRecord ? `
                    <div class="latest-record-row">
                        <span class="latest-record-label">🆕 最新记录</span>
                        <span class="latest-record-value empty" id="helper-latest-record">读取中...</span>
                        <span class="latest-record-meta" id="helper-latest-record-meta"></span>
                    </div>` : ''}
                    <div class="info-row">
                        <span class="info-label">⏱ 刷新间隔</span>
                        <span class="info-value" style="display: flex; gap: 4px; align-items: center; max-width: none;">
                            <input type="number" id="helper-interval-input" class="interval-input" value="${safeInterval}" min="0" step="1">
                            <span style="color: rgba(255,255,255,0.5); font-size: 11px;">秒</span>
                            <button id="helper-interval-apply" class="interval-apply-btn">应用</button>
                        </span>
                    </div>
                    <div class="panel-actions" id="helper-tab-actions">
                        <button class="btn tab-btn" data-tab="position">📈 仓位</button>
                        <button class="btn tab-btn" data-tab="asset">💰 资产</button>
                        <button class="btn tab-btn" data-tab="record">📋 记录</button>
                    </div>
                    <div class="panel-actions">
                        <button class="btn primary" id="helper-btn-refresh">⟳ 刷新</button>
                        <button class="btn" id="helper-btn-top">↑ 置顶</button>
                        <button class="btn" id="helper-btn-stats">📊 统计</button>
                    </div>
                    <div class="panel-actions">
                        <button class="btn test-btn" id="helper-btn-test-desktop">🔔 测试桌面</button>
                        <button class="btn test-btn" id="helper-btn-test-email">📧 测试邮件</button>
                        <button class="btn test-btn" id="helper-btn-test-record">📢 测试新记录</button>
                    </div>
                    <div class="panel-actions">
                        <button class="btn ${desktopBtnClass}" id="helper-btn-desktop">${desktopBtnText}</button>
                        <button class="btn ${emailBtnClass}" id="helper-btn-email">${emailBtnText}</button>
                    </div>
                </div>
            `;

            document.body.appendChild(panel);
            this.panel = panel;

            document.getElementById('helper-panel-close')?.addEventListener('click', () => this.hidePanel());
            document.getElementById('helper-btn-refresh')?.addEventListener('click', () => this.refreshData({ manual: true }));
            document.getElementById('helper-btn-top')?.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                this.showToast('已滚动到顶部');
            });
            document.getElementById('helper-btn-stats')?.addEventListener('click', () => this.showStats());
            document.getElementById('helper-btn-test-desktop')?.addEventListener('click', () => this.testDesktopNotification());
            document.getElementById('helper-btn-test-email')?.addEventListener('click', () => this.testEmailNotification());
            document.getElementById('helper-btn-test-record')?.addEventListener('click', () => this.testNewRecordNotification());
            document.getElementById('helper-btn-email')?.addEventListener('click', () => this.toggleEmail());
            document.getElementById('helper-btn-desktop')?.addEventListener('click', () => this.toggleDesktop());

            document.querySelectorAll('#helper-tab-actions .tab-btn').forEach(btn => {
                btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
            });

            const applyBtn = document.getElementById('helper-interval-apply');
            const inputEl  = document.getElementById('helper-interval-input');
            if (applyBtn && inputEl) {
                applyBtn.addEventListener('click', () => {
                    let v = parseInt(inputEl.value, 10);
                    if (isNaN(v) || v < 0) v = 0;
                    this.updateInterval(v);
                });
                inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyBtn.click(); });
            }

            this.setupDrag(panel);

            if (CONFIG.showTime) {
                this.timeTimer = setInterval(() => this.updateTime(), 1000);
            }

            try {
                const r = GM_getValue('panelRight');
                const t = GM_getValue('panelTop');
                if (r) panel.style.right = r;
                if (t) panel.style.top   = t;
            } catch (e) {}

            this.updateStatus('运行中', true);
            this.showToast('✅ 辅助面板已加载 (Alt+H 显隐)');
        }

        setupDrag(panel) {
            const header = panel.querySelector('.panel-header');
            if (!header) return;
            let dragging = false, sx, sy, sr, st;

            const onStart = (e) => {
                const ev = e.touches ? e.touches[0] : e;
                dragging = true;
                const rect = panel.getBoundingClientRect();
                sx = ev.clientX; sy = ev.clientY;
                sr = window.innerWidth - rect.right;
                st = rect.top;
                panel.classList.add('dragging');
                e.preventDefault();
            };
            const onMove = (e) => {
                if (!dragging) return;
                const ev = e.touches ? e.touches[0] : e;
                const dx = ev.clientX - sx, dy = ev.clientY - sy;
                const nr = Math.max(10, Math.min(window.innerWidth - 10, sr - dx));
                const nt = Math.max(10, Math.min(window.innerHeight - 100, st + dy));
                panel.style.right = nr + 'px';
                panel.style.top   = nt + 'px';
                e.preventDefault();
            };
            const onEnd = () => {
                if (!dragging) return;
                dragging = false;
                panel.classList.remove('dragging');
                try {
                    GM_setValue('panelRight', panel.style.right);
                    GM_setValue('panelTop', panel.style.top);
                } catch (e) {}
            };
            header.addEventListener('mousedown', onStart);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onEnd);
            header.addEventListener('touchstart', onStart, { passive: false });
            document.addEventListener('touchmove', onMove, { passive: false });
            document.addEventListener('touchend', onEnd);

            this._dragCleanup = () => {
                header.removeEventListener('mousedown', onStart);
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onEnd);
                header.removeEventListener('touchstart', onStart);
                document.removeEventListener('touchmove', onMove);
                document.removeEventListener('touchend', onEnd);
            };
        }

        updateTime() {
            const el = document.getElementById('helper-time-display');
            if (el) el.textContent = Utils.formatTime(new Date());
        }

        updateStatus(text, active = true) {
            this.isActive = active;
            const el  = document.getElementById('helper-status-text');
            const dot = document.getElementById('helper-status-dot');
            if (el) {
                el.textContent = (active ? '● ' : '○ ') + text;
                el.style.color = active ? '#8bc34a' : '#888';
            }
            if (dot) dot.className = 'status-dot' + (active ? '' : ' inactive');
        }

        // ---------- 数据提取 ----------
        extractTabInfo() {
            try {
                const tabs = document.querySelectorAll('[data-e2e-okd-tabs-pane]');
                let count = 0;
                tabs.forEach(tab => {
                    const m = tab.textContent.trim().match(/仓位\s*\((\d+)\)/);
                    if (m) count = parseInt(m[1], 10);
                });
                const el = document.getElementById('helper-position-count');
                if (el) el.textContent = count > 0 ? count : '0';
                this.tabInfo.position = count;
                return count;
            } catch (e) {
                Utils.error('提取仓位失败:', e);
                return 0;
            }
        }

        getItemKey(item) {
            const attrs = Array.from(item.attributes || [])
                .filter(a => a.name.startsWith('data-') && a.name !== 'data-index')
                .map(a => `${a.name}=${a.value}`)
                .sort()
                .join('|');
            if (attrs) return 'A:' + attrs;

            const time = item.querySelector(CONFIG.selectors.time)?.textContent.trim() || '';
            const tag  = item.querySelector(CONFIG.selectors.socialTag)?.textContent.trim() || '';
            const info = item.querySelector(CONFIG.selectors.instInfo)?.textContent.trim() || '';
            if (time || tag || info) {
                return `T:${time}::${tag}::${info.replace(/\s+/g, ' ')}`;
            }
            return 'X:' + item.textContent.replace(/\s+/g, ' ').trim().slice(0, 300);
        }

        extractRecordSummaries() {
            const items = document.querySelectorAll(CONFIG.selectors.item);
            const arr = [];
            items.forEach(item => arr.push(this.getItemKey(item)));
            Utils.log(`提取到 ${arr.length} 条记录`);
            return arr;
        }

        describeItem(item) {
            const time = item.querySelector(CONFIG.selectors.time)?.textContent.trim() || '';
            const tag  = item.querySelector(CONFIG.selectors.socialTag)?.textContent.trim() || '';
            const info = item.querySelector(CONFIG.selectors.instInfo)?.textContent.trim() || '';
            return [time, tag, info.replace(/\s+/g, ' ')].filter(Boolean).join(' | ');
        }

        applyRecordStyles() {
            const container = document.querySelector(CONFIG.selectors.container);
            const items = container ? container.querySelectorAll(CONFIG.selectors.item) : [];

            if (items.length) {
                items.forEach(el => el.classList.remove('okx-helper-record-item', 'okx-helper-recent-record'));
                items.forEach(el => el.classList.add('okx-helper-record-item'));
                if (CONFIG.recordStyle.enableHighlight) items[0].classList.add('okx-helper-recent-record');
            }

            // 新增：先尝试从当前 DOM 刷新图标缓存，再应用到记录页
            this.extractInstrumentIcons();
            this.applyRecordIcons();

            this.updateLatestRecord();
        }

        // ---------- 品种头像复制（仓位 → 记录） ----------
        /**
         * 从文本中提取品种代码，例如：
         *   "SNDKUSDT 永续"      -> "SNDKUSDT"
         *   "SNDKUSDT 20x"       -> "SNDKUSDT"
         *   "SNDK-USDT-SWAP"     -> "SNDKUSDT"
         *   "BTCUSDT永续"        -> "BTCUSDT"
         */
        _extractInstCode(text) {
            if (!text) return '';
            const upper = String(text).toUpperCase();
            // 优先：连续字母数字 + 计价币（lazy，避免吃掉后面的杠杆数字）
            let m = upper.match(/([A-Z0-9]{2,}?(?:USDT|USDC|USD))/);
            if (m) return m[1];
            // 其次：XXX-USDT / XXX/USDT
            m = upper.match(/([A-Z0-9]{2,})[-\/](USDT|USDC|USD)/);
            if (m) return m[1] + m[2];
            // 兜底：第一个连续字母数字串
            m = upper.match(/[A-Z0-9]{2,}/);
            return m ? m[0] : '';
        }

        /**
         * 从「仓位」页面收集 { 品种代码: 头像URL }，合并进缓存。
         * 带 200ms 节流，避免 MutationObserver 高频调用时反复遍历。
         */
        extractInstrumentIcons() {
            if (!this._instIconCache) this._instIconCache = {};
            const now = Date.now();
            if (this._lastIconExtractAt && now - this._lastIconExtractAt < 200) {
                return this._instIconCache;
            }
            this._lastIconExtractAt = now;

            const cards = document.querySelectorAll(CONFIG.selectors.positionCard);
            cards.forEach(card => {
                const nameEl = card.querySelector(CONFIG.selectors.instName);
                const boxEl  = card.querySelector(CONFIG.selectors.ccyImgBox);
                const imgEl  = boxEl ? boxEl.querySelector('img') : null;
                if (!nameEl || !imgEl) return;

                const code = this._extractInstCode(nameEl.textContent);
                const src  = imgEl.currentSrc || imgEl.src;
                if (code && src) this._instIconCache[code] = src;
            });

            if (CONFIG.debug && cards.length) {
                Utils.log('品种图标缓存更新，共', Object.keys(this._instIconCache).length, '个');
            }
            return this._instIconCache;
        }

        /**
         * 把缓存中的品种头像插入到记录页每个 pairLeverage- 元素的前面。
         * 以「前一个兄弟节点」作为定位方式，重复调用会自动更新/去重。
         */
        applyRecordIcons() {
            if (!CONFIG.showInstrumentIcon) return;
            if (!this._instIconCache) this._instIconCache = {};
            if (!Object.keys(this._instIconCache).length) return;

            const pairs = document.querySelectorAll(CONFIG.selectors.pairLeverage);
            if (!pairs.length) return;

            pairs.forEach(pair => {
                const code = this._extractInstCode(pair.textContent || '');
                const src  = code ? this._instIconCache[code] : null;

                // 已插入的图标必定是 pairLeverage 的前一个元素兄弟
                let icon = pair.previousElementSibling;
                if (!(icon && icon.classList && icon.classList.contains('okx-helper-inst-icon'))) {
                    icon = null;
                }

                if (src) {
                    if (icon) {
                        if (icon.getAttribute('src') !== src) icon.setAttribute('src', src);
                        if (icon.dataset.code !== code)     icon.dataset.code = code;
                        icon.alt = code;
                    } else if (pair.parentNode) {
                        const img = document.createElement('img');
                        img.className = 'okx-helper-inst-icon';
                        img.src = src;
                        img.alt = code;
                        img.dataset.code = code;
                        img.loading = 'lazy';
                        img.addEventListener('error', () => { img.style.display = 'none'; });
                        pair.parentNode.insertBefore(img, pair);
                    }
                } else if (icon && code) {
                    // 当前文本能提取品种代码，但缓存里没有对应头像：移除旧图标避免显示错误品种
                    icon.remove();
                }
            });
        }

        // ---------- 最新记录（按账户ID保存到本地） ----------
        getLatestRecordText() {
            const container = document.querySelector(CONFIG.selectors.container);
            if (!container) return '';
            const item = container.querySelector(CONFIG.selectors.item);
            if (!item) return '';
            return this.describeItem(item);
        }

        getLatestRecordTime() {
            const container = document.querySelector(CONFIG.selectors.container);
            const item = container ? container.querySelector(CONFIG.selectors.item) : null;
            if (!item) return '';
            return item.querySelector(CONFIG.selectors.time)?.textContent.trim() || '';
        }

        _renderLatestRecordMeta(rec, cached = false) {
            const metaEl = document.getElementById('helper-latest-record-meta');
            if (!metaEl) return;
            if (!CONFIG.saveLatestRecord || !rec || !rec.savedAt) { metaEl.textContent = ''; return; }
            const savedText = Utils.formatTime(new Date(rec.savedAt));
            metaEl.textContent = cached
                ? `💾 本地保存于 ${savedText}（当前未读到记录）`
                : `💾 保存于 ${savedText}`;
        }

        // 页面读不到记录时，回显该账户本地保存的记录
        _renderSavedLatestRecord() {
            const el = document.getElementById('helper-latest-record');
            if (!el) return;
            const rec = Utils.getSavedLatestRecord(this.accountId);
            if (rec) {
                if (el.textContent !== rec.text) el.textContent = rec.text;
                el.title = rec.text;
                el.classList.remove('empty', 'flash');
                el.classList.add('cached');
                this._renderLatestRecordMeta(rec, true);
                Utils.log(`账户 ${this.accountId} 回显本地记录:`, Utils.truncate(rec.text, 60));
            } else {
                el.textContent = '暂无记录';
                el.removeAttribute('title');
                el.classList.add('empty');
                el.classList.remove('cached', 'flash');
                this._renderLatestRecordMeta(null);
            }
        }

        updateLatestRecord(flash = false) {
            if (!CONFIG.showLatestRecord) return;
            const el = document.getElementById('helper-latest-record');
            if (!el) return;

            const text = this.getLatestRecordText();
            if (!text) { this._renderSavedLatestRecord(); return; }

            // 账户刚切换：DOM 可能仍是上一个账户的记录，避免串号保存
            if (this._prevAccountId && this._prevAccountId !== this.accountId) {
                const isSameAsPrevSaved = (() => {
                    const prevRec = Utils.getSavedLatestRecord(this._prevAccountId);
                    return !!(prevRec && prevRec.text === text);
                })();
                if (text === this._domSnapshotAtSwitch || isSameAsPrevSaved) {
                    Utils.log('DOM 仍为上一账户记录，暂用本地缓存显示');
                    this._renderSavedLatestRecord();
                    return;
                }
                this._prevAccountId = null;
                this._domSnapshotAtSwitch = '';
            }

            let rec = Utils.getSavedLatestRecord(this.accountId);
            if (!rec || rec.text !== text) {
                rec = { text, recordTime: this.getLatestRecordTime(), savedAt: Date.now() };
                if (CONFIG.saveLatestRecord) {
                    Utils.setSavedLatestRecord(this.accountId, rec);
                    Utils.log(`账户 ${this.accountId} 已保存最新记录:`, Utils.truncate(text, 60));
                }
            }

            if (el.textContent !== text) el.textContent = text;
            el.title = text;
            el.classList.remove('empty', 'cached');
            this._renderLatestRecordMeta(rec, false);

            if (flash) {
                el.classList.remove('flash');
                void el.offsetWidth; // 重置动画
                el.classList.add('flash');
                setTimeout(() => el.classList.remove('flash'), 1700);
            }
        }

        clearSavedLatestRecord() {
            const ok = Utils.clearSavedLatestRecord(this.accountId);
            this.showToast(ok ? '🗑 已清除该账户保存的记录' : '⚠️ 清除失败');
            this.updateLatestRecord();
            return ok;
        }

        setupRecordObserver() {
            if (this.recordObserver) { this.recordObserver.disconnect(); this.recordObserver = null; }
            if (this.bodyObserver)    { this.bodyObserver.disconnect();    this.bodyObserver = null;    }
            if (this.recordRetryTimer){ clearTimeout(this.recordRetryTimer); this.recordRetryTimer = null; }

            const attach = () => {
                const c = document.querySelector(CONFIG.selectors.container);
                if (!c) return false;
                this.recordObserver = new MutationObserver(() => this.applyRecordStyles());
                this.recordObserver.observe(c, { childList: true, subtree: true });
                this.applyRecordStyles();
                return true;
            };

            if (attach()) return;

            this.bodyObserver = new MutationObserver(() => {
                if (attach()) {
                    this.bodyObserver.disconnect();
                    this.bodyObserver = null;
                }
            });
            this.bodyObserver.observe(document.body, { childList: true, subtree: true });

            let tries = 0;
            const retry = () => {
                if (attach()) return;
                if (++tries < 30) this.recordRetryTimer = setTimeout(retry, 1000);
                else {
                    Utils.warn('记录容器 30s 内未出现，放弃观察');
                    if (this.bodyObserver) { this.bodyObserver.disconnect(); this.bodyObserver = null; }
                }
            };
            this.recordRetryTimer = setTimeout(retry, 1000);
        }

        // ---------- Tab 工具 ----------
        isTabVisible(tabId) {
            const el = document.querySelector(`[data-e2e-okd-tabs-pane="${tabId}"]`);
            if (!el) return false;
            const st = window.getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden') return false;
            if (parseFloat(st.opacity) === 0) return false;
            if (el.getAttribute('aria-hidden') === 'true') return false;

            let p = el.parentElement;
            while (p && p !== document.body) {
                const ps = window.getComputedStyle(p);
                if (ps.display === 'none' || ps.visibility === 'hidden') return false;
                p = p.parentElement;
            }
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        }

        getCurrentTab() {
            if (this.isTabVisible('record'))   return 'record';
            if (this.isTabVisible('asset'))    return 'asset';
            if (this.isTabVisible('position')) return 'position';
            return null;
        }

        _tryClick(el) {
            if (!el) return false;
            try {
                const opts = { bubbles: true, cancelable: true, view: window };
                el.dispatchEvent(new MouseEvent('mousedown', opts));
                el.dispatchEvent(new MouseEvent('mouseup', opts));
                el.dispatchEvent(new MouseEvent('click', opts));
                return true;
            } catch (e) {
                try { el.click(); return true; } catch (e2) {
                    Utils.error('_tryClick 失败:', e2);
                    return false;
                }
            }
        }

        clickTab(tabId) {
            const textMap = { position: '仓位', asset: '资产', record: '记录' };
            const label = textMap[tabId] || tabId;

            const candidates = [
                `[data-e2e-okd-tabs-tab="${tabId}"]`,
                `[data-e2e-okd-tabs-pane="${tabId}"]`,
                `[data-e2e-okd-tab="${tabId}"]`,
                `[role="tab"][data-value="${tabId}"]`,
                `[role="tab"][aria-controls*="${tabId}"]`,
                `[role="tab"][id*="${tabId}"]`,
            ];

            for (const sel of candidates) {
                const el = document.querySelector(sel);
                if (!el) continue;
                const inner = el.querySelector('[role="tab"], [role="button"], button, a') || el;
                if (this._tryClick(inner)) {
                    Utils.log(`clickTab[${tabId}] 命中: ${sel}`);
                    return true;
                }
            }

            const nodes = document.querySelectorAll('[role="tab"], [data-e2e-okd-tabs-tab], button');
            for (const el of nodes) {
                const txt = (el.textContent || '').trim();
                if (txt === label || txt.startsWith(label)) {
                    if (this._tryClick(el)) {
                        Utils.log(`clickTab[${tabId}] 文本兜底成功: "${txt}"`);
                        return true;
                    }
                }
            }

            Utils.warn(`clickTab[${tabId}] 未找到可点击的 Tab 元素`);
            return false;
        }

        async waitForTabVisible(tabId, timeoutMs = 2500) {
            const start = Date.now();
            while (Date.now() - start < timeoutMs) {
                if (this.isTabVisible(tabId)) return true;
                await Utils.sleep(80);
            }
            return false;
        }

        // ---------- 核心刷新 ----------
        async refreshData({ manual = false } = {}) {
            if (this.isRefreshing) { Utils.log('刷新进行中，跳过'); return; }
            this.isRefreshing = true;
            this.updateStatus('刷新中...', true);

            const mode = manual
                ? CONFIG.refreshBehavior.manualMode
                : CONFIG.refreshBehavior.autoMode;

            try {
                await this._refreshWithMode(mode);
                this.updateTime();
                this.extractTabInfo();
                if (CONFIG.monitorRecords) this._checkNewRecords();
                this.applyRecordStyles();
                if (manual) this.showToast('🔄 数据已刷新');
            } catch (e) {
                Utils.error('刷新出错:', e);
            } finally {
                this.isRefreshing = false;
                this.updateStatus('运行中', true);
            }
        }

        async _refreshWithMode(mode) {
            if (!mode || mode === 'none') return;

            if (mode === 'gentle') {
                if (this.isTabVisible('record')) return;
                Utils.log('gentle 模式：记录 Tab 不可见，跳过本次读取');
                return;
            }

            if (mode === 'force') {
                const original = this.getCurrentTab();
                if (original === 'record') return;

                if (!this.clickTab('record')) {
                    Utils.warn('force: 无法定位「记录」Tab，跳过');
                    return;
                }
                const ok = await this.waitForTabVisible('record', 2000);
                Utils.log(`force: 记录 Tab 可见=${ok}`);
                await Utils.sleep(CONFIG.refreshBehavior.recordWaitMs);

                if (original && original !== 'record') {
                    this.clickTab(original);
                    await Utils.sleep(CONFIG.refreshBehavior.switchBackDelayMs);
                }
                return;
            }

            if (mode === 'legacy') {
                const okP = this.clickTab('position');
                if (okP) {
                    Utils.log('legacy: 已点击「仓位」Tab');
                    await this.waitForTabVisible('position', 1500);
                    await Utils.sleep(CONFIG.refreshBehavior.positionHoldSeconds * 1000);
                    // 新增：仓位 Tab 可见时强制刷新一次品种图标缓存
                    this._lastIconExtractAt = 0;
                    this.extractInstrumentIcons();
                } else {
                    Utils.warn('legacy: 未找到「仓位」Tab，直接切记录');
                }

                const okR = this.clickTab('record');
                if (okR) {
                    Utils.log('legacy: 已点击「记录」Tab');
                    await this.waitForTabVisible('record', 2000);
                    await Utils.sleep(CONFIG.refreshBehavior.recordWaitMs);
                } else {
                    Utils.warn('legacy: 未找到「记录」Tab，本次读取可能不准确');
                }
            }
        }

        _checkNewRecords() {
            const container = document.querySelector(CONFIG.selectors.container);
            if (!container) return;
            const items = container.querySelectorAll(CONFIG.selectors.item);
            const current = Array.from(items).map(el => this.getItemKey(el));

            if (!this.lastRecords) {
                this.lastRecords = current;
                Utils.log('首次快照，条数:', current.length);
                return;
            }

            const lastSet = new Set(this.lastRecords);
            const newIdx = [];
            for (let i = 0; i < current.length; i++) {
                if (!lastSet.has(current[i])) newIdx.push(i);
            }

            if (newIdx.length === 0) {
                Utils.log('无新记录');
                this.lastRecords = current;
                return;
            }

            const count = newIdx.length;
            const preview = this.describeItem(items[newIdx[0]]);
            const truncated = Utils.truncate(preview, 60);
            Utils.log(`发现 ${count} 条新记录，最近: ${truncated}`);

            this.updateLatestRecord(true);

            this.showToast(`📢 发现 ${count} 条新操作记录！\n${truncated}`, 5000);

            if (this.desktopEnabled) {
                this.sendDesktopNotification(
                    'OKX 跟单新操作提醒',
                    `发现 ${count} 条新记录\n${truncated}`
                );
            } else Utils.log('桌面通知已关闭');

            if (this.emailEnabled) {
                const subject = `OKX 跟单新操作提醒 (${Utils.formatTime(new Date())})`;
                const body = `发现 ${count} 条新操作记录\n\n最近一条: ${preview}\n\n查看详情: ${window.location.href}`;
                Utils.sendEmail(subject, body, CONFIG.email)
                    .then(r => Utils.log('邮件结果:', r))
                    .catch(err => Utils.error('邮件发送失败:', err));
            } else Utils.log('邮件通知已关闭');

            const statusEl = document.getElementById('helper-record-status');
            if (statusEl) {
                statusEl.textContent = `发现 ${count} 条新记录`;
                statusEl.style.color = '#ff9800';
                setTimeout(() => {
                    statusEl.textContent = `${current.length} 条记录`;
                    statusEl.style.color = '#8bc34a';
                }, 4000);
            }

            this.lastRecords = current;
        }

        // ---------- 桌面通知 ----------
        sendDesktopNotification(title, body) {
            if (!Notifier.isReady()) {
                Utils.warn('通知库未就绪，桌面通知未发送');
                return Promise.resolve(false);
            }
            return Notifier.send(title, body, CONFIG.notification.level)
                .then(ok => {
                    if (ok) Utils.log('桌面通知已发送:', title);
                    return ok;
                });
        }

        testDesktopNotification() {
            if (!this.desktopEnabled) {
                this.showToast('⚠️ 桌面通知已关闭，请先打开桌面开关', 3000);
                return;
            }
            if (!Notifier.isReady()) {
                this.showToast('❌ 通知库未加载\n请检查 @require 是否可访问或本地通知服务是否启动', 5000);
                return;
            }
            this.showToast('🔔 正在通过通知库发送测试...', 2500);
            Notifier.send(
                '🧪 桌面测试提醒',
                '这是通过 UserscriptNotifier 发送的测试通知，如能看到说明链路正常！',
                'success'
            ).then(ok => {
                if (ok) this.showToast('✅ 测试通知已发送', 2500);
                else    this.showToast('❌ 测试通知发送失败，请查看控制台', 3000);
            });
        }

        testEmailNotification() {
            if (!this.emailEnabled) {
                this.showToast('⚠️ 邮件通知已关闭，请先打开邮件开关', 3000);
                return;
            }
            if (CONFIG.email.userID === 'YOUR_USER_ID' ||
                CONFIG.email.serviceID === 'YOUR_SERVICE_ID' ||
                CONFIG.email.templateID === 'YOUR_TEMPLATE_ID') {
                this.showToast('⚠️ EmailJS 配置未填写完整，请先配置', 4000);
                return;
            }
            this.showToast('📧 正在发送测试邮件...', 2000);
            Utils.sendEmail(
                '🧪 OKX 跟单助手测试邮件',
                '这是一封测试邮件，用于验证邮件通知配置是否正确。',
                CONFIG.email
            ).then(() => this.showToast('✅ 测试邮件已发送，请检查邮箱', 3000))
             .catch(err => {
                 this.showToast('❌ 测试邮件发送失败，请检查配置或网络', 3000);
                 Utils.error('测试邮件失败:', err);
             });
        }

        async testNewRecordNotification() {
            const container = document.querySelector(CONFIG.selectors.container);
            const item = container?.querySelector(CONFIG.selectors.item);
            const preview = item
                ? this.describeItem(item)
                : '测试记录 | BTC-USDT | 买入';
            const count = 1;
            const title = 'OKX 跟单新操作提醒（测试）';
            const body = `发现 ${count} 条新记录\n${Utils.truncate(preview, 60)}`;

            this.showToast(`📢 正在测试新操作记录提醒...\n${Utils.truncate(preview, 60)}`, 3000);

            const tasks = [];
            const channels = [];
            if (this.desktopEnabled) {
                channels.push('桌面');
                tasks.push(this.sendDesktopNotification(title, body));
            } else {
                Utils.log('测试新记录：桌面通知已关闭');
            }

            if (this.emailEnabled) {
                channels.push('邮件');
                tasks.push(Utils.sendEmail(
                    title,
                    `${body}\n\n查看详情: ${window.location.href}`,
                    CONFIG.email
                ).then(() => true).catch(err => {
                    Utils.error('测试新记录：邮件发送失败:', err);
                    return false;
                }));
            } else {
                Utils.log('测试新记录：邮件通知已关闭');
            }

            if (!tasks.length) {
                this.showToast('⚠️ 桌面和邮件通知均已关闭', 3500);
                return;
            }

            const results = await Promise.all(tasks);
            const successCount = results.filter(Boolean).length;
            if (successCount === results.length) {
                this.showToast(`✅ 新记录测试发送成功（${channels.join('、')}）`, 3500);
            } else if (successCount > 0) {
                this.showToast(`⚠️ 新记录测试部分成功（${successCount}/${results.length}）`, 4000);
            } else {
                this.showToast('❌ 新记录测试发送失败，请检查通知配置和服务', 4000);
            }
        }

        toggleEmail() {
            this.emailEnabled = !this.emailEnabled;
            Utils.setStoredEmailEnabled(this.emailEnabled);
            const btn = document.getElementById('helper-btn-email');
            if (btn) {
                btn.textContent = this.emailEnabled ? '📧 邮件: 开' : '📧 邮件: 关';
                btn.className = 'btn ' + (this.emailEnabled ? 'email-btn' : 'email-btn off');
            }
            this.showToast(`📧 邮件通知已${this.emailEnabled ? '开启' : '关闭'}`);
        }

        toggleDesktop() {
            this.desktopEnabled = !this.desktopEnabled;
            Utils.setStoredDesktopEnabled(this.desktopEnabled);
            const btn = document.getElementById('helper-btn-desktop');
            if (btn) {
                btn.textContent = this.desktopEnabled ? '🔔 桌面: 开' : '🔔 桌面: 关';
                btn.className = 'btn ' + (this.desktopEnabled ? 'desktop-btn' : 'desktop-btn off');
            }
            if (this.desktopEnabled && !Notifier.isReady()) {
                Notifier.init();
                if (!Notifier.isReady()) {
                    this.showToast('⚠️ 通知库未加载，桌面通知可能无法发送', 3500);
                    return;
                }
            }
            this.showToast(`🔔 桌面通知已${this.desktopEnabled ? '开启' : '关闭'}`);
        }

        switchTab(tabId) {
            const ok = this.clickTab(tabId);
            if (ok) {
                this.showToast(`已切换到「${tabId}」选项卡`);
                document.querySelectorAll('#helper-tab-actions .tab-btn').forEach(btn => {
                    btn.classList.toggle('active', btn.dataset.tab === tabId);
                });
                this.waitForTabVisible(tabId, 1500).then(() => {
                    setTimeout(() => { this.extractTabInfo(); this.applyRecordStyles(); }, 300);
                });
            } else {
                this.showToast(`未找到「${tabId}」选项卡`);
            }
        }

        updateInterval(seconds) {
            if (isNaN(seconds) || seconds < 0) seconds = 0;
            this.interval = seconds;
            Utils.setStoredInterval(seconds);

            const inputEl = document.getElementById('helper-interval-input');
            if (inputEl) inputEl.value = seconds;

            this.pauseAutoRefresh();
            if (seconds > 0) {
                this.setupAutoRefresh();
                this.showToast(`✅ 刷新间隔已设为 ${seconds} 秒`);
            } else {
                this.showToast('⏸ 自动刷新已关闭');
            }
            Utils.log('刷新间隔已更新:', seconds);
        }

        showStats() {
            const info = {
                account: this.accountId || '未知',
                time: Utils.formatTime(new Date()),
                positions: this.tabInfo.position,
                recordCount: this.lastRecords ? this.lastRecords.length : 0,
                iconCount: Object.keys(this._instIconCache || {}).length,
                interval: this.interval,
                desktop: this.desktopEnabled ? '已开启' : '已关闭',
                notifierReady: Notifier.isReady() ? '就绪' : '未加载',
                email: this.emailEnabled ? '已开启' : '已关闭',
                autoMode: CONFIG.refreshBehavior.autoMode,
                manualMode: CONFIG.refreshBehavior.manualMode,
                currentTab: this.getCurrentTab() || '未知',
            };
            const msg =
`📊 账户: ${info.account}
⏱ ${info.time}
📈 仓位: ${info.positions}
📋 记录数: ${info.recordCount}
🖼 图标缓存: ${info.iconCount}
⏱ 间隔: ${info.interval}s
🖥 当前 Tab: ${info.currentTab}
🔔 桌面: ${info.desktop} (通知库: ${info.notifierReady})
📧 邮件: ${info.email}
🔄 刷新模式: 自动=${info.autoMode} / 手动=${info.manualMode}`;
            this.showToast(msg, 8000);
            Utils.log('统计:', info);
        }

        showToast(message, duration = 2500) {
            let toast = document.querySelector('.okx-helper-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.className = 'okx-helper-toast';
                document.body.appendChild(toast);
            }
            toast.textContent = message;
            toast.classList.add('show');
            clearTimeout(toast._hideTimer);
            toast._hideTimer = setTimeout(() => toast.classList.remove('show'), duration);
        }

        hidePanel() {
            if (!this.panel) return;
            this.panel.style.opacity = '0';
            this.panel.style.transform = 'scale(0.95)';
            setTimeout(() => { if (this.panel) this.panel.style.display = 'none'; }, 300);
            this.pauseAutoRefresh();
            this.showToast('面板已隐藏 (按 Alt+H 或刷新页面可重新显示)', 4000);
        }
        showPanel() {
            if (!this.panel) return;
            this.panel.style.display = 'block';
            requestAnimationFrame(() => {
                this.panel.style.opacity = '1';
                this.panel.style.transform = 'scale(1)';
            });
            this.resumeAutoRefresh();
        }
        togglePanel() {
            if (!this.panel) return;
            if (this.panel.style.display === 'none') this.showPanel();
            else this.hidePanel();
        }

        setupAutoRefresh() {
            this.pauseAutoRefresh();
            if (this.interval > 0) {
                this.autoRefreshTimer = setInterval(() => {
                    if (this.isActive && !document.hidden) this.refreshData({ manual: false });
                }, this.interval * 1000);
                Utils.log(`自动刷新已启用，间隔 ${this.interval}s，模式 ${CONFIG.refreshBehavior.autoMode}`);
            } else {
                Utils.log('自动刷新已禁用');
            }
        }
        pauseAutoRefresh() {
            if (this.autoRefreshTimer) {
                clearInterval(this.autoRefreshTimer);
                this.autoRefreshTimer = null;
                Utils.log('自动刷新已暂停');
            }
        }
        resumeAutoRefresh() {
            if (!this.autoRefreshTimer && this.interval > 0 && this.isActive) this.setupAutoRefresh();
        }

        setupUrlChangeListener() {
            let lastUrl = window.location.href;

            const checkUrl = Utils.debounce(() => {
                const cur = window.location.href;
                if (cur === lastUrl) return;
                lastUrl = cur;
                Utils.log('URL 变化:', cur);

                const newId = Utils.getAccountIdFromUrl();
                if (newId && newId !== this.accountId) {
                    this._prevAccountId = this.accountId;   // 用于防止串号保存
                    this._domSnapshotAtSwitch = this.getLatestRecordText(); // 切换前 DOM 里的记录文本
                    this.accountId = newId;
                    // 账户切换，清空图标缓存（不同账户持仓不同）
                    this._instIconCache = {};
                    this._lastIconExtractAt = 0;
                    const el = document.getElementById('helper-account-display');
                    if (el) el.textContent = newId.slice(0, 8) + '...' + newId.slice(-4);
                    this.showToast('🔄 账户已切换: ' + newId);
                    // 立即回显该账户本地保存的记录，等新数据加载后再更新
                    this._renderSavedLatestRecord();
                }

                if (CONFIG.monitorRecords) {
                    this.lastRecords = null;
                    this.setupRecordObserver();
                }
                this.refreshData({ manual: true });
            }, 400);

            if (this.urlObserver) this.urlObserver.disconnect();
            this.urlObserver = new MutationObserver(() => checkUrl());
            this.urlObserver.observe(document.body, { childList: true, subtree: true });

            this._popstateHandler = () => checkUrl();
            window.addEventListener('popstate', this._popstateHandler);

            const restore = [];
            for (const method of ['pushState', 'replaceState']) {
                const original = window.history[method];
                if (typeof original !== 'function') continue;
                const wrapped = function(...args) {
                    const result = original.apply(this, args);
                    checkUrl();
                    return result;
                };
                try {
                    window.history[method] = wrapped;
                    restore.push(() => {
                        if (window.history[method] === wrapped) window.history[method] = original;
                    });
                } catch (e) {
                    Utils.warn(`无法监听 history.${method}:`, e);
                }
            }
            this._historyRestore = () => restore.forEach(fn => fn());
        }

        destroy() {
            this.pauseAutoRefresh();
            if (this.recordObserver) { this.recordObserver.disconnect(); this.recordObserver = null; }
            if (this.bodyObserver)   { this.bodyObserver.disconnect();   this.bodyObserver = null; }
            if (this.urlObserver)    { this.urlObserver.disconnect();    this.urlObserver = null; }
            if (this.recordRetryTimer) { clearTimeout(this.recordRetryTimer); this.recordRetryTimer = null; }
            if (this.timeTimer)      { clearInterval(this.timeTimer);    this.timeTimer = null; }
            if (this._hotkeyHandler) { window.removeEventListener('keydown', this._hotkeyHandler); this._hotkeyHandler = null; }
            if (this._visHandler)    { document.removeEventListener('visibilitychange', this._visHandler); this._visHandler = null; }
            if (this._popstateHandler) { window.removeEventListener('popstate', this._popstateHandler); this._popstateHandler = null; }
            if (this._historyRestore) { this._historyRestore(); this._historyRestore = null; }
            if (this._dragCleanup) { this._dragCleanup(); this._dragCleanup = null; }
            if (this.panel && this.panel.parentNode) { this.panel.parentNode.removeChild(this.panel); this.panel = null; }
            Utils.log('面板已销毁');
        }
    }

    // ============================================================
    // 启动
    // ============================================================
    const boot = () => setTimeout(() => { window.__okxHelperInstance = new OKXHelper(); }, 300);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    window.__OKXHelper = {
        version: '1.9.1',
        init: () => { window.__okxHelperInstance?.destroy(); window.__okxHelperInstance = new OKXHelper(); return window.__okxHelperInstance; },
        get: () => window.__okxHelperInstance,
        notifier: Notifier,
        // 读取/清除当前账户保存的最新记录
        getSavedRecord: (accountId) => Utils.getSavedLatestRecord(accountId || Utils.getAccountIdFromUrl()),
        clearSavedRecord: (accountId) => Utils.clearSavedLatestRecord(accountId || Utils.getAccountIdFromUrl()),
        // 手动触发一次图标刷新（调试用）
        refreshIcons: () => {
            const inst = window.__okxHelperInstance;
            if (!inst) return null;
            inst._lastIconExtractAt = 0;
            inst.extractInstrumentIcons();
            inst.applyRecordIcons();
            return inst._instIconCache;
        },
    };

    Utils.log('OKX 跟单助手 v1.9.1 已加载 (自动切换仓位/记录标签 + 品种头像复制)');
})();