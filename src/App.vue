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
  ['failed', 'paused', 'retry', 'connecting', 'live', 'empty'].find((k) =>
    active.value.some((s) => s.status === k),
  ),
)
const caption = computed(
  () =>
    ({
      live: t('实时连接', 'Live'),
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
onMounted(async () => {
  await Promise.all(
    sites.map(async (s) => {
      try {
        await bootstrap(s)
      } catch (e) {
        s.error = e.message
        s.status = 'failed'
      }
    }),
  )
  applyConfig(primary.config || {})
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
          @press="cycleTheme"
        />
        <Ui
          class="manage"
          :icon="loggedIn ? 'admin' : 'login'"
          :label="loggedIn ? t('管理后台', 'Admin') : t('登录', 'Login')"
          @press="manage"
        />
      </div>
    </div>
  </header>
  <template v-if="ready">
    <template v-for="s in active" :key="s.base">
      <div class="wrap notice" v-if="s.error || s.paused || s.status === 'failed'" role="alert">
        <span v-if="sites.length > 1">{{ s.base }}</span>
        {{
          s.error ||
          (s.paused
            ? t('实时连接已到时，是否继续？', 'Live session paused. Continue?')
            : t('无法连接实时服务', 'Live connection unavailable'))
        }}
        <Ui
          v-if="s.resume"
          primary
          :label="s.paused ? t('继续连接', 'Continue') : t('重试', 'Retry')"
          @press="s.resume()"
        />
      </div>
    </template>
    <RouterView v-if="active.some((s) => s.config)" :key="route.fullPath" />
  </template>
  <div class="loading" v-else><Art name="Flower" :size="44" />{{ t('正在加载', 'Loading') }}</div>
  <footer>
    <Art name="Starfish" :size="18" /><a
      href="https://github.com/huilang-me/CF-Server-Monitor/"
      target="_blank"
      rel="noopener noreferrer"
      :title="primary.config?.version"
      >Powered by CF-Server-Monitor</a
    >
  </footer>
  <Ui kind="backtop" />
</template>
