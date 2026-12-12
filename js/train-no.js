/* ============================================================
   铁路车次号命名规则 · 车次号解析
   —— 规则见 train-no.html，纯本地运算，不请求任何接口
   ============================================================ */
(function () {
    'use strict';

    /* 车型字母：仅这 5 种 */
    var TYPES = {
        R: { name: '高铁', en: 'High-speed Rail' },
        M: { name: '动车', en: 'Multiple Unit Train' },
        F: { name: '快速列车', en: 'Fast Train' },
        D: { name: '直达特快列车', en: 'Direct Express Passenger Train' },
        E: { name: '临时旅客列车', en: 'Extra Passenger Train' }
    };

    var EXAMPLES = ['R001', 'R102', 'M215', 'F682', 'D130', 'E357', 'R749', 'M004'];

    var input, out, chips, btnGo, btnRandom;

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function row(k, v, cls) {
        return '<div class="tn-line' + (cls ? ' ' + cls : '') + '">' +
            '<span class="k">' + esc(k) + '</span>' +
            '<span class="v">' + v + '</span>' +
            '</div>';
    }

    /* 首位数字 → 等级与管辖 */
    function firstRule(d) {
        if (d === '0' || d === '1') {
            return {
                name: '标杆车',
                detail: '默认跨局运行，停站 ≤3 站（不含起始站、含终点站）'
            };
        }
        if ('2345'.indexOf(d) !== -1) {
            return {
                name: '管内列车',
                detail: '只在单一铁路局内运行，不得跑出本局'
            };
        }
        return {
            name: '跨局列车',
            detail: '允许驶出本局，停站不受 3 站限制'
        };
    }

    /* 末位数字 → 运行方向 */
    function lastRule(d) {
        var n = parseInt(d, 10);
        if (n % 2 === 1) {
            return { name: '奇数', detail: '从主城方向往外运行' };
        }
        return { name: '偶数', detail: '往主城方向运营' };
    }

    function render(raw) {
        var code = String(raw == null ? '' : raw).replace(/\s+/g, '').toUpperCase();

        if (!code) {
            out.innerHTML = row('等待输入', '输入 4 位车次号，立刻拆开给你看');
            return;
        }

        var m = /^([A-Z]*)(\d*)$/.exec(code);
        if (!m || !code.length) {
            out.innerHTML = row('格式错误', '车次号只能是「字母 + 数字」，例如 R102', 'bad');
            return;
        }

        var letter = m[1];
        var num = m[2];
        var html = '';
        var typeOK = false;

        /* ---- 车型字母 ---- */
        if (!letter.length) {
            html += row('车型', '缺少字母，应先写 R / M / F / D / E 之一', 'bad');
        } else if (letter.length > 1) {
            html += row('车型', '字母只能 1 位，当前是 ' + letter.length + ' 位', 'bad');
        } else if (!TYPES[letter]) {
            html += row('车型', '本服没有「' + esc(letter) + '」这个车型代码，仅 R / M / F / D / E 五种', 'bad');
        } else {
            typeOK = true;
            html += row('车型', '<b>' + letter + '</b> · ' + TYPES[letter].name +
                ' <span style="font-weight:400;color:var(--text-muted);">（' + TYPES[letter].en + '）</span>');
        }

        /* ---- 数字部分 ---- */
        if (!num.length) {
            html += row('数字', '缺少数字部分，应为 3 位，例如 ' +
                (typeOK ? letter : 'R') + '102', 'bad');
        } else if (num.length !== 3) {
            var fix = num.length < 3
                ? '，应写作 ' + (typeOK ? letter : 'R') + ('000' + num).slice(-3)
                : '，必须缩减到 3 位';
            html += row('数字', '数字部分必须是 3 位，当前 ' + num.length + ' 位' + fix, 'bad');
        } else {
            var f = firstRule(num[0]);
            var l = lastRule(num[2]);
            html += row('首位 ' + num[0], '<b>' + f.name + '</b> · ' + f.detail);
            html += row('末位 ' + num[2], '<b>' + l.name + '</b> · ' + l.detail);
            if (typeOK) {
                html += row('读法', '「<b>' + code + '</b>」= ' + TYPES[letter].name +
                    ' · ' + f.name + ' · ' + l.name + '（' + l.detail + '）', 'ok');
            }
        }

        out.innerHTML = html;
    }

    function randomCode() {
        var letters = Object.keys(TYPES);
        var L = letters[Math.floor(Math.random() * letters.length)];
        var d = function () { return Math.floor(Math.random() * 10); };
        return L + d() + d() + d();
    }

    function buildChips() {
        var html = '';
        for (var i = 0; i < EXAMPLES.length; i++) {
            html += '<button class="tn-chip" type="button" data-code="' + EXAMPLES[i] + '">' +
                EXAMPLES[i] + '</button>';
        }
        chips.innerHTML = html;
    }

    function boot() {
        input = document.getElementById('tnInput');
        out = document.getElementById('tnOut');
        chips = document.getElementById('tnChips');
        btnGo = document.getElementById('tnGo');
        btnRandom = document.getElementById('tnRandom');
        if (!input || !out) return;

        buildChips();

        input.addEventListener('input', function () { render(this.value); });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                render(this.value);
            }
        });

        btnGo.addEventListener('click', function () {
            render(input.value);
            input.focus();
        });

        btnRandom.addEventListener('click', function () {
            var c = randomCode();
            input.value = c;
            render(c);
        });

        chips.addEventListener('click', function (e) {
            var b = e.target.closest('.tn-chip');
            if (!b) return;
            var c = b.getAttribute('data-code');
            input.value = c;
            render(c);
        });

        /* 支持 train-no.html?no=R102 直达 */
        try {
            var q = new URLSearchParams(location.search).get('no');
            if (q) {
                input.value = q.toUpperCase();
                render(q);
            }
        } catch (err) { /* 老浏览器忽略 */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
