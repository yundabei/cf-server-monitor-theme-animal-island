import { ref, computed, reactive, watchEffect } from 'vue'
import { LANG_STORAGE_KEY, dict, languages, normalizeLang } from './i18n'

const meta = (name) => document.querySelector('meta[name="' + name + '"]')?.content
const origins = (meta('apiBase') || location.origin)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => new URL(s).origin)
export const sites = [...new Set(origins)].map((base, index) =>
  reactive({
    base,
    index,
    config: null,
    status: 'connecting',
    paused: false,
    error: '',
    list: null,
  }),
)
export const primary = sites[0]
const savedLang = (() => {
  try {
    return normalizeLang(localStorage.getItem(LANG_STORAGE_KEY))
  } catch {
    return ''
  }
})()
export const lang = ref(savedLang || normalizeLang(navigator.language) || 'en')
export const languageOptions = languages.map(({ key, label }) => ({ key, label }))
export const localeInfo = computed(() => languages.find((item) => item.key === lang.value) || languages[0])
export function setLang(next) {
  const normalized = normalizeLang(next)
  if (!normalized) return
  lang.value = normalized
  try {
    localStorage.setItem(LANG_STORAGE_KEY, normalized)
  } catch {}
}
export const t = (zh, en) => {
  if (lang.value === 'zh') return zh
  return dict[lang.value]?.[zh] ?? en ?? zh
}
export const title = ref(document.title)
watchEffect(() => {
  document.documentElement.lang = localeInfo.value.htmlLang
})
const THEME_STORAGE_KEY = 'island_theme'
const validTheme = (v) => (['light', 'dark', 'auto'].includes(v) ? v : '')
const savedTheme = (() => {
  try {
    return validTheme(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return ''
  }
})()
const system = matchMedia('(prefers-color-scheme: dark)')
const darkSystem = ref(system.matches)
system.addEventListener('change', (e) => (darkSystem.value = e.matches))
export const preference = ref(savedTheme || 'light')
export function setPreference(next) {
  const mode = validTheme(next)
  if (!mode) return
  preference.value = mode
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {}
}
export function cycleTheme() {
  const order = ['light', 'dark', 'auto']
  setPreference(order[(order.indexOf(preference.value) + 1) % order.length])
}
export const dark = computed(() =>
  preference.value === 'auto' ? darkSystem.value : preference.value === 'dark',
)
export const filters = reactive({ needle: '', group: '*' })
export const layout = ref('grid')
export function applyConfig(c) {
  const configured = normalizeLang(c.default_language)
  if (!savedLang && configured) lang.value = configured
  title.value = document.title = c.site_title || document.title || t('服务器监控', 'Server Monitor')
  layout.value = c.theme_options?.island_layout === 'list' ? 'list' : 'grid'
  const image = c.custom_bg || meta('backgroundImage')
  if (image) document.body.style.backgroundImage = 'url(' + JSON.stringify(image) + ')'
  const detectBackground = () =>
    document.documentElement.classList.toggle(
      'custom-bg',
      [null, '::after'].some((p) => getComputedStyle(document.body, p).backgroundImage.includes('url(')),
    )
  detectBackground()
  matchMedia('(max-width: 767px)').addEventListener('change', detectBackground)
}
export const nezha = import.meta.env.MODE === 'nezha'
export const admin = nezha ? '/dashboard' : '/admin#/admin'
export const jwt = () => !nezha && localStorage.getItem('jwt_token')
export const hours = [0.167, 0.5, 1, 6, 12, 24, ...(nezha ? [] : [48, 96, 168])]
export const ranges = () =>
  hours.map((n) => ({
    key: String(n),
    label:
      n < 1
        ? Math.round(n * 60) + t(' 分钟', ' min')
        : n <= 24
          ? n + t(' 小时', ' h')
          : n / 24 + t(' 天', ' d'),
  }))
