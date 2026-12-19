# -*- coding: utf-8 -*-
"""
生成全站搜索索引 search-index.json，并给 rules.html 的每条规则补上锚点 id。

用法：python tools/build_search_index.py
在仓库根目录执行，会：
  1. 依次为 rules.html 里所有 .rule-card 补 id="rule-N"（幂等，已存在则跳过）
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
        ("服务器地址与连接方式", "dl", "主地址 zjt.rainplay.cn:59372，备用 IP 43.226.59.13:59372，Minecraft 1.21.1 + NeoForge"),
        ("实时服务器状态", "statusPanel", "在线人数、延迟、当前版本、开服状态，每 60 秒自动刷新，显示当前在线玩家"),
        ("命令行查询服务器状态", "codeBlock", "用 Python 脚本调用 mcstatus 接口查询状态，可改 SERVER_HOST 与 SERVER_PORT"),
        ("联系方式", None, "服主 xxy150310 QQ 3648142170，管理员 YuanHollow，玩家群 1031857340"),
        ("服务器新闻", None, "筑城记新春专列 2 月 5 日除夕 19:30 发车，年度评比、烟花大会、礼物交换"),
        ("城镇建设 · 模拟大都市", "townPanel", "新周目核心玩法：放置城市核心创建城镇、认领区块、建造箱放置建筑、招募居民 NPC；附城镇篇规则、模拟大都市模组下载与规划地图入口"),
        ("实时地图（BlueMap）", None, "真实地形与建筑 3D 渲染，地址 http://zjt.rainplay.cn:47615/，支持主世界、下界、末地；本站 https 下只能新窗口打开"),
    ],
    "boot.html": [
        ("客户端下载", None, "完整模组包 zip 41.9MB 与启动器一键包 mrpack 1.2KB，Minecraft 1.21.1 NeoForge 21.1.251 共 4 个模组：JEI 物品管理器、模拟大都市 New-Sim-U-Kraft、ldlib2、mezz_config；旧版模组包已作废"),
        ("安装方式一：解压覆盖", None, "装好 NeoForge 1.21.1，把 mods 文件夹拖进 .minecraft 游戏目录，启动后添加服务器地址"),
        ("安装方式二：启动器导入 mrpack", None, "HMCL PCL Prism Launcher 直接导入整合包，自动从 Modrinth 下载 4 个模组；旧版整合包已作废，安装前先清空 mods"),
        ("模组清单", "modSearch", "4 个模组的完整清单：JEI、模拟大都市 New-Sim-U-Kraft、ldlib2、mezz_config，可按名称搜索"),
        ("报错排查", None, "Missing or unsupported mods、Incompatible mod set、Outdated client、缺少 mezz_config、卡在正在连接、模拟大都市启动失败、内存不足、文件名乱码"),
    ],
    "players.html": [
        ("玩家名单", None, "服主 xxy150310，管理员 YuanHollow，以及长期活跃玩家名录"),
    ],
    "map.html": [
        ("服务器交互地图", None, "纯前端 Canvas 坐标地图，标注出生点、城镇、铁路与地铁线路，支持测距与覆盖范围圈"),
        ("城镇覆盖范围", None, "城镇覆盖 1024 格，通勤阈值 512 格"),
        ("BlueMap 实时地图", None, "真实地形与建筑 3D 渲染，zjt.rainplay.cn:47615，主世界 / 下界 / 末地；本站 https、地图 http，请新窗口打开"),
    ],
    "news-nye.html": [
        ("新春专列公告", None, "2 月 5 日除夕 19:30 主城集合，19:45 新春专列发车，20:30 烟花大会，20:50 年度评比，21:15 礼物交换，21:35 全员合影；2 月 6 日至 8 日新春续场"),
    ],
    "train-no.html": [
        ("铁路车次号命名规则", None, "车次号 = 1 个车型字母 + 3 位数字，共 4 个字符，例如 R102；首位数字管等级与管辖范围，末位数字管运行方向"),
        ("车次号怎么拼出来", "tn-structure", "第 1 位是车型字母，第 2 位为首位数字（等级与管辖），第 3 位是流水号，第 4 位为末位数字（运行方向）"),
        ("列车车次号字母", "tn-types", "R 高铁 High-speed Rail、M 动车 Multiple Unit Train、F 快速列车 Fast Train、D 直达特快列车 Direct Express、E 临时旅客列车 Extra"),
        ("首位数字：标杆车 / 管内 / 跨局", "tn-first", "0、1 开头为标杆车，默认跨局，停站数 3 站以内（不含起始站、含终点站）；2、3、4、5 开头为管内列车，不得运行出铁路局；6、7、8、9 开头为跨局列车"),
        ("末位数字：运行方向奇偶", "tn-dir", "奇数表示从主城方向往外运行，偶数表示往主城方向运营"),
        ("车次号自查工具", "tn-check", "输入 R102 这类车次号，本地解析车型、等级与管辖、运行方向，并检查字母是否合规、数字是否 3 位"),
        ("车次号命名示例", "tn-examples", "R001 高铁标杆、R102 高铁标杆回城、M215 动车管内、F682 快速跨局、D130 直达特快标杆、E357 临时旅客管内"),
        ("别和现实国铁记混", "tn-compare", "本服 D 是直达特快（国铁 D 为动车），M 是动车，R 是高铁（国铁为 G），F 是快速（国铁为 K），E 是临客（国铁为 L）"),
    ],
}

# 页面 → 结果里显示的短分类名
PAGE_GROUP = {
    "index.html": "首页",
    "boot.html": "下载页",
    "players.html": "玩家名单",
    "map.html": "地图",
    "news-nye.html": "公告",
    "train-no.html": "车次号",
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
    items += parse_manual("train-no.html")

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
