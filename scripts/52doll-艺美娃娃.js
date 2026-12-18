// ==UserScript==
// @name         52doll 图片增强 + 透明层悬停显示 + 自动回复前缀 + 下载视频链接提取
// @namespace    http://tampermonkey.net/
// @version      3.7
// @description  替换 zoomfile 原图，帖子居中，已访问紫色，表格特定单元格左对齐，随机回复带前缀，悬浮替换缩略图，透明层及 #h2o-scroll 悬停显示，自动跳转 forum.php，提取“下载视频”链接到 .avatar_list
// @author       You
// @match        https://bbs.52doll.com/thread-*-*-*.html
// @match        https://bbs.52doll.com/forum.php?mod=viewthread*
// @match        https://bbs.52doll.com/forum-*-*.html
// @match        https://bbs.52doll.com/home.php*
// @match        https://bbs.52doll.com/space-uid-*.html
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // ---------- 0. 自动跳转：forum.php?mod=viewthread&tid=xxx → thread-xxx-1-1.html ----------
    (function autoRedirect() {
        const url = new URL(window.location.href);
        if (url.pathname === '/forum.php' && url.searchParams.get('mod') === 'viewthread') {
            const tid = url.searchParams.get('tid');
            if (tid && /^\d+$/.test(tid)) {
                const newUrl = `https://bbs.52doll.com/thread-${tid}-1-1.html`;
                window.location.replace(newUrl);
            }
        }
    })();

    // ---------- 1. 注入CSS样式 ----------
    const style = document.createElement('style');
    style.textContent = `
        #postlist .plhin .t_fsz {
            text-align: center !important;
        }
        #threadlist a:visited,
        div.card-info > p.card-info-title > a:visited {
            color: #8844aa !important;
        }
        #ct #postlist .h2o_viem_pct td.t_f {
            text-align: left !important;
        }
        /* 透明层悬停显示 */
        #translate,
        #layui-layer5 {
            opacity: 0 !important;
            transition: opacity 0.3s ease;
        }
        #translate:hover,
        #layui-layer5:hover {
            opacity: 1 !important;
        }
        /* 新增：#h2o-scroll 默认隐藏，悬停显示 */
        #h2o-scroll {
            opacity: 0 !important;
            transition: opacity 0.3s ease;
        }
        #h2o-scroll:hover {
            opacity: 1 !important;
        }
        /* 下载视频链接文本区域 */
        .video-links-copy-text {
            transition: background 0.3s ease;
        }
        .video-links-copy-text:hover {
            background: #eef6ff !important;
            border-color: #99c !important;
        }
    `;
    document.head.appendChild(style);

    // ---------- 2. 图片替换函数（zoomfile） ----------
    function replaceImages() {
        const imgs = document.querySelectorAll('img[zoomfile]');
        imgs.forEach(img => {
            const zoomSrc = img.getAttribute('zoomfile');
            if (zoomSrc && img.src !== zoomSrc) {
                img.src = zoomSrc;
                img.removeAttribute('data-original');
                img.removeAttribute('lazy-src');
            }
        });
    }

    // ---------- 3. 随机回复填充（带“自动回复：”前缀） ----------
    const replyMessages = [
        '感谢分享，辛苦了！',
        '不错，支持一下！',
        '学习了，谢谢楼主！',
        '好资源，收藏了！',
        '顶一个，感谢分享！',
        'Mark一下，以后再看。',
        '很有帮助，谢谢！',
        '楼主威武，赞！',
        '这个太棒了！',
        '感谢楼主分享！',
        '内容很实用。',
        '楼主好人，一生平安！'
    ];

    function fillRandomReply() {
        const textarea = document.querySelector('textarea#fastpostmessage');
        if (textarea && textarea.value.trim() === '') {
            const randomIndex = Math.floor(Math.random() * replyMessages.length);
            textarea.value = '自动回复：' + replyMessages[randomIndex];
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    // ---------- 4. 判断是否为帖子详情页（新旧格式） ----------
    function isThreadPage() {
        const path = window.location.pathname;
        if (/\/thread-\d+-\d+-\d+\.html/.test(path)) {
            return true;
        }
        if (path === '/forum.php') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('mod') === 'viewthread' && params.has('tid')) {
                return true;
            }
        }
        return false;
    }

    // ---------- 5. 鼠标悬浮替换缩略图（仅当宽高均 < 512，替换为 .webp） ----------
    function upgradeImageOnHover(e) {
        const img = e.target;
        if (img.tagName !== 'IMG') return;
        const src = img.src;
        const match = src.match(/\.(\d+)x(\d+)\.jpg\.webp$/i);
        if (match) {
            const w = parseInt(match[1], 10);
            const h = parseInt(match[2], 10);
            if (w < 512 && h < 512) {
                let newSrc = src.replace(/\.\d+x\d+\.jpg\.webp$/i, '.webp');
                if (newSrc !== src) {
                    img.src = newSrc;
                }
            }
        }
    }
    document.addEventListener('mouseover', upgradeImageOnHover);

    // ---------- 6. 将 66doll 链接替换为 52doll ----------
    function replaceDomainLinks() {
        const links = document.querySelectorAll('a[href^="https://www.66doll.com/thread-"]');
        links.forEach(a => {
            const newHref = a.href.replace('https://www.66doll.com', 'https://bbs.52doll.com');
            if (newHref !== a.href) {
                a.href = newHref;
            }
        });
    }

    // ---------- 7. 提取“下载视频”链接并显示在 .avatar_list ----------
    // 收集页面上所有文字为“下载视频”的 a 元素的 href（去重、转绝对地址）
    function collectDownloadVideoLinks() {
        const links = [];
        const seen = new Set();
        document.querySelectorAll('a').forEach(a => {
            // 清理空白后精确匹配“下载视频”
            const text = (a.textContent || '').replace(/\s+/g, '');
            if (text !== '下载视频') return;

            const href = a.getAttribute('href');
            if (!href) return;

            let abs;
            try {
                abs = new URL(href, window.location.href).href;
            } catch (e) {
                abs = href;
            }
            if (!seen.has(abs)) {
                seen.add(abs);
                links.push(abs);
            }
        });
        return links;
    }

    // 通用复制到剪贴板（含降级方案）
    function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text);
        }
        return new Promise((resolve, reject) => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
            document.body.appendChild(ta);
            ta.select();
            try {
                document.execCommand('copy');
                resolve();
            } catch (e) {
                reject(e);
            }
            document.body.removeChild(ta);
        });
    }

    function addVideoLinksToAvatarList() {
        const links = collectDownloadVideoLinks();
        if (links.length === 0) return;

        const avatarLists = document.querySelectorAll('.avatar_list');
        if (avatarLists.length === 0) return;

        const linksStr = links.join('\n');

        avatarLists.forEach(avatarList => {
            let textEl = avatarList.querySelector('.video-links-copy-text');

            if (!textEl) {
                textEl = document.createElement('div');
                textEl.className = 'video-links-copy-text';
                textEl.title = '点击复制所有“下载视频”链接';
                textEl.style.cssText = [
                    'margin: 8px 0',
                    'padding: 6px 8px',
                    'background: #f8f8f8',
                    'border: 1px dashed #bbb',
                    'border-radius: 4px',
                    'font-size: 12px',
                    'line-height: 1.5',
                    'white-space: pre-wrap',
                    'word-break: break-all',
                    'cursor: pointer',
                    'color: #333',
                    'max-height: 200px',
                    'overflow-y: auto',
                    'user-select: all'
                ].join(';');

                textEl.addEventListener('click', function() {
                    const content = textEl.dataset.links || textEl.textContent;
                    copyToClipboard(content).then(() => {
                        textEl.style.background = '#d4f4dd';
                        setTimeout(() => {
                            textEl.style.background = '#f8f8f8';
                        }, 800);
                    }).catch(() => {});
                });

                avatarList.appendChild(textEl);
            }

            // 仅在内容变化时更新，避免 MutationObserver 死循环
            if (textEl.dataset.links !== linksStr) {
                textEl.dataset.links = linksStr;
                textEl.textContent = linksStr;
            }
        });
    }

    // 防抖：避免 MutationObserver 频繁触发时重复收集
    let videoLinksTimer = null;
    function scheduleVideoLinksUpdate() {
        if (videoLinksTimer) return;
        videoLinksTimer = setTimeout(() => {
            videoLinksTimer = null;
            addVideoLinksToAvatarList();
        }, 300);
    }

    // ---------- 8. 统一执行 ----------
    function executeAll() {
        if (isThreadPage()) {
            replaceImages();
            fillRandomReply();
            replaceDomainLinks();
            addVideoLinksToAvatarList();
        }
    }

    executeAll();

    const observer = new MutationObserver(() => {
        if (isThreadPage()) {
            replaceImages();
            fillRandomReply();
            replaceDomainLinks();
            scheduleVideoLinksUpdate();
        }
    });
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    window.addEventListener('load', function() {
        if (isThreadPage()) {
            replaceImages();
            fillRandomReply();
            replaceDomainLinks();
            addVideoLinksToAvatarList();
        }
    });

})();