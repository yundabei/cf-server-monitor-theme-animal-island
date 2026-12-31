import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WebSocketServer } from 'ws'

const MiB = 1048576
const names = [
  '香港 · 维港',
  '东京 · 樱丘',
  '新加坡 · 星湾',
  '洛杉矶 · 西岸',
  '法兰克福 · 森林',
  '伦敦 · 雾港',
]
const groups = ['亚洲', '亚洲', '亚洲', '北美洲', '欧洲', '欧洲']
const regions = ['HK', 'JP', 'SG', 'US', 'DE', 'GB']
const sysConfig = { show_three_net_details: true, show_tf: true, show_expire: true, show_price: true }
function metric(i, time) {
  const n = time / 18000 + 3 * i
  return {
    cpu: +([26, 48, 12, 76, 18, 0][i] + (i === 5 ? 0 : Math.sin(n) * 4)).toFixed(1),
    net_in_speed: i === 5 ? 0 : (2.3 + Math.cos(n)) * (i + 1) * MiB,
    net_out_speed: i === 5 ? 0 : ((1.4 + Math.sin(n)) * (i + 1) * MiB) / 2,
    ram_used: Math.floor((0.32 + 0.32 * Math.cos(i + 2) ** 2 + 0.03 * Math.sin(n)) * 8192),
    swap_used: Math.floor(220 + 140 * Math.cos(n)),
    disk_used: [30320, 18400, 48000, 95200, 21900, 16000][i] + Math.round(100 * Math.sin(n / 3)),
    ...(i === 5
      ? {}
      : {
          ping_ct: +(24 + 6 * Math.sin(n * 0.7) + 3 * Math.cos(n * 1.6)).toFixed(1),
          ping_cm: +(45 + 9 * Math.sin(n * 0.6 + 2) + 4 * Math.cos(n * 1.3)).toFixed(1),
          ping_cu: +(34 + 8 * Math.cos(n * 0.8 + 2) + 5 * Math.sin(n * 1.2)).toFixed(1),
          ping_bd: false,
          loss_ct: 0,
          loss_cm: +(Math.max(0, Math.sin(n * 0.64) - 0.48) ** 2 * 5).toFixed(2),
          loss_cu: +(Math.max(0, Math.cos(n * 0.43) - 0.4) ** 2 * 2).toFixed(2),
          disk: { read_bps: 5000 + 2200 * Math.cos(n), write_bps: 3500 + 1300 * Math.sin(n) },
        }),
  }
}
export function servers() {
  const now = Date.now()
  return names.map((name, i) => {
    const stamp = now - (i === 5 ? 720000 : 2000)
    const series = (key) =>
      Array.from({ length: 20 }, (_, j) => {
        const ts = stamp - (19 - j) * 6 * 60_000
        const point = metric(i, ts)
        return { ts, ct: point[key + '_ct'], cu: point[key + '_cu'], cm: point[key + '_cm'] }
      })
    return {
      name,
      region: regions[i],
      server_group: groups[i],
      id: 'node-' + i,
      os: [
        'Ubuntu 24.04.2 LTS',
        'Debian GNU/Linux 12 (bookworm)',
        'Ubuntu 22.04.5 LTS',
        'Microsoft Windows 11 Pro',
        'Debian GNU/Linux 13 (trixie)',
        'Ubuntu 24.04 LTS',
      ][i],
      last_updated: stamp,
      boot_time: now - (27 + i * 14) * 86400000,
      ram_total: 8192,
      swap_total: 2048,
      disk_total: 102400,
      arch: 'x86_64',
      cpu_info: 'AMD EPYC 7B13',
      cpu_cores: 4,
      ip_v4: '1',
      ip_v6: '1',
      processes: 146,
      load_avg: '0.14 0.05 0.11',
      tcp_conn: 52,
      udp_conn: 13,
      kernel_version: '6.8.0',
      net_rx: 310000 * MiB,
      net_tx: 250000 * MiB,
      traffic_limit: ['2048.0', '200.0', '500.0', '2000.0', '10000.0', '1TB'][i],
      net_tx_monthly: [116, 40, 309, 136, 77, 8][i] * 1024 * MiB,
      net_rx_monthly: [210, 119, 160, 229, 90, 9][i] * 1024 * MiB,
      currency: i < 3 ? '¥' : '$',
      price: ['9.90', '0.00', '31.00', '60.00', '22.00', '0'][i],
      billing_cycle: i < 2 ? 'month' : 'year',
      expire_date: new Date(now + [26, 6, 2, 362, 339, -1][i] * 86400000).toISOString().slice(0, 10),
      ...metric(i, stamp),
      sysConfig,
      ping: series('ping'),
      loss: series('loss'),
    }
  })
}
export function response(url) {
  const path = url.pathname,
    data = servers()
  if (path === '/api/config')
    return {
      version: 'Demo',
      site_title: 'Animal Island · 动森小岛',
      is_public: true,
      authorization: false,
      turnstile_enabled: false,
      frontend_ws_timeout_minutes: 0,
      default_language: 'zh',
      preferred_theme: 'light',
      theme_options: {},
      custom_ct_name: '电信',
      custom_cu_name: '联通',
      custom_cm_name: '移动',
    }
  if (path === '/api/servers')
    return {
      servers: data,
      sysConfig,
      stats: {
        total: 6,
        online: 5,
        offline: 1,
        globalSpeedIn: data.reduce((a, b) => a + b.net_in_speed, 0),
        globalSpeedOut: data.reduce((a, b) => a + b.net_out_speed, 0),
        globalNetTx: data.reduce((a, b) => a + (b.net_tx || 0), 0),
        globalNetRx: data.reduce((a, b) => a + (b.net_rx || 0), 0),
      },
    }
  const i = data.findIndex((s) => s.id === url.searchParams.get('id'))
  if (i < 0) return
  if (path === '/api/server') return data[i]
  if (path === '/api/history/all')
    return Array.from({ length: 100 }, (_, j) => {
      const timestamp = data[i].last_updated - (99 - j) * Number(url.searchParams.get('hours')) * 36000
      return { timestamp, ...metric(i, timestamp) }
    })
}
export default function demo() {
  return {
    name: 'island-local-demo',
    configureServer(vite) {
      const wss = new WebSocketServer({ noServer: true })
      vite.httpServer.on('upgrade', (req, sock, head) => {
        const u = new URL(req.url, 'http://localhost')
        if (u.pathname !== '/api/ws') return
        wss.handleUpgrade(req, sock, head, (ws) => {
          const sub = u.searchParams.get('subscribe')
          let ids = sub === 'all' ? [] : [sub],
            timer
          ws.on('message', (buf) => {
            ids = JSON.parse(buf).ids || []
          })
          function tick() {
            const ts = Date.now()
            ws.send(
              JSON.stringify({
                type: 'batchUpdate',
                updates: ids
                  .filter((id) => id !== 'node-5')
                  .map((id) => ({
                    serverId: id,
                    samples: [{ ts, data: metric(+id.slice(-1), ts) }],
                  })),
              }),
            )
            timer = setTimeout(tick, 2400)
          }
          timer = setTimeout(tick, 1500)
          ws.on('close', () => clearTimeout(timer))
        })
      })
      vite.middlewares.use((req, res, next) => {
        const url = new URL(req.url, 'http://localhost')
        if (/^\/(flags|os-icons)\/[a-z0-9-]+\.svg$/.test(url.pathname)) {
          res.setHeader('Content-Type', 'image/svg+xml')
          return res.end(readFileSync(join(process.cwd(), 'demo', url.pathname)))
        }
        if (!url.pathname.startsWith('/api/')) return next()
        const result = response(url)
        if (!result) res.statusCode = 404
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result || { error: 'Missing demo resource' }))
      })
    },
  }
}
