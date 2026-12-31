import { http } from './http'
import { hours, jwt } from './config'
export async function list(site, signal) {
  const result = await http(site, '/api/servers', undefined, signal)
  if (!Array.isArray(result.servers) || !result.stats) throw Error('Invalid /api/servers')
  return result
}
export const server = (site, id) => http(site, '/api/server?id=' + encodeURIComponent(id))
export function history(site, id, range) {
  if (!hours.includes(range)) throw Error('Invalid hours')
  return http(site, '/api/history/all?id=' + encodeURIComponent(id) + '&hours=' + range)
}
export async function saveLayout(site, value) {
  if (!jwt()) throw Error('Login required')
  const opts = { ...site.config.theme_options, island_layout: value }
  const saved = await http(site, '/api/theme_options', { theme_options: opts })
  site.config.theme_options = saved.theme_options
}
