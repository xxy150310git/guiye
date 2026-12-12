/* ============================================================
   首页 · 在线人数趋势
   数据：data/status-history.json（tools/sample_status.py 每小时追加，GitHub Actions 提交）
   纯 SVG 绘制，无第三方图表库；颜色全走 CSS 变量，切主题自动跟着变
   ============================================================ */
(function () {
    'use strict';

    var CFG = window.WIKI_CONFIG || {};
    var OPT = CFG.status || {};
    var DATA_URL = OPT.historyUrl || 'data/status-history.json';
    var SLOTS = OPT.slots || 7;

    var RANGES = { '24h': 86400, '7d': 7 * 86400, '30d': 30 * 86400 };
    var NS = 'http://www.w3.org/2000/svg';

    var stage, svg, tip, empty, meta, peakEl;
    var points = [];              // [{ t, o, m }] —— 秒级时间戳
    var rangeKey = '24h';
    var geom = null;              // 最近一次绘制的坐标换算，供 hover 用
    var loaded = false;

    function pad2(n) { return n < 10 ? '0' + n : '' + n; }

    function fmtClock(sec) {
        var d = new Date(sec * 1000);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function fmtFull(sec) {
        var d = new Date(sec * 1000);
        return (d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + fmtClock(sec);
    }

    function fmtAxis(sec, key, spanSec) {
        var d = new Date(sec * 1000);
        if (key !== '24h' && spanSec >= 48 * 3600) {
            return (d.getMonth() + 1) + '/' + d.getDate();
        }
        /* 跨度很小时精确到分钟，否则按整点小时显示（采样点代表的就是那个小时） */
        if (spanSec < 2 * 3600) {
            return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        }
        return pad2(d.getHours()) + ':00';
    }

    /* ---------------- 取数 ---------------- */
    function load() {
        fetch(DATA_URL, { cache: 'no-store' })
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(function (data) {
                var raw = (data && data.points) || [];
                points = raw.map(function (p) {
                    return { t: Number(p[0]), o: Number(p[1]), m: Number(p[2]) || SLOTS };
                }).filter(function (p) {
                    return isFinite(p.t) && isFinite(p.o);
                }).sort(function (a, b) {
                    return a.t - b.t;
                });
                loaded = true;
                paint();
            })
            .catch(function () {
                loaded = true;
                points = [];
                meta.textContent = '趋势数据暂时读不到';
                showEmpty('<i class="fas fa-plug-circle-xmark"></i>趋势数据暂时读不到<br>稍后刷新页面试试');
            });
    }

    /* ---------------- 区间切片 / 聚合 ---------------- */
    function series() {
        if (points.length < 1) return [];
        var last = points[points.length - 1].t;
        var from = last - RANGES[rangeKey];
        var raw = points.filter(function (p) { return p.t >= from; });
        if (rangeKey !== '30d') return raw;

        /* 30 天按天平均，30 个点比 720 个点好读 */
        var buckets = {}, order = [];
        raw.forEach(function (p) {
            var d = new Date(p.t * 1000);
            var k = d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
            if (!buckets[k]) {
                buckets[k] = { t: p.t, sum: 0, n: 0 };
                order.push(k);
            }
            buckets[k].sum += p.o;
            buckets[k].n += 1;
        });
        return order.map(function (k) {
            var b = buckets[k];
            return { t: b.t, o: b.sum / b.n, m: SLOTS };
        });
    }

    /* ---------------- 空态 ---------------- */
    function showEmpty(html) {
        empty.innerHTML = html;
        empty.hidden = false;
        svg.innerHTML = '';
        geom = null;
        hideTip();
    }

    function hideEmpty() {
        empty.hidden = true;
    }

    /* ---------------- 绘制 ---------------- */
    function el(name, attrs) {
        var n = document.createElementNS(NS, name);
        if (attrs) {
            for (var k in attrs) {
                if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
            }
        }
        return n;
    }

    function paint() {
        if (!stage) return;

        var data = series();
        if (data.length < 2) {
            meta.textContent = points.length
                ? '已采集 ' + points.length + ' 个点，攒够 2 个就能画曲线'
                : '正在读取采样数据…';
            peakEl.textContent = '';
            showEmpty('<i class="fas fa-chart-simple"></i>采样刚开跑，每小时记一个点<br>攒够 2 个点就会画出曲线');
            return;
        }

        hideEmpty();
        updateMeta(data);

        var W = Math.max(280, stage.clientWidth || 640);
        var H = Math.max(120, stage.clientHeight || 220);
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

        var padL = 30, padR = 12, padT = 14, padB = 24;
        var w = W - padL - padR;
        var h = H - padT - padB;

        var t1 = data[data.length - 1].t;
        var t0 = t1 - RANGES[rangeKey];
        if (rangeKey === '30d') t0 = Math.min(t0, data[0].t);

        /* 数据还没攒够整个区间时，横轴按实际数据收缩，
           否则刚上线的头几天曲线会挤在最右边一条缝里 */
        var dataSpan = t1 - data[0].t;
        if (dataSpan < (t1 - t0) * 0.6) {
            var padSec = Math.max(300, dataSpan * 0.08);
            t0 = data[0].t - padSec;
            t1 = data[data.length - 1].t + padSec;
        }
        if (t1 === t0) t1 = t0 + 1;

        var maxObs = 0;
        data.forEach(function (p) { if (p.o > maxObs) maxObs = p.o; });
        /* 服务器就 7 个位子，Y 轴固定留到 8，曲线不会顶到框 */
        var yMax = Math.max(8, Math.ceil(maxObs / 2) * 2);

        function X(t) { return padL + (t - t0) / (t1 - t0) * w; }
        function Y(v) { return padT + (1 - v / yMax) * h; }

        var out = [];
        out.push('<defs><linearGradient id="trendFillGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop class="trend-stop-top" offset="0" />' +
            '<stop class="trend-stop-bottom" offset="1" />' +
            '</linearGradient></defs>');

        /* 横向网格 + Y 轴标签 */
        var grid = '<g class="trend-grid">';
        var axis = '<g class="trend-axis">';
        for (var i = 0; i <= 4; i++) {
            var v = yMax * i / 4;
            var y = Y(v);
            grid += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) +
                '" y2="' + y.toFixed(1) + '"' + (i === 0 ? ' class="trend-base"' : '') + ' />';
            axis += '<text x="' + (padL - 7) + '" y="' + (y + 3.5).toFixed(1) +
                '" text-anchor="end">' + (i === 0 ? '0' : Math.round(v)) + '</text>';
        }
        grid += '</g>';

        /* X 轴刻度：从最右（最后一次采样）往回推，保证两端都有标签；
           数据跨度比步长还小时均分 4 段，免得只剩一个刻度 */
        var spanSec = t1 - t0;
        var stepH = rangeKey === '24h' ? 5 : (rangeKey === '7d' ? 24 : 24 * 5);
        var stepSec = stepH * 3600;
        var ticks = [];
        if (spanSec < stepSec * 2) {
            for (var ti = 0; ti <= 4; ti++) ticks.push(t0 + spanSec * ti / 4);
        } else {
            for (var tk = t1; tk >= t0 - 1; tk -= stepSec) ticks.push(tk);
        }
        for (var ix = 0; ix < ticks.length; ix++) {
            var tx = X(ticks[ix]);
            var anchor = ix === 0 ? 'end' : (ix === ticks.length - 1 ? 'start' : 'middle');
            axis += '<text x="' + tx.toFixed(1) + '" y="' + (H - 7) +
                '" text-anchor="' + anchor + '">' + fmtAxis(ticks[ix], rangeKey, spanSec) + '</text>';
        }
        axis += '</g>';

        /* 折线 + 面积 */
        var dLine = '';
        data.forEach(function (p, idx) {
            dLine += (idx ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.o).toFixed(1);
        });
        var dArea = dLine +
            'L' + X(data[data.length - 1].t).toFixed(1) + ' ' + Y(0).toFixed(1) +
            'L' + X(data[0].t).toFixed(1) + ' ' + Y(0).toFixed(1) + 'Z';

        out.push(grid);
        out.push('<path class="trend-area" d="' + dArea + '" />');
        out.push('<path class="trend-line" d="' + dLine + '" />');

        /* 点少的时候把点画出来，点多了只留线 */
        if (data.length <= 40) {
            var dots = '';
            data.forEach(function (p) {
                dots += '<circle class="trend-dot" cx="' + X(p.t).toFixed(1) +
                    '" cy="' + Y(p.o).toFixed(1) + '" r="2.6" />';
            });
            out.push('<g>' + dots + '</g>');
        }

        out.push(axis);
        out.push('<line class="trend-ref" id="trendRef" x1="0" y1="' + padT + '" x2="0" y2="' +
            (padT + h) + '" visibility="hidden" />');
        out.push('<circle class="trend-hover-dot" id="trendHover" cx="0" cy="0" r="4" visibility="hidden" />');

        svg.innerHTML = out.join('');

        geom = {
            X: X, Y: Y, data: data, W: W,
            maxObs: maxObs, yMax: yMax, padL: padL, padR: padR
        };
    }

    function updateMeta(data) {
        var last = points[points.length - 1].t;
        var max = 0, maxT = last, sum = 0;
        data.forEach(function (p) {
            sum += p.o;
            if (p.o > max) { max = p.o; maxT = p.t; }
        });
        var avg = sum / data.length;
        var stale = (Date.now() / 1000 - last) > 3 * 3600;
        /* 30 天是按天平均后的曲线，措辞要说清是日均，别让人以为是瞬时峰值 */
        var dayMean = rangeKey === '30d';

        meta.innerHTML = '截至 ' + fmtFull(last) +
            ' · ' + (dayMean ? '日均最高 ' : '峰值 ') + Math.round(max) + ' 人（' + fmtFull(maxT) + '）' +
            (stale ? ' · <span style="color:var(--accent-orange)">数据滞后</span>' : '');
        peakEl.innerHTML = (dayMean ? '日均 ' : '平均 ') + '<b>' + avg.toFixed(1) + '</b> 人 · ' +
            data.length + ' 个采样点';
    }

    /* ---------------- hover ---------------- */
    function hideTip() {
        if (tip) tip.hidden = true;
        var ref = svg && svg.querySelector('#trendRef');
        var hov = svg && svg.querySelector('#trendHover');
        if (ref) ref.setAttribute('visibility', 'hidden');
        if (hov) hov.setAttribute('visibility', 'hidden');
    }

    function onMove(ev) {
        if (!geom || !geom.data.length) return;

        var rect = stage.getBoundingClientRect();
        var mx = ev.clientX - rect.left;
        var best = null, bestDx = 1e9;

        geom.data.forEach(function (p) {
            var dx = Math.abs(geom.X(p.t) - mx);
            if (dx < bestDx) { bestDx = dx; best = p; }
        });
        if (!best || bestDx > 48) { hideTip(); return; }

        var px = geom.X(best.t);
        var py = geom.Y(best.o);

        var ref = svg.querySelector('#trendRef');
        var hov = svg.querySelector('#trendHover');
        if (ref) {
            ref.setAttribute('x1', px);
            ref.setAttribute('x2', px);
            ref.setAttribute('visibility', 'visible');
        }
        if (hov) {
            hov.setAttribute('cx', px);
            hov.setAttribute('cy', py);
            hov.setAttribute('visibility', 'visible');
        }

        tip.innerHTML = '<b>' + (Number.isInteger(best.o) ? best.o : best.o.toFixed(1)) +
            '</b> 人<span class="tt-time">' + fmtFull(best.t) + '</span>';
        tip.hidden = false;

        var half = (tip.offsetWidth || 80) / 2;
        var left = Math.max(half + 2, Math.min(geom.W - half - 2, px));
        tip.style.left = left + 'px';
        tip.style.top = Math.max(28, py - 10) + 'px';
    }

    /* ---------------- 区间切换 ---------------- */
    function bindTabs() {
        var tabs = document.querySelectorAll('.trend-tab');
        if (!tabs.length) return;
        Array.prototype.forEach.call(tabs, function (btn) {
            btn.addEventListener('click', function () {
                var key = btn.getAttribute('data-range');
                if (!RANGES[key] || key === rangeKey) return;
                rangeKey = key;
                Array.prototype.forEach.call(tabs, function (b) {
                    var on = b === btn;
                    b.classList.toggle('active', on);
                    b.setAttribute('aria-selected', on ? 'true' : 'false');
                });
                hideTip();
                paint();
            });
        });
    }

    /* ---------------- 启动 ---------------- */
    function boot() {
        stage = document.getElementById('trendStage');
        if (!stage) return;                       /* 只有首页有这块 */

        svg = document.getElementById('trendSvg');
        tip = document.getElementById('trendTip');
        empty = document.getElementById('trendEmpty');
        meta = document.getElementById('trendMeta');
        peakEl = document.getElementById('trendPeak');

        bindTabs();
        load();

        stage.addEventListener('mousemove', onMove);
        stage.addEventListener('mouseleave', hideTip);

        var rt = null;
        window.addEventListener('resize', function () {
            clearTimeout(rt);
            rt = setTimeout(function () { if (loaded) paint(); }, 140);
        });

        /* 页面长开时悄悄更新，不打断阅读 */
        setInterval(function () {
            fetch(DATA_URL, { cache: 'no-store' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (d) {
                    if (!d || !d.points) return;
                    var next = d.points.map(function (p) {
                        return { t: Number(p[0]), o: Number(p[1]), m: Number(p[2]) || SLOTS };
                    }).filter(function (p) { return isFinite(p.t) && isFinite(p.o); });
                    if (next.length !== points.length) {
                        points = next.sort(function (a, b) { return a.t - b.t; });
                        paint();
                    }
                })
                .catch(function () { /* 静默失败 */ });
        }, 10 * 60 * 1000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
