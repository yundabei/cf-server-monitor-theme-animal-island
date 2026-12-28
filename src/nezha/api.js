import { t } from '../utils/config'
import { metrics, series } from './model'

async function get(path) {
  const res = await fetch('/api/v1/' + path, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw Error('Nezha HTTP ' + res.status)
  const result = await res.json()
  if (!result.success) throw Error(result.error || 'Nezha API error')
  return result.data
}

export async function bootstrap(site) {
  const [settings, groups] = await Promise.all([get('setting'), get('server-group').catch(() => [])])
  const names = {}
  for (const entry of groups || []) for (const id of entry.servers || []) names[id] ??= entry.group?.name
  site.config = {
    site_title: settings.config?.site_name,
    default_language: settings.config?.language,
    groups: names,
    tsdb: settings.tsdb_enabled,
    probeNodes: [],
  }
}

export const list = (site) => site.list
export const server = (site, id) => site.list.servers.find((s) => s.id === id)
// Nezha has no CF theme_options endpoint. The save button is disabled.
export function saveLayout() {
  throw Error('Unsupported')
}

export async function history(site, id, range) {
  if (!/^\d+$/.test(id)) throw Error('Invalid server ID')
  const path = 'server/' + id + '/'
  const requests = site.config.tsdb
    ? Object.keys(metrics).map(async (metric) => {
        const data = await get(path + 'metrics?period=1d&metric=' + metric)
        return [metric, data.data_points]
      })
    : []
  const [services, ...results] = await Promise.allSettled([get(path + 'service'), ...requests])
  const ok = results.filter((r) => r.status === 'fulfilled')
  if (requests.length && !ok.length && !services.value?.length)
    throw Error(t('历史数据加载失败', 'History unavailable'))
  const { rows, probes } = series(
    ok.map((r) => r.value),
    services.value,
    site.panelTime - range * 3600000,
  )
  if (site.detailId === id) site.config.probeNodes = probes
  return rows
}
