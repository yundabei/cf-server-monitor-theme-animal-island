<script setup>
import { onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { t } from '../utils/config'
import { warningDays } from '../utils/billing'
import { createRoot } from 'react-dom/client'
import { createElement as el } from 'react'
import {
  Button,
  Select,
  Input,
  Title,
  Countdown,
  CountUp,
  BackTop,
  Loading,
  Skeleton,
  SkeletonAvatar,
  Tooltip,
} from 'animal-island-ui'
import {
  SearchIcon,
  GridIcon,
  ListIcon,
  SortAscIcon,
  SortDescIcon,
  SettingsIcon,
  LoginIcon,
  MoonIcon,
  SunIcon,
  MonitorIcon,
  ArrowLeftIcon,
  SaveIcon,
} from 'naive-icons'
const props = defineProps({
  kind: String,
  label: String,
  tip: String,
  placement: { type: String, default: 'top' },
  value: [String, Number],
  prefix: String,
  options: Array,
  icon: String,
  primary: Boolean,
  disabled: Boolean,
  active: Boolean,
  variant: String,
  rows: Number,
  width: [String, Number],
  height: [String, Number],
})
const emit = defineEmits(['change', 'press', 'finish'])
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const host = ref()
let root
const icons = {
  grid: GridIcon,
  list: ListIcon,
  ascending: SortAscIcon,
  descending: SortDescIcon,
  admin: SettingsIcon,
  login: LoginIcon,
  dark: MoonIcon,
  light: SunIcon,
  auto: MonitorIcon,
  back: ArrowLeftIcon,
  save: SaveIcon,
}
function paint() {
  const { kind, label, tip, placement, value, prefix, options, icon, primary, active, disabled, variant, rows, width, height } =
    props
  const graphic = icon && el(icons[icon], { size: 21, color: 'currentColor' })
  const change = (v) => emit('change', v)
  let item
  if (kind === 'input')
    item = el(Input, {
      value,
      type: 'search',
      name: 'server-search',
      autoComplete: 'off',
      'data-bwignore': 'true',
      'data-1p-ignore': 'true',
      clearAriaLabel: t('清除', 'Clear'),
      placeholder: label,
      'aria-label': label,
      allowClear: true,
      prefix: el(SearchIcon, { size: 19, color: 'currentColor' }),
      onChange: (e) => change(e.target.value),
      onClear: () => change(''),
    })
  else if (kind === 'select')
    item = el(Select, { value, options, placeholder: label, onChange: change, 'aria-label': label })
  else if (kind === 'title') item = el(Title, { color: 'app-teal', size: 'middle' }, label)
  else if (kind === 'countup') {
    item = el(CountUp, {
      end: value,
      prefix: prefix ? el('span', { style: { fontSize: '1.35em', color: '#8b7355', marginRight: '2px' } }, prefix) : undefined,
      decimalPlaces: 2,
      isCounting: true,
      duration: reducedMotion.matches ? 0 : 0.8,
      variant: 'island',
      size: 'small',
      style: { padding: '4px 8px' },
    })
  } else if (kind === 'countdown') {
    item = el(Countdown, {
      key: value,
      value,
      format: t('DD天 HH:mm:ss', 'DDd HH:mm:ss'),
      reminder: [
          { seconds: warningDays[0] * 86400, color: 'var(--animal-counter-warn)' },
          { seconds: warningDays[1] * 86400, color: 'var(--animal-counter-hot)' },
      ],
      variant: 'island',
      size: 'small',
      style: { padding: '4px 8px' },
      onFinish: () => emit('finish', value),
    })
  } else if (kind === 'backtop')
    item = el(BackTop, { visibilityHeight: 180, duration: reducedMotion.matches ? 1 : 350 })
  else if (kind === 'loading')
    item = el(Loading, {
      type: 'circle',
      active: Boolean(active),
      tip: label,
      fadeDuration: reducedMotion.matches ? 0.05 : 0.6,
    })
  else if (kind === 'skeleton') {
    const animate = !reducedMotion.matches
    if (variant === 'avatar') item = el(SkeletonAvatar, { size: 'large', active: animate })
    else if (variant === 'paragraph') item = el(Skeleton, { variant: 'paragraph', rows: rows || 3, active: animate })
    else if (variant === 'rect')
      item = el(Skeleton, {
        variant: 'rect',
        widthValue: width ?? '100%',
        heightValue: height ?? 120,
        active: animate,
      })
    else
      item = el(Skeleton, {
        variant: 'text',
        width: width ?? '100%',
        heightValue: height,
        active: animate,
      })
  } else {
    const btn = el(
      Button,
      {
        type: primary ? 'primary' : active === false ? 'text' : 'default',
        disabled,
        icon: graphic,
        title: tip ? undefined : label,
        'aria-label': label,
        'aria-pressed': icon === 'grid' || icon === 'list' ? active : undefined,
        onClick: () => emit('press'),
      },
      kind === 'icon' ? null : label,
    )
    item = tip ? el(Tooltip, { title: tip, variant: 'island', bordered: true, placement }, btn) : btn
  }
  root.render(item)
}
onMounted(() => {
  root = createRoot(host.value)
  watchEffect(paint, { flush: 'post' })
})
onBeforeUnmount(() => root.unmount())
</script>
<template><span ref="host" class="ui" :class="kind"></span></template>
