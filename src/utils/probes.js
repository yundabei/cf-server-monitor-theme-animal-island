const present = (x) => x !== false && x !== undefined
export const validProbe = (x) =>
  (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(+x) && +x >= 0
const PROBE_IDS = ['ct', 'cu', 'cm', 'bd']
const gridKey = Symbol('probe grid')
const totalsKey = Symbol('probe totals')
const MAX_CURRENT_ROWS = 120

export const PROBE_BAR_LIMIT = 20
export const PROBE_BUCKET_MS = 5 * 60_000
const MIN_HISTORICAL_GAP_MS = 60_000

// Initial windows may use Unix seconds. Live samples and the chart cursor use milliseconds.
export function probeTime(row) {
  const ts = Number(row?.ts ?? row?.timestamp)
  return ts < 1e10 ? ts * 1000 : ts
}

export function probeBucket(ts, bucketMs = PROBE_BUCKET_MS) {
  return Math.floor(ts / bucketMs) * bucketMs
}

// Adopt the backend's coarser cadence (e.g. 6 min on CF-Server-Monitor) to avoid aliasing gaps.
export function detectProbeStep(sortedTimes, minStepMs = PROBE_BUCKET_MS) {
  const gaps = []
  for (let i = 1; i < sortedTimes.length; i++) {
    const diff = sortedTimes[i] - sortedTimes[i - 1]
    if (diff >= MIN_HISTORICAL_GAP_MS) gaps.push(diff)
  }
  if (gaps.length < 2) return { stepMs: minStepMs, anchored: false }
  // Missing reports may leave gaps of two or more periods.
  const minutes = gaps.map((gap) => Math.round(gap / 60_000)).sort((a, b) => a - b)
  const median = minutes[Math.floor((minutes.length - 1) / 2)]
  const base = minutes.find((m) => m * 60_000 >= minStepMs && median % m === 0) ?? median
  return { stepMs: Math.max(minStepMs, base * 60_000), anchored: true }
}

function historyRows(server, type) {
  return Array.isArray(server?.[type]) ? server[type] : []
}

// Infer once from the more complete REST series. Live traffic must not redefine the grid.
function probeGrid(server, bucketMs) {
  if (server?.[gridKey]?.minimum === bucketMs) return server[gridKey]
  const times = ['ping', 'loss'].map((type) =>
    [...new Set(historyRows(server, type).map(probeTime).filter((t) => t > 0 && Number.isFinite(t)))],
  )
  const source = (times[0].length >= times[1].length ? times[0] : times[1]).sort((a, b) => a - b)
  const { stepMs, anchored } = detectProbeStep(source, bucketMs)
  const anchor = anchored ? source[0] : 0
  const grid = { stepMs, anchor, historyEnd: anchored ? source.at(-1) : 0, minimum: bucketMs }
  // A live report following an early final sample must never move back a slot.
  grid.historyEnd = Math.max(grid.historyEnd, bucketStart(grid.historyEnd, grid))
  return grid
}

function bucketStart(ts, { stepMs, anchor, historyEnd }) {
  const start = anchor + probeBucket(ts - anchor, stepMs)
  // Only historical samples can be slightly early due to backend rounding.
  return ts <= historyEnd && start + stepMs - ts <= stepMs * 0.15 ? start + stepMs : start
}

export function probeStatus(value, type) {
  if (value === null) return 'outage'
  if (!validProbe(value)) return 'unknown'
  const n = Number(value)
  if (type === 'loss') return n >= 10 ? 'outage' : n > 0 ? 'degraded' : 'operational'
  return n >= 250 ? 'outage' : n >= 120 ? 'degraded' : 'operational'
}

// Keep exact sums, timeout counts and the last reading when folding old rows.
// In particular a mean of means would give too much weight to late reports.
function aggregate(rows, id) {
  let sum = 0,
    count = 0,
    timeouts = 0,
    lastTs = -Infinity,
    last
  for (const row of rows) {
    if (row[id] === undefined) continue
    const prev = row[totalsKey]?.[id]
    const ts = prev?.lastTs ?? probeTime(row)
    if (ts >= lastTs) {
      lastTs = ts
      last = prev ? prev.last : row[id]
    }
    if (prev) {
      sum += prev.sum
      count += prev.count
      timeouts += prev.timeouts
    } else if (row[id] === null) timeouts++
    else if (validProbe(row[id])) {
      sum += Number(row[id])
      count++
    }
  }
  return { sum, count, timeouts, last, lastTs }
}

function average({ sum, count, timeouts }) {
  if (count) return +(sum / count).toFixed(2)
  return timeouts ? null : undefined
}

function compactBucket(rows, ts) {
  const out = { ts, [totalsKey]: {} }
  for (const id of PROBE_IDS) {
    const total = aggregate(rows, id)
    if (total.last === undefined) continue
    out[totalsKey][id] = total
    const value = average(total)
    out[id] = value === undefined ? false : value
  }
  return out
}

function windowStart(server, grid, limit) {
  let end = -Infinity
  for (const type of ['ping', 'loss']) {
    for (const row of historyRows(server, type)) {
      const ts = probeTime(row)
      if (Number.isFinite(ts) && ts > 0) end = Math.max(end, ts)
    }
  }
  return bucketStart(end, grid) - (limit - 1) * grid.stepMs
}

// Explicit false disables a line. Only an absent field may fall back to history.
function latestReading(server, type, id, grid, start) {
  let value = server?.[type + '_' + id]
  if (value === undefined) {
    let best = -Infinity
    for (const row of historyRows(server, type)) {
      if (row?.[id] === undefined) continue
      const total = row[totalsKey]?.[id]
      const ts = total?.lastTs ?? probeTime(row)
      if (Number.isFinite(ts) && ts > 0) {
        if (ts < best || bucketStart(ts, grid) < start) continue
        best = ts
      } else if (Number.isFinite(start) || row.ts != null || row.timestamp != null) continue
      value = total ? total.last : row[id]
    }
  }
  return value === null ? null : validProbe(value) ? Number(value) : undefined
}

export function averageLatency(server) {
  const grid = probeGrid(server, PROBE_BUCKET_MS)
  const start = windowStart(server, grid, PROBE_BAR_LIMIT)
  const values = PROBE_IDS.map((id) => latestReading(server, 'ping', id, grid, start)).filter(validProbe)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

export function probeTimeline(server, probeNodes, limit = PROBE_BAR_LIMIT, bucketMs = PROBE_BUCKET_MS) {
  const grid = probeGrid(server, bucketMs)
  const { stepMs } = grid
  const start = windowStart(server, grid, limit)
  const empty = { hasPing: false, hasLoss: false, bucketMs: stepMs, lines: [] }
  if (!Number.isFinite(start)) return empty

  const slots = Array.from({ length: limit }, (_, i) => start + i * stepMs)
  const buckets = { ping: new Map(), loss: new Map() }
  for (const type of ['ping', 'loss']) {
    for (const row of historyRows(server, type)) {
      const ts = probeTime(row)
      if (!Number.isFinite(ts) || ts <= 0) continue
      const slot = bucketStart(ts, grid)
      if (slot < start) continue
      if (!buckets[type].has(slot)) buckets[type].set(slot, [])
      buckets[type].get(slot).push(row)
    }
  }

  const hasLine = (type, id) => slots.some((ts) => buckets[type].get(ts)?.some((row) => present(row[id])))
  const hasPing = probeNodes.some(({ id }) => hasLine('ping', id))
  const hasLoss = probeNodes.some(({ id }) => hasLine('loss', id))
  if (!hasPing && !hasLoss) return empty

  const activeNodes = probeNodes.filter(({ id }) => hasLine('ping', id) || hasLine('loss', id))
  const lines = activeNodes.map(({ id, name }) => {
    const build = (type) => {
      const samples = slots.map((ts) => {
        const total = aggregate(buckets[type].get(ts) || [], id)
        const value = average(total)
        let status = probeStatus(value, type)
        if (total.timeouts && status === 'operational') status = 'degraded'
        return { ts, endTs: ts + stepMs, value, status }
      })
      const latest = latestReading(server, type, id, grid, start)
      return { latest, status: probeStatus(latest, type), samples }
    }
    const ping = hasPing ? build('ping') : null
    const loss = hasLoss ? build('loss') : null
    if (ping && loss) {
      for (let i = 0; i < limit; i++) {
        ping.samples[i].paired = loss.samples[i].value
        loss.samples[i].paired = ping.samples[i].value
      }
    }
    return { id, name, ping, loss }
  })
  return { hasPing, hasLoss, bucketMs: stepMs, lines }
}

export function preserveProbes(target, source) {
  for (const type of ['ping', 'loss']) {
    if (source[type]?.length) target[type] = source[type]
  }
  if (source[gridKey]) target[gridKey] = source[gridKey]
}

export function appendProbes(server, samples, bucketMs = PROBE_BUCKET_MS, limit = PROBE_BAR_LIMIT) {
  for (const type of ['ping', 'loss']) {
    const incoming = new Map()
    for (const sample of samples) {
      const ts = sample.last_updated
      if (!Number.isFinite(ts) || ts <= 0) continue
      for (const id of PROBE_IDS) {
        const value = sample[type + '_' + id]
        if (value === undefined) continue
        if (!incoming.has(ts)) incoming.set(ts, { ts })
        incoming.get(ts)[id] = value
      }
    }
    if (!incoming.size) continue
    const grid = probeGrid(server, bucketMs)
    server[gridKey] = grid
    const byTime = new Map()
    const groups = new Map()
    function add(row) {
      const slot = bucketStart(probeTime(row), grid)
      if (!groups.has(slot)) groups.set(slot, [])
      groups.get(slot).push(row)
    }
    for (const row of historyRows(server, type)) {
      const ts = probeTime(row)
      if (!Number.isFinite(ts) || ts <= 0) continue
      if (row[totalsKey]) add(row)
      else byTime.set(ts, { ...byTime.get(ts), ...row, ts })
    }
    for (const [ts, row] of incoming) byTime.set(ts, { ...byTime.get(ts), ...row })
    for (const row of [...byTime.values()].sort((a, b) => a.ts - b.ts)) add(row)

    const slots = [...groups.keys()].sort((a, b) => a - b)
    const end = slots.at(-1)
    const result = []
    for (const ts of slots) {
      if (ts < end - (limit - 1) * grid.stepMs) continue
      const rows = groups.get(ts)
      if (ts !== end) {
        result.push(rows.length === 1 ? rows[0] : compactBucket(rows, ts))
      } else if (rows.length > MAX_CURRENT_ROWS) {
        const cut = rows.length - MAX_CURRENT_ROWS + 1
        result.push(compactBucket(rows.slice(0, cut), ts), ...rows.slice(cut))
      } else result.push(...rows)
    }
    server[type] = result
  }
}
