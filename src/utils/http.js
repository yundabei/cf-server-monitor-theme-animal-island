import { admin, jwt, t } from './config'
const key = (s) => 'turnstile_verified:' + s.base
let script,
  queue = Promise.resolve(),
  redirecting = false
const pending = new Map()
function loadScript() {
  if (window.turnstile) return Promise.resolve()
  return (script ||= new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.onload = resolve
    el.onerror = () => {
      script = null
      reject(Error(t('无法加载人机验证', 'Turnstile unavailable')))
    }
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    document.head.append(el)
  }))
}
async function challenge(site) {
  await loadScript()
  const box = document.querySelector('#challenge')
  box.hidden = false
  let id
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(Error(t('人机验证未通过', 'Verification failed')))
      id = window.turnstile.render(box, {
        sitekey: site.config.turnstile_site_key,
        callback: resolve,
        'error-callback': fail,
        'expired-callback': fail,
        'timeout-callback': fail,
      })
    })
  } finally {
    if (id != null) window.turnstile.remove(id)
    box.hidden = true
  }
}
export function login() {
  localStorage.removeItem('jwt_token')
  if (!redirecting && location.pathname !== '/admin') {
    redirecting = true
    location.assign(admin)
  }
  throw Error(t('请先登录', 'Sign in required'))
}
async function request(site, path, headers, body, signal) {
  const token = jwt()
  const timeout = AbortSignal.timeout(20000)
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch(site.base + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (res.status === 401) login()
  const data = await res.json().catch(() => null)
  if (!res.ok || !data)
    throw Object.assign(
      Error(
        res.status === 409
          ? t('数据库需要升级', 'Database upgrade required')
          : data?.error ||
              data?.message ||
              path + ' · HTTP ' + res.status + ' · ' + t('请检查 API 地址', 'Check API base'),
      ),
      { status: res.status },
    )
  return data
}
function verify(site) {
  if (pending.has(site)) return pending.get(site)
  // Only the config handler can redeem a one-use Turnstile token for the reusable credential.
  const task = queue
    .then(async () => {
      const token = await challenge(site)
      const result = await request(site, '/api/config', { 'X-Turnstile-Token': token })
      if (!result.turnstile_verified) throw Error(t('未获得验证凭证', 'Missing verification credential'))
      localStorage.setItem(key(site), result.turnstile_verified)
      return result.turnstile_verified
    })
    .finally(() => pending.delete(site))
  pending.set(site, task)
  queue = task.catch(() => {})
  return task
}
export async function bootstrap(site) {
  const c = await request(site, '/api/config', {})
  if (typeof c.is_public !== 'boolean') throw Error('Invalid /api/config')
  if (!c.is_public && (!jwt() || c.authorization === false)) login()
  site.config = c
  if (c.turnstile_enabled === true && c.turnstile_verified)
    localStorage.setItem(key(site), c.turnstile_verified)
}
export async function http(site, path, body, signal) {
  const enabled = site.config.turnstile_enabled === true
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = {}
    const proof = enabled && (localStorage.getItem(key(site)) || (await verify(site)))
    if (proof) headers['X-Turnstile-Verified'] = proof
    try {
      const result = await request(site, path, headers, body, signal)
      if (enabled && result.turnstile_verified) localStorage.setItem(key(site), result.turnstile_verified)
      return result
    } catch (err) {
      if (!enabled || err.status !== 403) throw err
      if (localStorage.getItem(key(site)) === proof) localStorage.removeItem(key(site))
      if (attempt) throw err
    }
  }
}
