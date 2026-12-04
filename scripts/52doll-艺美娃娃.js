// ==UserScript==
// @name         52doll 图片增强 + 透明层悬停显示 + 自动回复前缀（h2o-scroll 悬浮显示）
// @namespace    http://tampermonkey.net/
// @version      3.6
// @description  替换 zoomfile 原图，帖子居中，已访问紫色，表格特定单元格左对齐，随机回复带前缀，悬浮替换缩略图，透明层及 #h2o-scroll 悬停显示，自动跳转 forum.php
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

    // ---------- 7. 统一执行 ----------
    function executeAll() {
        if (isThreadPage()) {
            replaceImages();
            fillRandomReply();
            replaceDomainLinks();
        }
    }

    executeAll();

    const observer = new MutationObserver(() => {
        if (isThreadPage()) {
            replaceImages();
            fillRandomReply();
            replaceDomainLinks();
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
        }
    });

})();