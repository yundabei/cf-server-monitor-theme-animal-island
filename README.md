# cf-server-monitor-theme-animal-island

**Animal Island · 动森小岛** 是一款基于 [Animal Island UI](https://github.com/guokaigdg/animal-island-ui) 的动物森友会风格 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 第三方主题。

> 集合啦！我的服务器们！

**主题地址**　[https://github.com/yundabei/cf-server-monitor-theme-animal-island/tree/dist](https://github.com/yundabei/cf-server-monitor-theme-animal-island/tree/dist)

[![动森小岛浅色首页，展示服务器排序、流量进度条和到期预警，使用本地演示数据](docs/dashboard.png)](docs/dashboard-full.png)

[完整首页](docs/dashboard-full.png) · [手机端排序](docs/mobile.png) · [延迟与丢包预览](docs/probes.png) · [服务器详情](docs/detail.png) · [深色模式与图表联动](docs/night.png)

Vue 3 负责 Hash 路由、数据和视图，`src/components/Ui.vue` 与 `src/components/ProbeBars.vue` 挂载 React 版 animal-island-ui 的按钮、输入框、选择器、飘带标题、价格滚动（CountUp）、到期倒计时（Countdown）、返回顶部（BackTop）和探针状态条（UptimeBar）。图标来自 naive-icons。海岸和动物头像是为本主题生成的本地插画。

## 快速预览

建议 Node.js 24。进入源码目录运行以下命令。

```sh
npm ci
npm run demo
```

打开终端显示的本机地址。演示模式在本地提供六台虚拟服务器、历史数据和 WebSocket 推送，不消耗 D1。管理入口始终指向 `/admin#/admin`，演示服务没有后台。关闭终端或按 Ctrl+C 结束服务。演示专用的旗帜和 OS 图标取自上游项目的 public 目录，不进入主题构建产物。

## 安装到 Worker

在 CF-Server-Monitor 后台的主题商店搜索 **Animal Island · 动森小岛**，点击「加载版本」，选择版本后预览并应用。后台会保存该版本的提交地址。已安装旧版的用户需要重新选择新版本并应用。

手动配置时，将上方的主题地址填入后台，先预览再应用。`/tree/dist` 指向最新构建。需要离线文件时，请到 [GitHub Releases](https://github.com/yundabei/cf-server-monitor-theme-animal-island/releases/latest) 下载文件名以 `-dist.zip` 结尾的压缩包。解压后根目录只有 `index.html` 和 `assets/`。

默认使用当前站点的 API。直接双击 HTML 或在没有 API 的普通静态服务器上打开，无法获取监控数据。Worker 托管时由后台注入 head、脚本、背景和站点图标。自定义背景会代替默认海岸插画。标题和初始语言优先取站点配置。首次访问默认浅色，可切换为深色或跟随系统。浏览器会记住手动选择的语言和外观。

- 点击服务器进入详情。时间范围默认 10 分钟，长于 24 小时需要登录。在线阈值为 5 分钟。
- 默认保留后台顺序。可按 CPU、内存使用率、平均延迟、到期时间或剩余价值排序，选择指标后可切换升降序。浏览器会记住本站上次选择的排序指标和方向。选择「默认排序」可清除记忆并恢复后台顺序。刷新后搜索词和分组筛选会重置。
- 平均延迟取首页各有效线路的最新读数，忽略超时和禁用线路。剩余价值按币种分组比较，不做汇率换算。缺失或隐藏的指标始终排在末尾。
- 主题内置 25 个动物头像，包括小鸭和红冠小鸡，按服务器 ID 固定分配。筛选、排序、刷新页面或直接打开详情链接都不会改变头像。多台服务器可能分配到同一只动物。升级时如果头像数量变化，部分服务器的头像会重新分配。
- 首页卡片和列表只显示系统简称，如 Debian、Alpine。悬停或在手机上长按系统图标、名称可查看含版本号的全名，搜索支持简称和原始系统信息。详情页直接显示完整名称，无法识别的系统保留原文。
- 首页延迟和丢包改为双列 `UptimeBar` 状态条（左列延迟、右列丢包），按后端历史采样步长自动对齐（不低于 5 分钟），展示最近 20 个时段的聚合状态并接收 WebSocket 实时更新。悬停或键盘聚焦任一状态条时，另一列同一时段的状态条会同步抬起对照，同时在气泡中查看该时间点的延迟、丢包与状态，并联动预览该时段读数。详情页历史图表共享时间轴，悬停任一曲线即可查看同一时刻的各项指标。缺失数据用「—」表示，移开鼠标后恢复最新值。
- 首页卡片和详情页遵循后台的流量、价格和到期日显示开关。月流量按服务器设置统计双向合计、仅上行、仅下行或两者较大值。纯数字额度按 GB 读取。零元显示为「免费」，未填写价格时隐藏费用。
- 已知用量和有效额度时显示流量进度条，达到 70% 转橙色，达到 90% 转红色。超过额度时进度条保持满格，文字仍显示实际用量。到期前 7 天内日期和倒计时变橙，3 天内变红，到期后显示「已到期」。
- 悬停金额可看预估剩余价值，悬停倒计时可看后台填写的到期时间。手机上轻点金额或倒计时，长按 CPU、内存或磁盘进度条查看提示。点击卡片标题进入详情。
- 只填日期时按浏览器本地当天 00:00 到期，带时区的时间按指定时区解析。月、季、半年和年付按到期日倒推日历周期，遇到不存在的日期取该月最后一天。日付、周付及固定 30 天按实际时长折算。到期后剩余价值为零，关闭到期日展示也会隐藏剩余价值。
- 网格和列表可以随时切换。登录后可点“设为默认布局”，写入首个站点的 `theme_options.island_layout`，保留其余已有选项。
- 多站地址按逗号分隔。首站决定外观，列表按各自来源订阅，详情链接通过 `?site=1` 等索引区分站点。请只配置由自己信任、共享鉴权体系的 HTTPS 后端，登录凭证会随请求发送。
- 延迟和丢包共用同一条时间轴。每格按有效样本计算平均值，同格内出现过超时，状态至少为「降级」。全部超时显示「故障」，缺测保留灰格。实时采样跨格后会保留该格的超时记录。
- 离开详情页时先同步最新指标。短时间内返回首页复用缓存，离开列表满 5 分钟或原在线节点超过在线阈值时，返回会补拉一次列表。切到后台会断开连接，回来时补一次当前页请求。无 REST 轮询。
- WebSocket 意外断开后逐步延长重试间隔，连续重试 6 次后每分钟尝试一次。浏览器检测到网络恢复时会提前重试。服务端拒绝连接（关闭码 1008）或达到后台设定的暂停时间后，需要手动重试或继续连接。部分订阅失败时其余订阅仍可更新。
- 卡片共用一个按需挂载的提示气泡。只在视口附近渲染迷你图、价格动画和倒计时，滚动到其他节点时按最新数据绘制。
- 普通配置每站每次加载只取一次。启用 Turnstile 且没有有效缓存时，当前上游仅通过带一次性令牌的 `/api/config` 返回可复用的 `turnstile_verified`，因此完成挑战后会有一次额外的凭证交换。凭证按站点缓存，403 最多重验一次。WS 不走 Turnstile。
- 私有站建议同源部署。跨域时页面所在源必须已有可用的 `localStorage.jwt_token`，静态站还需要将 `/admin` 路由交给默认后台。独立 GitHub Pages 不会共享 Worker 域名下的本地存储，也不会自动提供后台。

## 从源码构建

- 构建时用 `subset-font` 从 Animal Island UI 附带的 Noto Sans SC 字体中提取界面文字。服务器名、地区、分组等自定义内容可使用设备上的中日韩字体，无需重新构建，也不会把这些内容发给字体服务。极少见的字若在设备上无可用字形，仍可能显示为方框。
- 无额外变量运行 `npm run build` 生成同源 `dist/`。使用自己的 Worker 开发时，复制 `.env.example` 为 `.env.local`，填好 `API_BASE` 后运行 `npm run dev`。
- 运行 `npm run package` 生成可分享的同源 Worker 压缩包，路径为 `preview/cf-server-monitor-theme-animal-island-v<版本号>-dist.zip`。仅收录本次构建清单中的文件，忽略本机的 API 地址、标题和背景配置。Windows 使用系统自带的 `tar.exe`，其他系统需要 `zip` 命令。
- 静态站运行 `npm run build:github-page`。在 GitHub 仓库 Secrets 配置必填的 `API_BASE` 和可选的 `TITLE`、`BACKGROUND_IMAGE`、`CSP_API`、`CSP_STATIC`。地址清单用英文逗号分隔，填协议和主机，允许端口，不带路径。外部背景填完整图片 URL，并把其来源加入 `CSP_STATIC`。构建后这些公开参数会出现在 HTML 中，请勿填令牌或密码。
- 每个跨域 Worker 都需配置 `CORS_ALLOWED_ORIGINS`，填写实际前端 origin，多个地址用英文逗号分隔，不含路径或末尾斜杠。Turnstile 控制台也要允许前端域名。
- 推送 main 或 master，或在 Actions 手动触发构建。工作流需要 `contents: write`，以源码 HEAD 说明向 dist 分支追加提交。未配置 `API_BASE` 时构建同源 Worker 主题。若要独立托管，请先设置 `API_BASE` 并重新构建，再在 Settings → Pages 选择 Deploy from a branch，指定 dist 分支的根目录。

## 验证

在没有 API_BASE 的同源构建上运行 `npm test`，默认使用系统 Edge。通过 `BROWSER_CHANNEL` 选择其他 Playwright 浏览器通道，或用 `BROWSER_PATH` 指定 Chromium 可执行文件路径。

先在端口 5173 启动本地 demo，再执行 `node tests/shots.mjs` 将截图保存到 `preview/`。执行 `node tests/shots.mjs --docs` 可直接更新 README 的配图。主题商店引用 `main` 分支的 `docs/dashboard.png` 作为 16∶9 封面，完整首页保存在 `docs/dashboard-full.png`。

浏览器测试使用本地 HTTP 和 WebSocket 服务器，模拟认证响应与 Turnstile 回调。正式发布前需要在真实 Worker 后台验证以下组合。

| 站点 | Turnstile | 检查项 |
| --- | --- | --- |
| 公开 | 关 | 无凭证加载，实时数值更新 |
| 公开 | 开 | 完成验证，刷新页面复用凭证 |
| 私有 | 关 | 未登录跳默认后台，登录后订阅成功 |
| 私有 | 开 | 列表、详情和历史均可用，凭证失效后无循环 |

参考 [开发提示词](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-ai-prompt.md) 和 [公开接口文档](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md)。

## 社区移植

本仓库仅专注维护 **CF-Server-Monitor** 主题。如果你使用的是其他探针面板，可以参考社区开发者独立移植的衍生项目（仅作指路，由各自作者独立维护，本仓库不对其功能、兼容性或安全性负责，使用问题请直接前往对应仓库反馈）：

- **哪吒监控 V1**：[languang666/nezha-theme-animal-island](https://github.com/languang666/nezha-theme-animal-island)

## 许可与二次开发

本项目的原创部分采用 [MIT-0（MIT No Attribution）](LICENSE) 许可，允许使用、修改、分发和商用。你可以更换主题名称、链接和标识，无需保留本项目的署名。

如果你发布了修改版，欢迎在 README 或发布说明里写一句「基于 Animal Island · 动森小岛修改」。是否注明来源或附上项目链接完全自愿。

第三方组件、字体、图标和上游素材仍适用各自的许可。随包分发的第三方许可见 [THIRD-PARTY.txt](THIRD-PARTY.txt)，构建包内的许可说明位于 `assets/credits.txt`。提交到 CF-Server-Monitor 主题商店时，请遵守其[主题开发要求](https://github.com/huilang-me/CFSM-Theme-Store#主题开发要求)，包括保留指向主项目的 `Powered by CF-Server-Monitor` 页脚。
