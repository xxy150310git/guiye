/* ============================================================
   筑城记 Wiki · 站点配置
   改这里就能改全站显示的信息，不用动页面结构。
   ============================================================ */
window.WIKI_CONFIG = {
    /* ---------- 服务器连接信息 ---------- */
    server: {
        host: 'zjt.rainplay.cn',   // 主域名
        port: 59372,               // 端口
        ip: '43.226.59.13',        // 备用 IP 直连
        version: '1.21.1',         // 客户端版本
        loader: 'NeoForge',        // 模组加载器
        world: '筑城记 · 生存大陆'
    },

    /* ---------- 实时状态 ---------- */
    status: {
        refreshSeconds: 60,        // 自动刷新间隔（秒）
        timeoutMs: 8000,           // 单次请求超时（毫秒）
        slots: 7,                  // 服务器人数上限（接口返回上限时以接口为准）
        // 在线趋势数据：tools/sample_status.py 每小时追加，GitHub Actions 自动提交
        /* 镜像站（子目录副本）里的 JSON 是上传那一刻的快照，会一直停在旧时间。
           所以只要不在主站，就读主站的同源地址（Pages 带 ACAO: *，可跨域），
           曲线始终是最新的；本地预览仍读同目录的 data/ 文件。 */
        historyUrl: (function () {
            var h = location.hostname;
            var isLocal = (h === 'localhost' || h === '127.0.0.1' || h === '');
            if (isLocal || h === 'gy-wiki.cc.cd') return 'data/status-history.json';
            return 'https://gy-wiki.cc.cd/data/status-history.json';
        })()
    },

    /* ---------- 实时地图（BlueMap） ---------- */
    /* 交互式坐标地图 map.html 无需配置即可使用。
       BlueMap 地址填进 url 后，首页与地图页会自动出现实时地图入口；
       https 页面无法内嵌 http 地址时会自动降级为「新窗口打开」。 */
    map: {
        url: 'http://zjt.rainplay.cn:47615/',
        label: '实时地图（BlueMap）'
    },

    /* ---------- 联系方式 ---------- */
    contact: {
        ownerName: 'xxy150310',
        ownerQQ: '3648142170',
        adminName: 'YuanHollow',
        qqGroup: '1031857340',     // 玩家群
        groupNote: '客户端模组包已上站，群里也会同步一份'
    },

    /* ---------- 客户端下载 ---------- */
    /* 改版本号与链接即可全站同步；具体模组清单在 download/manifest.json */
    download: {
        version: '2.3',
        mcVersion: '1.21.1',
        loader: 'NeoForge 21.1.251',
        modCount: 4,
        totalSize: '41.9 MB',
        // 完整包（超 100MB，托管在 GitHub Release）
        zipUrl: 'https://github.com/xxy150310git/guiye/releases/download/client-pack-v2.3/guiye-client-pack-v2.3.zip',
        zipSize: '41.9 MB',
        zipSha1: '',
        // 启动器一键导入包（同一 Release 附件）
        mrpackUrl: 'https://github.com/xxy150310git/guiye/releases/download/client-pack-v2.3/guiye-pack-v2.3.mrpack',
        mrpackSize: '1.2 KB',
        manifestUrl: 'download/manifest.json'
    },

    /* ---------- 外部平台 ---------- */
    external: {
        rainyun: 'https://app.rainyun.com/apps/rgs/45794/detail',
        chunkApply: 'https://v.wjx.cn/vm/YYvvb5z.aspx'
    }
};
