/* ============================================================
   筑城记 Wiki · 深浅色主题
   - 记忆在 localStorage，首屏由 <head> 里的内联脚本先落地，避免闪白
   - 切换按钮注入到侧边栏底部，7 个页面共用，不用改各自 HTML
   ============================================================ */
(function () {
    'use strict';

    var KEY = 'guiye-theme';
    var root = document.documentElement;

    function read() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }

    function save(v) {
        try { localStorage.setItem(KEY, v); } catch (e) { /* 隐私模式忽略 */ }
    }

    function current() {
        return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }

    function apply(theme) {
        if (theme === 'dark') {
            root.setAttribute('data-theme', 'dark');
        } else {
            root.removeAttribute('data-theme');
        }
        paint();
        /* 地图画布等需要重绘的地方监听这个事件 */
        try {
            window.dispatchEvent(new CustomEvent('guiye:theme', { detail: { theme: theme } }));
        } catch (e) { /* 老浏览器忽略 */ }
    }

    /* ---------- 按钮 ---------- */
    var btn = null;

    function paint() {
        if (!btn) return;
        var dark = current() === 'dark';
        var icon = btn.querySelector('.tt-icon i');
        var text = btn.querySelector('.tt-text');
        var knobWrap = btn.querySelector('.tt-switch');
        if (icon) icon.className = dark ? 'fas fa-sun' : 'fas fa-moon';
        if (text) text.textContent = dark ? '浅色模式' : '深色模式';
        if (knobWrap) knobWrap.setAttribute('aria-checked', dark ? 'true' : 'false');
        btn.setAttribute('title', dark ? '切换到浅色模式' : '切换到深色模式');
    }

    function build() {
        var sidebar = document.getElementById('sidebar') || document.querySelector('.sidebar');
        if (!sidebar || document.getElementById('themeToggle')) return;

        btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'themeToggle';
        btn.className = 'theme-toggle';
        btn.setAttribute('role', 'switch');
        btn.innerHTML =
            '<span class="tt-icon"><i class="fas fa-moon"></i></span>' +
            '<span class="tt-text">深色模式</span>' +
            '<span class="tt-switch" role="presentation"><span class="tt-knob"></span></span>';

        btn.addEventListener('click', function () {
            apply(current() === 'dark' ? 'light' : 'dark');
            save(current());
        });

        /* 插到页脚之前；页脚有 margin-top:auto，按钮自己再撑到最底 */
        var footer = sidebar.lastElementChild;
        if (footer && footer.tagName === 'DIV') {
            sidebar.insertBefore(btn, footer);
        } else {
            sidebar.appendChild(btn);
        }
        paint();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', build);
    } else {
        build();
    }

    /* 支持 ?theme=dark 临时预览，不写入记忆 */
    var m = /[?&]theme=(dark|light)\b/.exec(window.location.search);
    if (m) apply(m[1]);

    /* 别的标签页切了主题，这边跟着变 */
    window.addEventListener('storage', function (e) {
        if (e.key === KEY) apply(e.newValue === 'dark' ? 'dark' : 'light');
    });

    window.GUIYE_THEME = { get: current, set: function (t) { apply(t); save(t); } };
})();
