# 筑城记服务器 Wiki

筑城记 · 我的世界生存服务器的规则与信息站。

- 访问地址：<https://gy-wiki.cc.cd/>
- 服务器地址：`zjt.rainplay.cn:59372`（IP 直连 `43.226.59.13:59372`）
- 客户端：Minecraft **1.21.1 + NeoForge**，必备模组见站内 `boot.html`（4 个：JEI、模拟大都市、ldlib2、mezz_config）
- 服主 QQ：`3648142170`

## 页面结构

| 文件 | 内容 |
| --- | --- |
| `index.html` | 首页：实时状态面板、在线趋势、下载与**城镇建设**入口、服务器地图、联系方式、命令行查询脚本 |
| `boot.html` | 客户端下载：4 个模组清单、两种安装方式、报错排查 |
| `rules.html` | 服务器规定：卡服 / 物品 / **城镇（12 条，模拟大都市）** / 铁路 / 地铁 / 行为 / 处罚，共 41 条 |
| `train-no.html` | 铁路车次号命名规则（字母 + 3 位数字 + 在线解析工具） |
| `players.html` | 服务器玩家名单：服主、管理员与玩家 |
| `map.html` | **服务器地图**：坐标网格、拖拽缩放、两点测距、1024/512 格覆盖圈 |
| `news-nye.html` | **公告：筑城记新春专列（2027-02-05 除夕）**，首页新闻卡片指向此页 |
| `faq.html` | 常见问题：进服、模组、**城镇建设**、状态查询、规则与联系 |
| `img/` | 活动海报等图片资源 |
| `css/style.css` | 全站共用样式 |
| `js/config.js` | **站点配置（改信息优先改这里）** |
| `js/main.js` | 侧边栏、折叠面板、锚点直达、一键复制、配置注入 |
| `js/status.js` | 实时状态面板逻辑 |
| `js/map.js` | 地图渲染引擎与点位数据（`MAP_DATA`） |

## 改信息先看 js/config.js

```js
window.WIKI_CONFIG = {
    server:  { host, port, ip, version, loader, world },
    status:  { refreshSeconds, timeoutMs },
    map:     { url, label },        // 可选：填 BlueMap 地址即切换为实时渲染地图
    contact: { ownerName, ownerQQ, adminName, qqGroup, groupNote },
    external:{ rainyun, chunkApply }
};
```

首页、FAQ 中带 `data-cfg="server.version"` 这类属性的文字会自动从配置读取并替换。

## 实时状态面板

- 数据来源：`api.mcstatus.io`（主）、`api.mcsrvstat.us`（备用），均为公开且允许跨域的接口。
- 每 60 秒自动刷新一次，切换回页面时也会立即刷新，可手动点「刷新」。
- 面板中的「延迟」是**本站向状态接口查询一次的往返耗时**（含 DNS / TLS 握手），**不是游戏内延迟**；游戏内延迟以客户端 Tab 列表为准。

## 服务器地图（map.html）

纯前端 Canvas 实现，**不依赖服务器插件**，随时可用：

- 按真实 MC 坐标系绘制网格（X 向右、Z 向下），可拖拽平移、滚轮缩放、双指捏合。
- 「测距」：点两个点显示直线距离与 ΔX / ΔZ，核对站距、通勤距离很快。
- 「覆盖圈」：点一下放置中心，画出 **1024 格**（红）与 **512 格**（黄）两个圈，对应城镇篇的高铁覆盖规则。
- 「定位」：输入 X / Z 直接跳转，左侧点位列表也可一键飞过去。
- 你想看真实地形渲染的话，需服务端装 **BlueMap / squaremap** 并开放网页端口，再把地址填进 `config.js` 的 `map.url`。

### 怎么补点位

打开 `js/map.js`，最上面的 `MAP_DATA` 就是全部地图数据：

