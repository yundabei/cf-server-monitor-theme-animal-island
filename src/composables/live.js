import { onMounted, onUnmounted, watch } from 'vue'
import { jwt, t } from '../utils/config'
import { online, ONLINE_MS } from '../utils/metrics'
import { appendProbes, preserveProbes } from '../utils/probes'

const metric =
  /^(cpu|cpu_cores|cpu_info|arch|os|boot_time|kernel_version|gpu_info|agent_version|load_avg|processes|tcp_conn|udp_conn|disk|(ram|swap|disk)_(total|used)|net_(in_speed|out_speed|rx|tx|tx_monthly|rx_monthly)|(ping|loss)_(ct|cu|cm|bd|node_[1-4]))$/
function metrics(data) {
  return Object.fromEntries(Object.entries(data).filter(([key, v]) => metric.test(key) && v !== undefined))
}
export function samples(updates, fn) {
  for (const u of updates || [])
    for (const s of u.samples || []) {
      const patch = metrics(s.data || s.payload || s.metrics || {})
      patch.last_updated = Number(s.ts) || Number(u.reportTs) || Date.now()
      fn(u.serverId, patch)
    }
}
const pending = new Map()
let flush
function batch(site, id, patch) {
  if (!site.list) return
  if (!pending.has(site)) pending.set(site, new Map())
  const group = pending.get(site)
  if (!group.has(id)) group.set(id, [])
  group.get(id).push(patch)
  flush ||= setTimeout(() => {
    for (const source of pending.keys()) flushSite(source)
    flush = null
  }, 1000)
}

function flushSite(site) {
  const group = pending.get(site)
  if (!group) return
  pending.delete(site)
  const { servers, stats, sysConfig } = site.list
  for (const s of servers) {
    const updates = group.get(s.id)
    if (!updates) continue
    // Keep individual timestamps for the graphs, but update counters only once per batch.
    if ((s.sysConfig?.show_three_net_details ?? sysConfig?.show_three_net_details) === true)
      appendProbes(s, updates)
    const fresh = updates.filter((p) => p.last_updated >= Number(s.last_updated || 0))
    if (!fresh.length) continue
    const p = Object.assign({}, ...fresh.sort((a, b) => a.last_updated - b.last_updated))
    applyMetrics(s, stats, p)
  }
}

function applyMetrics(s, stats, p) {
  syncStatus(s, stats, online(p))
  for (const [field, total] of [
    ['net_in_speed', 'globalSpeedIn'],
    ['net_out_speed', 'globalSpeedOut'],
  ]) {
    if (s.live && p[field] != null)
      stats[total] = Math.max(0, Number(stats[total] || 0) + Number(p[field]) - Number(s[field] || 0))
  }
  for (const [field, total] of [
    ['net_tx', 'globalNetTx'],
    ['net_rx', 'globalNetRx'],
  ]) {
    if (stats[total] != null && p[field] != null)
      stats[total] = Math.max(0, Number(stats[total]) + Number(p[field]) - Number(s[field] || 0))
  }
  Object.assign(s, p)
}

// A refreshed list can contain an older snapshot than the last detail update.
// Keep the server's new configuration and adjust its reported totals by the delta.
export function syncList(site, result) {
  if (site.list) {
    const previous = new Map(site.list.servers.map((s) => [s.id, s]))
    for (const s of result.servers) {
      const cached = previous.get(s.id)
      if (!cached || !(Number(cached.last_updated) > Number(s.last_updated || 0))) continue
      s.live = online(s)
      applyMetrics(s, result.stats, { ...metrics(cached), last_updated: cached.last_updated })
      if ((s.sysConfig?.show_three_net_details ?? result.sysConfig?.show_three_net_details) === true)
        preserveProbes(s, cached)
    }
  }
  site.list = result
}

// Detail requests and the list cache can complete in either order. Keep the newer measurements.
export function syncDetail(site, id, detail) {
  const cached = site.list?.servers.find((s) => s.id === id)
  if (!cached) return
  const ts = Number(detail.last_updated)
  if (Number(cached.last_updated) > (ts || 0)) {
    Object.assign(detail, metrics(cached), { last_updated: cached.last_updated })
  } else if (ts) {
    batch(site, id, { ...metrics(detail), last_updated: ts })
  }
}

