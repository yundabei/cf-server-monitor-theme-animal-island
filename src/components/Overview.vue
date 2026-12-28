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
  const outSpeed = sum('globalSpeedOut')
  const inSpeed = sum('globalSpeedIn')
  const totalTx = sumTraffic('globalNetTx', 'net_tx')
  const totalRx = sumTraffic('globalNetRx', 'net_rx')
  return [
    ['Server', t('服务器', 'Servers'), sum('total'), ''],
    ['CloudSun', t('在线', 'Online'), sum('online'), ''],
    ['CloudOff', t('离线', 'Offline'), sum('offline'), ''],
    ['ArrowUp', t('总上传', 'Total Up'), bytes(totalTx), ''],
    ['ArrowDown', t('总下载', 'Total Down'), bytes(totalRx), ''],
    [
      'Exchange',
      t('当前吞吐', 'Throughput'),
      bytes(outSpeed + inSpeed, true),
      `↑ ${bytes(outSpeed, true)} · ↓ ${bytes(inSpeed, true)}`,
    ],
  ].map(([icon, label, n, hint]) => ({ icon, label, hint, n: lists.length ? String(n).split(' ') : ['—'] }))
})
</script>
<template>
  <section class="coast">
    <div class="summary">
      <Ui kind="title" :label="t('全岛概览', 'Island overview')" />
      <div class="summary-stats">
        <div v-for="item in stats" :key="item.icon" class="stat" :title="item.hint || undefined">
          <span><Art :name="item.icon" :size="22" />{{ item.label }}</span>
          <strong
            >{{ item.n[0] }} <small>{{ item.n[1] }}</small></strong
          >
        </div>
      </div>
    </div>
  </section>
</template>
