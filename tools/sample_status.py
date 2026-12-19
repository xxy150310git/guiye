# -*- coding: utf-8 -*-
"""采样一次服务器在线人数，写入 data/status-history.json（首页「在线趋势」的数据源）。

本地手动跑：
    python tools/sample_status.py

线上由 GitHub Actions 每小时跑一次（.github/workflows/status-history.yml），
数据文件直接提交到主分支，页面同源读取，不依赖第三方接口的 CORS。

数据格式（points 每行一个点，方便 git diff 只看增减）：
    {
      "v": 1,
      "host": "zjt.rainplay.cn:59372",
      "slots": 7,
      "updated": 1765512000,
      "points": [[1765512000, 3, 7], ...]   # [时间戳, 在线人数, 上限]
    }
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request

DEFAULT_HOST = 'zjt.rainplay.cn'
DEFAULT_PORT = 59372
DEFAULT_SLOTS = 7
KEEP_DAYS = 30
MIN_GAP = 5 * 60           # 距上次采样不足 5 分钟就跳过，防补跑/重复触发刷出密集点


def http_json(url, timeout=20):
    req = urllib.request.Request(url, headers={
        'User-Agent': 'guiye-wiki-status-sampler/1.0 (+https://gy-wiki.cc.cd/)',
        'Accept': 'application/json',
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8'))


def fetch_once(url, slots):
    """请求一个状态接口，返回 (online, slots)；接口不可用则抛异常。"""
    j = http_json(url)
    if not j.get('online'):
        return 0, slots                       # 接口明确说服务器离线
    p = j.get('players') or {}
    try:
        online = int(p.get('online') or 0)
    except (TypeError, ValueError):
        online = 0
    try:
        peak = int(p.get('max') or 0) or slots
    except (TypeError, ValueError):
        peak = slots
    return online, peak


def sample(host, port):
    """主接口 mcstatus.io，备接口 mcsrvstat.us。全挂返回 None。"""
    key = '%s:%d' % (host, port)
    for name, url in (
        ('mcstatus.io', 'https://api.mcstatus.io/v2/status/java/' + key),
        ('mcsrvstat.us', 'https://api.mcsrvstat.us/3/' + key),
    ):
        try:
            return fetch_once(url, DEFAULT_SLOTS)
        except Exception as exc:              # noqa: BLE001 —— 备用接口就是用来兜的
            print('[warn] %s 不可用：%s' % (name, exc), file=sys.stderr)
    return None


def load_points(path):
    try:
        with open(path, encoding='utf-8') as fp:
            data = json.load(fp)
        return [p for p in (data.get('points') or [])
                if isinstance(p, list) and len(p) >= 3]
    except FileNotFoundError:
        return []
    except Exception as exc:                  # noqa: BLE001
        print('[warn] 旧数据读取失败，按空数据处理：%s' % exc, file=sys.stderr)
        return []


def render(doc):
    lines = []
    for t, online, peak in doc['points']:
        o = 'null' if online is None else str(int(online))
        m = 'null' if peak is None else str(int(peak))
        lines.append('    [%d, %s, %s]' % (int(t), o, m))
    return (
        '{\n'
        '  "v": 1,\n'
        '  "host": "%s",\n'
        '  "slots": %d,\n'
        '  "updated": %d,\n'
        '  "points": [\n%s\n  ]\n'
        '}\n'
    ) % (doc['host'], doc['slots'], doc['updated'], ',\n'.join(lines))


def main():
    ap = argparse.ArgumentParser(description='采样筑城记服务器在线人数')
    ap.add_argument('--host', default=DEFAULT_HOST)
    ap.add_argument('--port', type=int, default=DEFAULT_PORT)
    ap.add_argument('--keep-days', type=int, default=KEEP_DAYS)
    ap.add_argument('--out', default=os.path.join(
        os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'status-history.json'))
    ap.add_argument('--force', action='store_true', help='忽略 12 分钟间隔限制')
    args = ap.parse_args()

    out = os.path.abspath(args.out)
    now = int(time.time())
    cutoff = now - args.keep_days * 86400

    points = [p for p in load_points(out) if int(p[0]) >= cutoff]
    points.sort(key=lambda p: int(p[0]))

    if points and not args.force and now - int(points[-1][0]) < MIN_GAP:
        print('距上次采样不足 %d 秒，跳过' % MIN_GAP)
        return 0

    got = sample(args.host, args.port)
    if got is None:
        print('所有状态接口都不可用，本次不写入（保留旧数据）')
        return 0

    online, slots = got
    points.append([now, online, slots])

    doc = {
        'host': '%s:%d' % (args.host, args.port),
        'slots': slots or DEFAULT_SLOTS,
        'updated': now,
        'points': points,
    }
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8', newline='\n') as fp:
        fp.write(render(doc))

    print('已写入 %d 个采样点 → %s' % (len(points), out))
    print('本次：在线 %d / %d' % (online, slots))
    return 0


if __name__ == '__main__':
    sys.exit(main())
