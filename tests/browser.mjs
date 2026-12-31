import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { WebSocketServer } from 'ws'
import { response } from '../demo/plugin.mjs'

assert.deepEqual(readdirSync('dist').sort(), ['assets', 'index.html'])
const browser = await chromium.launch(
  process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: process.env.BROWSER_CHANNEL || 'msedge' },
)
const html = readFileSync('dist/index.html', 'utf8')
const errors = []
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
async function checkPortraits(cards) {
  const report = await cards.locator('.portrait').evaluateAll(async (images) => {
    const distinct = new Map(images.map((img) => [img.src, img]))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const problems = []
    for (const [url, img] of distinct) {
      await img.decode()
      if (img.naturalWidth !== 192 || img.naturalHeight !== 192) problems.push('size: ' + url)
      ctx.clearRect(0, 0, 192, 192)
      ctx.drawImage(img, 0, 0)
      const rgba = ctx.getImageData(0, 0, 192, 192).data
      const mask = new Uint8Array(192 * 192)
      // All four edges need a transparent margin. Ignore faint anti-aliasing in the silhouette.
      for (let i = 0; i < mask.length; i++) {
        const x = i % 192, y = Math.floor(i / 192)
        const alpha = rgba[i * 4 + 3]
        if (alpha && (x < 16 || x >= 176 || y < 16 || y >= 176)) {
          problems.push('margin: ' + url)
          break
        }
        if (alpha >= 90) mask[i] = 1
      }
      // Flood-fill the face. A neighbour left behind by a crop is a disconnected fragment.
      const seed = mask.indexOf(1)
      if (seed < 0) {
        problems.push('empty: ' + url)
        continue
      }
      const stack = [seed]
      mask[seed] = 0
      while (stack.length) {
        const i = stack.pop()
        for (const offset of [-193, -192, -191, -1, 1, 191, 192, 193]) {
          if (!mask[i + offset]) continue
          mask[i + offset] = 0
          stack.push(i + offset)
        }
      }
      if (mask.includes(1)) problems.push('fragment: ' + url)
    }
    return { count: distinct.size, problems }
  })
  assert.deepEqual(report, { count: 25, problems: [] })
}
async function checkButtonContrast(button) {
  await button.hover()
  await button.page().waitForTimeout(400)
  const ratio = await button.evaluate((el) => {
    const luminance = (color) => {
      const [r, g, b] = color.match(/\d+/g).map((n) => {
        const v = Number(n) / 255
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const style = getComputedStyle(el)
    const fg = luminance(style.color),
      bg = luminance(style.backgroundColor)
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  })
  assert.ok(ratio >= 4.5, 'Button hover contrast ' + ratio)
}
async function run({
  priv = false,
  turn = false,
  cross = false,
  anonymous = false,
  unauthorized = false,
  expired = false,
  timeout = false,
  multi = false,
  deep = false,
  retry = false,
  configRetry = false,
  billing = false,
  touch = false,
  liveProbes = false,
  staleList = false,
  longDetail = false,
  recover = false,
  splitFeed = false,
  features = false,
  osLabels = false,
  sortMemory = false,
  slow = false,
  brokenAsset = '',
}) {
  const ctx = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1360, height: 900 },
    hasTouch: touch,
    isMobile: touch,
  })
  const page = await ctx.newPage()
  const now = Date.now()
  if (billing) await page.clock.setFixedTime(now)
  if (recover) await page.clock.install({ time: now })
  const calls = [],
    connections = [],
    subs = [],
    sockets = []
  let challenges = 0,
    stale = expired,
    origin,
    second
  function make(secondary = false) {
    let failConfig = configRetry && (!multi || secondary)
    const server = createServer(async (req, res) => {
      const u = new URL(req.url, origin),
        path = u.pathname,
        h = req.headers
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Headers', '*')
      if (req.method === 'OPTIONS') {
        res.setHeader(
          'Access-Control-Allow-Headers',
          'authorization,x-turnstile-verified,x-turnstile-token,content-type',
        )
        return res.end()
      }
      if (path === '/') {
        res.setHeader('Content-Type', 'text/html')
        let doc = html
        if (cross || multi)
          doc = doc
            .replace(
              '<title>',
              '<meta name="apiBase" content="' + (multi ? origin + ',' : '') + second + '"><title>',
            )
            .replace('connect-src ', 'connect-src ' + second + ' ' + second.replace('http', 'ws') + ' ')
            .replace('img-src ', 'img-src ' + second + ' ')
        return res.end(doc)
      }
      if (path === '/admin') return res.end('admin')
      if (/^\/(assets|flags|os-icons)\/[a-zA-Z0-9._-]+$/.test(path)) {
        if (brokenAsset && path.endsWith(brokenAsset)) {
          res.writeHead(404)
          return res.end()
        }
        const type = {
          js: 'application/javascript',
          css: 'text/css',
          svg: 'image/svg+xml',
          webp: 'image/webp',
          woff2: 'font/woff2',
        }[path.split('.').at(-1)]
        res.setHeader('Content-Type', type)
        return res.end(readFileSync((path.startsWith('/assets/') ? 'dist' : 'demo') + path))
      }
      if (!path.startsWith('/api/')) {
        res.statusCode = 404
        return res.end()
      }
      calls.push(u.pathname + u.search)
      function send(data, status = 200) {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }
      const authorized = h.authorization === 'Bearer demo-test'
      const proof = h['x-turnstile-verified']
      if (!turn && (proof || h['x-turnstile-token'])) errors.push('unexpected challenge header')
      if (path === '/api/config') {
        if (failConfig) {
          failConfig = false
          return send({ error: 'Config unavailable' }, 503)
        }
        if (slow) await pause(450)
        if (h['x-turnstile-token'] === 'once') {
          challenges++
          return send({ verified: true, turnstile_verified: 'cached-' + challenges })
        }
        return send({
          ...response(u),
          is_public: !priv,
          authorization: authorized,
          turnstile_enabled: turn,
          turnstile_site_key: 'test-only',
          preferred_theme: 'dark',
          theme_options: { extra: 42 },
          frontend_ws_timeout_minutes: timeout ? 0.015 : 0,
        })
      }
      if (unauthorized || (priv && !authorized)) return send({ error: 'auth' }, 401)
      if (turn && (proof !== 'cached-' + challenges || stale)) {
        stale = false
        return send({ error: 'proof' }, 403)
      }
      if (path === '/api/theme_options') {
        let str = ''
        for await (const buf of req) str += buf
        const { theme_options } = JSON.parse(str)
        assert.ok(authorized)
        assert.deepEqual(theme_options, { island_layout: 'list', extra: 42 })
        return send({ theme_options, success: true })
      }
      let data = response(u)
      if (path === '/api/servers' && multi)
        data.servers = data.servers.slice(secondary ? 3 : 0, secondary ? 6 : 3)
      if (path === '/api/servers') {
        if (slow) await pause(500)
        data.sysConfig.show_three_net_details = !turn
        if (osLabels) data.servers[3].os = 'Microsoft Windows Server 2022 Datacenter (Build 20348.1)'
        if (!multi) {
          data.servers[1].traffic_calc_type = 'ul'
          data.servers[2].traffic_calc_type = 'dl'
          Object.assign(data.servers[3], { traffic_calc_type: 'max', price: '', expire_date: 'invalid' })
          data.servers[4].sysConfig = { show_price: false, show_expire: false, show_tf: false }
          data.servers[5].net_tx_monthly = null
          if (billing) {
            Object.assign(data.servers[0], {
              price: '24', billing_cycle: 'day', expire_date: new Date(now + 7200000).toISOString(),
            })
            data.servers[2].sysConfig = { ...data.sysConfig, show_expire: false }
          }
        }
        const endBucket = Math.floor(Date.now() / 300_000) * 300
        data.servers[0].ping = [
          { ts: endBucket - 900, ct: null, cu: 0, cm: false },
          { ts: endBucket - 600, ct: 12, cu: 0, cm: false },
          { ts: endBucket - 300, ct: null, cu: 40, cm: false },
          { ts: endBucket, ct: 23, cu: 0, cm: false },
        ]
        data.servers[0].loss = [
          { ts: endBucket - 900, ct: 0, cu: 0 },
          { ts: endBucket - 600, ct: 2.5, cu: 0 },
          { ts: endBucket, ct: 1, cu: 0 },
        ]
        if (features) {
          const nodes = data.servers
          data.servers = Array.from({ length: 60 }, (_, i) => ({ ...nodes[i % 6], id: 'node-' + i }))
          Object.assign(data.servers[0], { name: '龘𠮷䶮 · 霞ヶ関', region: '鄠邑', server_group: '瓯海' })
          Object.assign(data.servers[1], { traffic_limit: '50' })
          Object.assign(data.servers[2], { traffic_limit: '100' })
          data.servers[59] = { ...nodes[0], id: 'node-59' }
        }
        if (longDetail && calls.filter((k) => k === '/api/servers').length > 1) {
          for (const s of data.servers) s.last_updated += 310_000
          data.servers[0].cpu = 11
          data.servers[1].cpu = 42.5
        }
        if (splitFeed) {
          data.servers = Array.from({ length: 501 }, (_, i) => ({
            id: 'node-' + i, last_updated: Date.now(), cpu: 1,
          }))
        }
      }
      if (path === '/api/history/all') {
        data = data.map((r) => ({ ...r, gpu_info: JSON.stringify([{ id: '1', name: 'GPU A', info: 18 }]) }))
        data[30].ping_ct = null
        data[31].ping_ct = false
        data.at(-1).loss_cu = null
      }
      if (!data) errors.push('unexpected path ' + path)
      send(data)
    })
    const wss = new WebSocketServer({ server, path: '/api/ws' })
    wss.on('connection', (ws, req) => {
      const params = new URL(req.url, origin).searchParams
      const sub = params.get('subscribe')
      sockets.push(ws)
      connections.push(sub)
      if (priv)
        assert.ok(
          cross ? params.get('token') === 'demo-test' : req.headers.cookie?.includes('cfsm_auth=demo-test'),
        )
      if (!cross) assert.equal(params.has('token'), false)
      function push(id) {
        const ts = Date.now() + 100
        ws.send(
          JSON.stringify({
            type: 'batchUpdate',
            updates: [
              {
                serverId: id,
                samples: [
                  { ts, data: { cpu: 3, disk_used: 51200, loss_cu: null } },
                  { ts: ts + 1, payload: { cpu: 5 } },
                  { ts: ts + 2, metrics: { cpu: 87.1, net_tx_monthly: 117 * 1024 ** 3 } },
                ],
              },
            ],
          }),
        )
      }
      if (sub === 'all')
        ws.on('message', (msg) => {
          const m = JSON.parse(msg)
          assert.deepEqual([m.type, m.scope], ['subscribe', 'all'])
          subs.push(m.ids)
          if (multi)
            assert.deepEqual(
              m.ids,
              secondary ? ['node-3', 'node-4', 'node-5'] : ['node-0', 'node-1', 'node-2'],
            )
          if (splitFeed && m.ids.length === 1) ws.close(1008)
          else push(m.ids[0])
        })
      else push(sub)
    })
    return server
  }
  const api = make(),
    remote = make(true)
  const listen = async (s) => {
    await new Promise((r) => s.listen(0, '127.0.0.1', r))
    return 'http://127.0.0.1:' + s.address().port
  }
  try {
    origin = await listen(api)
    second = await listen(remote)
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (brokenAsset && m.text().includes('404')) return
      if (configRetry && m.text().includes('503')) return
      if (m.type() === 'error' && !/401|403/.test(m.text())) errors.push(m.text())
    })
    if ((priv && !anonymous) || unauthorized) {
      await ctx.addCookies([{ url: origin, name: 'cfsm_auth', value: 'demo-test' }])
      await ctx.addInitScript(() => {
        if (location.pathname !== '/admin') localStorage.setItem('jwt_token', 'demo-test')
      })
    }
    await page.route('https://challenges.cloudflare.com/**', (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opt)=>{opt.callback('once');return 1},remove:()=>{}}",
      }),
    )
    await page.goto(origin + (deep ? '/#/server/node-2' : '/#/'))
    if (configRetry) {
      const notice = page.getByRole('alert').filter({ hasText: 'Config unavailable' })
      await notice.waitFor()
      if (multi) await page.locator('a.server').first().waitFor()
      await notice.getByRole('button').click()
      await page.locator('.connection.live').waitFor()
      await page.locator('a.server').nth(5).waitFor()
      await notice.waitFor({ state: 'detached' })
      assert.equal(calls.filter((p) => p === '/api/config').length, multi ? 3 : 2)
      assert.equal(calls.filter((p) => p === '/api/servers').length, multi ? 2 : 1)
      assert.equal(connections.length, multi ? 2 : 1)
      return
    }
    if (slow) {
      await page.locator('[role="status"]').filter({ hasText: '正在驶向岛屿…' }).waitFor({ timeout: 2000 })
      await page.locator('.skeleton-card').first().waitFor({ timeout: 3000 })
      assert.equal(await page.locator('.skeleton-card').count(), 6)
      await page.locator('a.server').first().waitFor({ timeout: 3000 })
      assert.equal(await page.locator('.skeleton-card').count(), 0)
      await page.locator('.gauge').first().hover()
      const tip = page.locator('.gauges [role="tooltip"][aria-hidden="false"]').first()
      await tip.waitFor({ timeout: 2000 })
      assert.ok((await tip.locator('svg path').count()) >= 1)
      return
    }
    if (brokenAsset) {
      const notice = page.getByRole('alert').filter({ hasText: '主题资源加载失败' })
      await notice.waitFor()
      assert.ok((await notice.textContent()).endsWith(brokenAsset))
      assert.equal(page.url(), origin + '/#/')
      assert.equal(await page.locator('#startup').count(), 0)
      return
    }
    if (anonymous || unauthorized) {
      await page.waitForURL('**/admin#/admin')
      assert.equal(connections.length, 0)
      if (unauthorized) assert.equal(await page.evaluate(() => localStorage.getItem('jwt_token')), null)
      return
    }
    if (splitFeed) {
      await page.locator('.connection.partial').waitFor({ timeout: 15000 })
      assert.deepEqual(subs.map((ids) => ids.length).sort((a, b) => a - b), [1, 500])
      await page.locator('a.server').first().locator('.gauge b').filter({ hasText: '87.1%' }).waitFor()
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await pause(250)
      assert.equal(connections.length, 2)
      return
    }
    await page.locator('.connection.live').waitFor()
    if (recover) {
      for (const delay of [1000, 2000, 4000, 8000, 16000, 30000]) {
        sockets.at(-1).terminate()
        await page.locator('.connection.retry').waitFor()
        await page.clock.fastForward(delay + 20)
        await page.locator('.connection.live').waitFor()
      }
      sockets.at(-1).terminate()
      await page.locator('.connection.failed').waitFor()
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await page.locator('.connection.live').waitFor()
      await page.clock.fastForward(61000)
      assert.equal(connections.length, 8)
      assert.equal(calls.filter((k) => k === '/api/servers').length, 1)
      return
    }
    if (longDetail || staleList) {
      const first = page.locator('a.server').first()
      await first.locator('.gauge b').filter({ hasText: '87.1%' }).waitFor()
      let release
      if (staleList) {
        // Hold a foreground refresh until the newer detail reading is in the list cache.
        const gate = new Promise((resolve) => (release = resolve))
        await page.route('**/api/servers', async (route) => {
          const response = await route.fetch()
          const json = await response.json()
          json.servers[0].cpu = 11
          await gate
          await route.fulfill({ response, json })
        })
        const refresh = page.waitForRequest('**/api/servers')
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
        await refresh
      }
      await first.locator('h2').click()
      await page.locator('.detail .server').waitFor()
      await page.locator('.connection.live').waitFor()
      if (longDetail) await page.clock.setFixedTime(now + 315_000)
      sockets.at(-1).send(JSON.stringify({
        type: 'batchUpdate',
        updates: [{ serverId: 'node-0', samples: [
          { ts: now + (longDetail ? 315_000 : 60_000), data: { cpu: 97.4, ping_ct: 204 } },
        ] }],
      }))
      await page.locator('.detail .gauge b').filter({ hasText: '97.4%' }).waitFor()
      if (staleList) {
        await pause(1100)
        release()
        await pause(250)
      }
      await page.getByRole('button', { name: '返回列表' }).click()
      await page.locator('a.server').first().waitFor()
      await page.locator('.connection.live').waitFor()
      assert.equal(await first.locator('.gauge b').first().textContent(), '97.4%')
      await first.locator('.probe-reading').first().filter({ hasText: '204' }).waitFor()
      if (longDetail) {
        assert.equal(await page.locator('a.server').nth(1).locator('.gauge b').first().textContent(), '42.5%')
        assert.equal(await page.locator('a.server.offline').count(), 1)
        assert.equal(await page.locator('.summary .ratio').textContent(), '5/6')
      }
      assert.equal(calls.filter((k) => k === '/api/servers').length, 2)
      return
    }
    if (sortMemory) {
      const choose = async (label) => {
        await page.locator('.sort-select').click()
        await page.getByRole('option', { name: label, exact: true }).click()
      }
      const direction = page.locator('.sort-direction button')
      const first = page.locator('a.server').first()
      const reload = async () => {
        await page.reload()
        await page.locator('.connection.live').waitFor()
        await page.locator('.sort-select [role=combobox]').waitFor()
      }
      assert.equal(await direction.count(), 0)
      await choose('CPU')
      await page.locator('.gauge b').filter({ hasText: '87.1%' }).first().waitFor()
      assert.equal(await direction.getAttribute('aria-label'), '切换为升序')
      await reload()
      await first.locator('.gauge b').filter({ hasText: '87.1%' }).waitFor()
      assert.equal(await direction.getAttribute('aria-label'), '切换为升序')
      await direction.click()
      await first.locator('.gauge b').first().filter({ hasText: /^0%$/ }).waitFor()
      await page.locator('.input input').fill('香港')
      await reload()
      assert.equal(await page.locator('.input input').inputValue(), '')
      assert.equal(await direction.getAttribute('aria-label'), '切换为降序')
      assert.equal(await first.getAttribute('href'), '#/server/node-5')
      await choose('默认排序')
      await reload()
      assert.equal(await direction.count(), 0)
      assert.equal(await first.getAttribute('href'), '#/server/node-0')
      assert.equal(await page.evaluate(() => localStorage.getItem('island_sort')), null)
      for (const bad of ['{', '{"sort":"unknown","descending":true}', '{"sort":"ram","descending":"no"}']) {
        await page.evaluate((value) => localStorage.setItem('island_sort', value), bad)
        await reload()
        assert.equal(await direction.count(), 0)
        assert.equal(await first.getAttribute('href'), '#/server/node-0')
      }
      return
    }
    if (osLabels) {
      const full = 'Debian GNU/Linux 12 (bookworm)'
      const card = page.locator('a.server[href="#/server/node-1"]')
      const label = card.locator('.os-name')
      await label.waitFor()
      assert.deepEqual(await page.locator('.grid .os-name').allTextContents(), [
        'Ubuntu', 'Debian', 'Ubuntu', 'Windows', 'Debian', 'Ubuntu',
      ])
      await label.hover()
      const tip = card.locator('.os-info [role=tooltip][aria-hidden=false]')
      await tip.waitFor()
      assert.equal(await tip.innerText(), full)
      assert.ok(await tip.locator('svg path[stroke]').count())
      await page.mouse.move(1, 1)
      await tip.waitFor({ state: 'detached' })
      await page.setViewportSize({ width: 320, height: 800 })
      const windows = page.locator('a.server[href="#/server/node-3"] .os-info')
      await windows.hover()
      const longTip = windows.locator('[role=tooltip][aria-hidden=false]')
      await longTip.filter({ hasText: 'Build 20348.1' }).waitFor()
      const bounds = await longTip.boundingBox()
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 320)
      await page.setViewportSize({ width: 1360, height: 900 })
      await page.getByRole('button', { name: '列表视图' }).click()
      await page.locator('.cards.list').waitFor()
      assert.equal(await label.textContent(), 'Debian')
      await card.locator('img.os').hover()
      await tip.filter({ hasText: full }).waitFor()
      await page.locator('.input input').fill('bookworm')
      await page.waitForFunction(() => document.querySelectorAll('a.server').length === 1)
      await card.locator('h2').click()
      const detail = page.locator('.detail .os-name')
      assert.equal(await detail.textContent(), full)
      await page.setViewportSize({ width: 320, height: 800 })
      assert.ok(
        await detail.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
      )
      return
    }
    if (features) {
      const cards = page.locator('a.server')
      const card = (i) => page.locator('a.server[href="#/server/node-' + i + '"]')
      await card(0).locator('[role=timer]').waitFor()
      assert.equal(await cards.count(), 60)
      await checkPortraits(cards)
      assert.equal(await card(0).locator('h2').textContent(), '龘𠮷䶮 · 霞ヶ関')
      assert.equal(await card(0).locator('.region').textContent(), '鄠邑')
      assert.equal(await card(0).locator('.grp').textContent(), '瓯海')
      assert.equal(await card(0).locator('.traffic-meter.ok').count(), 1)
      assert.equal(await card(1).locator('.traffic-meter.warn').getAttribute('aria-valuenow'), '80')
      assert.equal(await card(2).locator('.traffic-meter.hot').getAttribute('aria-valuenow'), '100')
      assert.equal(await card(2).locator('.traffic-meter > div').evaluate((el) => el.style.width), '100%')
      assert.equal(await card(4).locator('.traffic-meter').count(), 0)
      assert.equal(await card(5).locator('.traffic-meter').count(), 0)
      assert.equal(await card(1).locator('.expiry.warn').count(), 1)
      assert.equal(await card(2).locator('.expiry.hot').count(), 1)
      assert.equal(await card(5).locator('.expiry.past').count(), 1)
      assert.ok(await page.locator('.server .ui').count() < 30)
      assert.equal(await card(59).locator('.probe-uptime, [role=timer]').count(), 0)
      await card(59).scrollIntoViewIfNeeded()
      await card(59).locator('[role=timer]').waitFor()
      await card(59).locator('.probe-uptime').first().waitFor()
      await card(0).locator('[role=timer]').waitFor({ state: 'detached' })
      await card(0).locator('h2').hover()
      await card(0).locator('[role=tooltip]').filter({ hasText: '龘𠮷䶮' }).waitFor()
      await card(0).locator('.gauge').first().hover()
      await card(0).locator('.gauges [role=tooltip]').waitFor()
      assert.equal(await page.locator('.tip-layer').count(), 1)
      const avatar = await card(0).locator('.portrait').getAttribute('src')
      await page.locator('.sort-select').click()
      await page.getByRole('option', { name: 'CPU', exact: true }).click()
      await page.locator('.sort-direction button').click()
      await page.waitForFunction(() => document.querySelector('a.server .gauge b').textContent === '0%')
      await page.locator('.input input').fill('鄠邑')
      await page.waitForFunction(() => document.querySelectorAll('a.server').length === 1)
      assert.equal(await cards.first().locator('.portrait').getAttribute('src'), avatar)
      await card(0).locator('h2').click()
      await page.locator('.detail .portrait').waitFor()
      assert.equal(await page.locator('.detail .portrait').getAttribute('src'), avatar)
      await page.goto(origin + '/#/server/node-3')
      await page.locator('.detail .server h2').filter({ hasText: '洛杉矶' }).waitFor()
      const detailAvatar = await page.locator('.detail .portrait').getAttribute('src')
      await page.reload()
      await page.locator('.detail .portrait').waitFor()
      assert.equal(await page.locator('.detail .portrait').getAttribute('src'), detailAvatar)
      return
    }
    if (billing || touch) {
      const cards = page.locator('a.server')
      const card = cards.first()
      const visible = '[role="tooltip"][aria-hidden="false"]'
      const amount = card.locator('.cost [role=status]')
      if (billing) {
        await amount.hover()
        const quote = card.locator('.cost ' + visible)
        await quote.filter({ hasText: '剩余价值: ¥2.00' }).waitFor()
        await page.mouse.move(1, 1)
        await page.clock.setFixedTime(now + 3600000)
        await amount.hover()
        await quote.filter({ hasText: '剩余价值: ¥1.00' }).waitFor()
        await page.clock.setFixedTime(now + 7200001)
        await card.locator('.expired').waitFor()
        await quote.filter({ hasText: '剩余价值: ¥0.00' }).waitFor()
        assert.equal(await cards.nth(2).locator('.expiry, .cost [role=tooltip]').count(), 0)
        return
      }
      for (const [target, expected] of [
        [amount, '剩余价值: ¥'],
        [card.locator('[role=timer]'), '到期时间:'],
        [cards.nth(1).locator('.free'), '剩余价值: 免费'],
        [cards.last().locator('.expired'), '到期时间:'],
      ]) {
        await target.tap()
        await page.locator(visible).filter({ hasText: expected }).first().waitFor()
        assert.equal(page.url(), origin + '/#/')
      }
      const cdp = await ctx.newCDPSession(page)
      for (const [selector, expected] of [
        ['.gauge', 'AMD EPYC'],
        ['.os-info', 'Ubuntu 24.04.2 LTS'],
      ]) {
        const target = card.locator(selector).first()
        await target.scrollIntoViewIfNeeded()
        const box = await target.boundingBox()
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: [{ x: box.x + 20, y: box.y + 10 }],
        })
        await card.locator(visible).filter({ hasText: expected }).waitFor()
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await pause(200)
        assert.equal(page.url(), origin + '/#/')
      }
      await card.locator('h2').tap()
      await page.waitForURL('**/#/server/node-0')
      return
    }
    if (liveProbes) {
      const push = (samples) => sockets.at(-1).send(JSON.stringify({
        type: 'batchUpdate', updates: [{ serverId: 'node-0', samples }],
      }))
      const card = page.locator('a.server').first()
      const ts = Math.floor(Date.now() / 300_000) * 300_000 + 300_000
      push([
        { ts, data: { ping_ct: 210, loss_ct: 0 } },
        { ts: ts + 300_000, data: { ping_ct: 401, loss_ct: 15, cpu: 94.2 } },
      ])
      await card.locator('.gauge b').filter({ hasText: '94.2%' }).waitFor()
      const pingSlot = card.locator('[data-probe-type="ping"]').first().locator('.probe-uptime button').last()
      await pingSlot.hover()
      const tip = card.locator('.probe-uptime [role="tooltip"]')
      await tip.filter({ hasText: '401 ms' }).waitFor()
      assert.match(await tip.innerText(), /401 ms\s+丢包 15%/)
      await card.locator('h2').click()
      await page.locator('.detail .server').waitFor()
      await page.locator('.connection.live').waitFor()
      push([{ ts: ts + 301_000, data: { cpu: 95.6 } }])
      await page.locator('.detail .gauge b').filter({ hasText: '95.6%' }).waitFor()
      await page.getByRole('button', { name: '返回列表' }).click()
      await card.waitFor()
      assert.equal(await card.locator('.gauge b').first().textContent(), '95.6%')
      assert.equal(calls.filter((p) => p === '/api/servers').length, 1)
      return
    }
    const credit = page.locator('footer a')
    assert.equal(await credit.textContent(), 'Powered by CF-Server-Monitor')
    assert.equal(await credit.getAttribute('href'), 'https://github.com/huilang-me/CF-Server-Monitor/')
    assert.equal(await credit.getAttribute('title'), null)
    await credit.hover()
    await page.locator('footer [role="tooltip"][aria-hidden="false"]').filter({ hasText: 'Demo' }).waitFor()
    await page.mouse.move(1, 1)
    if (deep) {
      await page.locator('.charts .panel').first().waitFor()
      assert.deepEqual(connections, ['node-2'])
      assert.deepEqual(calls.sort(), [
        '/api/config',
        '/api/history/all?id=node-2&hours=0.167',
        '/api/server?id=node-2',
      ])
      return
    }
    if (retry) {
      for (const delay of [1000, 2000]) {
        const start = Date.now()
        sockets.at(-1).terminate()
        await page.locator('.connection.retry').waitFor()
        await page.locator('.connection.live').waitFor()
        assert.ok(Date.now() - start >= delay - 50)
      }
      assert.deepEqual(calls, ['/api/config', '/api/servers'])
      return
    }
    const select = async (label) => {
      await page.locator('.toolbar .group-select, .detail .toolbar .select').click()
      await page.getByText(label, { exact: true }).last().click()
    }
    const switchLang = async (label) => {
      await page.locator('.lang-switch').click()
      await page.getByText(label, { exact: true }).last().click()
    }
    if (timeout) {
      await page.getByText('继续连接', { exact: true }).waitFor()
      await pause(400)
      assert.equal(connections.length, 1)
      assert.equal(sockets[0].readyState, 3)
      await page.getByText('继续连接', { exact: true }).click()
      await page.locator('.connection.live').waitFor()
      assert.equal(connections.length, 2)
      return
    }
    await page.locator('.gauge b').filter({ hasText: '87.1%' }).first().waitFor()
    if (multi) {
      assert.equal(subs.length, 2)
      return
    }
    assert.equal(await page.locator('.server').count(), 6)
    assert.equal(await page.locator('.server').first().locator('.gauge b').last().textContent(), '50%')
    if (expired) {
      assert.equal(challenges, 2)
      return
    }
    if (cross) return
    assert.deepEqual(
      calls,
      turn ? ['/api/config', '/api/config', '/api/servers'] : ['/api/config', '/api/servers'],
    )
    assert.equal(challenges, turn ? 1 : 0)
    assert.equal(subs[0].length, 6)
    assert.equal(await page.locator('.probes').count(), turn ? 0 : 5)
    if (!turn) {
      if (!priv) {
        assert.match(await page.locator('.manage button').innerText(), /登录/)
        const mode = page.locator('.theme-switch button')
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
        assert.match(await mode.innerText(), /浅色/)
        await checkButtonContrast(mode)
        await checkButtonContrast(page.locator('.manage button'))
        await mode.click()
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
        assert.equal(await page.evaluate(() => localStorage.getItem('island_theme')), 'dark')
        assert.match(await mode.innerText(), /深色/)
        await checkButtonContrast(mode)
        await checkButtonContrast(page.locator('.manage button'))
        await mode.click()
        assert.equal(await page.evaluate(() => localStorage.getItem('island_theme')), 'auto')
        assert.match(await mode.innerText(), /跟随系统/)
        await page.emulateMedia({ colorScheme: 'dark' })
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
        await page.emulateMedia({ colorScheme: 'light' })
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
        await mode.click()
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
        assert.equal(await page.evaluate(() => localStorage.getItem('island_theme')), 'light')
        await mode.click()
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
      } else {
        assert.match(await page.locator('.manage button').innerText(), /管理后台/)
      }
      const probes = page.locator('.probes').first()
      assert.equal(await probes.locator('.probe-rows.dual').count(), 1)
      assert.equal(await probes.locator('.probe-row').count(), 2)
      const firstPing = probes.locator('.probe-row').first().locator('[data-probe-type="ping"]')
      const firstLoss = probes.locator('.probe-row').first().locator('[data-probe-type="loss"]')
      assert.equal(await firstPing.locator('.probe-uptime button').count(), 20)
      assert.equal(await firstLoss.locator('.probe-uptime button').count(), 20)
      await firstPing.scrollIntoViewIfNeeded()
      await pause(300)
      await firstPing.locator('.probe-uptime button').nth(17).hover()
      const tip = firstPing.locator('.probe-uptime [role="tooltip"]')
      await tip.waitFor({ timeout: 2000 })
      const pingTipText = await tip.innerText()
      assert.match(pingTipText, /\d{2}:\d{2}/)
      assert.doesNotMatch(pingTipText, /\d{2}:\d{2}[–-]\d{2}:\d{2}/)
      assert.match(pingTipText, /12 ms\s+丢包 2\.5%/)
      assert.equal(await firstLoss.locator('.probe-uptime button').nth(17).evaluate((el) => el.dataset.probeSynced === 'true'), true)
      await firstPing.locator('.probe-uptime button').nth(18).hover()
      assert.match(await tip.innerText(), /超时\s+丢包 —/)
      assert.equal(await firstLoss.locator('.probe-uptime button').nth(18).evaluate((el) => el.dataset.probeSynced === 'true'), true)
      await firstLoss.locator('.probe-uptime button').nth(16).hover()
      const lossTip = firstLoss.locator('.probe-uptime [role="tooltip"]')
      await lossTip.waitFor({ timeout: 2000 })
      assert.match(await lossTip.innerText(), /超时\s+丢包 0%/)
      assert.equal(await firstPing.locator('.probe-uptime button').nth(16).evaluate((el) => el.dataset.probeSynced === 'true'), true)
      await page.mouse.move(1, 1)
      assert.equal(await page.locator('.probe-uptime [role="tooltip"]').count(), 0)
      assert.equal(await page.locator('[data-probe-synced="true"]').count(), 0)
      const cards = page.locator('.server')
      const quota = (i) => cards.nth(i).locator('.quota strong').innerText()
      assert.equal(await quota(0), '327 GB / 2 TB')
      assert.equal(await quota(1), '40 GB / 200 GB')
      assert.equal(await quota(2), '160 GB / 500 GB')
      assert.equal(await quota(3), '229 GB / 1.95 TB')
      assert.equal(await cards.nth(3).locator('.cost, .expiry').count(), 0)
      assert.equal(await cards.nth(4).locator('.billing').count(), 0)
      assert.equal(await quota(5), '1 TB')
      assert.equal(await cards.nth(5).locator('.expired').innerText(), '已到期')
      for (const i of [1, 5]) {
        assert.equal(await cards.nth(i).locator('.free').innerText(), '免费')
        assert.equal(await cards.nth(i).locator('.countup').count(), 0)
      }
      const clock = cards.first().locator('[role=timer] > span:last-child')
      const before = await clock.textContent()
      assert.match(before, /^\d+天 \d\d:\d\d:\d\d$/)
      await page.waitForFunction(
        (text) => document.querySelector('[role=timer] > span:last-child').textContent !== text,
        before,
        { timeout: 4000 },
      )
      await cards
        .first()
        .locator('.countup [role=status]')
        .filter({ hasText: '9.90' })
        .waitFor({ timeout: 3000 })
      const amount = cards.first().locator('.cost .amount')
      assert.equal(await amount.evaluate((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('')), '')
      assert.match(await cards.first().locator('.cost .countup').innerText(), /¥\s*9\.90/)
      assert.equal(await page.locator('.summary-stats .stat').count(), 4)
      assert.match(await page.locator('.summary-stats .stat').nth(0).innerText(), /在线\s+5\/6/)
      assert.match(await page.locator('.summary-stats .stat').nth(1).innerText(), /总上传\s+\d[\d.]*\s+(?:GB|TB)(?!\/s)/)
      assert.match(await page.locator('.summary-stats .stat').nth(2).innerText(), /总下载\s+\d[\d.]*\s+(?:GB|TB)(?!\/s)/)
      assert.match(await page.locator('.summary-stats .stat').nth(3).innerText(), /当前吞吐\s+\d[\d.]*\s+\w+\/s/)
      await page.locator('.summary-stats .stat').nth(3).hover()
      await page
        .locator('.summary-stats .stat')
        .nth(3)
        .locator('[role="tooltip"][aria-hidden="false"]')
        .filter({ hasText: '↑' })
        .waitFor()
      await page.mouse.move(1, 1)
      assert.ok(await cards.first().locator('.gauge').nth(0).evaluate((el) => el.classList.contains('warn')))
      assert.ok(await cards.first().locator('.gauge').nth(2).evaluate((el) => el.classList.contains('ok')))
      assert.ok(await cards.nth(3).locator('.gauge').nth(2).evaluate((el) => el.classList.contains('hot')))
      if (!priv) {
        await switchLang('繁體中文')
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-TW')
        assert.match(await page.locator('.summary').innerText(), /全島概覽/)
        assert.match(await page.locator('.summary-stats .stat').nth(3).innerText(), /目前吞吐/)
        assert.match(await page.locator('.manage button').innerText(), /登入/)
        await switchLang('English')
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
        assert.match(await page.locator('.summary').innerText(), /Island overview/)
        assert.match(await page.locator('.summary-stats .stat').nth(3).innerText(), /Throughput/)
        assert.match(await page.locator('.manage button').innerText(), /Login/)
        assert.match(await cards.first().locator('[role=timer] > span:last-child').textContent(), /^\d+d \d\d:\d\d:\d\d$/)
        await switchLang('日本語')
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'ja')
        assert.match(await page.locator('.summary').innerText(), /島の概要/)
        assert.match(await page.locator('.summary-stats .stat').nth(3).innerText(), /現在スループット/)
        assert.match(await page.locator('.manage button').innerText(), /ログイン/)
        assert.match(await cards.first().locator('[role=timer] > span:last-child').textContent(), /^\d+日 \d\d:\d\d:\d\d$/)
        assert.equal(await page.evaluate(() => localStorage.getItem('island_lang')), 'ja')
        await switchLang('简体中文')
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
      }
      await page.setViewportSize({ width: 320, height: 620 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await page.locator('.backtop [role=button]').click({ timeout: 3000 })
      await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 3000 })
      await page.setViewportSize({ width: 1360, height: 900 })
    }
    const search = page.getByRole('searchbox', { name: '搜索服务器…' })
    for (const [name, value] of Object.entries({
      name: 'server-search', autocomplete: 'off', 'data-bwignore': 'true', 'data-1p-ignore': 'true',
    })) assert.equal(await search.getAttribute(name), value)
    await search.fill('香港')
    await page.waitForFunction(() => document.querySelectorAll('.server').length === 1)
    await page.locator('.input').getByRole('button', { name: '清除' }).click()
    assert.equal(await search.inputValue(), '')
    await select('亚洲')
    assert.equal(await page.locator('.server').count(), 3)
    await page.getByRole('button', { name: '列表视图' }).click()
    await page.locator('.cards.list').waitFor()
    if (priv) {
      await page.getByRole('button', { name: '设为默认布局' }).click()
      await page.getByText('默认布局已保存').waitFor()
    }
    await page.locator('.server').first().click()
    await page.locator('.charts .panel').first().waitFor()
    await page.locator('.server .billing [role=timer]').waitFor({ timeout: 3000 })
    await page.locator('.server .countup [role=status]').filter({ hasText: '9.90' }).waitFor({ timeout: 3000 })
    assert.match(await page.locator('.server .cost .countup').innerText(), /¥\s*9\.90/)
    assert.ok((await page.locator('.specs .spec-group').count()) >= 3)
    assert.ok((await page.locator('.specs .probe-card').count()) >= 3)
    if (!priv && !turn) await checkButtonContrast(page.getByRole('button', { name: '返回列表' }))
    await page.locator('.connection.live').waitFor()
    assert.deepEqual(connections, ['all', 'node-0'])
    assert.deepEqual(calls.slice(-2).sort(), [
      '/api/history/all?id=node-0&hours=0.167',
      '/api/server?id=node-0',
    ])
    const text = await page.locator('.charts').innerText()
    const latency = page.locator('.charts article').filter({ hasText: '网络延迟' })
    const loss = page.locator('.charts article').filter({ hasText: '丢包率' })
    const stroke = await latency.locator('svg g path').first().getAttribute('d')
    assert.equal(stroke.match(/M/g).length, 2)
    assert.ok(stroke.includes('C') && !stroke.includes('L'))
    const area = await latency.locator('svg > path').first().getAttribute('d')
    assert.equal(area.match(/Z/g).length, 2)
    const zeroLoss = await loss.locator('svg g path').first().getAttribute('d')
    const zeroY = [...zeroLoss.matchAll(/,([\d.]+)/g)].map(([, y]) => Number(y))
    assert.deepEqual([...new Set(zeroY)], [128])
    await latency.locator('svg').hover()
    assert.equal(await latency.locator('circle[stroke]').count(), 3)
    const legends = page.locator('.charts .axis b')
    const hovered = await legends.allTextContents()
    assert.equal(new Set(hovered).size, 1)
    assert.equal(await page.locator('.charts .crosshair').count(), hovered.length)
    const network = page.locator('.charts article').filter({ hasText: '网络速率' })
    await network.locator('svg').hover({ position: { x: 4, y: 50 } })
    const moved = await legends.allTextContents()
    assert.equal(new Set(moved).size, 1)
    assert.notEqual(moved[0], hovered[0])
    assert.equal(await latency.locator('circle[stroke]').count(), 3)
    await page.mouse.move(1, 1)
    assert.equal(await page.locator('.crosshair').count(), 0)
    assert.ok(
      text.includes('超时') && text.includes('0%') && text.includes('GPU A') && !text.includes('BGP'),
      text,
    )
    await select('30 分钟')
    await pause(180)
    assert.equal(calls.at(-1), '/api/history/all?id=node-0&hours=0.5')
    await page.getByRole('button', { name: '返回列表' }).click()
    await page.locator('.cards').waitFor()
    await page.locator('.connection.live').waitFor()
    assert.equal(calls.filter((k) => k === '/api/servers').length, 1)
    assert.equal(calls.filter((k) => k === '/api/config').length, turn ? 2 : 1)
    for (const width of [320, 375, 430, 665, 768, 1024, 1360]) {
      await page.setViewportSize({ width, height: 820 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
    const visibility = (hidden) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
        document.dispatchEvent(new Event('visibilitychange'))
      }, hidden)
    await visibility(true)
    await pause(100)
    assert.equal(sockets.at(-1).readyState, 3)
    await visibility(false)
    await page.locator('.connection.live').waitFor()
    assert.equal(calls.filter((k) => k === '/api/servers').length, 2)
    if (turn) {
      await page.reload()
      await page.locator('.connection.live').waitFor()
      assert.equal(challenges, 1)
    }
  } catch (e) {
    console.log({
      priv,
      turn,
      cross,
      anonymous,
      unauthorized,
      expired,
      timeout,
      multi,
      calls,
      connections,
      errors,
    })
    console.log((await page.locator('body').innerText()).slice(0, 700))
    throw e
  } finally {
    await ctx.close()
    for (const ws of sockets) ws.terminate()
    api.close()
    remote.close()
    api.closeAllConnections()
    remote.closeAllConnections()
  }
}
try {
  for (const priv of [false, true])
    for (const turn of [false, true]) {
      await run({ priv, turn })
      console.log('PASS', priv ? 'private' : 'public', turn ? 'Turnstile' : 'no Turnstile')
    }
  for (const opts of [
    { staleList: true },
    { longDetail: true },
    { recover: true },
    { splitFeed: true },
    { sortMemory: true },
    { osLabels: true },
    { features: true },
    { configRetry: true },
    { configRetry: true, multi: true },
    { billing: true },
    { touch: true },
    { liveProbes: true },
    { priv: true, anonymous: true },
    { priv: true, anonymous: true, turn: true },
    { unauthorized: true },
    { priv: true, turn: true, expired: true },
    { priv: true, cross: true },
    { multi: true },
    { timeout: true },
    { deep: true },
    { retry: true },
    { slow: true },
    { brokenAsset: '.js' },
    { brokenAsset: '.css' },
  ]) {
    await run(opts)
    console.log('PASS', opts)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
