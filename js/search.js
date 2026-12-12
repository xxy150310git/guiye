/* ============================================================
   全站搜索
   —— 索引由 tools/build_search_index.py 生成到 search-index.json
   —— 入口：侧边栏搜索框 / 移动端右上角按钮 / Ctrl+K / 斜杠
   ============================================================ */
(function () {
    'use strict';

    var INDEX_URL = 'search-index.json';
    var items = null;          // 索引缓存
    var loading = false;
    var results = [];
    var active = -1;

    /* ---------------- DOM 构建 ---------------- */
    function el(tag, cls, html) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (html != null) n.innerHTML = html;
        return n;
    }

    /* 侧边栏搜索入口 */
    function mountSidebarTrigger() {
        var brand = document.querySelector('.sidebar-brand');
        if (!brand || document.querySelector('.nav-search')) return;
        var btn = el('button', 'nav-search',
            '<i class="fas fa-search"></i><span>搜索全站</span><kbd>Ctrl K</kbd>');
        btn.type = 'button';
        btn.addEventListener('click', open);
        brand.parentNode.insertBefore(btn, brand.nextSibling);
    }

    /* 移动端悬浮按钮 */
    function mountFab() {
        if (document.querySelector('.search-fab')) return;
        var fab = el('button', 'search-fab', '<i class="fas fa-search"></i>');
        fab.type = 'button';
        fab.setAttribute('aria-label', '搜索全站');
        fab.addEventListener('click', open);
        document.body.appendChild(fab);
    }

    /* 搜索面板 */
    var modal, input, list, countEl, hintEl;

    function buildModal() {
        if (modal) return;
        modal = el('div', 'search-modal');
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.innerHTML =
            '<div class="sm-overlay" data-close></div>' +
            '<div class="sm-panel">' +
            '  <div class="sm-head">' +
            '    <i class="fas fa-search"></i>' +
            '    <input class="sm-input" type="search" placeholder="搜规则、FAQ、教程…（支持空格分词）" autocomplete="off" />' +
            '    <button class="sm-close" type="button" data-close aria-label="关闭"><i class="fas fa-times"></i></button>' +
            '  </div>' +
            '  <div class="sm-meta"><span class="sm-count">输入关键词开始搜索</span><span class="sm-hint">↑↓ 选择 · Enter 打开 · Esc 关闭</span></div>' +
            '  <div class="sm-list" role="listbox"></div>' +
            '</div>';
        document.body.appendChild(modal);

        input = modal.querySelector('.sm-input');
        list = modal.querySelector('.sm-list');
        countEl = modal.querySelector('.sm-count');
        hintEl = modal.querySelector('.sm-hint');

        modal.addEventListener('click', function (e) {
            if (e.target.closest('[data-close]')) close();
            var row = e.target.closest('.sm-item');
            if (row) {
                var idx = parseInt(row.getAttribute('data-idx'), 10);
                if (!isNaN(idx)) go(results[idx]);
            }
        });

        input.addEventListener('input', function () { search(this.value); });
        input.addEventListener('keydown', onKey);
    }

    function onKey(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!results.length) return;
            var dir = e.key === 'ArrowDown' ? 1 : -1;
            active = (active + dir + results.length) % results.length;
            paintActive();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (results.length) go(results[active < 0 ? 0 : active]);
        } else if (e.key === 'Escape') {
            close();
        }
    }

    function open() {
        buildModal();
        modal.classList.add('open');
        document.body.classList.add('sm-locked');
        setTimeout(function () { input.focus(); }, 30);
        loadIndex();
    }

    function close() {
        if (!modal) return;
        modal.classList.remove('open');
        document.body.classList.remove('sm-locked');
        active = -1;
    }

    /* ---------------- 索引 ---------------- */
    function loadIndex() {
        if (items || loading) return;
        loading = true;
        countEl.textContent = '索引加载中…';
        fetch(INDEX_URL)
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (data) {
                items = (data.items || []).map(function (it) {
                    return {
                        p: it.p, a: it.a, g: it.g || '', t: it.t || '',
                        x: it.x || '',
                        lt: (it.t || '').toLowerCase(),
                        lx: (it.x || '').toLowerCase(),
                        lg: (it.g || '').toLowerCase()
                    };
                });
                countEl.textContent = '共 ' + items.length + ' 条内容，输入关键词开始搜索';
                if (input.value.trim()) search(input.value);
            })
            .catch(function () {
                countEl.textContent = '索引加载失败，请刷新页面重试';
            })
            .then(function () { loading = false; });
    }

    /* ---------------- 匹配 ---------------- */
    function occurrences(hay, needle) {
        if (!needle) return 0;
        var n = 0, i = 0;
        while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
        return n;
    }

    function score(it, words) {
        var total = 0;
        for (var i = 0; i < words.length; i++) {
            var w = words[i];
            var hit = 0;
            if (it.lt.indexOf(w) !== -1) {
                hit += 100;
                if (it.lt.indexOf(w) === 0) hit += 60;
            }
            if (it.lg.indexOf(w) !== -1) hit += 25;
            if (it.lx.indexOf(w) !== -1) hit += 20;
            if (!hit) return -1;            // 有一个词没命中就整体排除
            total += hit + Math.min(12, occurrences(it.lx, w) * 3);
        }
        // 标题短、整体更聚焦的略微靠前
        return total - Math.min(20, it.t.length / 5);
    }

    function search(raw) {
        var q = (raw || '').trim();
        active = -1;

        if (!q) {
            results = [];
            list.innerHTML = '';
            countEl.textContent = '输入关键词开始搜索';
            hintEl.textContent = '↑↓ 选择 · Enter 打开 · Esc 关闭';
            return;
        }
        if (!items) {
            loadIndex();
            return;
        }

        var words = q.toLowerCase().split(/\s+/).filter(Boolean);
        var scored = [];
        for (var i = 0; i < items.length; i++) {
            var s = score(items[i], words);
            if (s >= 0) scored.push({ it: items[i], s: s });
        }
        scored.sort(function (a, b) { return b.s - a.s; });
        results = scored.slice(0, 30).map(function (o) { return o.it; });

        countEl.textContent = results.length
            ? '找到 ' + scored.length + ' 条结果' + (scored.length > 30 ? '，显示前 30 条' : '')
            : '没有匹配的内容，试试更短的关键词';

        paint(words);
    }

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function mark(text, words) {
        var out = esc(text);
        for (var i = 0; i < words.length; i++) {
            var w = words[i];
            if (!w) continue;
            // 在已转义文本上做不区分大小写的替换
            var re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
            out = out.replace(re, '<mark>$1</mark>');
        }
        return out;
    }

    function paint(words) {
        if (!results.length) {
            list.innerHTML = '<div class="sm-empty"><i class="fas fa-inbox"></i><br />没找到相关内容<br />' +
                '<span>可以试试「卡服」「红石」「模组」「跨年」这类短词</span></div>';
            return;
        }
        var html = '';
        for (var i = 0; i < results.length; i++) {
            var it = results[i];
            var href = it.p + (it.a ? '#' + it.a : '');
            html += '<a class="sm-item" role="option" data-idx="' + i + '" href="' + href + '">' +
                '<div class="sm-item-head">' +
                '  <span class="sm-tag">' + esc(it.g || it.p) + '</span>' +
                '  <span class="sm-title">' + mark(it.t, words) + '</span>' +
                '</div>' +
                '<div class="sm-text">' + mark(it.x, words) + '</div>' +
                '<div class="sm-page"><i class="fas fa-file-alt"></i> ' + esc(it.p) + '</div>' +
                '</a>';
        }
        list.innerHTML = html;
        list.scrollTop = 0;
        paintActive();
    }

    function paintActive() {
        var rows = list.querySelectorAll('.sm-item');
        for (var i = 0; i < rows.length; i++) {
            rows[i].classList.toggle('is-active', i === active);
        }
        if (active >= 0 && rows[active]) {
            var r = rows[active];
            var top = r.offsetTop, bottom = top + r.offsetHeight;
            if (top < list.scrollTop) list.scrollTop = top - 8;
            else if (bottom > list.scrollTop + list.clientHeight) {
                list.scrollTop = bottom - list.clientHeight + 8;
            }
        }
    }

    /* 立即定位（绕过全局 scroll-behavior:smooth） */
    function jump(el) {
        var scroller = document.scrollingElement || document.documentElement;
        var y = el.getBoundingClientRect().top + window.pageYOffset - 16;
        scroller.scrollTop = Math.max(0, y);
    }

    /* ---------------- 跳转 ---------------- */
    function go(it) {
        if (!it) return;
        var samePage = location.pathname.split('/').pop() === it.p ||
            (location.pathname === '/' && it.p === 'index.html');
        close();
        if (samePage && it.a) {
            location.hash = it.a;
            // hashchange 时若 hash 已是目标值不会触发，手动补一次
            var target = document.getElementById(it.a);
            if (target) {
                var item = target.closest('.accordion-item');
                if (item) item.classList.add('open');
                setTimeout(function () { jump(target); }, 60);
            }
        } else if (it.a) {
            location.href = it.p + '#' + it.a;
        } else {
            location.href = it.p;
        }
    }

    /* ---------------- 快捷键 ---------------- */
    document.addEventListener('keydown', function (e) {
        var tag = (e.target.tagName || '').toLowerCase();
        var typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (modal && modal.classList.contains('open')) close();
            else open();
            return;
        }
        if (e.key === '/' && !typing) {
            e.preventDefault();
            open();
        }
    });

    /* ---------------- 启动 ---------------- */
    function boot() {
        mountSidebarTrigger();
        mountFab();
        // 首次打开搜索时再拉索引，避免拖慢首屏

        // 支持 ?sm=关键词 直达（也便于分享搜索结果）
        try {
            var q = new URLSearchParams(location.search).get('sm');
            if (q) {
                open();
                input.value = q;
                search(q);
            }
        } catch (e) { /* 老浏览器忽略 */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
