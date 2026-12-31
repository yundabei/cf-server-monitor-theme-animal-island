<script setup>
import { ref, computed, watchEffect, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { bootstrap } from './utils/http'
import {
  t,
  lang,
  languageOptions,
  setLang,
  sites,
  primary,
  title,
  admin,
  applyConfig,
  dark,
  preference,
  cycleTheme,
} from './utils/config'

const route = useRoute()
const ready = ref(false)
const active = computed(() => (route.params.id ? [sites[Number(route.query.site)] || primary] : sites))
const state = computed(() =>
  ['failed', 'partial', 'paused', 'retry', 'connecting', 'live', 'empty'].find((k) =>
    active.value.some((s) => s.status === k),
  ),
)
const caption = computed(
  () =>
    ({
      live: t('实时连接', 'Live'),
      partial: t('部分连接失败', 'Partially connected'),
      paused: t('已暂停', 'Paused'),
      connecting: t('连接中', 'Connecting'),
      failed: t('连接失败', 'Unavailable'),
      retry: t('重连中', 'Reconnecting'),
      empty: t('暂无数据', 'No data'),
    })[state.value],
)
const loggedIn = computed(() => primary.config?.authorization === true)
const themeLabel = computed(
  () =>
    ({
      light: t('浅色', 'Light'),
      dark: t('深色', 'Dark'),
      auto: t('跟随系统', 'System'),
    })[preference.value],
)
watchEffect(() => (document.documentElement.dataset.theme = dark.value ? 'dark' : 'light'))
async function loadConfig(site) {
  site.status = 'connecting'
  site.error = ''
  try {
    await bootstrap(site)
    if (site === primary) applyConfig(site.config)
  } catch (e) {
    site.error = e.message
    site.status = 'failed'
  }
}
onMounted(async () => {
  await Promise.all(sites.map(loadConfig))
  ready.value = true
})
function manage() {
  location.assign(admin)
}
</script>
<template>
  <header>
    <div class="wrap topbar">
      <RouterLink class="brand" to="/"
        ><Art name="Seedling" :size="39" /><b>{{ title }}</b></RouterLink
      >
      <div class="actions">
        <span class="connection" :class="state"><i class="dot"></i>{{ caption }}</span>
        <Ui
          kind="select"
          class="lang-switch"
          :value="lang"
          :options="languageOptions"
          :label="t('切换语言', 'Language')"
          @change="setLang"
        />
        <Ui
          class="theme-switch"
          :icon="preference"
          :label="themeLabel"
          :tip="t('点击切换主题模式', 'Switch theme mode')"
          placement="bottom-end"
          @press="cycleTheme"
        />
        <Ui
          class="manage"
          :icon="loggedIn ? 'admin' : 'login'"
          :label="loggedIn ? t('管理后台', 'Admin') : t('登录', 'Login')"
          :tip="loggedIn ? t('管理后台', 'Admin') : t('登录', 'Login')"
          placement="bottom-end"
          @press="manage"
        />
      </div>
    </div>
  </header>
  <template v-if="ready">
    <template v-for="s in active" :key="s.base">
      <div class="wrap notice" v-if="s.error || s.paused || ['failed', 'partial'].includes(s.status)" role="alert">
        <span v-if="sites.length > 1">{{ s.base }}</span>
        {{
          s.error ||
          (s.paused
            ? t('实时连接已到时，是否继续？', 'Live session paused. Continue?')
            : s.status === 'partial'
              ? t('部分连接失败', 'Partially connected')
              : t('无法连接实时服务', 'Live connection unavailable'))
        }}
        <Ui
          v-if="!s.config || s.resume"
          primary
          :label="s.paused ? t('继续连接', 'Continue') : t('重试', 'Retry')"
          @press="s.config ? s.resume() : loadConfig(s)"
        />
      </div>
    </template>
    <RouterView v-if="active.some((s) => s.config)" :key="route.fullPath" />
  </template>
  <footer>
    <Art name="Starfish" :size="18" />
    <Tip :text="primary.config?.version">
      <a
        href="https://github.com/huilang-me/CF-Server-Monitor/"
        target="_blank"
        rel="noopener noreferrer"
        >Powered by CF-Server-Monitor</a
      >
    </Tip>
  </footer>
  <Ui kind="loading" :active="!ready" :label="t('正在驶向岛屿…', 'Sailing to the island…')" />
  <Ui kind="backtop" />
</template>
