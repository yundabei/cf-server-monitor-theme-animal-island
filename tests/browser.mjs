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
  slow = false,
  brokenAsset = '',
}) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } })
  const page = await ctx.newPage()
  const calls = [],
    connections = [],
    subs = [],
    sockets = []
  let challenges = 0,
    stale = expired,
    origin,
    second
  function make(secondary = false) {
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
        if (!multi) {
          data.servers[1].traffic_calc_type = 'ul'
          data.servers[2].traffic_calc_type = 'dl'
          Object.assign(data.servers[3], { traffic_calc_type: 'max', price: '', expire_date: 'invalid' })
          data.servers[4].sysConfig = { show_price: false, show_expire: false, show_tf: false }
          data.servers[5].net_tx_monthly = null
        }
        data.servers[0].ping = [
          { ts: 1, ct: null, cu: 0, cm: false },
          { ts: 2, ct: 12, cu: 0, cm: false },
          { ts: 6, ct: null, cu: 40, cm: false },
          { ts: 9, ct: 23, cu: 0, cm: false },
        ]
        data.servers[0].loss = [
          { ts: 1, ct: 0, cu: 0 },
          { ts: 2, ct: 2.5, cu: 0 },
          { ts: 9, ct: 1, cu: 0 },
        ]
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
          push(m.ids[0])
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
    await page.locator('.connection.live').waitFor()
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
      await page.locator('.toolbar .select').click()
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
      const ping = probes.locator('svg').first()
      assert.equal(await ping.locator('circle').count(), 2)
      assert.match(await ping.locator('g path').last().getAttribute('d'), /^M.*C.*C/)
      await ping.scrollIntoViewIfNeeded()
      await pause(300)
      const box = await ping.boundingBox()
      await page.mouse.move(box.x + box.width / 8, box.y + 12)
      const tip = probes.locator('.tip')
      await tip.waitFor({ timeout: 2000 })
      assert.match(await tip.innerText(), /12 ms\s+2\.5%/)
      assert.equal(await page.locator('.tiny .crosshair').count(), 2)
      await page.mouse.down()
      await page.mouse.move(box.x + (box.width * 5) / 8, box.y + 12, { steps: 5 })
      await page.mouse.up()
      assert.match(await tip.innerText(), /超时\s+—/)
      await probes
        .locator('svg')
        .last()
        .hover({ position: { x: 2, y: 12 } })
      assert.match(await tip.innerText(), /超时\s+0%/)
      await page.mouse.move(1, 1)
      assert.equal(await page.locator('.crosshair').count(), 0)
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
    await page.locator('.input input').fill('香港')
    await page.waitForFunction(() => document.querySelectorAll('.server').length === 1)
    await page.locator('.input input').fill('')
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
