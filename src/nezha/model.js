const mib = (bytes) => (bytes == null ? undefined : bytes / 1048576)

function billing(note) {
  try {
    const { billingDataMod: bill = {}, planDataMod: plan = {} } = JSON.parse(note)
    const amount = String(bill.amount ?? '')
      .trim()
      .match(/^([^\d.\s]*)\s*(\d+(?:\.\d+)?)\s*([^\d.\s]*)$/)
    return {
      price: amount && !amount[1].includes('-') ? amount[2] : undefined,
      currency: amount?.[1] || amount?.[3],
      billing_cycle: String(bill.cycle || '').toLowerCase(),
      expire_date: bill.endDate,
      ip_v4: String(plan.IPv4),
      ip_v6: String(plan.IPv6),
      traffic_limit: plan.traffic,
    }
  } catch {
    return {}
  }
}

export function snapshot({ servers, now }, groups, clock = Date.now()) {
  const stats = { total: servers.length, online: 0, offline: 0, globalSpeedIn: 0, globalSpeedOut: 0 }
  const rows = servers.map(
    ({ id, name, host: h = {}, state: s = {}, country_code, public_note, last_active }) => {
      h ??= {}
      s ??= {}
      const last = Math.max(0, Date.parse(last_active) || 0)
      // Compare the panel's own timestamps even when the browser clock differs.
      const liveUntil = clock + 30000 - Math.max(0, (now || clock) - last)
      const live = liveUntil > clock
      if (live) {
        stats.online++
        stats.globalSpeedIn += s.net_in_speed || 0
        stats.globalSpeedOut += s.net_out_speed || 0
      } else stats.offline++
      const cpu = h.cpu?.join(', ')
      return {
        id: String(id),
        name,
        region: country_code,
        server_group: groups[id],
        live,
        liveUntil,
        last_updated: last,
        boot_time: h.boot_time * 1000,
        os: [h.platform, h.platform_version].filter(Boolean).join(' '),
        arch: h.arch,
        cpu_info: cpu,
        cpu_cores: cpu?.match(/(\d+) (?:Virtual |Physical )?Core/i)?.[1],
        agent_version: h.version,
        cpu: s.cpu ?? (last ? 0 : undefined),
        ram_total: mib(h.mem_total),
        ram_used: mib(s.mem_used ?? 0),
        disk_total: mib(h.disk_total),
        disk_used: mib(s.disk_used ?? 0),
        swap_total: mib(h.swap_total),
        swap_used: mib(s.swap_used ?? 0),
        net_tx: s.net_out_transfer ?? 0,
        net_rx: s.net_in_transfer ?? 0,
        net_in_speed: s.net_in_speed ?? 0,
        net_out_speed: s.net_out_speed ?? 0,
        tcp_conn: s.tcp_conn_count ?? 0,
        udp_conn: s.udp_conn_count ?? 0,
        processes: s.process_count,
        load_avg: [s.load_1, s.load_5, s.load_15].map((x) => x ?? 0).join(' / '),
        ...billing(public_note),
      }
    },
  )
  return { servers: rows, stats, sysConfig: { show_price: true, show_expire: true, show_tf: true } }
}

export const metrics = {
  cpu: 'cpu',
  memory: 'ram_used',
  swap: 'swap_used',
  disk: 'disk_used',
  net_in_speed: 'net_in_speed',
  net_out_speed: 'net_out_speed',
  tcp_conn: 'tcp_conn',
  udp_conn: 'udp_conn',
}
export function series(results, services, cutoff) {
  const rows = new Map()
  function put(ts, key, value) {
    if (!Number.isFinite(ts) || ts < cutoff || !Number.isFinite(value)) return
    if (!rows.has(ts)) rows.set(ts, { timestamp: ts })
    rows.get(ts)[key] = value
  }
  for (const [metric, points] of results) {
    const key = metrics[metric]
    for (const { ts, value } of points || [])
      if (value != null) put(ts, key, key.endsWith('_used') ? mib(value) : value)
  }
  const probes = []
  for (const line of (services || []).slice(0, 8)) {
    const id = 'monitor_' + line.monitor_id
    probes.push({ id, name: line.monitor_name })
    line.created_at?.forEach((ts, i) => put(ts, 'ping_' + id, line.avg_delay?.[i]))
  }
  return { rows: [...rows.values()].sort((a, b) => a.timestamp - b.timestamp), probes }
}
