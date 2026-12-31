import { averageLatency } from './probes.js'
import { parseExpiry, remainingValue } from './billing.js'

// Only shorten recognised distributions. Custom OS labels can contain meaningful numbers.
const osNames = [
  [/^Debian\b/i, 'Debian'],
  [/^Ubuntu\b/i, 'Ubuntu'],
  [/^Alpine\b/i, 'Alpine'],
  [/^CentOS\b/i, 'CentOS'],
  [/^Rocky Linux\b/i, 'Rocky'],
  [/^AlmaLinux\b/i, 'AlmaLinux'],
  [/^(?:Red Hat Enterprise Linux|RHEL)\b/i, 'RHEL'],
  [/^Oracle Linux\b/i, 'Oracle Linux'],
  [/^Fedora\b/i, 'Fedora'],
  [/^Arch Linux\b/i, 'Arch'],
  [/^openSUSE\b/i, 'openSUSE'],
  [/^Amazon Linux\b/i, 'Amazon Linux'],
  [/^Linux Mint\b/i, 'Mint'],
  [/^Gentoo\b/i, 'Gentoo'],
  [/^Armbian\b/i, 'Armbian'],
  [/^Proxmox\b/i, 'Proxmox'],
  [/^FreeBSD\b/i, 'FreeBSD'],
  [/^macOS\b/i, 'macOS'],
  [/^(?:Microsoft )?Windows\b/i, 'Windows'],
]

export function shortOsName(os) {
  if (typeof os !== 'string') return ''
  const name = os.trim()
  return osNames.find(([pattern]) => pattern.test(name))?.[1] ?? name
}

export function portraitIndex(id, count) {
  let hash = 0
  for (const c of String(id)) hash = (Math.imul(hash, 31) + c.codePointAt(0)) >>> 0
  return hash % count
}

function number(value) {
  return value != null && value !== false && String(value).trim() && Number.isFinite(+value) && +value >= 0
    ? +value
    : null
}
function sortValue({ s, site }, key, now) {
  if (key === 'cpu') return number(s.cpu)
  if (key === 'ram') {
    const used = number(s.ram_used)
    return used != null && number(s.ram_total) > 0 ? used / s.ram_total : null
  }
  const flags = { ...site.list?.sysConfig, ...s.sysConfig }
  if (key === 'latency') return flags.show_three_net_details === true ? averageLatency(s) : null
  if (!flags.show_expire) return null
  const expiry = parseExpiry(s.expire_date)
  if (!expiry) return null
  if (key === 'expiry') return expiry.ms
  if (key !== 'value' || !flags.show_price) return null
  const amount = Number(s.price) === -1 ? 0 : number(s.price)
  if (amount == null) return null
  return amount === 0 ? 0 : remainingValue(amount, s.billing_cycle, expiry, now)
}

export function sortCards(cards, key, descending, now = Date.now()) {
  if (key === 'default') return cards
  // Compute once per card. A stable sort preserves the backend order on ties.
  return cards.map((card) => ({ card, value: sortValue(card, key, now) }))
    .sort((a, b) => {
      if (a.value == null || b.value == null) return Number(a.value == null) - Number(b.value == null)
      if (key === 'value') {
        const currency = String(a.card.s.currency ?? '').localeCompare(String(b.card.s.currency ?? ''))
        if (currency) return currency
      }
      return descending ? b.value - a.value : a.value - b.value
    })
    .map((item) => item.card)
}
