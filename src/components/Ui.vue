<script setup>
import { onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import { lang, t } from '../utils/config'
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
      clearAriaLabel: t('清除', 'Clear'),
      placeholder: label,
      'aria-label': label,
      allowClear: true,
      prefix: el(SearchIcon, { size: 19, color: 'currentColor' }),
      onChange: (e) => change(e.target.value),
      onClear: () => change(''),
    })
  else if (kind === 'select') item = el(Select, { value, options, onChange: change, 'aria-label': label })
  else if (kind === 'title') item = el(Title, { color: 'app-teal', size: 'middle' }, label)
  else if (kind === 'countup') {
    const counter = el(CountUp, {
      end: value,
      prefix: prefix ? el('span', { style: { fontSize: '1.35em', color: '#8b7355', marginRight: '2px' } }, prefix) : undefined,
      decimalPlaces: 2,
      isCounting: true,
      duration: reducedMotion.matches ? 0 : 0.8,
      variant: 'island',
      size: 'small',
      style: { padding: '4px 8px' },
    })
    item = tip ? el(Tooltip, { title: tip, variant: 'island', bordered: true, placement }, counter) : counter
  } else if (kind === 'countdown') {
    const timer = el(Countdown, {
      key: value,
      value,
      format: t('DD天 HH:mm:ss', 'DDd HH:mm:ss'),
      variant: 'island',
      size: 'small',
      style: { padding: '4px 8px' },
      onFinish: () => emit('finish', value),
    })
    item = tip ? el(Tooltip, { title: tip, variant: 'island', bordered: true, placement }, timer) : timer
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
  paint()
})
onUpdated(paint)
watch(lang, () => root && paint())
onBeforeUnmount(() => root.unmount())
</script>
<template><span ref="host" class="ui" :class="kind"></span></template>
