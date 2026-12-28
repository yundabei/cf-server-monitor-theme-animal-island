<script setup>
import { computed } from 'vue'
import { t, sites } from '../utils/config'
import { bytes, valid } from '../utils/metrics'
const stats = computed(() => {
  const lists = sites.map((s) => s.list).filter((l) => l?.stats)
  const sum = (k) => lists.reduce((v, l) => v + Number(l.stats[k] || 0), 0)
  const sumTraffic = (statKey, serverKey) =>
    lists.reduce(
      (v, l) =>
        v +
        (valid(l.stats[statKey])
          ? Number(l.stats[statKey])
          : (l.servers || []).reduce((acc, s) => acc + (valid(s[serverKey]) ? Number(s[serverKey]) : 0), 0)),
      0,
    )
  const onlineCount = sum('online')
  const totalCount = sum('total')
  const offlineCount = sum('offline')
  const outSpeed = sum('globalSpeedOut')
  const inSpeed = sum('globalSpeedIn')
  const totalTx = sumTraffic('globalNetTx', 'net_tx')
  const totalRx = sumTraffic('globalNetRx', 'net_rx')
  const ready = lists.length > 0
  return [
    {
      icon: 'CloudSun',
      label: t('在线', 'Online'),
      ready,
      ratio: ready ? [String(onlineCount), '/' + totalCount] : null,
      n: ['—'],
      hint: ready ? `${t('在线', 'Online')} ${onlineCount} · ${t('离线', 'Offline')} ${offlineCount}` : '',
    },
    {
      icon: 'Upload',
      label: t('总上传', 'Total Up'),
      ready,
      n: ready ? String(bytes(totalTx)).split(' ') : ['—'],
      hint: '',
    },
    {
      icon: 'Download',
      label: t('总下载', 'Total Down'),
      ready,
      n: ready ? String(bytes(totalRx)).split(' ') : ['—'],
      hint: '',
    },
    {
      icon: 'Sort',
      label: t('当前吞吐', 'Throughput'),
      ready,
      n: ready ? String(bytes(outSpeed + inSpeed, true)).split(' ') : ['—'],
      hint: ready ? `↑ ${bytes(outSpeed, true)} · ↓ ${bytes(inSpeed, true)}` : '',
    },
  ]
})
</script>
<template>
  <section class="coast">
    <div class="summary">
      <Ui kind="title" :label="t('全岛概览', 'Island overview')" />
      <div class="summary-stats">
        <div v-for="(item, idx) in stats" :key="item.icon" class="stat">
          <Tip :text="item.hint" :placement="idx === stats.length - 1 ? 'bottom-end' : 'bottom'" block>
            <div class="stat-inner">
              <span><Art :name="item.icon" :size="22" />{{ item.label }}</span>
              <div v-if="!item.ready" class="stat-skel">
                <Ui kind="skeleton" variant="text" width="76px" :height="26" />
              </div>
              <strong v-else-if="item.ratio" class="ratio"
                ><span class="up">{{ item.ratio[0] }}</span
                ><span class="total">{{ item.ratio[1] }}</span></strong
              >
              <strong v-else
                >{{ item.n[0] }} <small>{{ item.n[1] }}</small></strong
              >
            </div>
          </Tip>
        </div>
      </div>
    </div>
  </section>
</template>