```js
var MAP_DATA = {
    pois: [
        { name: '主城 / 出生点', x: 0, z: 0, type: 'spawn', desc: '说明文字' }
    ],
    lines: [
        { name: '东西干线', type: 'rail', points: [[-2000, 0], [0, 0], [2000, 0]] }
    ]
};
```

- `type` 可选：`spawn`（主城，蓝）、`town`（城镇，绿）、`rail`（车站，黄）、`metro`（地铁站，紫）、`poi`（其它，灰）。
- 加一个点位就是加一行对象；加点时会自动出现在地图与「坐标快捷定位」列表里。
- `lines` 按顺序连线，用来画铁路 / 地铁干线。

### 接入 BlueMap 实时地图（可选）

交互地图不依赖插件。要「真实地形渲染」才需要这一步：

1. 下载 **BlueMap 的 NeoForge 版**（选支持 1.21.1 的版本），放进 `mods/`。
2. 重启服务器，生成 `config/bluemap/` 配置目录。
3. `core.conf` 里改 `accept-download: true`（否则不渲染）。
4. `webserver.conf` 里改 `port`（默认 8100），改成托管商给你的空闲端口，并在面板放行该端口。
5. 控制台 `/bluemap reload`，用 `/bluemap` 看进度；完成后访问 `http://地址:端口/` 确认可用。
6. 把这个地址填进 `js/config.js` 的 `map.url`：

```js
map: {
    url: 'http://zjt.rainplay.cn:8100/',   // 填了就会出现实时地图入口
    label: '服务器地图'
}
```

填完后：首页会出现内嵌预览 + 「实时地图」入口，`map.html` 工具栏会多出「实时地图」按钮，可全屏内嵌浏览（也支持 `map.html?live=1` 直达）。

**注意混合内容**：本站是 https，如果地图地址是 http，浏览器会拒绝内嵌，此时站点会自动降级为「新窗口打开」按钮（不会白屏）。想内嵌就得给地图配 https 反代。

## 怎么发一条新公告

1. 复制 `news-nye.html` 改名（例如 `news-2027-spring.html`），替换正文与海报。
2. 图片放进 `img/`，建议宽度 800～1080，控制在 500 KB 内。
3. 改 `index.html` 里「服务器新闻」卡片：海报 `src`、标题、日期、摘要、`href` 全部指向新页面。
4. 需要的话在侧边栏「快捷」加一项入口（8 个页面都有一份，改的时候一起改）。

> 首页新闻卡片用的是 `.news-feature` + `.nf-poster` / `.nf-title` / `.nf-lead` / `.nf-times` 这套类名；
> 公告页用的是 `.news-hero`、`.np-h2`、`.tl`（时间轴）、`.todo-grid`、`.np-warn`、`.np-quote`、`.np-meta-box`，样式都在 `css/style.css`。

## 维护说明

- 规则以「篇」为单位，每篇是一个 `.accordion-item`，篇内每条规则是一个 `.rule-card`。
- 新增一篇：复制任意 `.accordion-item`，同时修改头部 `data-target` 与对应 `.accordion-body` 的 `id`（两处必须一致）。
- 支持锚点直达：`rules.html#acc-town` 会自动展开并滚动到「城镇篇」（核心玩法，12 条，模拟大都市）。
  现有锚点：`acc-kafu`、`acc-item`、`acc-town`、`acc-rail`、`acc-metro`、`acc-behavior`、`acc-punish`。
- 当前侧边栏与首页均同时保留「城镇规划」和「铁路规划」入口；车次号专页保留，铁路/地铁规则不再绑定机械动力模组。
- FAQ 同样支持锚点，如 `faq.html#faq-mod` 直达「必备模组在哪里下载」。
- 玩家名单在 `players.html`，新增玩家时复制一个 `.player-card` 块，并同步修改顶部四张统计卡片里的数字。

## 发布

仓库开启 GitHub Pages（`main` 分支根目录），并绑定自定义域名 `gy-wiki.cc.cd`（见 `CNAME`）。推送到 `main` 后约 30～60 秒自动生效。