// The list endpoint supplies counts. Apply only subsequent five-minute status transitions.
function syncStatus(s, stats, up) {
  if (s.live != null && up !== s.live) {
    const sign = up ? 1 : -1
    stats.online += sign
    stats.offline -= sign
    stats.globalSpeedIn = Math.max(0, stats.globalSpeedIn + sign * Number(s.net_in_speed || 0))
    stats.globalSpeedOut = Math.max(0, stats.globalSpeedOut + sign * Number(s.net_out_speed || 0))
  }
  s.live = up
}
function trackStatus(site) {
  let timer
  function check() {
    let next = Infinity
    const { servers, stats } = site.list
    for (const s of servers) {
      const up = online(s)
      syncStatus(s, stats, up)
      if (up) next = Math.min(next, Number(s.last_updated) + ONLINE_MS)
    }
    timer = setTimeout(check, Math.max(1000, Math.min(next - Date.now() + 5, 30000)))
  }
  check()
  return () => {
    clearTimeout(timer)
    site.listLeftAt = Date.now()
  }
}
function channel(site, id, ids, receive, report) {
  let socket,
    retry,
    stable,
    closed = false,
    attempt = 0
  function reconnect() {
    if (closed || !retry || site.paused || document.hidden) return
    clearTimeout(retry)
    attempt = 0
    open()
  }
  function open() {
    retry = null
    const url = new URL('/api/ws', site.base)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('subscribe', id || 'all')
    if (site.base !== location.origin && jwt()) url.searchParams.set('token', jwt())
    report('connecting')
    socket = new WebSocket(url)
    socket.onopen = () => {
      if (closed) return
      if (!id) socket.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids }))
      report('live')
      stable = setTimeout(() => (attempt = 0), 30000)
    }
    socket.onmessage = (event) => {
      if (closed) return
      let msg
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }
      if (msg.type === 'batchUpdate')
        samples(msg.updates, (key, p) => {
          if (id && key !== id) return
          if (id) receive(p)
          batch(site, key, p)
        })
    }
    socket.onclose = (event) => {
      clearTimeout(stable)
      if (closed) return
      // A policy rejection needs explicit intervention. Transient disconnects can recover
      // even when the browser never emits an online event (e.g. a Worker outage).
      if (event.code === 1008) return report('failed')
      report(attempt >= 6 ? 'failed' : 'retry')
      retry = setTimeout(open, [1000, 2000, 4000, 8000, 16000, 30000][attempt] ?? 60000)
      attempt++
    }
  }
  open()
  window.addEventListener('online', reconnect)
  return () => {
    closed = true
    window.removeEventListener('online', reconnect)
    clearTimeout(stable)
    clearTimeout(retry)
    socket?.close()
  }
}
export function useFeed(site, load, id = null, receive = null) {
  let stop = [],
    generation = 0
  function close() {
    generation++
    flushSite(site)
    for (const off of stop) off()
    stop = []
    if (site.config) site.status = 'paused'
  }
  async function start(refresh = false) {
    close()
    const current = generation
    if (document.hidden || !site.config) return
    site.error = ''
    site.status = 'connecting'
    try {
      const controller = new AbortController()
      stop.push(() => controller.abort())
      const ids = await load(refresh, () => current === generation, controller.signal)
      if (current !== generation) return
      if (!id) stop.push(trackStatus(site))
      if (site.paused) {
        site.status = 'paused'
        return
      }
      if (!ids.length) {
        site.status = 'empty'
        return
      }
      const states = Array(Math.ceil(ids.length / 500)).fill('connecting')
      for (let i = 0; i < states.length; i++) {
        stop.push(
          channel(site, id, ids.slice(i * 500, (i + 1) * 500), receive, (state) => {
            states[i] = state
            site.status = states.includes('live') && states.includes('failed')
              ? 'partial'
              : ['failed', 'retry', 'connecting', 'live'].find((v) => states.includes(v))
          }),
        )
      }
      const minutes = Number(site.config.frontend_ws_timeout_minutes)
      if (minutes > 0) {
        const timer = setTimeout(() => {
          site.paused = true
          close()
        }, minutes * 60000)
        stop.push(() => clearTimeout(timer))
      }
    } catch (e) {
      if (current !== generation) return
      close()
      site.status = 'failed'
      site.error = e.message || t('数据加载失败', 'Data unavailable')
    }
  }
  function visibility() {
    if (document.hidden) close()
    else if (!site.paused) start(true)
  }
  function retryLoad() {
    if (site.error && site.config && !document.hidden && !site.paused) start(true)
  }
  onMounted(() => {
    site.resume = () => {
      site.paused = false
      start(true)
    }
    window.addEventListener('online', retryLoad)
    document.addEventListener('visibilitychange', visibility)
    // A failed site may become available after a retry while other sites stay connected.
    watch(() => site.config, (config) => {
      if (config) start()
    }, { immediate: true })
  })
  onUnmounted(() => {
    window.removeEventListener('online', retryLoad)
    document.removeEventListener('visibilitychange', visibility)
    close()
    site.resume = null
  })
}
