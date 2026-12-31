<script>
// Build the shared list once, keeping friend10 after friend9.
const files = import.meta.glob('../assets/friend*.webp', { eager: true, import: 'default' })
const portraits = Object.keys(files)
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  .map((path) => files[path])
</script>

<script setup>
import { computed, ref, watchEffect } from 'vue'
import { t, sites } from '../utils/config'
import { probeTimeline } from '../utils/probes'
import { bytes, mb, pct, num, valid, uptime, osIcon, online, ONLINE_MS, nodes, level } from '../utils/metrics'
import { useNearScreen } from '../composables/nearScreen'
import { portraitIndex, shortOsName } from '../utils/servers'
import ProbeBars from './ProbeBars.vue'
import Billing from './Billing.vue'
const p = defineProps({ s: Object, site: Object, compact: Boolean, detail: Boolean })
const card = ref()
const near = useNearScreen(card, p.detail)
const portrait = computed(() => portraits[portraitIndex(p.s.id, portraits.length)])
const os = computed(() => (typeof p.s.os === 'string' ? p.s.os.trim() : ''))
const osName = computed(() => (p.detail ? os.value : shortOsName(os.value)))
const detailStatus = ref(false)
watchEffect((cleanup) => {
  if (!p.detail) return
  detailStatus.value = online(p.s)
  if (detailStatus.value) {
    const timer = setTimeout(
      () => {
        detailStatus.value = online(p.s)
      },
      Number(p.s.last_updated) + ONLINE_MS + 1 - Date.now(),
    )
    cleanup(() => clearTimeout(timer))
  }
})
const up = computed(() => (p.detail ? detailStatus.value : (p.s.live ?? online(p.s))))
const flags = computed(() => ({ ...p.site.list?.sysConfig, ...p.s.sysConfig }))
const gauges = computed(() => [
  ['CPU', p.s.cpu, p.s.cpu_info],
  [t('内存', 'RAM'), pct(p.s.ram_used, p.s.ram_total), mb(p.s.ram_used) + ' / ' + mb(p.s.ram_total)],
  [t('磁盘', 'Disk'), pct(p.s.disk_used, p.s.disk_total), mb(p.s.disk_used) + ' / ' + mb(p.s.disk_total)],
])
const probeNodes = computed(() => nodes(p.site.config).slice(0, 4))
const probeData = computed(() => {
  if (p.compact || p.detail || flags.value.show_three_net_details !== true)
    return { hasPing: false, hasLoss: false, lines: [] }
  return probeTimeline(p.s, probeNodes.value)
})
const to = computed(() => ({
  path: '/server/' + encodeURIComponent(p.s.id),
  query: sites.length > 1 ? { site: p.site.index } : {},
}))
</script>
<template>
  <component
    ref="card"
    :is="detail ? 'article' : 'RouterLink'"
    :to="detail ? undefined : to"
    class="server"
    :class="{ offline: !up }"
  >
    <div class="identity">
      <img :src="portrait" class="portrait" alt="" />
      <div class="who">
        <Tip :text="s.name" block>
          <h2>{{ s.name || s.id }}</h2>
        </Tip>
        <div class="meta">
          <Tip v-if="/^[a-z]{2}$/i.test(s.region)" :text="s.region">
            <img
              class="flag"
              :alt="s.region"
              :src="site.base + '/flags/' + s.region.toLowerCase() + '.svg'"
            />
          </Tip>
          <span v-else-if="s.region" class="region" :title="s.region">{{ s.region }}</span>
          <span v-if="s.server_group" class="grp">{{ s.server_group }}</span>
          <Tip v-if="os" class="os-info" :text="detail ? '' : os" :touch="detail ? undefined : 'hold'">
            <img class="os" alt="" :src="site.base + '/os-icons/' + osIcon(os)" />
            <span class="os-name">{{ osName }}</span>
          </Tip>
        </div>
      </div>
      <span class="badge"><i class="dot"></i>{{ up ? t('在线', 'Online') : t('离线', 'Offline') }}</span>
    </div>
    <div class="gauges">
      <Tip v-for="[label, value, hint] in gauges" :key="label" :text="hint" block touch="hold">
        <div class="gauge" :class="level(value)">
          <span>{{ label }}</span>
          <div class="track">
            <div :style="{ width: (valid(value) ? Math.min(100, Math.max(0, value)) : 0) + '%' }"></div>
          </div>
          <b>{{ valid(value) ? num(value) + '%' : '—' }}</b>
        </div>
      </Tip>
    </div>
    <div class="rates">
      <Tip :text="t('上传', 'Upload')">
        <span><Art name="Upload" :size="18" />{{ bytes(s.net_out_speed, true) }}</span>
      </Tip>
      <Tip :text="t('下载', 'Download')">
        <span><Art name="Download" :size="18" />{{ bytes(s.net_in_speed, true) }}</span>
      </Tip>
      <Tip :text="t('运行时间', 'Uptime')" placement="top-end">
        <span><Art name="Clock" :size="17" />{{ uptime(s) }}</span>
      </Tip>
    </div>
    <ProbeBars v-if="probeData.lines.length" :data="probeData" :near="near" />
    <Billing v-if="!compact" :server="s" :flags="flags" :near="near" />
  </component>
</template>
