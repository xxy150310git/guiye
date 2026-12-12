# -*- coding: utf-8 -*-
"""
生成全站搜索索引 search-index.json，并给 rules.html 的每条规则补上锚点 id。

用法：python tools/build_search_index.py
在仓库根目录执行，会：
  1. 依次为 rules.html 里 38 个 .rule-card 补 id="rule-N"（幂等，已存在则跳过）
  2. 解析各页面，输出 search-index.json
"""
import io
import json
import os
import re
import html as htmllib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

def read(name):
    return io.open(os.path.join(ROOT, name), encoding="utf-8").read()

def write(name, text):
    io.open(os.path.join(ROOT, name), "w", encoding="utf-8").write(text)

TAG = re.compile(r"<[^>]+>")
WS = re.compile(r"\s+")

def plain(fragment):
    """HTML 片段 → 纯文本"""
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", fragment, flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>", " ", s, flags=re.I)
    s = TAG.sub(" ", s)
    s = htmllib.unescape(s)
    # 去掉 Font Awesome 之类的空文本残留
    s = s.replace("\u00a0", " ")
    return WS.sub(" ", s).strip()

def clip(text, limit=180):
    text = text.strip()
    return text if len(text) <= limit else text[:limit] + "…"

# ---------------------------------------------------------------- 1. 规则锚点
def label_rule_cards():
    src = read("rules.html")
    if 'class="rule-card" id="rule-1"' in src:
        print("规则锚点已存在，跳过")
        return src

    counter = [0]
    pattern = re.compile(r'<div class="rule-card">')

    def repl(_m):
        counter[0] += 1
        return '<div class="rule-card" id="rule-%d">' % counter[0]

    out = pattern.sub(repl, src)
    write("rules.html", out)
    print("已为 %d 条规则补上锚点 id" % counter[0])
    return out

# ---------------------------------------------------------------- 2. 折叠面板解析
ITEM_OPEN = re.compile(r'<div class="accordion-item[^"]*">')
HEADER = re.compile(r'data-target="([^"]+)"')
TITLE = re.compile(r'<span class="accordion-title">(.*?)</span>', re.S)
CARD_OPEN = re.compile(r'<div class="rule-card" id="(rule-\d+)">')
RULE_NO = re.compile(r'<span class="rule-number">(.*?)</span>', re.S)
RULE_HEAD = re.compile(r'<div class="rule-body">\s*<strong>(.*?)</strong>', re.S)

def split_items(src):
    """按 accordion-item 切块（结构平铺，不嵌套）"""
    parts = ITEM_OPEN.split(src)[1:]
    return parts

def parse_rules(src):
    items = []
    for chunk in split_items(src):
        m_head = HEADER.search(chunk)
        m_title = TITLE.search(chunk)
        if not (m_head and m_title):
            continue
        anchor = m_head.group(1)
        group_name = plain(m_title.group(1))
        n_rules = chunk.count('class="rule-card"')
        items.append({
            "p": "rules.html", "a": anchor, "g": "整篇",
            "t": "%s（整篇 %d 条）" % (group_name, n_rules),
            "x": clip(plain(chunk), 150),
        })
        # 篇内的每条规则
        cards = CARD_OPEN.split(chunk)
        if len(cards) > 1:
            # cards = [前言, id1, 片段1, id2, 片段2, ...]
            for i in range(1, len(cards), 2):
                cid = cards[i]
                body = cards[i + 1] if i + 1 < len(cards) else ""
                m_no = RULE_NO.search(body)
                m_rhead = RULE_HEAD.search(body)
                no = plain(m_no.group(1)) if m_no else ""
                rname = plain(m_rhead.group(1)) if m_rhead else ""
                items.append({
                    "p": "rules.html", "a": cid, "g": group_name,
                    "t": ("%s %s" % (no, rname)).strip(),
                    "x": clip(plain(body), 200),
                })
    return items

def parse_faq(src):
    items = []
    for chunk in split_items(src):
        m_head = HEADER.search(chunk)
        m_title = TITLE.search(chunk)
        if not (m_head and m_title):
            continue
        items.append({
            "p": "faq.html", "a": m_head.group(1), "g": "FAQ",
            "t": plain(m_title.group(1)),
            "x": clip(plain(chunk), 220),
        })
    return items

