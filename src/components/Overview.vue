<script setup>
import { computed } from 'vue'
import { t, sites } from '../utils/config'
import { bytes } from '../utils/metrics'
const stats = computed(() => {
  const all = sites.map((s) => s.list?.stats).filter(Boolean)
  const sum = (k) => all.reduce((v, s) => v + Number(s[k] || 0), 0)
  const outSpeed = sum('globalSpeedOut')
  const inSpeed = sum('globalSpeedIn')
  return [
    ['Server', t('服务器', 'Servers'), sum('total')],
    ['CloudSun', t('在线', 'Online'), sum('online')],
    ['CloudOff', t('离线', 'Offline'), sum('offline')],
    ['ArrowUp', t('总上传', 'Upload'), bytes(outSpeed, true)],
    ['ArrowDown', t('总下载', 'Download'), bytes(inSpeed, true)],
    ['Exchange', t('当前吞吐', 'Throughput'), bytes(outSpeed + inSpeed, true)],
  ].map(([icon, label, n]) => ({ icon, label, n: all.length ? String(n).split(' ') : ['—'] }))
})
</script>
<template>
  <section class="coast">
    <div class="summary">
      <Ui kind="title" :label="t('全岛概览', 'Island overview')" />
      <div class="summary-stats">
        <div v-for="item in stats" :key="item.icon" class="stat">
          <span><Art :name="item.icon" :size="22" />{{ item.label }}</span>
          <strong
            >{{ item.n[0] }} <small>{{ item.n[1] }}</small></strong
          >
        </div>
      </div>
    </div>
  </section>
</template>
