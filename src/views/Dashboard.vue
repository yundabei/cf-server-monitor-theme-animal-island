<script setup>
import { computed, ref, toRefs, watch } from 'vue'
import { t, sites, primary, layout, jwt, filters } from '../utils/config'
import { list, saveLayout } from '../utils/api'
import { useFeed } from '../composables/live'
import Overview from '../components/Overview.vue'
import ServerCard from '../components/ServerCard.vue'

const { needle, group } = toRefs(filters)
const saving = ref(false),
  feedback = ref('')
for (const site of sites.filter((s) => s.config))
  useFeed(site, async (refresh) => {
    const { servers } = await list(site, refresh)
    return servers.map((s) => s.id)
  })
const cards = computed(() =>
  sites.flatMap((site) => (site.list?.servers || []).map((s, i) => ({ s, site, i }))),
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
const shown = computed(() =>
  cards.value.filter(
    ({ s }) =>
      (group.value === '*' || s.server_group === group.value) &&
      [s.name, s.os, s.region, s.server_group, s.tags]
        .join(' ')
        .toLowerCase()
        .includes(needle.value.trim().toLowerCase()),
  ),
)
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
          :value="group"
          :label="t('分组', 'Group')"
          :options="groups"
          @change="(v) => (group = v)"
        />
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
        v-for="{ s, site, i } in shown"
        :key="site.index + ':' + s.id"
        :s="s"
        :site="site"
        :index="i"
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
