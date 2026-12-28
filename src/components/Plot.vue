<script setup>
import { computed, useId } from 'vue'
import { valid, num, present, bytes } from '../utils/metrics'
import { t, localeInfo } from '../utils/config'
import { smoothCurve } from '../utils/curve'
const p = defineProps({ rows: Array, lines: Array, mini: Boolean, unit: String, start: Number, end: Number })
const plotId = useId()
const cursor = defineModel('cursor', { type: Number })
const width = 500,
  height = computed(() => (p.mini ? 38 : 132))
const values = computed(() => p.lines.map((line) => p.rows.map((r) => r[line.id])))
const max = computed(() => Math.max(1, ...values.value.flat().filter(valid)))
const times = computed(() => p.rows.map((r) => r.timestamp))
const position = (time) => (width * (time - p.start)) / (p.end - p.start || 1)
const x = (i) => position(times.value[i])
const y = (n) => height.value - 4 - ((height.value - 8) * n) / max.value
const curves = computed(() =>
  values.value.map((series) =>
    smoothCurve(
      series.map((v, i) => (valid(v) ? [x(i), y(v)] : null)),
      y(0),
      !p.mini,
    ),
  ),
)
// Matching the timestamp avoids reading unrelated samples from sparse series.
const active = computed(() => times.value.indexOf(cursor.value))
// A real-time update may only include one of the plotted series.
function legendValue(j) {
  const series = values.value[j]
  if (cursor.value != null) return series[active.value]
  return series.findLast((v) => v !== undefined)
}
function inspect(e) {
  const box = e.currentTarget.getBoundingClientRect()
  const target = p.start + ((p.end - p.start) * (e.clientX - box.left)) / box.width
  const ts = times.value
  let lo = 0,
    hi = ts.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (ts[mid] < target) lo = mid + 1
    else hi = mid
  }
  cursor.value = lo > 0 && target - ts[lo - 1] < ts[lo] - target ? ts[lo - 1] : ts[lo]
}
const stamp = (v) =>
  new Date(v).toLocaleString(localeInfo.value.dateLocale, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
const format = (n) =>
  n === null ? t('超时', 'Timeout') : !valid(n) ? '—' : p.unit === 'B/s' ? bytes(n, true) : num(n, 2) + p.unit
</script>
<template>
  <div class="plot" :class="{ tiny: mini, inspecting: cursor != null }">
    <div class="legend" v-if="!mini">
      <template v-for="(line, j) in lines" :key="line.id">
        <span v-if="cursor != null || present(legendValue(j))" :style="{ '--series': 'var(--line' + j + ')' }"
          >{{ line.name }} <b>{{ format(legendValue(j)) }}</b></span
        >
      </template>
    </div>
    <div v-if="!mini" class="ceiling">{{ format(max) }}</div>
    <svg
      :viewBox="'0 0 500 ' + height"
      preserveAspectRatio="none"
      @pointerenter="inspect"
      @pointerdown="inspect"
      @pointermove="inspect"
      @pointerleave="cursor = null"
      @pointercancel="cursor = null"
      aria-hidden="true"
    >
      <template v-if="!mini">
        <line
          v-for="i in 5"
          :key="i"
          x1="0"
          :x2="width"
          :y1="4 + ((i - 1) * (height - 8)) / 4"
          :y2="4 + ((i - 1) * (height - 8)) / 4"
          stroke="var(--animal-rule)"
          :stroke-dasharray="i === 5 ? 'none' : '4 6'"
        />
        <defs>
          <linearGradient
            v-for="(_, j) in curves"
            :key="j"
            :id="plotId + '-fill-' + j"
            x1="0"
            x2="0"
            y1="0"
            y2="1"
          >
            <stop offset="0%" :stop-color="'var(--line' + j + ')'" stop-opacity=".2" />
            <stop offset="100%" :stop-color="'var(--line' + j + ')'" stop-opacity=".01" />
          </linearGradient>
        </defs>
        <path
          v-for="(c, j) in curves"
          :key="plotId + j"
          :d="c.area"
          :fill="'url(#' + plotId + '-fill-' + j + ')'"
        />
      </template>
      <g v-for="(c, j) in curves" :key="j" :style="{ color: 'var(--line' + j + ')' }">
        <path
          :d="c.path"
          fill="none"
          stroke="currentColor"
          :stroke-width="mini ? 1.7 : 2.6"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle v-for="([a, b], i) in c.singles" :key="i" :cx="a" :cy="b" r="2" fill="currentColor" />
      </g>
      <g v-if="cursor != null" class="crosshair" pointer-events="none">
        <line
          :x1="position(cursor)"
          :x2="position(cursor)"
          y1="0"
          :y2="height"
          stroke="currentColor"
          stroke-opacity=".45"
          stroke-dasharray="4 4"
        />
        <template v-for="(series, j) in values" :key="j">
          <circle
            v-if="valid(series[active])"
            :cx="x(active)"
            :cy="y(series[active])"
            :r="mini ? 5 : 4"
            fill="var(--animal-paper)"
            :stroke="'var(--line' + j + ')'"
            stroke-width="2.5"
            vector-effect="non-scaling-stroke"
          />
        </template>
      </g>
    </svg>
    <div v-if="!mini" class="axis">
      <span>{{ stamp(start) }}</span><b>{{ stamp(cursor ?? end) }}</b>
    </div>
  </div>
</template>
