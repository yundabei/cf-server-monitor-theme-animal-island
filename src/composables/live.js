import { onMounted, onUnmounted } from 'vue'
import { jwt, t } from '../utils/config'
import { online } from '../utils/metrics'

const metric =
  /^(cpu|cpu_cores|cpu_info|arch|os|boot_time|kernel_version|gpu_info|agent_version|load_avg|processes|tcp_conn|udp_conn|disk|(ram|swap|disk)_(total|used)|net_(in_speed|out_speed|rx|tx|tx_monthly|rx_monthly)|(ping|loss)_(ct|cu|cm|bd|node_[1-4]))$/
export function samples(updates, fn) {
  for (const u of updates || [])
    for (const s of u.samples || []) {
      const patch = {}
      for (const [k, v] of Object.entries(s.data || s.payload || s.metrics || {})) {
        if (metric.test(k) && v !== undefined) patch[k] = v
      }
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
  const prev = group.get(id) || {}
  if (prev.last_updated > patch.last_updated) return
  group.set(id, Object.assign(prev, patch))
  flush ||= setTimeout(() => {
    for (const [source, group] of pending) {
      const { servers, stats } = source.list
      for (const s of servers) {
        const p = group.get(s.id)
        if (!p || p.last_updated < s.last_updated) continue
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
    }
    pending.clear()
    flush = null
  }, 1000)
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
      if (up) next = Math.min(next, Number(s.last_updated) + 300000)
    }
    timer = setTimeout(check, Math.max(1000, Math.min(next - Date.now() + 5, 30000)))
  }
  check()
  return () => clearTimeout(timer)
}
function channel(site, id, ids, receive, report) {
  let socket,
    retry,
    stable,
    closed = false,
    attempt = 0
  function open() {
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
      if (attempt >= 6 || event.code === 1008) return report('failed')
      report('retry')
      retry = setTimeout(open, Math.min(30000, 1000 * 2 ** attempt++))
    }
  }
  open()
  return () => {
    closed = true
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
    pending.delete(site)
    for (const off of stop) off()
    stop = []
    site.status = 'paused'
  }
  async function start(refresh = false) {
    close()
    const current = generation
    if (document.hidden || !site.config) return
    site.error = ''
    site.status = 'connecting'
    try {
      const ids = await load(refresh, () => current === generation)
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
            site.status = ['failed', 'retry', 'connecting', 'live'].find((v) => states.includes(v))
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
  onMounted(() => {
    site.resume = () => {
      site.paused = false
      start(true)
    }
    document.addEventListener('visibilitychange', visibility)
    start()
  })
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', visibility)
    close()
    site.resume = null
  })
}
