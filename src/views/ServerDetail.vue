<script setup>
import { computed, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { t, nezha, localeInfo, sites, primary, ranges, jwt, admin } from '../utils/config'
import { server, history } from '../utils/api'
import { useFeed, samples } from '../composables/live'
import { mb, gpu, bytes, nodes, probe, present, valid, online } from '../utils/metrics'
import ServerCard from '../components/ServerCard.vue'
import Plot from '../components/Plot.vue'
const route = useRoute(),
  id = route.params.id
const site = sites[Number(route.query.site)] || primary
const index = Math.max(0, site.list?.servers.findIndex((s) => s.id === id) ?? 0)
const current = ref(),
  cursor = ref(null),
  rows = shallowRef([]),
  hours = ref(0.167),
  err = ref(''),
  busy = ref(false)
const lines = computed(() => nodes(site.config))
let serial = 0
function normalize(row) {
  const out = { ...row }
  if (row.disk && Object.values(row.disk).some((v) => v > 0))
    for (const [k, v] of Object.entries(row.disk)) out['io_' + k] = v
  for (const g of gpu(row)) out['gpu_' + g.id] = g.info
  return out
}
function append(data) {
  const byTime = new Map(rows.value.map((r) => [r.timestamp, r]))
  for (const sample of data) {
    const time = Number(sample.timestamp || sample.last_updated)
    if (!time) continue
    byTime.set(time, { ...byTime.get(time), ...normalize(sample), timestamp: time })
  }
  const sorted = [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp)
  const cutoff = (sorted.at(-1)?.timestamp || Date.now()) - hours.value * 3600000
  rows.value = sorted.filter((r) => r.timestamp >= cutoff)
  if (rows.value.length > 900) rows.value = rows.value.filter((_, i) => i >= 600 || i % 2 === 0)
}
async function change(v) {
  const next = Number(v)
  if (next === hours.value && !err.value) return
  if (next > 24 && !jwt()) {
    location.assign(admin)
    return
  }
  const ticket = ++serial
  cursor.value = null
  hours.value = next
  busy.value = true
  err.value = ''
  rows.value = []
  try {
    const data = await history(site, id, next)
    if (ticket === serial) append(data)
  } catch (e) {
    if (ticket === serial) err.value = e.message
  } finally {
    if (ticket === serial) busy.value = false
  }
}
useFeed(
  site,
  async (refresh, active) => {
    const ticket = ++serial
    busy.value = true
    err.value = ''
    const [s, result] = await Promise.all([
      server(site, id),
      history(site, id, hours.value).catch((e) => ({ error: e.message })),
    ])
    if (!active()) return []
    current.value = s
    if (ticket === serial) {
      cursor.value = null
      busy.value = false
      rows.value = []
      if (result.error) err.value = result.error
      else append(result)
      const replay = []
      samples(s.latestReportUpdates, (_, patch) => replay.push(patch))
      if (replay.length && online(s)) append(replay)
    }
    return [id]
  },
  id,
  (patch) => {
    if (patch.last_updated >= Number(current.value.last_updated || 0)) Object.assign(current.value, patch)
    append([patch])
  },
)
const specGroups = computed(() => {
  const s = current.value,
    flags = { ...site.list?.sysConfig, ...s.sysConfig }
  const pair = (k) => (valid(s[k + '_total']) ? mb(s[k + '_used']) + ' / ' + mb(s[k + '_total']) : null)
  const keep = (rows) => rows.filter((r) => r.val || r.val === 0)
  const hardware = keep([
    { key: t('处理器', 'Processor'), val: s.cpu_info, wide: true },
    { key: t('核心', 'Cores'), val: s.cpu_cores },
    { key: t('架构', 'Architecture'), val: s.arch },
    { key: t('内核', 'Kernel'), val: s.kernel_version },
    { key: t('内存', 'RAM'), val: pair('ram') },
    { key: 'Swap', val: pair('swap') },
    { key: t('磁盘', 'Disk'), val: pair('disk') },
    { key: t('负载', 'Load'), val: s.load_avg },
    { key: t('进程', 'Processes'), val: s.processes },
    { key: 'TCP / UDP', val: [s.tcp_conn ?? '—', s.udp_conn ?? '—'].join(' / ') },
    ...gpu(s).map((g) => ({ key: g.name, val: valid(g.info) ? g.info + '%' : '—' })),
  ])
  const network = keep([
    {
      key: t('网络', 'Network'),
      val: [s.ip_v4 === '1' ? 'IPv4' : '', s.ip_v6 === '1' ? 'IPv6' : ''].filter(Boolean).join(' / '),
    },
    { key: t('累计上传', 'Uploaded'), val: bytes(s.net_tx) },
    { key: t('累计下载', 'Downloaded'), val: bytes(s.net_rx) },
    {
      key: t('本月上行 / 下行', 'Monthly up / down'),
      val: !nezha && flags.show_tf && [bytes(s.net_tx_monthly), bytes(s.net_rx_monthly)].join(' / '),
    },
  ])
  const probes = lines.value
    .map((n) => {
      const key = 'ping_' + n.id
      const pingRaw = nezha ? rows.value.findLast((r) => r[key] !== undefined)?.[key] : s[key]
      const lossRaw = s['loss_' + n.id]
      const ping = probe(pingRaw, 'ping')
      const loss = probe(lossRaw, 'loss')
      if (!ping && !loss) return null
      return {
        id: n.id,
        name: n.name,
        ping,
        loss,
        pingTone: pingRaw === null ? 'down' : '',
        lossTone: lossRaw === null || Number(lossRaw) > 0 ? 'down' : valid(lossRaw) ? 'up' : '',
      }
    })
    .filter(Boolean)
  const meta = keep([
    { key: t('标签', 'Tags'), val: s.tags },
    { key: t('探针版本', 'Agent'), val: s.agent_version },
    {
      key: t('最近上报', 'Last update'),
      val: s.last_updated && new Date(+s.last_updated).toLocaleString(localeInfo.value.dateLocale),
    },
  ])
  return { hardware, network, probes, meta }
})
const charts = computed(() => {
  const net = (k) => lines.value.map((n) => [k + '_' + n.id, n.name])
  const gpus = new Map(
    [current.value, ...rows.value].flatMap((s) => gpu(s).map((g) => ['gpu_' + g.id, g.name])),
  )
  return [
    ['CPU', '%', [['cpu', t('占用', 'Usage')]]],
    [
      t('内存', 'Memory'),
      ' MB',
      [
        ['ram_used', t('内存', 'RAM')],
        ['swap_used', 'Swap'],
      ],
    ],
    [
      t('网络速率', 'Network'),
      'B/s',
      [
        ['net_out_speed', t('上传', 'Upload')],
        ['net_in_speed', t('下载', 'Download')],
      ],
    ],
    [t('磁盘占用', 'Disk usage'), ' MB', [['disk_used', t('已用', 'Used')]]],
    [t('网络延迟', 'Latency'), ' ms', net('ping')],
    [t('丢包率', 'Packet loss'), '%', net('loss')],
    [
      t('磁盘读写', 'Disk I/O'),
      'B/s',
      [
        ['io_read_bps', t('读取', 'Read')],
        ['io_write_bps', t('写入', 'Write')],
      ],
    ],
    [
      'IOPS',
      '',
      [
        ['io_read_iops', t('读取', 'Read')],
        ['io_write_iops', t('写入', 'Write')],
      ],
    ],
    [t('磁盘延时', 'I/O wait'), ' ms', [['io_await_ms', 'await']]],
    ['GPU', '%', [...gpus]],
    [
      t('连接数', 'Connections'),
      '',
      [
        ['tcp_conn', 'TCP'],
        ['udp_conn', 'UDP'],
      ],
    ],
  ]
    .map(([name, unit, fields]) => ({
      name,
      unit,
      lines: fields
        .filter(([k]) => rows.value.some((r) => present(r[k])))
        .map(([id, name]) => ({ id, name })),
    }))
    .filter((c) => c.lines.length)
    .map((c) => ({ ...c, rows: rows.value.filter((row) => c.lines.some((l) => row[l.id] !== undefined)) }))
})
</script>
<template>
  <main class="wrap detail">
    <Ui icon="back" :label="t('返回列表', 'All servers')" @press="$router.push('/')" />
    <div v-if="!current && !site.error" class="details" aria-busy="true">
      <article class="server skeleton-card">
        <div class="identity">
          <Ui kind="skeleton" variant="avatar" />
          <div class="who skel-lines">
            <Ui kind="skeleton" variant="text" width="55%" :height="22" />
            <Ui kind="skeleton" variant="text" width="80%" :height="14" />
          </div>
        </div>
        <Ui kind="skeleton" variant="paragraph" :rows="3" />
        <Ui kind="skeleton" variant="rect" :height="68" />
      </article>
      <div class="panel specs">
        <Ui kind="skeleton" variant="text" width="28%" :height="18" />
        <Ui kind="skeleton" variant="rect" :height="48" />
        <Ui kind="skeleton" variant="paragraph" :rows="4" />
        <Ui kind="skeleton" variant="paragraph" :rows="3" />
      </div>
    </div>
    <template v-if="current">
      <div class="details">
        <ServerCard :s="current" :site="site" :index="index" detail />
        <div class="panel specs">
          <section v-if="specGroups.hardware.length" class="spec-group">
            <h3><Art name="Cpu" :size="18" />{{ t('硬件与系统', 'System & Hardware') }}</h3>
            <dl class="spec-grid">
              <div v-for="item in specGroups.hardware" :key="item.key" :class="{ wide: item.wide }">
                <dt>{{ item.key }}</dt>
                <dd>{{ item.val }}</dd>
              </div>
            </dl>
          </section>
          <section v-if="specGroups.network.length" class="spec-group">
            <h3><Art name="Globe" :size="18" />{{ t('网络与流量', 'Network & Traffic') }}</h3>
            <dl class="spec-grid spec-net">
              <div v-for="item in specGroups.network" :key="item.key">
                <dt>{{ item.key }}</dt>
                <dd>{{ item.val }}</dd>
              </div>
            </dl>
          </section>
          <section v-if="specGroups.probes.length" class="spec-group">
            <h3><Art name="Wifi" :size="18" />{{ t('线路监测', 'Line Quality') }}</h3>
            <div class="probe-grid">
              <div v-for="(item, idx) in specGroups.probes" :key="item.id" class="probe-card">
                <div class="probe-head">
                  <i class="probe-dot" :style="{ background: 'var(--line' + (idx % 8) + ')' }"></i>
                  <span>{{ item.name }}</span>
                </div>
                <div class="probe-vals">
                  <span v-if="item.ping">
                    <small>{{ t('延迟', 'RTT') }}</small>
                    <strong :class="item.pingTone">{{ item.ping }}</strong>
                  </span>
                  <span v-if="item.loss">
                    <small>{{ t('丢包', 'Loss') }}</small>
                    <strong :class="item.lossTone">{{ item.loss }}</strong>
                  </span>
                </div>
              </div>
            </div>
          </section>
          <dl v-if="specGroups.meta.length" class="spec-foot">
            <div v-for="item in specGroups.meta" :key="item.key">
              <dt>{{ item.key }}</dt>
              <dd>{{ item.val }}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div class="toolbar">
        <h1><Art name="Activity" :size="30" />{{ t('历史趋势', 'History') }}</h1>
        <Ui
          kind="select"
          :value="String(hours)"
          :options="ranges()"
          :label="t('时间范围', 'Range')"
          @change="change"
        />
      </div>
      <div v-if="err" class="notice" role="alert">
        {{ err }}<Ui :label="t('重试', 'Retry')" @press="change(hours)" />
      </div>
      <section class="charts" v-if="busy" aria-busy="true">
        <article class="panel skeleton-chart" v-for="n in 4" :key="n">
          <Ui kind="skeleton" variant="text" width="32%" :height="20" />
          <Ui kind="skeleton" variant="rect" :height="148" />
        </article>
      </section>
      <div class="empty" v-else-if="!charts.length && !err">
        {{ t('暂无历史数据', 'No history yet') }}
      </div>
      <section class="charts" v-else>
        <article class="panel" v-for="c in charts" :key="c.name">
          <h2>{{ c.name }}</h2>
          <Plot
            v-model:cursor="cursor"
            :start="rows[0].timestamp"
            :end="rows.at(-1).timestamp"
            :rows="c.rows"
            :unit="c.unit"
            :lines="c.lines"
          />
        </article>
      </section>
    </template>
  </main>
</template>
