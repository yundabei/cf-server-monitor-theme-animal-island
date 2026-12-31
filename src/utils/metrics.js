import { t } from './config'
import { validProbe } from './probes.js'
export const present = (x) => x !== false && x !== undefined
export const valid = (x) => x != null && x !== false && Number.isFinite(Number(x))
export const ONLINE_MS = 5 * 60_000
export const online = (s) => Date.now() - Number(s.last_updated) < ONLINE_MS
export const pct = (used, total) => (valid(used) && total > 0 ? (100 * used) / total : undefined)
export const level = (v) => (!valid(v) ? '' : Number(v) >= 90 ? 'hot' : Number(v) >= 70 ? 'warn' : 'ok')
export const num = (v, places = 1) => (valid(v) ? String(+Number(v).toFixed(places)) : '—')
export function bytes(value, speed = false) {
  if (!valid(value)) return '—'
  const n = Math.max(0, value)
  const index = Math.min(5, Math.floor(Math.log(Math.max(1, n)) / Math.log(1024)))
  return num(n / 1024 ** index, 2) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB', 'PB'][index] + (speed ? '/s' : '')
}
export const mb = (v) => (valid(v) ? bytes(v * 1048576) : '—')
export function uptime(s) {
  const diff = Date.now() - Number(s.boot_time)
  if (!Number(s.boot_time) || diff < 0) return '—'
  return diff >= 86400000
    ? Math.floor(diff / 86400000) + t(' 天', ' d')
    : diff >= 3600000
      ? Math.floor(diff / 3600000) + t(' 小时', ' h')
      : Math.floor(diff / 60000) + t(' 分钟', ' min')
}
export function gpu(s) {
  try {
    const value = typeof s.gpu_info === 'string' ? JSON.parse(s.gpu_info) : s.gpu_info
    return Array.isArray(value) ? value.filter((g) => g && g.id != null) : []
  } catch {
    return []
  }
}
export function nodes(config) {
  return ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4'].map((id, i) => ({
    id,
    name:
      config[(i < 4 ? 'custom_' : '') + id + '_name'] || ['CT', 'CU', 'CM', 'BGP'][i] || 'Node ' + (i - 3),
  }))
}
export const probe = (n, type) =>
  n === null ? t('超时', 'Timeout') : validProbe(n) ? num(n, 2) + (type === 'ping' ? ' ms' : '%') : ''
export function osIcon(os = '') {
  const match = os
    .toLowerCase()
    .match(
      /ubuntu|debian|windows|centos|fedora|arch|gentoo|alpine|oracle|rocky|macos|openwrt|al[m]a|alibaba|armbian|proxmox|redhat|mint/,
    )
  if (!match) return 'os-unknown.svg'
  return 'os-' + match[0] + '.' + ({ alpine: 'webp', armbian: 'png', proxmox: 'ico' }[match[0]] || 'svg')
}
export function price(s) {
  const p = String(s.price ?? '').trim()
  if (!p || !valid(p)) return null
  const amount = Number(p)
  if (amount === 0 || amount === -1) return { free: true }
  if (amount < 0) return null
  const cycle =
    {
      month: t('月', 'mo'),
      year: t('年', 'yr'),
      quarter: t('季', 'qtr'),
      day: t('天', 'day'),
      week: t('周', 'wk'),
      half_year: t('半年', '6 mo'),
      thirty_days: t('30 天', '30 days'),
      two_years: t('两年', '2 yr'),
      three_years: t('三年', '3 yr'),
      four_years: t('四年', '4 yr'),
      five_years: t('五年', '5 yr'),
    }[s.billing_cycle] || s.billing_cycle
  return { amount, currency: s.currency || '', cycle }
}
export function traffic(s) {
  // Bare limits are GB. Monthly counters arrive in bytes.
  const match = String(s.traffic_limit ?? '')
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*([kmgtp]?i?b)?$/i)
  const unit = match?.[2]?.toUpperCase().replace('IB', 'B') || 'GB'
  const limit = match && Number(match[1]) * 1024 ** ['B', 'KB', 'MB', 'GB', 'TB', 'PB'].indexOf(unit)
  const counter = (v) => (valid(v) && String(v).trim() && v >= 0 ? Number(v) : NaN)
  const up = counter(s.net_tx_monthly),
    down = counter(s.net_rx_monthly)
  const [used, label] = {
    ul: [up, t('本月上行', 'Uploaded')],
    dl: [down, t('本月下行', 'Downloaded')],
    max: [Math.max(up, down), t('上下行取大', 'Larger direction')],
  }[s.traffic_calc_type] || [up + down, t('本月流量', 'Monthly traffic')]
  const hasLimit = Number.isFinite(limit) && limit > 0
  if (!valid(used) && !hasLimit) return null
  return {
    label: valid(used) ? label : t('流量总额', 'Traffic limit'),
    used: valid(used) ? bytes(used) : '',
    limit: hasLimit ? bytes(limit) : '',
    percent: hasLimit ? pct(used, limit) : undefined,
  }
}
