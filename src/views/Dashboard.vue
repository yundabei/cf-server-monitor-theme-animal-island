<script setup>
import { computed, ref, toRefs, watch } from 'vue'
import { t, sites, primary, layout, jwt, filters } from '../utils/config'
import { list, saveLayout } from '../utils/api'
import { useFeed, syncList } from '../composables/live'
import { online, ONLINE_MS } from '../utils/metrics'
import { shortOsName, sortCards } from '../utils/servers'
import Overview from '../components/Overview.vue'
import ServerCard from '../components/ServerCard.vue'

const { needle, group, sort, descending } = toRefs(filters)
const sortOptions = computed(() => [
  { key: 'default', label: t('默认排序', 'Default') },
  { key: 'cpu', label: 'CPU' },
  { key: 'ram', label: t('内存', 'RAM') },
  { key: 'latency', label: t('平均延迟', 'Avg. RTT') },
  { key: 'expiry', label: t('到期时间', 'Expires') },
  { key: 'value', label: t('剩余价值', 'Remaining value') },
])
const sortTime = ref(Date.now())
watch(sort, (key, _, cleanup) => {
  if (key !== 'value') return
  sortTime.value = Date.now()
  const timer = setInterval(() => (sortTime.value = Date.now()), 60000)
  cleanup(() => clearInterval(timer))
}, { immediate: true })
function chooseSort(key) {
  sort.value = key
  descending.value = ['ram', 'cpu', 'value'].includes(key)
}
const saving = ref(false),
  feedback = ref('')
for (const site of sites)
  useFeed(site, async (refresh, active, signal) => {
    if (
      refresh ||
      !site.list ||
      Date.now() - site.listLeftAt >= ONLINE_MS ||
      site.list.servers.some((s) => s.live && !online(s))
    ) {
      const result = await list(site, signal)
      if (!active()) return []
      syncList(site, result)
    }
    return site.list.servers.map((s) => s.id)
  })
const cards = computed(() =>
  sites.flatMap((site) => (site.list?.servers || []).map((s) => ({ s, site }))),
)
const groups = computed(() => [
  { key: '*', label: t('全部分组', 'All groups') },
  ...[...new Set(cards.value.map(({ s }) => s.server_group).filter(Boolean))].map((label) => ({
    key: label,
    label,
  })),
])
watch(groups, (items) => {
  if (!items.some((g) => g.key === group.value)) group.value = '*'
})
const filtered = computed(() => {
  const query = needle.value.trim().toLowerCase()
  return cards.value.filter(({ s }) => {
    if (group.value !== '*' && s.server_group !== group.value) return false
    if (!query) return true
    return [s.name, s.os, shortOsName(s.os), s.region, s.server_group, s.tags]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
})
const shown = computed(() => sortCards(filtered.value, sort.value, descending.value, sortTime.value))
const loadingList = computed(
  () => !sites.some((s) => s.list) && !sites.some((s) => s.error || s.status === 'failed'),
)
const canSave = computed(
  () =>
    primary.config?.authorization &&
    !!jwt() &&
    (primary.config.theme_options?.island_layout || 'grid') !== layout.value,
)
function setLayout(value) {
  layout.value = value
  feedback.value = ''
}
function reset() {
  needle.value = ''
  group.value = '*'
}
async function save() {
  saving.value = true
  try {
    await saveLayout(primary, layout.value)
    feedback.value = t('默认布局已保存', 'Default layout saved')
  } catch (e) {
    feedback.value = e.message
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <Overview />
  <main class="wrap">
    <div class="toolbar">
      <h1>
        <Art name="Leaf" :size="32" />{{ t('服务器列表', 'Servers') }} <small>{{ shown.length }}</small>
      </h1>
      <div class="tools">
        <Ui
          kind="input"
          :value="needle"
          :label="t('搜索服务器…', 'Search servers…')"
          @change="(v) => (needle = v)"
        />
        <Ui
          kind="select"
          class="group-select"
          :value="group"
          :label="t('分组', 'Group')"
          :options="groups"
          @change="(v) => (group = v)"
        />
        <div class="sorting">
          <Ui kind="select" class="sort-select" :value="sort" :label="t('排序', 'Sort')"
            :options="sortOptions" @change="chooseSort" />
          <Ui v-if="sort !== 'default'" class="sort-direction" kind="icon"
            :icon="descending ? 'descending' : 'ascending'"
            :label="descending ? t('切换为升序', 'Sort ascending') : t('切换为降序', 'Sort descending')"
            @press="descending = !descending" />
        </div>
        <div class="toggle">
          <Ui
            v-for="k in ['grid', 'list']"
            :key="k"
            kind="icon"
            :icon="k"
            :active="layout === k"
            :primary="layout === k"
            :label="k === 'grid' ? t('卡片视图', 'Grid view') : t('列表视图', 'List view')"
            :tip="k === 'grid' ? t('卡片视图', 'Grid view') : t('列表视图', 'List view')"
            :placement="k === 'list' ? 'top-end' : 'top'"
            @press="setLayout(k)"
          />
        </div>
      </div>
    </div>
    <div v-if="canSave || feedback" class="save">
      <span role="status">{{ feedback }}</span>
      <Ui
        v-if="canSave"
        icon="save"
        :disabled="saving"
        :label="t('设为默认布局', 'Save as default')"
        @press="save"
      />
    </div>
    <div v-if="loadingList" class="cards" :class="layout" aria-busy="true">
      <article v-for="n in 6" :key="n" class="server skeleton-card">
        <div class="identity">
          <Ui kind="skeleton" variant="avatar" />
          <div class="who skel-lines">
            <Ui kind="skeleton" variant="text" width="58%" :height="20" />
            <Ui kind="skeleton" variant="text" width="82%" :height="14" />
          </div>
        </div>
        <Ui kind="skeleton" variant="paragraph" :rows="3" />
        <Ui v-if="layout === 'grid'" kind="skeleton" variant="rect" :height="54" />
      </article>
    </div>
    <div v-else class="cards" :class="layout">
      <ServerCard
        v-for="{ s, site } in shown"
        :key="site.index + ':' + s.id"
        :s="s"
        :site="site"
        :compact="layout === 'list'"
      />
    </div>
    <div class="empty" v-if="!shown.length && sites.some((s) => s.list)">
      <Art name="Cat" :size="54" />
      {{ cards.length ? t('没有匹配的服务器', 'No matching servers') : t('暂无服务器', 'No servers yet') }}
      <Ui
        v-if="cards.length"
        :label="t('重置筛选', 'Reset filters')"
        @press="reset"
      />
    </div>
  </main>
</template>
