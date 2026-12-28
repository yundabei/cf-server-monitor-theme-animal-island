# cf-server-monitor-theme-animal-island

**Animal Island · 动森小岛** 是一款基于 [Animal Island UI](https://github.com/guokaigdg/animal-island-ui) 的动物森友会风格 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 第三方主题。

> 集合啦！我的服务器们！

**主题地址**　[https://github.com/yundabei/cf-server-monitor-theme-animal-island/tree/dist](https://github.com/yundabei/cf-server-monitor-theme-animal-island/tree/dist)

![Animal Island · 动森小岛首页，使用本地演示数据](docs/dashboard.png)

[手机端](docs/mobile.png) · [延迟与丢包预览](docs/probes.png) · [服务器详情](docs/detail.png) · [深色模式与图表联动](docs/night.png)

Vue 3 负责 Hash 路由、数据和视图，`src/components/Ui.vue` 挂载 React 版 animal-island-ui 的按钮、输入框、选择器、飘带标题、价格滚动（CountUp）、到期倒计时（Countdown）和返回顶部（BackTop）。图标来自 naive-icons。海岸和动物头像是为本主题生成的本地插画。

## 哪吒 V1 可选构建

使用哪吒面板时可运行 `npm ci` 和 `npm run build:nezha`。详见[哪吒同源部署和测试](docs/nezha.md)。下方默认构建、演示和 Worker 安装说明适用于 CF-Server-Monitor。

## 快速预览

建议 Node.js 24。进入源码目录运行以下命令。

```sh
npm ci
npm run demo
```

打开终端显示的本机地址。演示模式在本地提供六台虚拟服务器、历史数据和 WebSocket 推送，不消耗 D1。管理入口始终指向 `/admin#/admin`，演示服务没有后台。关闭终端或按 Ctrl+C 结束服务。演示专用的旗帜和 OS 图标取自上游项目的 public 目录，不进入主题构建产物。

## 安装到 Worker

手动配置时，将上方的主题地址填入后台，先预览再应用。`/tree/dist` 指向最新构建。通过主题商店选择版本时，后台会自动保存该版本的提交地址，后续发布不会改变已选版本。

需要离线文件时，可以[下载构建产物](https://github.com/yundabei/cf-server-monitor-theme-animal-island/archive/refs/heads/dist.zip)，或在本地运行 `npm run build`。主题目录只需包含 `index.html` 和 `assets/`。

默认使用当前站点的 API。直接双击 HTML 或在没有 API 的普通静态服务器上打开，无法获取监控数据。Worker 托管时由后台注入 head、脚本、背景和站点图标。自定义背景会代替默认海岸插画。标题优先取站点配置，语言和深浅色跟随后台设置，auto 跟随浏览器。

- 点击服务器进入详情。时间范围默认 10 分钟，长于 24 小时需要登录。在线阈值为 5 分钟。
- 在首页的延迟或丢包曲线上移动鼠标，可以同时查看这台服务器各线路的两项数据。详情页的历史图表共享时间轴，悬停任一曲线即可查看同一时刻的各项指标。缺失数据用「—」表示，移开鼠标后恢复最新值。
- 首页卡片和详情页遵循后台的流量、价格和到期日显示开关。月流量按服务器设置统计双向合计、仅上行、仅下行或两者较大值。纯数字额度按 GB 读取，悬停可查看换算前的额度。零元显示为「免费」，未填写价格时隐藏费用。
- 网格和列表可以随时切换。登录后可点“设为默认布局”，写入首个站点的 `theme_options.island_layout`，保留其余已有选项。
- 多站地址按逗号分隔。首站决定外观，列表按各自来源订阅，详情链接通过 `?site=1` 等索引区分站点。请只配置由自己信任、共享鉴权体系的 HTTPS 后端，登录凭证会随请求发送。
- 首页用列表响应中的统计和网络窗口。返回首页复用内存数据，隐藏页面会断开连接，回来时补一次当前页请求。用户主动重试、恢复订阅或更改历史范围会按需请求。无 REST 轮询。
- 普通配置每站每次加载只取一次。启用 Turnstile 且没有有效缓存时，当前上游仅通过带一次性令牌的 `/api/config` 返回可复用的 `turnstile_verified`，因此完成挑战后会有一次额外的凭证交换。凭证按站点缓存，403 最多重验一次。WS 不走 Turnstile。
- 私有站建议同源部署。跨域时页面所在源必须已有可用的 `localStorage.jwt_token`，静态站还需要将 `/admin` 路由交给默认后台。独立 GitHub Pages 不会共享 Worker 域名下的本地存储，也不会自动提供后台。

## 从源码构建

- 无额外变量运行 `npm run build` 生成同源 `dist/`。使用自己的 Worker 开发时，复制 `.env.example` 为 `.env.local`，填好 `API_BASE` 后运行 `npm run dev`。
- 静态站运行 `npm run build:github-page`。在 GitHub 仓库 Secrets 配置必填的 `API_BASE` 和可选的 `TITLE`、`BACKGROUND_IMAGE`、`CSP_API`、`CSP_STATIC`。地址清单用英文逗号分隔，填协议和主机，允许端口，不带路径。外部背景填完整图片 URL，并把其来源加入 `CSP_STATIC`。构建后这些公开参数会出现在 HTML 中，请勿填令牌或密码。
- 每个跨域 Worker 都需配置 `CORS_ALLOWED_ORIGINS`，填写实际前端 origin，多个地址用英文逗号分隔，不含路径或末尾斜杠。Turnstile 控制台也要允许前端域名。
- 推送 main 或 master，或在 Actions 手动触发构建。工作流需要 `contents: write`，以源码 HEAD 说明向 dist 分支追加提交。未配置 `API_BASE` 时构建同源 Worker 主题。若要独立托管，请先设置 `API_BASE` 并重新构建，再在 Settings → Pages 选择 Deploy from a branch，指定 dist 分支的根目录。

## 验证

在没有 API_BASE 的同源构建上运行 `npm test`，默认使用系统 Edge。通过 `BROWSER_CHANNEL` 选择其他 Playwright 浏览器通道，或用 `BROWSER_PATH` 指定 Chromium 可执行文件路径。先启动端口 5173 上的本地 demo，再执行 `node tests/shots.mjs` 可更新预览截图。

浏览器测试使用本地 HTTP 和 WebSocket 服务器，模拟认证响应与 Turnstile 回调。正式发布前需要在真实 Worker 后台验证以下组合。

| 站点 | Turnstile | 检查项 |
| --- | --- | --- |
| 公开 | 关 | 无凭证加载，实时数值更新 |
| 公开 | 开 | 完成验证，刷新页面复用凭证 |
| 私有 | 关 | 未登录跳默认后台，登录后订阅成功 |
| 私有 | 开 | 列表、详情和历史均可用，凭证失效后无循环 |

参考 [开发提示词](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-ai-prompt.md) 和 [公开接口文档](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md)。第三方组件和字体许可见 `THIRD-PARTY.txt`。
