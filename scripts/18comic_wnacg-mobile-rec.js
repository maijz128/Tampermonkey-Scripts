// ==UserScript==
// @name         紳士漫畫 - PC 嵌入手機版熱門推薦
// @namespace    local.wnacg.mobile-rec
// @version      1.5
// @description  在 PC 端紳士漫畫作品頁，用 iPhone UA 請求同一 URL，提取手機版「熱門推薦」模塊並嵌入 PC 頁面（6 列一行，移動端自動跳過，原版 dv-* 樣式）
// @author       you
// @match        *://*.wnacg.com/photos-index-aid-*.html
// @match        *://*.wnacg.ru/photos-index-aid-*.html
// @match        *://*.wnacg.org/photos-index-aid-*.html
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @connect      wnacg.com
// @connect      wnacg.ru
// @connect      wnacg.org
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  /* ============ 配置 ============ */

  const MOBILE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) ' +
    'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

  // 从手机版提取哪个区块：.dv-rec-grid 是「熱門推薦」网格
  const SOURCE_SELECTOR = '.dv-rec-grid';

  // 嵌入到 PC 页面哪个节点之前
  const INSERT_BEFORE = '.comment_wrap';

  const SECTION_TITLE = '熱門推薦（月榜同分類 · 手機版）';

  /* ============ 样式 ============ */

  GM_addStyle(`
    /* ---- 外层容器（脚本自建，用 wg- 前缀避免和原站冲突） ---- */
    .wg-rec-section {
      max-width: 1180px;
      margin: 24px auto 8px;
      padding: 0 10px;
      box-sizing: border-box;
    }
    .wg-rec-hd {
      font-size: 16px;
      font-weight: bold;
      color: #222;
      padding: 6px 0 10px;
      border-bottom: 1px solid #ececec;
      margin-bottom: 12px;
    }
    .wg-rec-hd-bar {
      display: inline-block;
      width: 4px;
      height: 16px;
      background: #0090ff;
      margin-right: 8px;
      vertical-align: -2px;
      border-radius: 2px;
    }
    .wg-rec-hd-tip {
      float: right;
      font-size: 12px;
      font-weight: normal;
      color: #999;
      line-height: 20px;
    }

    /* ---- 网格：6 列，6 项一行显示 ---- */
    .dv-rec-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 12px;
    }
    /* 窄屏降级 */
    @media (max-width: 1100px) {
      .dv-rec-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    }
    @media (max-width: 900px) {
      .dv-rec-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    }
    @media (max-width: 700px) {
      .dv-rec-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 500px) {
      .dv-rec-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    /* ---- 卡片 ---- */
    .dv-rec-item {
      display: block;
      text-decoration: none;
      color: #333;
      transition: transform .15s ease;
    }
    .dv-rec-item:hover { transform: translateY(-2px); }

    /* ---- 封面：原版样式 ---- */
    .dv-rec-cover {
      position: relative;
      padding-bottom: 133%;
      border-radius: 6px;
      overflow: hidden;
      background: #eee;
      border: 1px solid #e8e8e8;
    }

    .dv-rec-cover img {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* ---- 收藏数标签：原版样式，悬浮封面右下角 ---- */
    .dv-rec-fav {
      position: absolute;
      bottom: 4px;
      right: 4px;
      font-size: 9px;
      color: #fff;
      background: rgba(220, 38, 38, 0.75);
      padding: 1px 5px;
      border-radius: 4px;
    }

    /* ---- 标题：14px ---- */
    .dv-rec-title {
      font-size: 14px;
      line-height: 1.45;
      margin: 6px 0 0;
      color: #333;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      word-break: break-word;
    }
    .dv-rec-item:hover .dv-rec-title { color: #0090ff; }
  `);

  /* ============ 请求手机版 ============ */

  function fetchMobile(url) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        headers: {
          'User-Agent': MOBILE_UA,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Referer': location.origin + '/',
        },
        timeout: 20000,
        responseType: 'text',
        onload: resolve,
        onerror: () => reject(new Error('网络错误')),
        ontimeout: () => reject(new Error('请求超时')),
      });
    });
  }

  /* ============ 提取并嵌入 ============ */

  function insertBeforePC(gridHTML) {
    const section = document.createElement('div');
    section.className = 'wg-rec-section';
    section.innerHTML =
      `<div class="wg-rec-hd">` +
        `<span class="wg-rec-hd-bar"></span>${SECTION_TITLE}` +
        `<span class="wg-rec-hd-tip">via 手機版</span>` +
      `</div>` +
      `<div class="dv-rec-grid">${gridHTML}</div>`;

    const anchor = document.querySelector(INSERT_BEFORE);
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(section, anchor);
    } else {
      document.body.appendChild(section);
    }
  }

  /* ============ 移动端检测 ============ */

  function isMobileBrowser() {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Windows Phone|webOS|BlackBerry|Mobile/i.test(ua)) {
      return true;
    }
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const narrow = Math.min(screen.width, screen.height) <= 768;
    return touch && narrow;
  }

  /* ============ 入口 ============ */

  (async function main() {
    if (isMobileBrowser()) {
      console.log('[wnacg-rec] 检测到移动端浏览器，跳过嵌入');
      return;
    }

    try {
      const res = await fetchMobile(location.href);
      if (res.status !== 200) {
        console.warn('[wnacg-rec] 手机版返回状态', res.status);
        return;
      }

      const doc = new DOMParser().parseFromString(res.responseText, 'text/html');

      const isMobileDoc = !!doc.querySelector('.subHeader, .dv-section');
      if (!isMobileDoc) {
        console.warn('[wnacg-rec] 返回的不是手机版页面，UA 可能未生效');
        return;
      }

      const grid = doc.querySelector(SOURCE_SELECTOR);
      if (!grid || !grid.children.length) {
        console.warn('[wnacg-rec] 手机版未找到', SOURCE_SELECTOR);
        return;
      }

      insertBeforePC(grid.innerHTML);
      console.log('[wnacg-rec] 已嵌入手机版热门推荐，共', grid.children.length, '项');
    } catch (e) {
      console.warn('[wnacg-rec] 加载失败：', e.message);
    }
  })();
})();