# ---------------------------------------------------------------- 3. 普通页面
MANUAL = {
    "index.html": [
        ("服务器地址与连接方式", "dl", "主地址 zjt.rainplay.cn:19532，备用 IP 43.226.59.13:19532，Minecraft 1.21.1 + NeoForge"),
        ("实时服务器状态", "statusPanel", "在线人数、延迟、当前版本、开服状态，每 60 秒自动刷新，显示当前在线玩家"),
        ("命令行查询服务器状态", "codeBlock", "用 Python 脚本调用 mcstatus 接口查询状态，可改 SERVER_HOST 与 SERVER_PORT"),
        ("联系方式", None, "服主 xxy150310 QQ 3648142170，管理员 YuanHollow，玩家群 1031857340"),
        ("服务器新闻", None, "归野跨年专列 12 月 31 日 19:30 发车，年度评比、烟花大会、礼物交换"),
    ],
    "boot.html": [
        ("客户端下载", None, "完整模组包 zip 147MB 与启动器一键包 mrpack 27.6MB，Minecraft 1.21.1 NeoForge 21.1.251 共 36 个模组"),
        ("安装方式一：解压覆盖", None, "装好 NeoForge 1.21.1，把 mods 文件夹拖进 .minecraft 游戏目录，启动后添加服务器地址"),
        ("安装方式二：启动器导入 mrpack", None, "HMCL PCL Prism Launcher 直接导入整合包，自动补齐 34 个社区模组"),
        ("模组清单", "modSearch", "36 个模组的完整清单，可按名称搜索，标注自制、随包、社区来源"),
        ("报错排查", None, "Missing or unsupported mods、Incompatible mod set、Outdated client、Kotlin 报错、卡在正在连接、地形缺失、内存不足、文件名乱码"),
    ],
    "players.html": [
        ("玩家名单", None, "服主 xxy150310，管理员 YuanHollow，以及长期活跃玩家名录"),
    ],
    "map.html": [
        ("服务器交互地图", None, "纯前端 Canvas 坐标地图，标注出生点、城镇、铁路与地铁线路，支持测距与覆盖范围圈"),
        ("城镇覆盖范围", None, "城镇覆盖 1024 格，通勤阈值 512 格"),
    ],
    "news-nye.html": [
        ("跨年专列公告", None, "12 月 31 日 19:30 主城集合，19:45 专列发车，20:30 烟花大会，20:50 年度评比，21:15 礼物交换，21:35 全员合影"),
    ],
}

# 页面 → 结果里显示的短分类名
PAGE_GROUP = {
    "index.html": "首页",
    "boot.html": "下载页",
    "players.html": "玩家名单",
    "map.html": "地图",
    "news-nye.html": "公告",
}

def parse_manual(page):
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", read(page), re.S)
    page_title = PAGE_GROUP.get(page) or (plain(h1.group(1)) if h1 else page)
    items = []
    for title, anchor, text in MANUAL.get(page, []):
        items.append({"p": page, "a": anchor, "g": page_title, "t": title, "x": text})
    if not items:
        items.append({"p": page, "a": None, "g": page_title, "t": page_title, "x": page_title})
    return items

# ---------------------------------------------------------------- main
def main():
    label_rule_cards()

    items = []
    items += parse_manual("index.html")
    items += parse_manual("boot.html")
    items += parse_rules(read("rules.html"))
    items += parse_faq(read("faq.html"))
    items += parse_manual("players.html")
    items += parse_manual("map.html")
    items += parse_manual("news-nye.html")

    # 去重：同页同锚点同标题只留一条
    seen, uniq = set(), []
    for it in items:
        key = (it["p"], it["a"], it["t"])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(it)

    payload = {"v": 1, "n": len(uniq), "items": uniq}
    out = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    write("search-index.json", out)
    size = len(out.encode("utf-8"))
    print("索引条目 %d 条，%.1f KB" % (len(uniq), size / 1024))
    for it in uniq[:3]:
        print("  示例:", it["g"], "|", it["t"], "|", it["x"][:40])

if __name__ == "__main__":
    main()
