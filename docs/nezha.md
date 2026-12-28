# Animal Island · 哪吒 V1

使用公开的哪吒 V1 面板和同源静态托管。无需修改 Agent。默认的 `npm run build` 和演示模式仍使用 CF-Server-Monitor。

## 构建和预览

```sh
npm ci
npm run build:nezha
```

将 `dist/` 中的 `index.html` 和 `assets/` 一起放到面板同域名下的独立目录，例如 `/island/`。路径要带末尾斜杠。以已有 Nginx 反向代理为例，将这两个项目复制到 `/srv/www/island/`，在原站点 server 块增加

```nginx
location ^~ /island/ {
    root /srv/www;
    index index.html;
    try_files $uri $uri/ =404;
}
```

保留原站点的访问控制、真实 IP 转发、WebSocket 升级、`/api/v1/` 和 `/dashboard` 路由。检查配置并重载，访问 `/island/`。移除该 location 并重载可撤下预览。此包是静态前端，不能直接当作哪吒后台的主题仓库配置。

## 数据范围

- 通过 setting 和 server-group 读取标题、语言和分组，多分组显示首个匹配项。通过 ws/server 接收完整快照，按面板时间与上报时间相差不足 30 秒判断在线。断线自动重试，切换到后台会暂停连接。
- 详情使用 TSDB 的 1d 查询，按所选范围截取最近 10 分钟至 24 小时，支持 CPU、内存、Swap、磁盘、上下行速率和 TCP/UDP 连接。未启用 TSDB 时仍可查看实时数据。详情从 server/{id}/service 加载最多八条线路的平均延迟，切换时间范围或重新进入时刷新。
- 使用公开备注中的 billingDataMod.amount（如 12CNY）、cycle（如 Month）、endDate（ISO 日期），以及 planDataMod 的 IPv4、IPv6 和 traffic（如 1TB）。备注对访客可见，请勿填写凭证。累计流量取探针计数器，不推算月用量或丢包率。
- 后台入口指向 /dashboard。该模式只使用同源接口，忽略 API_BASE，不读 CF 的 JWT，不执行面板自定义脚本。暂不支持私有站登录流程、后台保存布局或多站聚合。

## 浏览器测试

构建哪吒版后，设置 BROWSER_PATH 指向本地 Chromium，再运行 `node tests/nezha.mjs`。测试在本地模拟 REST 和 WebSocket；回归原版请先重新运行 `npm run build`，再运行 `npm test`。
