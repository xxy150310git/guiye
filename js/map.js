/* ============================================================
   筑城记 Wiki · 交互式服务器地图
   纯前端 Canvas 实现：坐标网格 / 拖拽缩放 / 两点测距 / 覆盖圈
   ============================================================ */
(function () {
    'use strict';

    var canvas = document.getElementById('mapCanvas');
    if (!canvas || !canvas.getContext) return;

    var stage = document.getElementById('mapStage');
    var ctx = canvas.getContext('2d');

    /* ============================================================
       1. 地图数据 —— 补充点位只需要动这里
       type: spawn(主城) / town(城镇) / rail(车站) / metro(地铁站) / poi(其它)
       ============================================================ */
    var MAP_DATA = {
        pois: [
            {
                name: '主城 / 出生点',
                x: 72,
                z: 32,
                type: 'spawn',
                desc: '全服默认出生点与中央广场所在，坐标 X=72、Z=32。新人第一次进服会被送到这里。'
            }
            /* 补充示例（去掉注释即可生效）：
            , {
                name: '示例镇',
                x: 1200,
                z: -800,
                type: 'town',
                desc: '城镇登记于 2026-12，中心有高铁站。'
            },
            , {
                name: '示例车站',
                x: 1500,
                z: -800,
                type: 'rail',
                desc: '东西干线中途站，站台高 70 层。'
            }
            */
        ],

        /* 线路：points 是 [x, z] 数组，按顺序连线 */
        lines: [
            /* 示例：
            {
                name: '东西干线',
                type: 'rail',
                points: [[-2000, 0], [0, 0], [2000, 0]]
            }
            */
        ]
    };

    var COLORS = {
        spawn: '#2d7aff',
        town: '#2da44e',
        rail: '#d4a72c',
        metro: '#8250df',
        poi: '#6a7a8a'
    };

    /* 画布颜色跟着主题走：深色下换成暗底亮字，不然整块白板太刺眼 */
    var PAL_LIGHT = {
        bg: '#f8fafc',
        gridMinor: '#eceff3',
        gridMajor: '#dde2e8',
        tick: '#93a1ae',
        labelBg: 'rgba(255,255,255,0.94)',
        labelBorder: 'rgba(30,34,41,0.08)',
        labelText: '#1e2229',
        labelSoft: '#3d444d',
        ink: '#1e2229',
        halo: '#ffffff',
        muted: '#6a7a8a'
    };

    var PAL_DARK = {
        bg: '#171b21',
        gridMinor: '#242b34',
        gridMajor: '#2f3843',
        tick: '#7f8c9a',
        labelBg: 'rgba(27,32,39,0.94)',
        labelBorder: 'rgba(255,255,255,0.14)',
        labelText: '#e6edf3',
        labelSoft: '#b9c2cc',
        ink: '#e6edf3',
        halo: '#171b21',
        muted: '#93a1ae'
    };

    function isDark() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function PAL() {
        return isDark() ? PAL_DARK : PAL_LIGHT;
    }

    var FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    var TAU = Math.PI * 2;

    /* ============================================================
       2. 视图与交互状态
       ============================================================ */
    var DEFAULT_SCALE = 0.42;
    var MIN_SCALE = 0.05;
    var MAX_SCALE = 14;

    var view = { x: 72, z: 32, scale: DEFAULT_SCALE };
    var W = 0, H = 0, dpr = 1;

    var tool = 'pan';
    var ruler = { a: null, b: null };
    var ring = { center: null };
    var hoverPoi = null;
    var flash = null;

    var pointers = new Map();
    var drag = null;
    var pinch = null;

    /* ============================================================
       3. 坐标换算
       ============================================================ */
    function toScreen(wx, wz) {
        return [
            (wx - view.x) * view.scale + W / 2,
            (wz - view.z) * view.scale + H / 2
        ];
    }

    function toWorld(sx, sy) {
        return [
            (sx - W / 2) / view.scale + view.x,
            (sy - H / 2) / view.scale + view.z
        ];
    }

    function localPoint(e) {
        var rect = canvas.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top];
    }

    function clamp(v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function hexA(hex, alpha) {
        var n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    /* ============================================================
       4. 绘制基础件
       ============================================================ */
    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    function drawLabel(x, y, text, opts) {
        opts = opts || {};
        var size = opts.size || 11;
        var weight = opts.weight || 600;
        ctx.font = weight + ' ' + size + 'px ' + FONT;
        var w = ctx.measureText(text).width;
        var padX = 5;
        var h = size + 7;
        var bx = x - padX;
        var by = y - size - 2;

        ctx.fillStyle = opts.bg || PAL().labelBg;
        roundRect(bx, by, w + padX * 2, h, 4);
        ctx.fill();
        ctx.strokeStyle = opts.border || PAL().labelBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = opts.color || PAL().labelText;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(text, x, y);
        return { w: w + padX * 2, h: h };
    }

    /* ============================================================
       5. 网格
       ============================================================ */
    function gridStep() {
        var target = 88 / view.scale;
        if (target <= 1) return 1;
        var e = Math.round(Math.log(target) / Math.LN2);
        return Math.pow(2, Math.max(0, e));
    }

    function drawGrid() {
        var step = gridStep();
        var halfW = W / (2 * view.scale);
        var halfZ = H / (2 * view.scale);
        var left = view.x - halfW, right = view.x + halfW;
        var top = view.z - halfZ, bottom = view.z + halfZ;

        var gx, sx, sy;

        /* 次网格 */
        var minor = step / 2;
        if (minor * view.scale >= 30) {
            ctx.strokeStyle = PAL().gridMinor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (gx = Math.ceil(left / minor) * minor; gx <= right; gx += minor) {
                sx = Math.round((gx - view.x) * view.scale + W / 2) + 0.5;
                ctx.moveTo(sx, 0);
                ctx.lineTo(sx, H);
            }
            for (gx = Math.ceil(top / minor) * minor; gx <= bottom; gx += minor) {
                sy = Math.round((gx - view.z) * view.scale + H / 2) + 0.5;
                ctx.moveTo(0, sy);
                ctx.lineTo(W, sy);
            }
            ctx.stroke();
        }

        /* 主网格 */
        ctx.strokeStyle = PAL().gridMajor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (gx = Math.ceil(left / step) * step; gx <= right; gx += step) {
            sx = Math.round((gx - view.x) * view.scale + W / 2) + 0.5;
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, H);
        }
        for (gx = Math.ceil(top / step) * step; gx <= bottom; gx += step) {
            sy = Math.round((gx - view.z) * view.scale + H / 2) + 0.5;
            ctx.moveTo(0, sy);
            ctx.lineTo(W, sy);
        }
        ctx.stroke();

        /* 坐标轴 */
        var ax = Math.round((0 - view.x) * view.scale + W / 2) + 0.5;
        var az = Math.round((0 - view.z) * view.scale + H / 2) + 0.5;
        ctx.strokeStyle = 'rgba(45,122,255,0.35)';
        ctx.lineWidth = 1.5;
        if (ax > -1 && ax < W + 1) {
            ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, H); ctx.stroke();
        }
        if (az > -1 && az < H + 1) {
            ctx.beginPath(); ctx.moveTo(0, az); ctx.lineTo(W, az); ctx.stroke();
        }

        /* 刻度标签 */
        ctx.font = '500 10px ' + FONT;
        ctx.fillStyle = PAL().tick;
        ctx.textBaseline = 'alphabetic';
        var xLabels = 0;
        for (gx = Math.ceil(left / step) * step; gx <= right; gx += step) {
            if (xLabels++ > 24) break;
            sx = (gx - view.x) * view.scale + W / 2;
            ctx.fillText(String(gx), sx + 3, 12);
        }
        var zLabels = 0;
        for (gx = Math.ceil(top / step) * step; gx <= bottom; gx += step) {
            if (zLabels++ > 24) break;
            sy = (gx - view.z) * view.scale + H / 2;
            ctx.fillText(String(gx), 5, sy - 3);
        }
    }

    /* ============================================================
       6. 线路 / 覆盖圈 / 测距 / POI
       ============================================================ */
    function drawLines() {
        (MAP_DATA.lines || []).forEach(function (ln) {
            if (!ln.points || ln.points.length < 2) return;
            var color = COLORS[ln.type] || COLORS.rail;

            ctx.beginPath();
            ln.points.forEach(function (pt, i) {
                var s = toScreen(pt[0], pt[1]);
                if (i === 0) ctx.moveTo(s[0], s[1]);
                else ctx.lineTo(s[0], s[1]);
            });
            ctx.strokeStyle = hexA(PAL().halo, 0.9);
            ctx.lineWidth = 7;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.stroke();
        });
    }

    function drawRing() {
        if (!ring.center) return;
        var c = toScreen(ring.center[0], ring.center[1]);
        var specs = [
            { r: 1024, color: '#cf222e', label: '1024 格' },
            { r: 512, color: '#d4a72c', label: '512 格' }
        ];

        specs.forEach(function (sp) {
            var px = sp.r * view.scale;
            if (px < 2) return;
            ctx.beginPath();
            ctx.arc(c[0], c[1], px, 0, TAU);
            ctx.fillStyle = hexA(sp.color, 0.05);
            ctx.fill();
            ctx.setLineDash([7, 5]);
            ctx.strokeStyle = hexA(sp.color, 0.75);
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.setLineDash([]);

            /* 半径标注 */
            ctx.beginPath();
            ctx.moveTo(c[0], c[1]);
            ctx.lineTo(c[0] + px, c[1]);
            ctx.strokeStyle = hexA(sp.color, 0.45);
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.setLineDash([]);

            drawLabel(c[0] + px * 0.62, c[1] - 4, sp.label, {
                size: 10, weight: 700, color: sp.color
            });
        });

        /* 中心点 */
        ctx.beginPath();
        ctx.arc(c[0], c[1], 5, 0, TAU);
        ctx.fillStyle = PAL().ink;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PAL().halo;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(c[0] - 12, c[1]);
        ctx.lineTo(c[0] + 12, c[1]);
        ctx.moveTo(c[0], c[1] - 12);
        ctx.lineTo(c[0], c[1] + 12);
        ctx.strokeStyle = hexA(PAL().ink, 0.35);
        ctx.lineWidth = 1;
        ctx.stroke();

        drawLabel(c[0] + 10, c[1] - 14, '中心 ' + Math.round(ring.center[0]) + ', ' + Math.round(ring.center[1]), {
            size: 10, weight: 600, color: PAL().labelSoft
        });
    }

    function drawRuler() {
        if (!ruler.a) return;
        var a = toScreen(ruler.a[0], ruler.a[1]);
        var b = ruler.b ? toScreen(ruler.b[0], ruler.b[1]) : null;

        [[a, '#cf222e'], [b, '#cf222e']].forEach(function (pair) {
            if (!pair[0]) return;
            ctx.beginPath();
            ctx.arc(pair[0][0], pair[0][1], 4.5, 0, TAU);
            ctx.fillStyle = pair[1];
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = PAL().halo;
            ctx.stroke();
        });

        if (!b) return;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#cf222e';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);

        var dx = ruler.b[0] - ruler.a[0];
        var dz = ruler.b[1] - ruler.a[1];
        var dist = Math.sqrt(dx * dx + dz * dz);
        var mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

        ctx.font = '700 13px ' + FONT;
        var t1 = Math.round(dist) + ' 格';
        var t2 = 'ΔX ' + Math.round(Math.abs(dx)) + ' · ΔZ ' + Math.round(Math.abs(dz));
        var w1 = ctx.measureText(t1).width;
        ctx.font = '500 10px ' + FONT;
        var w2 = ctx.measureText(t2).width;
        var boxW = Math.max(w1, w2) + 16;
        var boxH = 38;

        ctx.fillStyle = PAL().labelBg;
        roundRect(mid[0] - boxW / 2, mid[1] - boxH / 2, boxW, boxH, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(207,34,46,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '700 13px ' + FONT;
        ctx.fillStyle = '#cf222e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(t1, mid[0], mid[1] - 2);
        ctx.font = '500 10px ' + FONT;
        ctx.fillStyle = PAL().muted;
        ctx.fillText(t2, mid[0], mid[1] + 12);
        ctx.textAlign = 'left';
    }

    function drawPois() {
        MAP_DATA.pois.forEach(function (p) {
            var s = toScreen(p.x, p.z);
            if (s[0] < -80 || s[0] > W + 80 || s[1] < -80 || s[1] > H + 80) return;
            var c = COLORS[p.type] || COLORS.poi;
            var isHover = hoverPoi === p;

            ctx.beginPath();
            ctx.arc(s[0], s[1], isHover ? 13 : 9, 0, TAU);
            ctx.fillStyle = hexA(c, isHover ? 0.28 : 0.16);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(s[0], s[1], isHover ? 6.5 : 5.5, 0, TAU);
            ctx.fillStyle = c;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = PAL().halo;
            ctx.stroke();

            drawLabel(s[0] + 11, s[1] + 4, p.name, {
                size: 11, weight: 600, color: PAL().labelText
            });
        });

        /* 定位闪烁 */
        if (flash) {
            var f = toScreen(flash.x, flash.z);
            ctx.beginPath();
            ctx.arc(f[0], f[1], flash.r, 0, TAU);
            ctx.strokeStyle = 'rgba(45,122,255,' + flash.alpha + ')';
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }
    }

    /* ============================================================
       7. 比例尺
       ============================================================ */
    function drawScaleBar() {
        var steps = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384];
        var pick = steps[0];
        for (var i = 0; i < steps.length; i++) {
            if (steps[i] * view.scale <= 150) pick = steps[i];
        }
        var px = pick * view.scale;
        if (px < 24) return;

        var x0 = W - px - 18;
        var y0 = H - 22;

        ctx.fillStyle = PAL().labelBg;
        roundRect(x0 - 8, y0 - 20, px + 16, 32, 5);
        ctx.fill();
        ctx.strokeStyle = PAL().labelBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + px, y0);
        ctx.moveTo(x0, y0 - 4);
        ctx.lineTo(x0, y0 + 4);
        ctx.moveTo(x0 + px, y0 - 4);
        ctx.lineTo(x0 + px, y0 + 4);
        ctx.strokeStyle = '#6a7a8a';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = '600 10px ' + FONT;
        ctx.fillStyle = '#3d444d';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(pick + ' 格', x0 + px / 2, y0 - 6);
        ctx.textAlign = 'left';
    }

    /* ============================================================
       8. 主绘制
       ============================================================ */
    function draw() {
        if (!W || !H) return;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = PAL().bg;
        ctx.fillRect(0, 0, W, H);

        drawGrid();
        drawLines();
        drawRing();
        drawRuler();
        drawPois();
        drawScaleBar();

        updateHud();
    }

    /* ============================================================
       9. HUD
       ============================================================ */
    var hudCoords = document.getElementById('hudCoords');
    var hudScale = document.getElementById('hudScale');
    var tipText = document.getElementById('mapTipText');

    function updateHud(sx, sy) {
        /* 比例尺每次都刷新；坐标只在有指针位置时刷新 */
        if (hudScale) hudScale.textContent = '1 格 = ' + view.scale.toFixed(2) + ' px';
        if (sx === undefined) return;
        var w = toWorld(sx, sy);
        if (hudCoords) hudCoords.textContent = 'X ' + Math.round(w[0]) + ' · Z ' + Math.round(w[1]);
    }

    function setTip(t) {
        if (tipText) tipText.textContent = t;
    }

    /* ============================================================
       10. 尺寸
       ============================================================ */
    function resize() {
        var rect = stage ? stage.getBoundingClientRect() : canvas.getBoundingClientRect();
        W = Math.max(1, Math.round(rect.width));
        H = Math.max(1, Math.round(rect.height));
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
    }

    /* ============================================================
       11. 缩放
       ============================================================ */
    function zoomAt(sx, sy, factor) {
        var before = toWorld(sx, sy);
        view.scale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
        var after = toWorld(sx, sy);
        view.x += before[0] - after[0];
        view.z += before[1] - after[1];
        draw();
    }

    function centerOn(x, z, scale) {
        view.x = x;
        view.z = z;
        if (scale) view.scale = clamp(scale, MIN_SCALE, MAX_SCALE);
        flash = { x: x, z: z, r: 6, alpha: 0.9 };
        animateFlash();
        draw();
    }

    function animateFlash() {
        if (!flash) return;
        var start = Date.now();
        (function tick() {
            if (!flash) return;
            var t = (Date.now() - start) / 900;
            if (t >= 1) {
                flash = null;
                draw();
                return;
            }
            flash.r = 6 + t * 42;
            flash.alpha = 0.9 * (1 - t);
            draw();
            window.requestAnimationFrame(tick);
        })();
    }

    /* ============================================================
       12. 交互事件
       ============================================================ */
    canvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        var p = localPoint(e);
        zoomAt(p[0], p[1], e.deltaY < 0 ? 1.16 : 1 / 1.16);
    }, { passive: false });

    canvas.addEventListener('pointerdown', function (e) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.size === 2) {
            drag = null;
            initPinch();
            return;
        }

        var p = localPoint(e);
        drag = {
            id: e.pointerId,
            sx: p[0],
            sy: p[1],
            vx: view.x,
            vz: view.z,
            moved: false
        };
        if (e.pointerType === 'touch') canvas.style.cursor = 'grabbing';
    });

    function initPinch() {
        var pts = Array.from(pointers.values());
        var rect = canvas.getBoundingClientRect();
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        var mx = (pts[0].x + pts[1].x) / 2 - rect.left;
        var my = (pts[0].y + pts[1].y) / 2 - rect.top;
        setPinch(d, mx, my);
    }

    function setPinch(d, mx, my) {
        pinch = { d: d, scale: view.scale, world: toWorld(mx, my), mx: mx, my: my };
    }

    window.addEventListener('pointermove', function (e) {
        if (pointers.has(e.pointerId)) {
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        /* 双指缩放 */
        if (pinch && pointers.size === 2) {
            var pts = Array.from(pointers.values());
            var rect = canvas.getBoundingClientRect();
            var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
            var mx = (pts[0].x + pts[1].x) / 2 - rect.left;
            var my = (pts[0].y + pts[1].y) / 2 - rect.top;
            var s = clamp(pinch.scale * (d / pinch.d), MIN_SCALE, MAX_SCALE);
            view.scale = s;
            view.x = pinch.world[0] - (mx - W / 2) / s;
            view.z = pinch.world[1] - (my - H / 2) / s;
            draw();
            return;
        }

        /* 拖动 */
        if (drag && e.pointerId === drag.id) {
            var p = localPoint(e);
            var dx = p[0] - drag.sx;
            var dy = p[1] - drag.sy;
            if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
            if (drag.moved) {
                view.x = drag.vx - dx / view.scale;
                view.z = drag.vz - dy / view.scale;
                draw();
            }
            updateHud(p[0], p[1]);
            return;
        }

        /* 悬停 */
        var q = localPoint(e);
        var w = toWorld(q[0], q[1]);
        updateHud(q[0], q[1]);
        var hit = hitTest(w[0], w[1], q[0], q[1]);
        if (hit !== hoverPoi) {
            hoverPoi = hit;
            canvas.style.cursor = hit ? 'pointer' : (tool === 'pan' ? 'grab' : 'crosshair');
            draw();
        }
    });

    window.addEventListener('pointerup', function (e) {
        pointers.delete(e.pointerId);

        if (pointers.size < 2) pinch = null;

        if (!drag || e.pointerId !== drag.id) return;

        var p = localPoint(e);
        var wasClick = !drag.moved;
        drag = null;
        canvas.style.cursor = tool === 'pan' ? 'grab' : 'crosshair';

        if (wasClick) handleClick(p[0], p[1]);
    });

    window.addEventListener('pointercancel', function (e) {
        pointers.delete(e.pointerId);
        drag = null;
        pinch = null;
    });

    function hitTest(wx, wz, sx, sy) {
        var best = null;
        var bestScreen = 18;
        MAP_DATA.pois.forEach(function (p) {
            var s = toScreen(p.x, p.z);
            var sd = Math.hypot(s[0] - sx, s[1] - sy);
            if (sd <= bestScreen) {
                bestScreen = sd;
                best = p;
            }
        });
        return best;
    }

    function handleClick(sx, sy) {
        var w = toWorld(sx, sy);
        var wx = Math.round(w[0]);
        var wz = Math.round(w[1]);

        if (tool === 'ruler') {
            if (!ruler.a || ruler.b) {
                ruler.a = [wx, wz];
                ruler.b = null;
                setTip('已记录第一个点，再点一下量距离');
            } else {
                ruler.b = [wx, wz];
                var dx = ruler.b[0] - ruler.a[0];
                var dz = ruler.b[1] - ruler.a[1];
                setTip('直线距离 ' + Math.round(Math.sqrt(dx * dx + dz * dz)) + ' 格（再点一次重新测量）');
            }
            draw();
            return;
        }

        if (tool === 'radius') {
            ring.center = [wx, wz];
            setTip('覆盖圈中心 ' + wx + ', ' + wz + '：红圈 1024 格 / 黄圈 512 格');
            draw();
            return;
        }

        /* 平移模式：点 POI 弹信息卡 */
        var hit = hitTest(w[0], w[1], sx, sy);
        if (hit) showPoi(hit);
    }

    /* ============================================================
       13. POI 信息卡
       ============================================================ */
    var poiCard = document.getElementById('poiCard');
    var poiTitle = document.getElementById('poiTitle');
    var poiCoord = document.getElementById('poiCoord');
    var poiDesc = document.getElementById('poiDesc');
    var poiCopy = document.getElementById('poiCopy');
    var poiClose = document.getElementById('poiClose');
    var currentPoi = null;

    function showPoi(p) {
        currentPoi = p;
        if (poiTitle) poiTitle.textContent = p.name;
        if (poiCoord) poiCoord.textContent = 'X ' + p.x + ' · Z ' + p.z;
        if (poiDesc) poiDesc.textContent = p.desc || '暂无说明';
        if (poiCard) poiCard.hidden = false;
    }

    if (poiClose) {
        poiClose.addEventListener('click', function () {
            if (poiCard) poiCard.hidden = true;
            currentPoi = null;
        });
    }

    if (poiCopy) {
        poiCopy.addEventListener('click', function () {
            if (!currentPoi) return;
            var text = currentPoi.x + ' ' + currentPoi.z;
            var done = function () {
                poiCopy.classList.add('done');
                poiCopy.innerHTML = '<i class="fas fa-check"></i> 已复制';
                setTimeout(function () {
                    poiCopy.classList.remove('done');
                    poiCopy.innerHTML = '<i class="fas fa-copy"></i> 复制坐标';
                }, 1500);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(done);
            } else {
                done();
            }
        });
    }

    /* ============================================================
       14. 工具栏
       ============================================================ */
    var toolBtns = document.querySelectorAll('.map-btn[data-tool]');
    toolBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
            toolBtns.forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            tool = btn.getAttribute('data-tool');

            if (tool === 'pan') {
                setTip('按住拖动可平移，滚轮缩放');
                canvas.style.cursor = 'grab';
            } else if (tool === 'ruler') {
                ruler = { a: null, b: null };
                setTip('点两个点，测量直线距离');
                canvas.style.cursor = 'crosshair';
            } else {
                ring = { center: null };
                setTip('点一下城镇中心，检查 1024 / 512 格覆盖');
                canvas.style.cursor = 'crosshair';
            }
            draw();
        });
    });

    var btnZoomIn = document.getElementById('zoomIn');
    var btnZoomOut = document.getElementById('zoomOut');
    var btnReset = document.getElementById('mapReset');
    var btnClear = document.getElementById('clearMarks');

    if (btnZoomIn) btnZoomIn.addEventListener('click', function () { zoomAt(W / 2, H / 2, 1.35); });
    if (btnZoomOut) btnZoomOut.addEventListener('click', function () { zoomAt(W / 2, H / 2, 1 / 1.35); });
    if (btnReset) {
        btnReset.addEventListener('click', function () {
            view.x = 72;
            view.z = 32;
            view.scale = DEFAULT_SCALE;
            setTip('已回到主城视图');
            draw();
        });
    }
    if (btnClear) {
        btnClear.addEventListener('click', function () {
            ruler = { a: null, b: null };
            ring = { center: null };
            setTip('已清除测距与覆盖圈');
            draw();
        });
    }

    /* ============================================================
       15. 坐标定位
       ============================================================ */
    var gotoForm = document.getElementById('gotoForm');
    if (gotoForm) {
        gotoForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var gx = parseFloat(document.getElementById('gotoX').value) || 0;
            var gz = parseFloat(document.getElementById('gotoZ').value) || 0;
            centerOn(gx, gz, Math.max(view.scale, 0.8));
            setTip('已定位到 ' + Math.round(gx) + ', ' + Math.round(gz));
        });
    }

    /* ============================================================
       16. POI 列表
       ============================================================ */
    function renderPoiList() {
        var list = document.getElementById('poiList');
        if (!list) return;

        if (!MAP_DATA.pois.length) {
            list.innerHTML = '<div class="poi-empty">还没有录入点位，可在 js/map.js 的 MAP_DATA.pois 中添加。</div>';
            return;
        }

        list.innerHTML = '';
        MAP_DATA.pois.forEach(function (p) {
            var c = COLORS[p.type] || COLORS.poi;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'poi-item';
            btn.innerHTML =
                '<i class="poi-dot" style="background:' + c + '"></i>' +
                '<span class="poi-name">' + p.name + '</span>' +
                '<span class="poi-xyz">' + p.x + ', ' + p.z + '</span>';
            btn.addEventListener('click', function () {
                centerOn(p.x, p.z, Math.max(view.scale, 1));
                showPoi(p);
            });
            list.appendChild(btn);
        });
    }

    /* ============================================================
       17. 实时地图（config.js 的 map.url）
       ============================================================ */
    (function liveMap() {
        var cfg = window.WIKI_CONFIG || {};
        var url = cfg.map && cfg.map.url;
        if (!url) return;

        var notice = document.getElementById('mapNotice');
        var slot = document.getElementById('liveMapSlot');
        var group = document.getElementById('liveGroup');
        var btnLive = document.getElementById('btnLive');
        var wrap = document.getElementById('liveWrap');
        var frame = document.getElementById('liveFrame');
        var openLink = document.getElementById('liveOpen');
        var btnBack = document.getElementById('btnBackSchematic');
        var toolbar = document.querySelector('.map-toolbar');
        var legend = document.querySelector('.map-legend-row');

        /* https 页面里嵌 http 地图，会被浏览器当作混合内容拦截 */
        var mixed = location.protocol === 'https:' && url.indexOf('http://') === 0;
        var embeddable = !mixed;

        if (openLink) openLink.href = url;
        if (notice) notice.classList.add('has-live');

        if (slot) {
            if (mixed) {
                slot.innerHTML = '实时地图地址是 http，而本页是 https，浏览器会拦截内嵌，请 <a href="' +
                    url + '" target="_blank" rel="noopener" class="link-icon">新窗口打开</a>。';
            } else {
                slot.innerHTML = '实时渲染地图已接入，可点工具栏「实时地图」内嵌浏览，或 <a href="' +
                    url + '" target="_blank" rel="noopener" class="link-icon">新窗口打开</a>。';
            }
        }

        if (group) group.hidden = !embeddable;

        function showLive() {
            if (!embeddable) {
                window.open(url, '_blank', 'noopener');
                return;
            }
            if (frame && !frame.getAttribute('src')) frame.src = url;
            if (wrap) wrap.hidden = false;
            if (stage) stage.hidden = true;
            if (toolbar) toolbar.hidden = true;
            if (legend) legend.hidden = true;
        }

        function showSchematic() {
            if (wrap) wrap.hidden = true;
            if (stage) {
                stage.hidden = false;
                resize();
            }
            if (toolbar) toolbar.hidden = false;
            if (legend) legend.hidden = false;
        }

        if (btnLive) btnLive.addEventListener('click', showLive);
        if (btnBack) btnBack.addEventListener('click', showSchematic);

        /* map.html?live=1 可直接进入实时模式 */
        if (/[?&]live=1/.test(location.search) && embeddable) showLive();
    })();

    /* ============================================================
       18. 启动
       ============================================================ */
    if (stage && window.ResizeObserver) {
        new ResizeObserver(function () { resize(); }).observe(stage);
    } else {
        window.addEventListener('resize', resize);
    }

    canvas.style.cursor = 'grab';
    renderPoiList();
    resize();

    /* 主题切换时重画面布 */
    window.addEventListener('guiye:theme', function () { draw(); });
    setTip('按住拖动可平移，滚轮缩放');

})();
