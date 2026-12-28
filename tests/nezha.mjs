import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { snapshot, series } from '../src/nezha/model.js'

const now = Date.now()
const host = {
  platform: 'Debian',
  mem_total: 4194304,
  disk_total: 8388608,
  boot_time: Math.floor(now / 1000) - 7200,
}
const state = { cpu: 15, mem_used: 1048576, disk_used: 4194304, net_in_speed: 1024 }
const public_note = JSON.stringify({
  billingDataMod: { amount: '12CNY', cycle: 'Month', endDate: '2030-01-01' },
})
const frame = {
  now,
  servers: [
    {
      id: 1,
      name: 'Island 1',
      last_active: new Date(now).toISOString(),
      host,
      state,
      public_note,
      country_code: 'jp',
    },
    { id: 2, name: 'Island 2', last_active: new Date(now - 31000).toISOString(), host, state },
  ],
}
const model = snapshot(frame, { 1: 'Asia' }, now + 500000)
assert.equal(model.stats.online, 1)
assert.equal(model.stats.globalSpeedIn, 1024)
assert.equal(model.servers[0].ram_used, 1)
assert.equal(model.servers[0].currency, 'CNY')
assert.equal(model.servers[0].server_group, 'Asia')
assert.equal(
  series(
    [
      [
        'memory',
        [
          { ts: 0, value: 0 },
          { ts: 2, value: 1048576 },
        ],
      ],
    ],
    [],
    1,
  ).rows[0].ram_used,
  1,
)

const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH })
try {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1366, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const time = frame.now
  const times = Array.from({ length: 20 }, (_, i) => time - (20 - i) * 30000)
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/island/' || path.startsWith('/island/assets/'))
      return route.fulfill({ path: 'dist/' + (path.slice(8) || 'index.html') })
    let data
    if (path === '/api/v1/setting')
      data = { config: { site_name: '动森小岛', language: 'zh_CN' }, tsdb_enabled: true }
    else if (path === '/api/v1/server-group') data = [{ group: { name: 'Asia' }, servers: [1] }]
    else if (path.endsWith('/service'))
      data = [
        {
          monitor_id: 1,
          monitor_name: 'Tokyo',
          created_at: times,
          avg_delay: times.map((_, i) => 45 + Math.sin(i) * 10),
        },
      ]
    else if (path.endsWith('/metrics') && url.searchParams.get('period') === '1d')
      data = {
        data_points: times.map((ts, i) => ({
          ts,
          value: (20 + 10 * Math.sin(i / 2)) * (url.searchParams.get('metric') === 'memory' ? 1048576 : 1),
        })),
      }
    else errors.push(path)
    return route.fulfill({ json: { success: true, data } })
  })
  let stream
  await page.routeWebSocket('**/api/v1/ws/server', (ws) => {
    stream = ws
    ws.send(JSON.stringify(frame))
  })
  await page.goto('https://island.test/island/')
  await page.locator('a.server').first().waitFor({ timeout: 6000 })
  assert.equal(await page.locator('a.server').count(), frame.servers.length)
  await page.locator('.cost').first().waitFor()
  frame.servers[0].state.cpu = 37
  stream.send(JSON.stringify(frame))
  await page.locator('a.server').first().getByText('37%', { exact: true }).waitFor()
  await page.locator('a.server').first().click()
  await page.locator('.charts h2').first().waitFor()
  assert.equal(await page.locator('.charts h2').count(), 6)
  assert.match(await page.locator('.probe-grid').innerText(), /Tokyo/)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.theme-switch').first().click()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.goBack()
  await page.locator('a.server').first().waitFor()
  assert.deepEqual(errors, [])
  console.log('Nezha browser checks passed')
} finally {
  await browser.close()
}
