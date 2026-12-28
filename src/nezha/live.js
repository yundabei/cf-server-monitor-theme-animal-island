import { onMounted, onUnmounted } from 'vue'
import { t } from '../utils/config'
import { snapshot } from './model'

// Nezha streams full snapshots, without CF's initial replay.
export function samples() {}
export function useFeed(site, load, id = null, receive = null) {
  let socket,
    retry,
    watchdog,
    generation = 0,
    attempt = 0
  function stop() {
    generation++
    clearTimeout(retry)
    clearTimeout(watchdog)
    socket?.close()
    site.status = 'paused'
    site.detailId = null
  }
  function start() {
    stop()
    if (document.hidden) return
    const ticket = generation
    const active = () => generation === ticket
    site.detailId = id
    site.error = ''
    site.status = 'connecting'
    const url = new URL('/api/v1/ws/server', location.origin)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    socket = new WebSocket(url)
    let first = true,
      ready = false
    const arm = () => {
      clearTimeout(watchdog)
      watchdog = setTimeout(() => socket.close(), 15000)
    }
    arm()
    socket.onmessage = async (event) => {
      if (!active()) return
      try {
        const frame = JSON.parse(event.data)
        if (frame.servers === null) frame.servers = []
        if (!Array.isArray(frame.servers)) return
        arm()
        attempt = 0
        site.panelTime = frame.now || Date.now()
        site.list = snapshot(frame, site.config.groups)
        const current = id && site.list.servers.find((s) => s.id === id)
        if (id && !current) throw Error(t('服务器不可用', 'Server unavailable'))
        site.status = frame.servers.length ? 'live' : 'empty'
        if (first) {
          first = false
          await load(true, active)
          ready = true
        } else if (ready && current && current.live) receive(current)
      } catch (e) {
        if (!active()) return
        stop()
        site.status = 'failed'
        site.error = e.message
      }
    }
    socket.onclose = () => {
      if (!active()) return
      clearTimeout(watchdog)
      if (attempt >= 6) {
        site.status = 'failed'
        return
      }
      site.status = 'retry'
      retry = setTimeout(start, Math.min(30000, 1000 * 2 ** attempt++))
    }
  }
  onMounted(() => {
    site.resume = () => {
      attempt = 0
      start()
    }
    document.addEventListener('visibilitychange', start)
    start()
  })
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', start)
    stop()
    site.resume = null
  })
}
